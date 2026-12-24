import { applyAction, createGame, gameSnapshot, tickGame } from './engine.mjs';

const MAPS = new Set(['grass', 'desert', 'gobi', 'snow', 'island', 'ocean']);
const COUNTRIES = new Set(['cn', 'ru', 'us', 'jp', 'eu', 'in', 'br', 'za']);
const MATCH_MODES = new Set(['auto', 'human', 'computer']);
const OPEN = 1;
const TICK_MS = 200;
const SNAPSHOT_MS = 200;

export class Matchmaker {
  constructor(state) {
    this.state = state;
    this.loaded = false;
    this.loading = null;
    this.waiting = [];
    this.games = [];
    this.lastAlarm = Date.now();
    this.lastSnapshot = 0;
  }

  async ensureLoaded() {
    if (this.loaded) return;
    if (!this.loading) {
      this.loading = this.state.storage.get('matchmaker-state').then(saved => {
        this.waiting = saved?.waiting || [];
        this.games = saved?.games || [];
        this.lastAlarm = Date.now();
        this.loaded = true;
      });
    }
    await this.loading;
  }

  async persist() {
    await this.state.storage.put('matchmaker-state', {
      waiting: this.waiting,
      games: this.games
    });
  }

  userSockets(userId) {
    return this.state.getWebSockets().filter(socket => {
      try { return socket.deserializeAttachment()?.userId === userId && socket.readyState === OPEN; }
      catch { return false; }
    });
  }

  send(socket, value) {
    if (socket.readyState !== OPEN) return false;
    try { socket.send(JSON.stringify(value)); return true; }
    catch { return false; }
  }

  sendUser(userId, value) {
    for (const socket of this.userSockets(userId)) this.send(socket, value);
  }

