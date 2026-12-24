export const WORLD = { w: 2400, h: 1700 };

export const DEFINITIONS = {
  hq: { hp: 2600, w: 116, h: 96, power: 50, cost: 0 },
  power: { hp: 850, w: 76, h: 70, power: 140, cost: 700 },
  refinery: { hp: 1200, w: 108, h: 80, power: -35, cost: 1300 },
  barracks: { hp: 1000, w: 78, h: 68, power: -20, cost: 600 },
  factory: { hp: 1600, w: 112, h: 88, power: -60, cost: 1800 },
  turret: { hp: 720, w: 44, h: 44, power: -20, cost: 550, range: 245, damage: 28, rate: 1.1 },
  infantry: { hp: 110, r: 7, speed: 62, cost: 120, time: 3, range: 135, damage: 10, rate: 0.6, requires: 'barracks' },
  rocket: { hp: 90, r: 7, speed: 48, cost: 260, time: 5, range: 200, damage: 36, rate: 1.6, requires: 'barracks' },
  tank: { hp: 540, r: 15, speed: 69, cost: 750, time: 8, range: 205, damage: 52, rate: 1.3, requires: 'factory' },
  heavy: { hp: 1000, r: 20, speed: 44, cost: 1400, time: 13, range: 225, damage: 88, rate: 1.8, requires: 'factory' },
  harvester: { hp: 650, r: 18, speed: 58, cost: 650, time: 7, requires: 'refinery' },
  research: { hp: 1400, w: 106, h: 86, power: -55, cost: 1800, tech: 'factory' },
  repair: { hp: 1500, w: 106, h: 86, power: -30, cost: 1000, tech: 'factory' },
  nuclear: { hp: 1800, w: 106, h: 86, power: 650, cost: 2400, tech: 'research' },
  silo: { hp: 1800, w: 106, h: 86, power: -120, cost: 3500, tech: 'research' },
  airport: { hp: 1700, w: 170, h: 110, power: -65, cost: 1600, tech: 'factory' },
  shipyard: { hp: 1900, w: 138, h: 86, power: -55, cost: 1500 },
  missile: { hp: 420, r: 21, speed: 52, cost: 1100, time: 11, range: 350, damage: 105, rate: 2.7, requires: 'factory', tech: 'research', aa: true },
  airship: { hp: 1400, r: 34, speed: 39, cost: 2200, time: 20, range: 65, damage: 120, rate: 3.8, requires: 'airport', air: true, alt: 115 },
  helicopter: { hp: 440, r: 20, speed: 115, cost: 950, time: 10, range: 225, damage: 38, rate: 0.7, requires: 'airport', air: true, aa: true, alt: 75 },
  fighter: { hp: 380, r: 23, speed: 190, cost: 1400, time: 13, range: 280, damage: 90, rate: 1.9, requires: 'airport', air: true, aa: true, alt: 135 },
  submarine: { hp: 700, r: 25, speed: 64, cost: 1000, time: 11, range: 260, damage: 100, rate: 2.1, requires: 'shipyard', naval: true, sub: true },
  missileboat: { hp: 1000, r: 29, speed: 58, cost: 1500, time: 15, range: 400, damage: 115, rate: 2.6, requires: 'shipyard', naval: true, aa: true },
  carrier: { hp: 2800, r: 48, speed: 48, cost: 4000, time: 28, range: 460, damage: 170, rate: 3.2, requires: 'airport', tech: 'research', air: true, aa: true, alt: 165 },
  hospital: { hp: 1300, w: 106, h: 86, power: -30, cost: 900 },
  flak: { hp: 1000, w: 54, h: 54, power: -30, cost: 850, range: 375, damage: 65, rate: 0.7, aa: true, airOnly: true },
  aaInfantry: { hp: 140, r: 8, speed: 55, cost: 280, time: 5, range: 285, damage: 38, rate: 0.85, requires: 'barracks', aa: true, airOnly: true }
};

const COUNTRIES = ['cn', 'ru', 'us', 'jp', 'eu', 'in', 'br', 'za'];
const PRODUCERS = new Set(['barracks', 'factory', 'airport', 'shipyard', 'refinery']);
const INFANTRY = new Set(['infantry', 'rocket', 'aaInfantry']);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const random = game => {
  game.seed = (game.seed * 1664525 + 1013904223) >>> 0;
  return game.seed / 4294967296;
};

