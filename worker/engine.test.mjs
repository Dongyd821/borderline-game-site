import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createGame, gameSnapshot, tickGame } from './engine.mjs';

function player(country) {
  return { username: country, country };
}

test('creates a complete match state for every supported battlefield', () => {
  for (const map of ['grass', 'desert', 'gobi', 'snow', 'island', 'ocean']) {
    const game = createGame(map, [player('cn'), player('us')]);
    const snapshot = gameSnapshot(game);
    assert.equal(snapshot.world.w, 2400);
    assert.ok(snapshot.entities.some(entity => entity.team === 0 && entity.type === 'hq'));
    assert.ok(snapshot.entities.some(entity => entity.team === 1 && entity.type === 'hq'));
    assert.deepEqual(snapshot.countries, ['cn', 'us']);
    assert.ok(snapshot.ores.length > 0);
  }
});

test('validates ownership and charges server-side for a building placement', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  const before = game.credits[0];
  const enemyHQ = game.entities.find(entity => entity.team === 1 && entity.type === 'hq');

  assert.equal(applyAction(game, 0, { kind: 'command', ids: [enemyHQ.id], x: 700, y: 900 }), null);
  assert.equal(enemyHQ.move, null);
  assert.equal(applyAction(game, 0, { kind: 'build', type: 'power', x: 400, y: 1000 }), null);
  assert.equal(game.credits[0], before - 700);
  assert.equal(applyAction(game, 0, { kind: 'build', type: 'power', x: 400, y: 1000 }), '该位置无法部署');
  assert.equal(game.credits[0], before - 700);
});

test('production advances only on the server and creates the queued unit', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  const producer = game.entities.find(entity => entity.team === 0 && entity.type === 'factory');
  const before = game.entities.length;

  assert.equal(applyAction(game, 0, { kind: 'buy', type: 'tank', producer: producer.id }), null);
  assert.equal(game.entities.length, before);
  for (let i = 0; i < 100; i++) tickGame(game, 0.1);
  assert.ok(game.entities.some(entity => entity.team === 0 && entity.type === 'tank' && entity.id > before));
  assert.equal(game.queues[0].length, 0);
});

test('selling a production building refunds its value and cancels its queue', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  const factory = game.entities.find(entity => entity.team === 0 && entity.type === 'factory');
  const beforePurchase = game.credits[0];
  assert.equal(applyAction(game, 0, { kind: 'buy', type: 'tank', producer: factory.id }), null);
  assert.equal(game.credits[0], beforePurchase - 750);
  assert.equal(applyAction(game, 0, { kind: 'sell', id: factory.id }), null);
  assert.equal(game.credits[0], beforePurchase - 750 + 900 + 750);
  assert.equal(game.queues[0].length, 0);
});

test('server resolves combat and declares victory when the opposing headquarters falls', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  const attacker = game.entities.find(entity => entity.team === 0 && entity.type === 'tank');
  const target = game.entities.find(entity => entity.team === 1 && entity.type === 'tank');
  attacker.x = 1000; attacker.y = 800; attacker.cd = 0;
  target.x = 1160; target.y = 800;
  assert.equal(applyAction(game, 0, { kind: 'command', ids: [attacker.id], target: target.id, x: target.x, y: target.y }), null);
  const health = target.hp;
  for (let i = 0; i < 30; i++) tickGame(game, 0.1);
  assert.ok(target.hp < health);

  const enemyHQ = game.entities.find(entity => entity.team === 1 && entity.type === 'hq');
  enemyHQ.hp = 1;
  attacker.x = enemyHQ.x - 100; attacker.y = enemyHQ.y; attacker.cd = 0; attacker.target = enemyHQ.id;
  for (let i = 0; i < 30 && !game.ended; i++) tickGame(game, 0.1);
  assert.equal(game.ended, true);
  assert.equal(game.winner, 0);
});

test('helicopter transport boards and unloads only through server actions', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  let helicopter = game.entities.find(entity => entity.team === 0 && entity.type === 'helicopter');
  if (!helicopter) {
    helicopter = { id: game.nextId++, type: 'helicopter', x: 550, y: 1200, team: 0, hp: 440, max: 440, angle: 0, cd: 0 };
    game.entities.push(helicopter);
  }
  const infantry = game.entities.find(entity => entity.team === 0 && entity.type === 'infantry');
  infantry.x = helicopter.x + 5;
  infantry.y = helicopter.y + 5;

  assert.equal(applyAction(game, 0, { kind: 'load', ids: [helicopter.id] }), null);
  tickGame(game, 0.1);
  assert.equal(game.entities.some(entity => entity.id === infantry.id), false);
  assert.equal(helicopter.passengers.length, 1);

  helicopter.y = 1200;
  assert.equal(applyAction(game, 0, { kind: 'unload', ids: [helicopter.id] }), null);
  assert.equal(game.entities.some(entity => entity.id === infantry.id && !entity.carrierId), true);
  assert.equal(helicopter.passengers.length, 0);
});

test('nuclear strikes resolve server-side and report a winner', () => {
  const game = createGame('grass', [player('cn'), player('us')]);
  const silo = {
    id: game.nextId++, type: 'silo', x: 360, y: 1120, team: 0,
    hp: 1800, max: 1800, angle: 0, cd: 0
  };
  game.entities.push(silo);
  game.nukes[0] = 120;
  const enemyHQ = game.entities.find(entity => entity.team === 1 && entity.type === 'hq');

  assert.equal(applyAction(game, 0, { kind: 'nuke', x: enemyHQ.x, y: enemyHQ.y }), null);
  assert.equal(gameSnapshot(game).nukeVisuals[0].duration, 8);
  for (let i = 0; i < 100 && !game.ended; i++) tickGame(game, 0.1);
  assert.equal(game.ended, true);
  assert.equal(game.winner, 0);
  assert.ok(game.wrecks.some(wreck => wreck.id === enemyHQ.id));
});
