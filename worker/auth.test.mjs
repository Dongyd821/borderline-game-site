import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';

class MemoryD1 {
  users = [];
  sessions = [];
  attempts = [];

  prepare(query) {
    const db = this;
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async first() {
        if (query.includes('WHERE username_key = ?')) {
          const user = db.users.find(row => row.username_key === args[0]);
          return user ? { ...user } : null;
        }
        if (query.includes('sessions.token_hash = ?')) {
          const session = db.sessions.find(row => row.token_hash === args[0] && row.expires_at > args[1]);
          const user = db.users.find(row => row.id === session?.user_id);
          return session && user ? { id: user.id, username: user.username, csrf_token: session.csrf_token } : null;
        }
        if (query.includes('INSERT INTO auth_attempts')) {
          const [keyHash, now, windowStart] = args;
          let attempt = db.attempts.find(row => row.key_hash === keyHash);
          if (!attempt) {
            attempt = { key_hash: keyHash, attempts: 1, window_start: now };
            db.attempts.push(attempt);
          } else if (attempt.window_start <= windowStart) {
            attempt.attempts = 1;
            attempt.window_start = now;
          } else {
            attempt.attempts++;
          }
          return { attempts: attempt.attempts };
        }
        return null;
      },
      async run() {
        if (query.includes('INSERT INTO users')) {
          if (db.users.some(row => row.username_key === args[2])) throw new Error('UNIQUE constraint failed');
          db.users.push({
            id: args[0], username: args[1], username_key: args[2],
            password_salt: args[3], password_hash: args[4], created_at: args[5]
          });
        } else if (query.includes('INSERT INTO sessions')) {
          db.sessions.push({
            token_hash: args[0], user_id: args[1], csrf_token: args[2],
            expires_at: args[3], created_at: args[4]
          });
        } else if (query.includes('DELETE FROM sessions WHERE expires_at')) {
          db.sessions = db.sessions.filter(row => row.expires_at > args[0]);
        } else if (query.includes('DELETE FROM sessions WHERE token_hash')) {
          db.sessions = db.sessions.filter(row => row.token_hash !== args[0]);
        }
        return { success: true };
      }
    };
  }
}

function request(path, { method = 'GET', body, cookie, csrf, origin = 'https://game.example' } = {}) {
  const headers = { Origin: origin };
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  return new Request(`https://game.example${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
}

test('registration creates an HttpOnly session and login state is readable', async () => {
  const env = { DB: new MemoryD1() };
  const response = await worker.fetch(request('/api/register', {
    method: 'POST', body: { name: 'Commander_1', password: 'a long passphrase' }
  }), env);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const auth = await response.json();
  const cookie = response.headers.get('Set-Cookie').split(';')[0];

  const me = await worker.fetch(request('/api/me', { cookie }), env);
  assert.deepEqual(await me.json(), {
    user: { name: 'Commander_1' }, csrf: auth.csrf, providers: { wechat: false, facebook: false }
  });
});

test('login is case-insensitive, verifies passwords, and logout requires CSRF', async () => {
  const env = { DB: new MemoryD1() };
  await worker.fetch(request('/api/register', {
    method: 'POST', body: { name: 'Commander_1', password: 'a long passphrase' }
  }), env);

  const badPassword = await worker.fetch(request('/api/login', {
    method: 'POST', body: { name: 'commander_1', password: 'incorrect password' }
  }), env);
  assert.equal(badPassword.status, 401);

  const login = await worker.fetch(request('/api/login', {
    method: 'POST', body: { name: 'commander_1', password: 'a long passphrase' }
  }), env);
  assert.equal(login.status, 200);
  const csrf = (await login.json()).csrf;
  const cookie = login.headers.get('Set-Cookie').split(';')[0];

  const denied = await worker.fetch(request('/api/logout', { method: 'POST', cookie }), env);
  assert.equal(denied.status, 403);
  const logout = await worker.fetch(request('/api/logout', { method: 'POST', cookie, csrf }), env);
  assert.equal(logout.status, 200);
  assert.equal((await (await worker.fetch(request('/api/me', { cookie }), env)).json()).user, null);
});

test('rejects cross-origin account mutations and invalid credentials', async () => {
  const env = { DB: new MemoryD1() };
  const crossOrigin = await worker.fetch(request('/api/register', {
    method: 'POST', origin: 'https://attacker.example',
    body: { name: 'Commander_1', password: 'a long passphrase' }
  }), env);
  assert.equal(crossOrigin.status, 403);
  const invalid = await worker.fetch(request('/api/register', {
    method: 'POST', body: { name: 'x', password: 'short' }
  }), env);
  assert.equal(invalid.status, 400);
});

test('limits repeated failed login attempts by IP and account name', async () => {
  const env = { DB: new MemoryD1() };
  let response;
  for (let i = 0; i < 10; i++) {
    response = await worker.fetch(request('/api/login', {
      method: 'POST', body: { name: 'Commander_1', password: 'incorrect password' }
    }), env);
    assert.equal(response.status, 401);
  }
  response = await worker.fetch(request('/api/login', {
    method: 'POST', body: { name: 'Commander_1', password: 'incorrect password' }
  }), env);
  assert.equal(response.status, 429);
});

test('requires a valid account session before opening a WebSocket', async () => {
  const env = {
    DB: new MemoryD1(),
    MATCHMAKER: { get() { throw new Error('unauthenticated upgrade reached the matchmaker'); } }
  };
  const response = await worker.fetch(new Request('https://game.example/ws?csrf=invalid', {
    headers: { Origin: 'https://game.example', Upgrade: 'websocket' }
  }), env);
  assert.equal(response.status, 403);
});