function land(map, point, margin = 0) {
  if (point.x < margin || point.y < margin || point.x > WORLD.w - margin || point.y > WORLD.h - margin) return false;
  if (map === 'ocean') {
    const ellipse = (x, y, rx, ry) => ((point.x - x) / (rx - margin)) ** 2 + ((point.y - y) / (ry - margin)) ** 2 <= 1;
    return ellipse(520, 1130, 440, 350) || ellipse(2040, 540, 350, 570);
  }
  if (map === 'island') {
    const ellipse = (x, y, rx, ry) => ((point.x - x) / (rx - margin)) ** 2 + ((point.y - y) / (ry - margin)) ** 2 <= 1;
    return ellipse(580, 1100, 600, 400) || ellipse(1930, 550, 550, 650) ||
      (point.x > 850 + margin && point.x < 1700 - margin && point.y > 880 + margin && point.y < 1080 - margin);
  }
  const shore = map === 'desert' ? 1450 + Math.sin(point.x / 340) * 65 :
    map === 'gobi' ? 1460 + Math.sin(point.x / 210) * 25 : 1490;
  return point.y < shore - margin;
}

function nearestLand(map, point, margin = 20) {
  for (let radius = 20; radius < 700; radius += 25) {
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16;
      const candidate = {
        x: clamp(point.x + Math.cos(angle) * radius, 25, WORLD.w - 25),
        y: clamp(point.y + Math.sin(angle) * radius, 25, WORLD.h - 25)
      };
      if (land(map, candidate, margin)) return candidate;
    }
  }
  return { x: 520, y: 1130 };
}

function addEntity(game, type, x, y, team) {
  const def = DEFINITIONS[type];
  const maxHealth = def.hp * (game.upgrades[team]?.armor ? 1.25 : 1);
  const entity = {
    id: game.nextId++, type, x, y, team, hp: maxHealth, max: maxHealth, angle: team ? 2.4 : -0.5,
    cd: random(game) * 0.5, target: null, move: null, attackMove: false, cargo: 0, mining: 0
  };
  game.entities.push(entity);
  return entity;
}

function seedOres(game) {
  for (const [cx, cy] of [[320, 780], [900, 1330], [1560, 600], [2050, 280]]) {
    for (let i = 0; i < 40; i++) {
      let point = { x: cx + (random(game) - 0.5) * 210, y: cy + (random(game) - 0.5) * 150 };
      if (!land(game.map, point, 30)) point = nearestLand(game.map, point, 30);
      game.ores.push({ ...point, amount: 1200, s: 4 + random(game) * 7 });
    }
  }
}

export function createGame(map, players) {
  const game = {
    map, world: WORLD, seed: 778, nextId: 1, time: 0, ended: false, winner: null,
    entities: [], bullets: [], particles: [], ores: [], credits: [map === 'ocean' ? 18000 : 12000, map === 'ocean' ? 18000 : 12000],
    queues: [[], []], nukes: [0, 0],
    nextNukeId: 1, nukeStrikes: [], blastVisuals: [], bombBlasts: [], airshipBombs: [], wrecks: [],
    upgrades: [{ armor: false, weapons: false }, { armor: false, weapons: false }],
    countries: players.map((player, index) => COUNTRIES.includes(player.country) ? player.country : COUNTRIES[index])
  };
  seedOres(game);
  for (let team = 0; team < 2; team++) {
    const x = team ? 2040 : 360;
    const y = team ? 390 : 1120;
    addEntity(game, 'hq', x, y, team);
    addEntity(game, 'power', x - (team ? -150 : 150), y, team);
    addEntity(game, 'barracks', x, y + (team ? 160 : 160), team);
    addEntity(game, 'refinery', x + (team ? -180 : 180), y, team);
    addEntity(game, 'factory', x + (team ? 170 : -170), y + (team ? 160 : 160), team);
    addEntity(game, 'harvester', x + (team ? -120 : 120), y - 120, team);
    addEntity(game, 'tank', x + (team ? -80 : 80), y + 230, team);
    addEntity(game, 'tank', x + (team ? -35 : 35), y + 270, team);
    for (let i = 0; i < 4; i++) addEntity(game, 'infantry', x + (i - 1.5) * 20, y + 310, team);
    if (map === 'ocean') {
      addEntity(game, 'airport', x, y + (team ? -190 : -190), team);
      addEntity(game, 'helicopter', x + (team ? -70 : 70), y - 150, team);
      addEntity(game, 'fighter', x + (team ? 70 : -70), y - 150, team);
      addEntity(game, 'shipyard', team ? 1700 : 850, team ? 780 : 1210, team);
      addEntity(game, 'missileboat', team ? 1640 : 930, team ? 810 : 1230, team);
      addEntity(game, 'submarine', team ? 1600 : 980, team ? 860 : 1290, team);
    }
  }
  for (let team = 0; team < 2; team++) {
    const hq = game.entities.find(entity => entity.team === team && entity.type === 'hq');
    if (!land(map, hq, 70)) {
      hq.x = team ? 1940 : 460;
      hq.y = team ? 540 : 1130;
      for (const entity of game.entities.filter(item => item.team === team)) {
        entity.x += hq.x - (team ? 2040 : 360);
        entity.y += hq.y - (team ? 390 : 1120);
      }
    }
  }
  return game;
}