  async fetch(request) {
    await this.ensureLoaded();
    if (request.method !== 'GET' || new URL(request.url).pathname !== '/_connect' ||
        request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }
    const userId = request.headers.get('X-Borderline-User-Id');
    const username = request.headers.get('X-Borderline-Username');
    if (!userId || !username) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    for (const oldSocket of this.userSockets(userId)) {
      this.removeUser(userId, '连接已在其他窗口重新建立');
      try { oldSocket.close(4001, 'Replaced by a newer connection'); } catch {}
    }

    const pair = new WebSocketPair();
    pair[1].serializeAttachment({ userId, username, matchId: null, team: null, actionsAt: 0, actionCount: 0 });
    this.state.acceptWebSocket(pair[1]);
    await this.state.storage.setAlarm(Date.now() + TICK_MS);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(socket, message) {
    await this.ensureLoaded();
    let data;
    try {
      const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
      if (text.length > 8192) throw new Error('指令过大');
      data = JSON.parse(text);
    } catch {
      this.send(socket, { type: 'error', message: '指令格式无效' });
      return;
    }
    const attachment = socket.deserializeAttachment();
    if (!attachment || !data || typeof data.type !== 'string') return;

    if (data.type === 'search') {
      await this.search(socket, attachment, data);
      return;
    }
    if (data.type === 'cancel') {
      this.waiting = this.waiting.filter(player => player.userId !== attachment.userId);
      this.send(socket, { type: 'cancelled' });
      await this.persist();
      return;
    }
    if (data.type === 'leave') {
      this.endMatch(attachment.matchId, attachment.userId, '玩家已离开对局');
      this.send(socket, { type: 'ended', reason: '已离开对局' });
      socket.serializeAttachment({ ...attachment, matchId: null, team: null });
      await this.persist();
      return;
    }
    if (data.type === 'action') {
      const now = Date.now();
      if (now - attachment.actionsAt > 1000) {
        attachment.actionsAt = now;
        attachment.actionCount = 0;
      }
      attachment.actionCount++;
      if (attachment.actionCount > 40) {
        this.send(socket, { type: 'error', message: '操作过于频繁，请稍后重试' });
        socket.serializeAttachment(attachment);
        return;
      }
      socket.serializeAttachment(attachment);
      const match = this.games.find(game => game.id === attachment.matchId);
      if (!match || (attachment.team !== 0 && attachment.team !== 1)) {
        this.send(socket, { type: 'error', message: '当前没有进行中的对局' });
        return;
      }
      const error = applyAction(match.game, attachment.team, data.action);
      if (error) this.send(socket, { type: 'error', message: error });
      else {
        this.sendUser(attachment.userId, { type: 'state', state: gameSnapshot(match.game) });
        await this.persist();
      }
    }
  }

  async search(socket, attachment, data) {
    if (attachment.matchId) {
      this.send(socket, { type: 'error', message: '当前仍在对局中' });
      return;
    }
    if (!MATCH_MODES.has(data.mode) || !MAPS.has(data.map) || !COUNTRIES.has(data.country)) {
      this.send(socket, { type: 'error', message: '地图、国家或匹配模式无效' });
      return;
    }
    this.waiting = this.waiting.filter(player => player.userId !== attachment.userId);
    const player = {
      userId: attachment.userId,
      username: attachment.username,
      map: data.map,
      country: data.country,
      mode: data.mode,
      queuedAt: Date.now()
    };

    if (player.mode === 'computer') {
      const computerCountry = [...COUNTRIES].find(country => country !== player.country) || 'us';
      await this.startMatch(player, { username: '电脑玩家', country: computerCountry, bot: true });
    } else {
      const opponentIndex = this.waiting.findIndex(other => other.map === player.map && other.mode !== 'computer');
      if (opponentIndex >= 0) {
        const [opponent] = this.waiting.splice(opponentIndex, 1);
        await this.startMatch(opponent, player);
      } else {
        this.waiting.push(player);
        this.send(socket, { type: 'searching', fallback: false });
        const nextFallback = this.waiting.filter(item => item.mode === 'auto')
          .reduce((next, item) => Math.min(next, item.queuedAt + 20000), Infinity);
        if (Number.isFinite(nextFallback)) await this.state.storage.setAlarm(nextFallback);
      }
    }
    await this.persist();
  }

  async startMatch(first, second) {
    const players = [first, second];
    const match = {
      id: crypto.randomUUID(),
      map: first.map,
      players,
      game: createGame(first.map, players),
      lastTick: Date.now()
    };
    match.game.players = players;
    this.games.push(match);
    for (let team = 0; team < 2; team++) {
      const player = players[team];
      if (player.bot) continue;
      const socket = this.userSockets(player.userId).at(-1);
      if (!socket) continue;
      const attachment = socket.deserializeAttachment();
      socket.serializeAttachment({ ...attachment, matchId: match.id, team });
      this.send(socket, {
        type: 'matched',
        opponent: players[1 - team].username,
        opponentType: players[1 - team].bot ? 'computer' : 'human',
        map: match.map,
        team,
        countries: [players[0].country, players[1].country]
      });
      this.send(socket, { type: 'state', state: gameSnapshot(match.game) });
    }
    await this.state.storage.setAlarm(Date.now() + TICK_MS);
  }

  endMatch(matchId, leavingUserId, reason) {
    if (!matchId) return;
    const index = this.games.findIndex(game => game.id === matchId);
    if (index < 0) return;
    const [match] = this.games.splice(index, 1);
    for (const player of match.players) {
      if (player.userId === leavingUserId) continue;
      this.sendUser(player.userId, { type: 'ended', reason });
    }
    for (const player of match.players) {
      if (!player.userId) continue;
      for (const socket of this.userSockets(player.userId)) {
        const attachment = socket.deserializeAttachment();
        if (attachment.matchId === matchId) socket.serializeAttachment({ ...attachment, matchId: null, team: null });
      }
    }
  }

  removeUser(userId, reason) {
    this.waiting = this.waiting.filter(player => player.userId !== userId);
    const match = this.games.find(game => game.players.some(player => player.userId === userId));
    if (match) this.endMatch(match.id, userId, reason);
  }

  async webSocketClose(socket) {
    await this.ensureLoaded();
    const attachment = socket.deserializeAttachment();
    if (attachment?.userId) {
      this.removeUser(attachment.userId, '对手连接已断开');
      await this.persist();
    }
  }

  async webSocketError(socket) {
    await this.webSocketClose(socket);
  }

  async alarm() {
    await this.ensureLoaded();
    const now = Date.now();
    const dt = Math.min(0.5, Math.max(0, (now - this.lastAlarm) / 1000));
    this.lastAlarm = now;

    for (const player of [...this.waiting]) {
      if (player.mode !== 'auto' || now - player.queuedAt < 20000) continue;
      this.waiting = this.waiting.filter(item => item.userId !== player.userId);
      if (!this.userSockets(player.userId).length) continue;
      const fallbackCountry = [...COUNTRIES].find(country => country !== player.country) || 'us';
      this.sendUser(player.userId, { type: 'searching', fallback: true });
      await this.startMatch(player, { username: '电脑玩家', country: fallbackCountry, bot: true });
    }

    for (const match of [...this.games]) {
      tickGame(match.game, dt);
      match.lastTick = now;
      if (match.game.ended) {
        for (const player of match.players) {
          if (player.userId) {
            this.sendUser(player.userId, { type: 'state', state: gameSnapshot(match.game) });
            this.sendUser(player.userId, { type: 'ended', reason: '对局已结束', winner: match.game.winner });
            for (const socket of this.userSockets(player.userId)) {
              const attachment = socket.deserializeAttachment();
              if (attachment.matchId === match.id) socket.serializeAttachment({ ...attachment, matchId: null, team: null });
            }
          }
        }
        this.games = this.games.filter(game => game.id !== match.id);
        continue;
      }
      if (now - this.lastSnapshot >= SNAPSHOT_MS) {
        const state = gameSnapshot(match.game);
        for (const player of match.players) if (player.userId) this.sendUser(player.userId, { type: 'state', state });
      }
    }
    this.lastSnapshot = now;
    const nextFallback = this.waiting.filter(player => player.mode === 'auto')
      .reduce((next, player) => Math.min(next, player.queuedAt + 20000), Infinity);
    if (this.games.length || Number.isFinite(nextFallback)) {
      await this.persist();
      await this.state.storage.setAlarm(this.games.length ? now + TICK_MS : Math.max(now + TICK_MS, nextFallback));
    } else {
      await this.persist();
    }
  }
}
