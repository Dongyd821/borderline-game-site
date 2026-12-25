import { Matchmaker } from './matchmaker.mjs';

const SESSION_COOKIE = '__Host-borderline-session';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  });
}

function randomToken(bytes = 32) {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function cookieValue(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  for (const part of cookie.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return '';
}

function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin;
}

function validUsername(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_]{2,20}$/.test(name);
}

function validPassword(password) {
  return typeof password === 'string' && Array.from(password).length >= 10 &&
    Array.from(password).length <= 128 && encoder.encode(password).length <= 512;
}

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(salt), ch => ch.charCodeAt(0)), iterations: 210000 },
    key,
    256
  );
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
}

function equalHash(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}

async function readSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  const now = Math.floor(Date.now() / 1000);
  return env.DB.prepare(
    'SELECT users.id, users.username, sessions.csrf_token FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?'
  ).bind(await sha256(token), now).first();
}

async function createSession(userId, env) {
  const token = randomToken();
  const csrf = randomToken(24);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(await sha256(token), userId, csrf, now + SESSION_SECONDS, now).run();
  return { token, csrf };
}

async function consumeAuthBucket(env, key, maxAttempts, now) {
  const keyHash = await sha256(key);
  const attempt = await env.DB.prepare(
    'INSERT INTO auth_attempts (key_hash, attempts, window_start) VALUES (?, 1, ?) ' +
    'ON CONFLICT(key_hash) DO UPDATE SET ' +
    'attempts = CASE WHEN auth_attempts.window_start <= ? THEN 1 ELSE auth_attempts.attempts + 1 END, ' +
    'window_start = CASE WHEN auth_attempts.window_start <= ? THEN excluded.window_start ELSE auth_attempts.window_start END ' +
    'RETURNING attempts'
  ).bind(keyHash, now, now - 900, now - 900).first();
  if (!Number.isInteger(attempt?.attempts)) throw new Error('Unable to record authentication attempt');
  return attempt.attempts <= maxAttempts;
}

async function takeAuthAttempt(request, env, usernameKey) {
  const now = Math.floor(Date.now() / 1000);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipAllowed = await consumeAuthBucket(env, `ip\0${ip}`, 30, now);
  const accountAllowed = await consumeAuthBucket(env, `account\0${ip}\0${usernameKey}`, 10, now);
  return ipAllowed && accountAllowed;
}

function cookieHeader(token, maxAge) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function bodyJson(request) {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > 4096) throw new Error('请求内容过大');
  const text = await request.text();
  if (text.length > 4096) throw new Error('请求内容过大');
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new Error('请求格式无效');
  }
}

async function registerOrLogin(request, env, action) {
  if (!sameOrigin(request)) return json({ error: '请求来源无效' }, 403);
  const body = await bodyJson(request);
  if (!validUsername(body.name)) return json({ error: '用户名需为 2～20 位英文字母、数字或下划线' }, 400);
  if (!validPassword(body.password)) return json({ error: '密码需为 10～128 个字符' }, 400);
  const username = body.name;
  const usernameKey = username.toLowerCase();
  if (!await takeAuthAttempt(request, env, usernameKey)) {
    return json({ error: '尝试次数过多，请 15 分钟后重试' }, 429);
  }
  let user;

  if (action === 'register') {
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = btoa(String.fromCharCode(...saltBytes));
    const id = randomToken(18);
    const hash = await passwordHash(body.password, salt);
    try {
      await env.DB.prepare(
        'INSERT INTO users (id, username, username_key, password_salt, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(id, username, usernameKey, salt, hash, Math.floor(Date.now() / 1000)).run();
    } catch (error) {
      if (String(error).toLowerCase().includes('unique')) return json({ error: '用户名已被使用' }, 409);
      throw error;
    }
    user = { id, username };
  } else {
    user = await env.DB.prepare(
      'SELECT id, username, password_salt, password_hash FROM users WHERE username_key = ?'
    ).bind(usernameKey).first();
    const fakeSalt = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    const salt = user?.password_salt || fakeSalt;
    const candidate = await passwordHash(body.password, salt);
    if (!user || !equalHash(candidate, user.password_hash)) return json({ error: '用户名或密码错误' }, 401);
  }

  const session = await createSession(user.id, env);
  return json({ user: { name: user.username }, csrf: session.csrf }, 200, {
    'Set-Cookie': cookieHeader(session.token, SESSION_SECONDS)
  });
}

async function api(request, env) {
  const { pathname } = new URL(request.url);
  if (request.method === 'GET' && pathname === '/api/me') {
    const session = await readSession(request, env);
    return json({
      user: session ? { name: session.username } : null,
      csrf: session?.csrf_token || '',
      providers: { wechat: false, facebook: false }
    });
  }

  if (request.method === 'POST' && (pathname === '/api/register' || pathname === '/api/login')) {
    return registerOrLogin(request, env, pathname.endsWith('register') ? 'register' : 'login');
  }

  if (request.method === 'POST' && pathname === '/api/logout') {
    if (!sameOrigin(request)) return json({ error: '请求来源无效' }, 403);
    const session = await readSession(request, env);
    if (!session) return json({ error: '登录状态已失效' }, 401);
    if (request.headers.get('X-CSRF-Token') !== session.csrf_token) return json({ error: '页面已过期，请刷新后重试' }, 403);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(cookieValue(request, SESSION_COOKIE))).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookieHeader('', 0) });
  }

  if (pathname === '/api/qr' || pathname.startsWith('/api/qr/status')) {
    return json({ error: '第三方扫码登录尚未配置' }, 503);
  }

  if (pathname.startsWith('/api/')) return json({ error: '未找到 API' }, 404);
  return null;
}

export default {
  async scheduled(_event, env) {
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
    await env.DB.prepare('DELETE FROM auth_attempts WHERE window_start < ?').bind(now - 900).run();
  },
  async fetch(request, env) {
    try {
      const { pathname } = new URL(request.url);
      if (pathname === '/ws') {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: '需要 WebSocket 连接' }, 426);
        const session = await readSession(request, env);
        const csrf = new URL(request.url).searchParams.get('csrf');
        if (!session || !csrf || csrf !== session.csrf_token || request.headers.get('Origin') !== new URL(request.url).origin) {
          return json({ error: '登录已失效，请重新登录' }, 403);
        }
        const headers = new Headers(request.headers);
        headers.set('X-Borderline-User-Id', session.id);
        headers.set('X-Borderline-Username', session.username);
        const url = new URL(request.url);
        url.pathname = '/_connect';
        url.search = '';
        return env.MATCHMAKER.get(env.MATCHMAKER.idFromName('global')).fetch(
          new Request(url, { method: 'GET', headers })
        );
      }

      const response = await api(request, env);
      if (response) return response;
      return env.ASSETS.fetch(request);
    } catch (error) {
      if (error instanceof Error && ['请求内容过大', '请求格式无效'].includes(error.message)) return json({ error: error.message }, 400);
      console.error('Request failed', error);
      return json({ error: '服务暂时不可用，请稍后重试' }, 500);
    }
  }
};

export { Matchmaker };