function buildings(game, team) {
  return game.entities.filter(entity => entity.team === team && DEFINITIONS[entity.type].w && entity.hp > 0);
}

function hasBuilding(game, team, type) {
  return game.entities.some(entity => entity.team === team && entity.type === type && entity.hp > 0);
}

function getPower(game, team) {
  let supply = 0, use = 0;
  for (const entity of buildings(game, team)) {
    const amount = DEFINITIONS[entity.type].power || 0;
    if (amount > 0) supply += amount;
    else use -= amount;
  }
  return { supply, use, ok: supply >= use };
}

function canBuild(game, team, type, point) {
  const def = DEFINITIONS[type];
  if (!def?.w || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
  if (type === 'shipyard') {
    if (!land(game.map, point, 12)) return false;
    let adjacentWater = false;
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      if (!land(game.map, { x: point.x + Math.cos(angle) * 125, y: point.y + Math.sin(angle) * 125 })) {
        adjacentWater = true;
        break;
      }
    }
    if (!adjacentWater) return false;
  } else if (!land(game.map, point, Math.max(def.w, def.h) / 2)) return false;
  if (!buildings(game, team).some(building => distance(building, point) < 360)) return false;
  return !game.entities.some(entity => {
    if (entity.hp <= 0) return false;
    const other = DEFINITIONS[entity.type];
    return other.w
      ? Math.abs(entity.x - point.x) < (other.w + def.w) / 2 + 16 && Math.abs(entity.y - point.y) < (other.h + def.h) / 2 + 16
      : Math.abs(entity.x - point.x) < def.w / 2 + other.r + 4 && Math.abs(entity.y - point.y) < def.h / 2 + other.r + 4;
  });
}

function pointAction(action) {
  return Number.isFinite(action.x) && Number.isFinite(action.y) &&
    action.x >= 0 && action.x <= WORLD.w && action.y >= 0 && action.y <= WORLD.h;
}

function ownEntities(game, team, ids) {
  if (!Array.isArray(ids) || ids.length > 50) return [];
  const wanted = new Set(ids.filter(Number.isInteger));
  return game.entities.filter(entity => entity.team === team && wanted.has(entity.id) && entity.hp > 0);
}

