const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;

const candidates = [
  path.join(__dirname, 'public', 'index.html'), path.join(__dirname, 'index.html'),
  path.join(process.cwd(), 'public', 'index.html'), path.join(process.cwd(), 'index.html'),
];
const page = candidates.find((p) => fs.existsSync(p));
console.log(page ? 'Serving ' + page : 'Could not find index.html. Looked in:\n' + candidates.join('\n'));

const server = http.createServer((req, res) => {
  if (req.url === '/healthz') return res.end('ok');
  if (!page) { res.writeHead(500); return res.end('index.html not found. Put it in a "public" folder next to server.js.'); }
  fs.readFile(page, (err, data) => {
    if (err) { res.writeHead(500); return res.end('Could not read ' + page); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server, maxPayload: 2048 });

// ---------- game constants ----------
const W = 800, H = 450, G = 0.1, WF = 0.0035, TX = [100, 700], TURN = 30, HP = 100;
const WEAPONS = [
  { r: 38, dmg: 42, n: 1, spread: 0 },   // normal
  { r: 56, dmg: 66, n: 1, spread: 0 },   // heavy (limited)
  { r: 30, dmg: 28, n: 3, spread: 7 },   // triple (limited)
];
const rnd = (n) => Math.floor(Math.random() * n);
const tx = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

function genTerrain() {
  const p = [0, 1, 2].map(() => Math.random() * 6.28), a = [35 + Math.random() * 25, 18 + Math.random() * 14, 8 + Math.random() * 8];
  const h = [];
  for (let x = 0; x < W; x++) h.push(Math.round(Math.max(170, Math.min(380, 290 + a[0] * Math.sin(x / 85 + p[0]) + a[1] * Math.sin(x / 41 + p[1]) + a[2] * Math.sin(x / 19 + p[2])))));
  for (const cx of TX) {
    let s = 0, n = 0; for (let x = cx - 30; x <= cx + 30; x++) { s += h[x]; n++; }
    const m = Math.round(s / n);
    for (let d = -55; d <= 55; d++) { const t = Math.max(0, (Math.abs(d) - 30) / 25); h[cx + d] = Math.round(m * (1 - t) + h[cx + d] * t); }
  }
  return h;
}
const newWind = () => rnd(17) - 8;

// ---------- rooms ----------
const rooms = new Map();
function newCode() { for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += 'ABCDEFGHJKLMNPQRSTUVWXYZ'[rnd(24)]; if (!rooms.has(c)) return c; } }
function pub(r) {
  return { code: r.code, phase: r.phase, turn: r.turn, wind: r.wind, hp: r.hp, ammo: r.ammo, wins: r.wins, left: r.left, h: r.h,
    winner: r.winner, rem: r.rem, names: r.slots.map((p) => (p ? p.n : '')) };
}
function sync(r) { for (const p of r.slots) if (p) tx(p.ws, { t: 'st', you: p.slot, ...pub(r) }); }
const bc = (r, o) => r.slots.forEach((p) => p && tx(p.ws, o));

function startMatch(r) {
  r.h = genTerrain(); r.hp = [HP, HP]; r.ammo = [[2, 2], [2, 2]]; r.first = r.first === undefined ? rnd(2) : 1 - r.first;
  r.turn = r.first; r.wind = newWind(); r.phase = 'play'; r.left = TURN; r.lock = 0; r.winner = -2; r.rem = [false, false];
  sync(r);
}

function shoot(r, slot, a, pw, w) {
  const W_ = WEAPONS[w], dir = slot ? -1 : 1, shells = [], dmgTotal = [0, 0];
  const angles = W_.n === 3 ? [a - W_.spread, a, a + W_.spread] : [a];
  for (const ang of angles) {
    const rad = ang * Math.PI / 180, tx0 = TX[slot], ty0 = r.h[tx0];
    let x = tx0 + dir * Math.cos(rad) * 22, y = ty0 - 12 - Math.sin(rad) * 22;
    const v = pw * 0.105; let vx = dir * Math.cos(rad) * v, vy = -Math.sin(rad) * v;
    const pts = [[Math.round(x), Math.round(y)]]; let ok = false, ex = 0, ey = 0;
    for (let i = 1; i < 4000 && !ok; i++) {
      x += vx; y += vy; vy += G; vx += r.wind * WF;
      if (i % 2 === 0) pts.push([Math.round(x), Math.round(y)]);
      if (x < -60 || x > W + 60 || y > H + 80) break;
      if (x >= 0 && x < W && y >= r.h[Math.floor(x)]) { ok = true; ex = x; ey = r.h[Math.floor(x)]; break; }
      for (let s = 0; s < 2; s++) if (Math.hypot(x - TX[s], y - (r.h[TX[s]] - 8)) < 16) { ok = true; ex = x; ey = y; break; }
    }
    const sh = { p: pts, ok, ex: Math.round(ex), ey: Math.round(ey), r: W_.r, d: [0, 0] };
    if (ok) {
      pts.push([sh.ex, sh.ey]);
      for (let s = 0; s < 2; s++) {
        const d = Math.hypot(ex - TX[s], ey - (r.h[TX[s]] - 8));
        if (d < W_.r + 16) { sh.d[s] = Math.max(0, Math.round(W_.dmg * (1 - d / (W_.r + 16)))); r.hp[s] = Math.max(0, r.hp[s] - sh.d[s]); }
      }
      for (let cx = Math.max(0, Math.floor(ex - W_.r)); cx <= Math.min(W - 1, Math.ceil(ex + W_.r)); cx++) {
        const dx = cx - ex, bottom = ey + Math.sqrt(Math.max(0, W_.r * W_.r - dx * dx));
        if (bottom > r.h[cx]) r.h[cx] = Math.min(H - 15, Math.round(bottom));
      }
    }
    shells.push(sh);
  }
  return shells;
}

function fire(r, me, m) {
  const a = Number(m.a), pw = Number(m.p), w = m.w | 0;
  if (r.phase !== 'play' || r.turn !== me.slot || Date.now() < r.lock) return;
  if (!(a >= 5 && a <= 85) || !(pw >= 10 && pw <= 100) || !WEAPONS[w]) return;
  if (w > 0) { if (r.ammo[me.slot][w - 1] <= 0) return; r.ammo[me.slot][w - 1]--; }
  const shells = shoot(r, me.slot, a, pw, w);
  const maxPts = Math.max(...shells.map((s) => s.p.length));
  r.lock = Date.now() + maxPts * 17 + 1500;
  if (r.hp[0] <= 0 || r.hp[1] <= 0) {
    r.phase = 'over'; r.winner = r.hp[0] <= 0 && r.hp[1] <= 0 ? -1 : (r.hp[0] > 0 ? 0 : 1);
    if (r.winner >= 0) r.wins[r.winner]++;
    r.rem = [false, false];
  } else { r.turn = 1 - r.turn; r.wind = newWind(); r.left = TURN; }
  bc(r, { t: 'shot', slot: me.slot, a, w, shells, ...pub(r) });
}

setInterval(() => {
  for (const r of rooms.values()) {
    if (r.phase !== 'play' || Date.now() < r.lock) continue;
    r.left--; bc(r, { t: 'tick', l: r.left });
    if (r.left <= 0) { r.turn = 1 - r.turn; r.wind = newWind(); r.left = TURN; bc(r, { t: 'msg', m: 'Time is up, turn skipped!' }); sync(r); }
  }
}, 1000);

// ---------- connections ----------
function leave(r, me) {
  r.slots[me.slot] = null;
  if (!r.slots[0] && !r.slots[1]) { rooms.delete(r.code); return; }
  if (r.phase === 'play') {
    r.phase = 'over'; r.winner = 1 - me.slot; r.wins[r.winner]++; r.rem = [false, false];
    bc(r, { t: 'msg', m: me.n + ' left. You win by forfeit!' });
  } else { r.phase = 'wait'; r.rem = [false, false]; }
  sync(r);
}

wss.on('connection', (ws) => {
  let me = null; ws.isAlive = true; ws.cnt = 0;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    if (++ws.cnt > 100) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !me) {
      let code = String(m.code || '').toUpperCase().slice(0, 4), r;
      if (!code) {
        code = newCode();
        r = { code, slots: [null, null], phase: 'wait', turn: 0, wind: 0, hp: [HP, HP], ammo: [[2, 2], [2, 2]], wins: [0, 0], left: 0, lock: 0, h: genTerrain(), winner: -2, rem: [false, false] };
        rooms.set(code, r);
      } else r = rooms.get(code);
      if (!r) return tx(ws, { t: 'err', m: 'Room ' + code + ' was not found. Check the code.' });
      const slot = r.slots[0] ? (r.slots[1] ? -1 : 1) : 0;
      if (slot < 0) return tx(ws, { t: 'err', m: 'That room already has two players.' });
      me = { ws, r, slot, n: String(m.name || 'Player').slice(0, 12) }; r.slots[slot] = me;
      tx(ws, { t: 'joined', code, slot });
      if (r.slots[0] && r.slots[1] && r.phase !== 'play') startMatch(r); else sync(r);
      return;
    }
    if (!me) return;
    const r = me.r;
    if (m.t === 'fire') fire(r, me, m);
    else if (m.t === 'rematch' && r.phase === 'over' && r.slots[0] && r.slots[1] && Date.now() >= r.lock) {
      r.rem[me.slot] = true; if (r.rem[0] && r.rem[1]) startMatch(r); else sync(r);
    } else if (m.t === 'emo') bc(r, { t: 'emo', s: me.slot, e: Math.max(0, Math.min(5, m.e | 0)) });
  });
  ws.on('close', () => { if (me) leave(me.r, me); });
  ws.on('error', () => {});
});
setInterval(() => wss.clients.forEach((w) => { w.cnt = 0; }), 1000);
setInterval(() => wss.clients.forEach((w) => { if (!w.isAlive) return w.terminate(); w.isAlive = false; w.ping(); }), 25000);

server.listen(PORT, () => console.log('Cannon Duel listening on ' + PORT));
module.exports = server;
