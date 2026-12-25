import test from 'node:test';
import assert from 'node:assert/strict';
import { Matchmaker } from './matchmaker.mjs';

class FakeSocket {
  readyState = 1;
  messages = [];
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
  send(message) { this.messages.push(JSON.parse(message)); }
}

function fakeState(sockets = []) {
  const values = new Map();
  return {
    sockets,
    storage: {
      async get(key) { return values.get(key); },
      async put(key, value) { values.set(key, structuredClone(value)); },
      async setAlarm(value) { this.alarmAt = value; }
    },
    getWebSockets() { return sockets; }
  };
}

function socket(userId, username) {
  const value = new FakeSocket();
  value.serializeAttachment({ userId, username, matchId: null, team: null, actionsAt: 0, actionCount: 0 });
  return value;
}

test('pairs same-map players and accepts only actions owned by the sender', async () => {
  const firstSocket = socket('user-1', 'Alpha');
  const secondSocket = socket('user-2', 'Bravo');
  const state = fakeState([firstSocket, secondSocket]);
  const matchmaker = new Matchmaker(state);
  const search = { type: 'search', mode: 'human', map: 'grass', country: 'cn' };

  await matchmaker.webSocketMessage(firstSocket, JSON.stringify(search));
  assert.equal(firstSocket.messages.at(-1).type, 'searching');
  await matchmaker.webSocketMessage(secondSocket, JSON.stringify({ ...search, country: 'us' }));

  assert.equal(matchmaker.games.length, 1);
  assert.equal(firstSocket.messages.at(-2).type, 'matched');
  assert.equal(secondSocket.messages.at(-2).type, 'matched');
  assert.equal(firstSocket.deserializeAttachment().team, 0);
  assert.equal(secondSocket.deserializeAttachment().team, 1);

  const game = matchmaker.games[0].game;
  const enemy = game.entities.find(entity => entity.team === 1 && entity.type === 'tank');
  const owned = game.entities.find(entity => entity.team === 0 && entity.type === 'tank');
  await matchmaker.webSocketMessage(firstSocket, JSON.stringify({
    type: 'action', action: { kind: 'command', ids: [enemy.id], x: 700, y: 900 }
  }));
  assert.equal(enemy.move, null);

  await matchmaker.webSocketMessage(firstSocket, JSON.stringify({
    type: 'action', action: { kind: 'command', ids: [owned.id], x: 700, y: 900 }
  }));
  assert.deepEqual(owned.move, { x: 700, y: 900 });
});

test('starts computer matches immediately and persists game state', async () => {
  const playerSocket = socket('user-1', 'Alpha');
  const state = fakeState([playerSocket]);
  const matchmaker = new Matchmaker(state);

  await matchmaker.webSocketMessage(playerSocket, JSON.stringify({
    type: 'search', mode: 'computer', map: 'island', country: 'jp'
  }));

  assert.equal(matchmaker.games.length, 1);
  assert.equal(playerSocket.messages[0].opponentType, 'computer');
  assert.equal(matchmaker.games[0].map, 'island');
  assert.equal(matchmaker.games[0].game.players[1].bot, true);
  assert.ok(state.storage.alarmAt > Date.now());
});

test('auto matchmaking falls back to the computer after 20 seconds', async () => {
  const playerSocket = socket('user-1', 'Alpha');
  const matchmaker = new Matchmaker(fakeState([playerSocket]));
  await matchmaker.webSocketMessage(playerSocket, JSON.stringify({
    type: 'search', mode: 'auto', map: 'snow', country: 'cn'
  }));
  matchmaker.waiting[0].queuedAt = Date.now() - 20001;

  await matchmaker.alarm();

  assert.equal(matchmaker.waiting.length, 0);
  assert.equal(matchmaker.games.length, 1);
  assert.ok(playerSocket.messages.some(message => message.type === 'searching' && message.fallback));
  assert.equal(matchmaker.games[0].players[1].bot, true);
});