export function applyAction(game, team, action) {
  if (game.ended || !action || typeof action.kind !== 'string') return '对局已结束或指令无效';
  const own = game.entities.filter(entity => entity.team === team && entity.hp > 0);
  const definition = DEFINITIONS[action.type];

  if (action.kind === 'command') {
    if (!pointAction(action)) return '目标位置无效';
    const units = ownEntities(game, team, action.ids).filter(entity => !DEFINITIONS[entity.type].w);
    const target = ownEntities(game, 1 - team, [action.target])[0];
    for (const entity of units) {
      const canAttackTarget = target && DEFINITIONS[entity.type].damage && canTarget(entity, target);
      entity.target = canAttackTarget ? target.id : null;
      entity.move = canAttackTarget ? null : { x: action.x, y: action.y };
      entity.attackMove = !!action.attack;
      if (entity.type === 'harvester') entity.manual = true;
    }
    return null;
  }

  if (action.kind === 'stop') {
    for (const entity of ownEntities(game, team, action.ids)) {
      entity.target = null; entity.move = null; entity.attackMove = false;
      if (entity.type === 'harvester') entity.manual = false;
    }
    return null;
  }

  if (action.kind === 'rally') {
    const building = ownEntities(game, team, [action.id])[0];
    if (!building || !PRODUCERS.has(building.type) || !pointAction(action)) return '无法设置集合点';
    if (building.type !== 'airport' && land(game.map, action, 10) === (building.type === 'shipyard')) return '集合点地形不匹配';
    building.rally = { x: action.x, y: action.y };
    return null;
  }

  if (action.kind === 'build') {
    if (!definition?.w || !pointAction(action)) return '建筑类型或位置无效';
    if (!hasBuilding(game, team, 'hq') || game.credits[team] < definition.cost) return '基地不存在或资金不足';
    if (definition.tech && !hasBuilding(game, team, definition.tech)) return '未满足科研前置条件';
    if (!canBuild(game, team, action.type, action)) return '该位置无法部署';
    game.credits[team] -= definition.cost;
    const building = addEntity(game, action.type, action.x, action.y, team);
    if (action.type === 'refinery') addEntity(game, 'harvester', action.x, action.y + 75, team);
    return null;
  }

  if (action.kind === 'buy') {
    if (!definition || definition.w || !definition.requires || !hasBuilding(game, team, definition.requires)) return '缺少对应生产设施';
    if (definition.tech && !hasBuilding(game, team, definition.tech)) return '未满足科研前置条件';
    const queue = game.queues[team];
    if (queue.length >= 8 || game.credits[team] < definition.cost) return queue.length >= 8 ? '生产队列已满' : '资金不足';
    const producer = ownEntities(game, team, [action.producer])[0];
    const producerId = producer?.type === definition.requires ? producer.id :
      buildings(game, team).find(building => building.type === definition.requires)?.id;
    game.credits[team] -= definition.cost;
    queue.push({ type: action.type, progress: 0, producerId });
    return null;
  }

  if (action.kind === 'upgrade') {
    if (!['armor', 'weapons'].includes(action.type) || !hasBuilding(game, team, 'research')) return '需要科研楼';
    if (game.upgrades[team][action.type] || game.credits[team] < 1800) return '科研项目已完成或资金不足';
    game.credits[team] -= 1800;
    game.upgrades[team][action.type] = true;
    if (action.type === 'armor') {
      for (const entity of own) { entity.max *= 1.25; entity.hp = Math.min(entity.max, entity.hp * 1.25); }
    }
    return null;
  }

  if (action.kind === 'nuke') {
    if (!pointAction(action) || !hasBuilding(game, team, 'silo') || game.nukes[team] < 120) return '核武器尚未就绪';
    game.nukes[team] = 0;
    const silo = own.find(entity => entity.type === 'silo');
    game.nukeStrikes.push({
      id: game.nextNukeId++, x: action.x, y: action.y, sx: silo.x, sy: silo.y,
      team, remaining: 8, duration: 8, elapsed: 0, trail: []
    });
    return null;
  }

  if (action.kind === 'sell') {
    const building = ownEntities(game, team, [action.id])[0];
    if (!building || !DEFINITIONS[building.type].w) return '请选择己方建筑';
    const cost = building.type === 'hq' ? 3000 : DEFINITIONS[building.type].cost;
    game.credits[team] += Math.floor(cost * 0.5 * building.hp / building.max);
    game.entities = game.entities.filter(entity => entity.id !== building.id);
    for (const entity of game.entities) if (entity.target === building.id) entity.target = null;
    game.queues[team] = game.queues[team].filter(item => {
      const cancel = item.producerId === building.id ||
        (DEFINITIONS[item.type].requires === building.type && !hasBuilding(game, team, building.type));
      if (cancel) game.credits[team] += DEFINITIONS[item.type].cost;
      return !cancel;
    });
    return null;
  }

  if (action.kind === 'load' || action.kind === 'unload') {
    const helicopters = ownEntities(game, team, action.ids).filter(entity => entity.type === 'helicopter');
    if (!helicopters.length) return '请先选择直升机';
    for (const heli of helicopters) {
      if (action.kind === 'load') {
        let pending = game.entities.filter(unit => unit.boarding === heli.id).length;
        for (const unit of own) {
          if (INFANTRY.has(unit.type) && !unit.medical && !unit.carrierId && !unit.boarding &&
              distance(unit, heli) < 210 && (heli.passengers?.length || 0) + pending < 6) {
            unit.boarding = heli.id;
            unit.move = null;
            unit.target = null;
            pending++;
          }
        }
      } else {
        const passengers = heli.passengers || [];
        let unloaded = 0;
        for (const passenger of [...passengers]) {
          let point = null;
          for (let i = 0; i < 32; i++) {
            const angle = i * 2.4, radius = 45 + Math.floor(i / 8) * 20;
            const candidate = { x: heli.x + Math.cos(angle) * radius, y: heli.y + Math.sin(angle) * radius };
            if (land(game.map, candidate, 15) && !game.entities.some(entity =>
              entity.id !== heli.id && distance(entity, candidate) < 25)) {
              point = candidate;
              break;
            }
          }
          if (!point) continue;
          passenger.x = point.x;
          passenger.y = point.y;
          passenger.team = team;
          passenger.carrierId = null;
          passenger.boarding = null;
          passenger.move = null;
          passenger.target = null;
          game.entities.push(passenger);
          heli.passengers = heli.passengers.filter(item => item.id !== passenger.id);
          unloaded++;
        }
        if (!unloaded && passengers.length) return '无法在此处卸载：请将直升机飞至陆地空旷区域';
      }
    }
    return null;
  }

  if (action.kind === 'hospital') {
    const hospital = ownEntities(game, team, [action.id])[0];
    if (!hospital || hospital.type !== 'hospital') return '请指定己方医院';
    let patients = game.entities.filter(entity => entity.medical?.hospital === hospital.id).length;
    for (const unit of ownEntities(game, team, action.ids)) {
      if (patients >= 6) break;
      if (INFANTRY.has(unit.type) && unit.hp < unit.max && !unit.medical && !unit.carrierId) {
        unit.move = null;
        unit.target = null;
        unit.medical = { hospital: hospital.id, phase: 'enter', progress: 0 };
        patients++;
      }
    }
    return null;
  }
  return '不支持的指令';
}

function move(entity, point, dt, game) {
  const def = DEFINITIONS[entity.type];
  let target = { x: clamp(point.x, 20, WORLD.w - 20), y: clamp(point.y, 20, WORLD.h - 20) };
  if (!def.air) {
    const isLand = !def.naval;
    if (land(game.map, target, def.r || 25) !== isLand) {
      let found = null;
      for (let radius = 30; radius < 700 && !found; radius += 30) {
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const candidate = { x: target.x + Math.cos(angle) * radius, y: target.y + Math.sin(angle) * radius };
          if (land(game.map, candidate, def.r || 25) === isLand) { found = candidate; break; }
        }
      }
      if (found) target = found;
    }
  }
  const dx = target.x - entity.x, dy = target.y - entity.y, length = Math.hypot(dx, dy);
  if (length < 5) { entity.move = null; return; }
  const step = Math.min(length, def.speed * dt);
  const next = { x: entity.x + dx / length * step, y: entity.y + dy / length * step };
  if (def.air || land(game.map, next, def.r || 25) === !def.naval) {
    entity.x = next.x; entity.y = next.y;
  }
  entity.angle = Math.atan2(dy, dx);
}

function fire(game, entity, target, def) {
  entity.cd = def.rate;
  entity.angle = Math.atan2(target.y - entity.y, target.x - entity.x);
  if (entity.type === 'airship') {
    entity.bombingUntil = game.time + 1;
    for (let i = 0; i < 3; i++) {
      const spread = (i - 1) * 21;
      const px = Math.cos(entity.angle + Math.PI / 2) * spread;
      const py = Math.sin(entity.angle + Math.PI / 2) * spread;
      game.airshipBombs.push({
        sx: entity.x + px, sy: entity.y + py, x: entity.x + px, y: entity.y + py,
        z: def.alt, tx: target.x + px, ty: target.y + py, age: -i * 0.22,
        duration: 1.45, team: entity.team,
        damage: def.damage / 3 * (entity.team || !game.upgrades[entity.team].weapons ? 1 : 1.25)
      });
    }
    return;
  }
  const isFlak = def.airOnly;
  const isMissile = ['missile', 'missileboat', 'fighter', 'carrier', 'rocket'].includes(entity.type);
  game.bullets.push({
    x: entity.x, y: entity.y, tx: target.x, ty: target.y, target: target.id,
    team: entity.team, type: entity.type, speed: isFlak ? 430 : isMissile ? 280 : 560,
    damage: def.damage * (game.upgrades[entity.team].weapons ? 1.25 : 1),
    life: isMissile || isFlak ? 5 : 3,
    missile: isMissile, flak: isFlak, launchAlt: isFlak ? 40 : def.alt || 30,
    alt: isFlak ? 40 : def.alt || 30, targetAlt: DEFINITIONS[target.type].alt || 20,
    initialDistance: distance(entity, target)
  });
}

function canTarget(attacker, target) {
  const source = DEFINITIONS[attacker.type], destination = DEFINITIONS[target.type];
  if (destination.air && !source.aa) return false;
  if (source.airOnly && !destination.air) return false;
  if (source.sub && !destination.naval && target.type !== 'shipyard') return false;
  if (destination.sub && !source.naval && !source.air && attacker.type !== 'missile') return false;
  return true;
}

function nukePosition(strike) {
  const progress = clamp(strike.elapsed / strike.duration, 0, 1);
  if (progress < 0.2) return { x: strike.sx, y: strike.sy, z: 35 + progress / 0.2 * 330 };
  const approach = (progress - 0.2) / 0.8;
  return {
    x: strike.sx + (strike.x - strike.sx) * approach,
    y: strike.sy + (strike.y - strike.sy) * approach,
    z: Math.max(5, 330 * (1 - approach) + Math.sin(approach * Math.PI) * 270)
  };
}

function nearest(entity, targets) {
  let best = null, bestDistance = Infinity;
  for (const candidate of targets) {
    const d = distance(entity, candidate);
    if (d < bestDistance) { best = candidate; bestDistance = d; }
  }
  return best;
}

function tickAI(game, dt) {
  game.aiTimer = (game.aiTimer || 0) + dt;
  if (game.aiTimer < 5 || !game.players?.[1]?.bot) return;
  game.aiTimer = 0;
  const team = 1;
  const desired = game.time < 100 ? 'tank' : game.time % 2 < 1 ? 'rocket' : 'tank';
  if (game.queues[team].length < 3) {
    const def = DEFINITIONS[desired];
    const producer = buildings(game, team).find(entity => entity.type === def.requires);
    if (producer && game.credits[team] >= def.cost) {
      game.credits[team] -= def.cost;
      game.queues[team].push({ type: desired, progress: 0, producerId: producer.id });
    }
  }
  const hq = game.entities.find(entity => entity.team === 0 && entity.type === 'hq');
  for (const entity of game.entities.filter(item => item.team === team && !DEFINITIONS[item.type].w && item.type !== 'harvester')) {
    if (hq) { entity.target = hq.id; entity.move = null; entity.attackMove = true; }
  }
}

export function tickGame(game, dt) {
  if (game.ended) return;
  dt = clamp(dt, 0, 0.5);
  game.time += dt;
  tickAI(game, dt);

  for (let team = 0; team < 2; team++) {
    const queue = game.queues[team];
    if (queue.length) {
      const item = queue[0], def = DEFINITIONS[item.type];
      if (hasBuilding(game, team, def.requires)) {
        item.progress += dt * (getPower(game, team).ok ? 1 : 0.4);
        if (item.progress >= def.time) {
          const producer = game.entities.find(entity => entity.id === item.producerId && entity.hp > 0) ||
            buildings(game, team).find(entity => entity.type === def.requires);
          if (producer) {
            const unit = addEntity(game, item.type, producer.x + 30, producer.y + 50, team);
            if (producer.rally) unit.move = { ...producer.rally };
            else unit.move = { x: producer.x + (team ? -100 : 100), y: producer.y + 130 };
          }
          queue.shift();
        }
      }
    }
    if (hasBuilding(game, team, 'silo') && getPower(game, team).ok) game.nukes[team] = Math.min(120, game.nukes[team] + dt);
  }

  for (const entity of game.entities) {
    if (entity.hp <= 0 || entity.carrierId || entity.medical) continue;
    const def = DEFINITIONS[entity.type];
    entity.cd -= dt;
    if (entity.boarding) {
      const carrier = game.entities.find(item => item.id === entity.boarding && item.type === 'helicopter' && item.hp > 0);
      if (!carrier || (carrier.passengers?.length || 0) >= 6) {
        entity.boarding = null;
      } else {
        move(entity, carrier, dt, game);
        if (distance(entity, carrier) < 55) {
          carrier.passengers ??= [];
          carrier.passengers.push({ ...entity, boarding: null, carrierId: null, move: null, target: null });
          entity.carrierId = carrier.id;
        }
        continue;
      }
    }
    if (entity.type === 'harvester' && !entity.manual) {
      const refinery = nearest(entity, buildings(game, entity.team).filter(item => item.type === 'refinery'));
      if (refinery) {
        if (entity.cargo >= 500) {
          const unload = { x: refinery.x, y: refinery.y + 60 };
          if (distance(entity, unload) < 35) { game.credits[entity.team] += entity.cargo; entity.cargo = 0; }
          else move(entity, unload, dt, game);
        } else {
          let ore = game.ores.find(item => item.id === entity.ore);
          if (!ore || ore.amount <= 0) ore = nearest(entity, game.ores.filter(item => item.amount > 0));
          if (ore) {
            entity.ore = ore.id;
            if (distance(entity, ore) < 26) {
              const amount = Math.min(dt * 65, ore.amount, 500 - entity.cargo);
              entity.cargo += amount; ore.amount -= amount;
            } else move(entity, ore, dt, game);
          }
        }
      }
      continue;
    }

    let target = game.entities.find(item => item.id === entity.target && item.hp > 0 &&
      item.team !== entity.team && canTarget(entity, item));
    if (target && def.range) {
      const targetDef = DEFINITIONS[target.type];
      const range = def.range + (targetDef.w ? Math.min(targetDef.w, targetDef.h) / 3 : 0);
      if (distance(entity, target) <= range) {
        if (entity.cd <= 0) fire(game, entity, target, def);
      } else if (!def.w) move(entity, target, dt, game);
    } else {
      if (entity.target) entity.target = null;
      const mayAcquire = !entity.move || entity.attackMove || def.w;
      if (mayAcquire && def.range) {
        target = nearest(entity, game.entities.filter(other =>
          other.team !== entity.team && other.hp > 0 && (!other.carrierId) &&
          canTarget(entity, other) &&
          distance(entity, other) < def.range + 35
        ));
        if (target && entity.cd <= 0) fire(game, entity, target, def);
      }
      if (!target && entity.move && !def.w) move(entity, entity.move, dt, game);
    }
  }

  for (const bullet of game.bullets) {
    bullet.life -= dt;
    const target = game.entities.find(entity => entity.id === bullet.target && entity.hp > 0);
    if (target) { bullet.tx = target.x; bullet.ty = target.y; }
    const dx = bullet.tx - bullet.x, dy = bullet.ty - bullet.y, length = Math.hypot(dx, dy);
    if (length < bullet.speed * dt + 8) {
      if (target) target.hp -= bullet.damage;
      bullet.life = 0;
    } else if (length > 0) {
      bullet.x += dx / length * bullet.speed * dt;
      bullet.y += dy / length * bullet.speed * dt;
    }
  }
  game.bullets = game.bullets.filter(bullet => bullet.life > 0);

  for (const bullet of game.bullets) {
    const progress = clamp(1 - distance({ x: bullet.x, y: bullet.y }, { x: bullet.tx, y: bullet.ty }) /
      Math.max(1, bullet.initialDistance), 0, 1);
    if (bullet.missile) bullet.alt = bullet.launchAlt + (bullet.targetAlt - bullet.launchAlt) * progress + Math.sin(progress * Math.PI) * 90;
    if (bullet.flak) bullet.alt = bullet.launchAlt + (bullet.targetAlt - bullet.launchAlt) * progress;
  }

  for (const bomb of game.airshipBombs) {
    bomb.age += dt;
    if (bomb.age < 0) continue;
    const progress = clamp(bomb.age / bomb.duration, 0, 1);
    bomb.x = bomb.sx + (bomb.tx - bomb.sx) * progress;
    bomb.y = bomb.sy + (bomb.ty - bomb.sy) * progress;
    bomb.z = Math.max(0, DEFINITIONS.airship.alt * (1 - progress * progress));
    if (progress === 1) {
      for (const entity of game.entities) {
        const targetDef = DEFINITIONS[entity.type];
        if (entity.hp <= 0 || targetDef.air || entity.carrierId) continue;
        const radius = 62 + (targetDef.w ? Math.min(targetDef.w, targetDef.h) * 0.25 : 0);
        const range = distance(entity, bomb);
        if (range <= radius) entity.hp -= bomb.damage * (1 - 0.55 * range / radius);
      }
      game.bombBlasts.push({ x: bomb.tx, y: bomb.ty, age: 0 });
      bomb.done = true;
    }
  }
  game.airshipBombs = game.airshipBombs.filter(bomb => !bomb.done);
  for (const blast of game.bombBlasts) blast.age += dt;
  game.bombBlasts = game.bombBlasts.filter(blast => blast.age < 2);

  if (game.nukeStrikes) {
    for (const strike of game.nukeStrikes) {
      strike.remaining -= dt;
      strike.elapsed = strike.duration - strike.remaining;
      strike.trail.push(nukePosition(strike));
      if (strike.trail.length > 100) strike.trail.shift();
      if (strike.remaining <= 0) {
        const nearby = game.entities.filter(entity => DEFINITIONS[entity.type].w && distance(entity, strike) <= 225)
          .sort((a, b) => distance(a, strike) - distance(b, strike)).slice(0, 4);
        const destroyed = new Set(nearby.map(entity => entity.id));
        for (const entity of game.entities) {
          const d = distance(entity, strike);
          const def = DEFINITIONS[entity.type];
          if (destroyed.has(entity.id)) entity.hp = 0;
          else if (def.w && d < 270) entity.hp = Math.max(1, entity.hp - entity.max * 0.35 * (1 - d / 300));
          else if (!def.w && d < 225) entity.hp -= 1400 * (1 - d / 260);
        }
        game.blastVisuals.push({ id: strike.id, x: strike.x, y: strike.y, age: 0, duration: 12 });
      }
    }
    game.nukeStrikes = game.nukeStrikes.filter(strike => strike.remaining > 0);
  }
  for (const blast of game.blastVisuals) blast.age += dt;
  game.blastVisuals = game.blastVisuals.filter(blast => blast.age < blast.duration);

  for (const entity of game.entities) {
    if (entity.hp <= 0 || !entity.medical) continue;
    const hospital = game.entities.find(item => item.id === entity.medical.hospital && item.type === 'hospital' && item.hp > 0);
    if (!hospital) { entity.medical = null; continue; }
    const medical = entity.medical;
    const door = { x: hospital.x, y: hospital.y + 59 };
    if (medical.phase === 'inside') {
      if (getPower(game, hospital.team).ok) {
        entity.hp = Math.min(entity.max, entity.hp + dt * 38);
        medical.progress = (medical.progress || 0) + dt;
      }
      if (entity.hp >= entity.max && medical.progress > 1.3) {
        medical.phase = 'exit';
        medical.destination = { x: hospital.x + 60, y: hospital.y + 80 };
      }
    } else {
      const destination = medical.phase === 'exit' ? medical.destination : door;
      move(entity, destination, dt, game);
      if (distance(entity, destination) < (medical.phase === 'exit' ? 10 : 8)) {
        if (medical.phase === 'exit') entity.medical = null;
        else { medical.phase = 'inside'; medical.progress = 0; }
      }
    }
  }
  for (const repair of game.entities.filter(entity => entity.type === 'repair' && entity.hp > 0)) {
    if (!getPower(game, repair.team).ok) continue;
    for (const entity of game.entities) {
      if (entity.team === repair.team && !DEFINITIONS[entity.type].w && entity.hp < entity.max &&
          distance(entity, repair) < 190 && entity.medical?.phase !== 'inside') entity.hp = Math.min(entity.max, entity.hp + dt * 32);
    }
  }
  for (const hospital of game.entities.filter(entity => entity.type === 'hospital' && entity.hp > 0)) {
    if (game.entities.filter(entity => entity.medical?.hospital === hospital.id).length >= 6) continue;
    for (const entity of game.entities) {
      if (entity.team === hospital.team && INFANTRY.has(entity.type) && entity.hp > 0 && entity.hp < entity.max &&
          distance(entity, hospital) < 155 && !entity.move && !entity.target && !entity.medical) {
        entity.medical = { hospital: hospital.id, phase: 'enter', progress: 0 };
        break;
      }
    }
  }
  for (const entity of game.entities) {
    if (entity.hp <= 0 && DEFINITIONS[entity.type].w && !game.wrecks.some(wreck => wreck.id === entity.id)) {
      const def = DEFINITIONS[entity.type];
      game.wrecks.push({ id: entity.id, type: entity.type, x: entity.x, y: entity.y, w: def.w, h: def.h });
    }
  }
  game.entities = game.entities.filter(entity => entity.hp > 0 && !entity.carrierId);

  const hqs = [0, 1].map(team => hasBuilding(game, team, 'hq'));
  if (!hqs[0] || !hqs[1]) {
    game.ended = true;
    game.winner = hqs[0] ? 0 : hqs[1] ? 1 : null;
  }
}

export function gameSnapshot(game) {
  const entities = game.entities.map(entity => ({ ...entity }));
  const powers = [0, 1].map(team => getPower(game, team));
  return {
    entities, bullets: game.bullets.map(bullet => ({ ...bullet })),
    ores: game.ores.map(ore => ({ ...ore })),
    particles: [], wrecks: game.wrecks.map(wreck => ({ ...wreck })),
    nukeVisuals: game.nukeStrikes.map(strike => ({ ...strike, trail: strike.trail.map(point => ({ ...point })) })),
    blastVisuals: game.blastVisuals.map(blast => ({ ...blast })),
    airshipBombs: game.airshipBombs.map(bomb => ({ ...bomb })),
    bombBlasts: game.bombBlasts.map(blast => ({ ...blast })), credits: [...game.credits],
    queues: game.queues.map(queue => queue.map(item => ({ ...item }))),
    nukes: [...game.nukes], upgrades: game.upgrades.map(upgrade => ({ ...upgrade })),
    power: powers, time: game.time, world: WORLD, countries: [...game.countries],
    ended: game.ended, winner: game.winner
  };
}
