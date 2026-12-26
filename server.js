#!/usr/bin/env node
/* 忍界对决 · 零依赖联机服务器
 * ------------------------------------------------------------
 * 一个 Node.js 文件同时完成：
 *   1. 静态托管游戏页面（HTML / CSS / JS / 截图）
 *   2. 基于原生 WebSocket 的房间大厅与输入转发
 * 不需要 npm install，不依赖任何第三方模块，Node 18+ 即可运行。
 *
 * 启动：node server.js        （或双击 play-online.bat）
 * 端口：默认 3000，可用环境变量 PORT 修改。
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 64 * 1024;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LEN = 5;
const ROOM_IDLE_MS = 3 * 60 * 60 * 1000;

const rooms = new Map();
const clients = new Map();
let nextClientId = 1;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.bat': 'text/plain; charset=utf-8'
};

/* ================================================================== */
/*  局域网地址                                                         */
/* ================================================================== */

function getLanAddresses() {
  const result = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) result.push(ni.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  result.sort((a, b) => rank(a) - rank(b));
  return result;
}

function getLanHost() {
  return getLanAddresses()[0] || 'localhost';
}

/* ================================================================== */
/*  HTTP 静态文件                                                       */
/* ================================================================== */

function sendHttp(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendHttp(res, 405, 'Method Not Allowed');
    return;
  }
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch (err) {
    sendHttp(res, 400, 'Bad Request');
    return;
  }
  if (url.pathname === '/api/status') {
    const body = JSON.stringify({ ok: true, game: 'shinobi-clash', rooms: rooms.size, clients: clients.size, port: PORT });
    sendHttp(res, 200, body, { 'Content-Type': 'application/json; charset=utf-8' });
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch (err) {
    sendHttp(res, 400, 'Bad Request');
    return;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.resolve(ROOT, '.' + rel);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    sendHttp(res, 403, 'Forbidden');
    return;
  }
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      sendHttp(res, 404, 'Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': ext === '.html' ? 'no-store' : 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => { try { res.destroy(); } catch (e) {} });
    stream.pipe(res);
  });
});

/* ================================================================== */
/*  原生 WebSocket 实现（RFC 6455 最小子集，足够房间与输入转发）         */
/* ================================================================== */

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | (opcode & 0x0f);
  return Buffer.concat([header, data]);
}

function sendFrame(client, opcode, payload) {
  if (!client || client.closed) return;
  try {
    if (!client.socket.destroyed && client.socket.writable) {
      client.socket.write(encodeFrame(opcode, payload));
    }
  } catch (err) {
    // 连接可能刚好断开，交给 close 事件清理
  }
}

function send(client, obj) {
  if (!client || client.closed) return;
  sendFrame(client, 0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
}

function closeSocket(client, code) {
  if (!client || client.closed) return;
  const payload = Buffer.alloc(2);
  payload.writeUInt16BE(code || 1000, 0);
  sendFrame(client, 0x8, payload);
  try { client.socket.end(); } catch (err) {}
}

function setupSocket(client) {
  client.socket.setNoDelay(true);
  client.socket.on('data', (chunk) => {
    client.alive = true;
    client.buffer = client.buffer.length ? Buffer.concat([client.buffer, chunk]) : chunk;
    parseFrames(client);
  });
  client.socket.on('close', () => onSocketGone(client));
  client.socket.on('end', () => onSocketGone(client));
  client.socket.on('error', () => onSocketGone(client));
}

function parseFrames(client) {
  let buf = client.buffer;
  while (!client.closed) {
    if (buf.length < 2) break;
    const b0 = buf[0];
    const b1 = buf[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buf.length < 4) break;
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buf.length < 10) break;
      const big = buf.readBigUInt64BE(2);
      if (big > BigInt(MAX_FRAME)) {
        client.socket.destroy();
        return;
      }
      len = Number(big);
      offset = 10;
    }
    if (!masked) {
      // 浏览器客户端必须掩码；异常连接直接断开
      client.socket.destroy();
      return;
    }
    if (len > MAX_FRAME) {
      client.socket.destroy();
      return;
    }
    if (buf.length < offset + 4 + len) break;
    const mask = buf.subarray(offset, offset + 4);
    offset += 4;
    const payload = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) payload[i] = buf[offset + i] ^ mask[i & 3];
    buf = buf.subarray(offset + len);
    if (!fin) {
      // 本项目客户端每条消息都是一帧，不支持分片
      client.socket.destroy();
      return;
    }
    if (opcode === 0x8) {
      // close
      sendFrame(client, 0x8, payload.subarray(0, 2));
      onSocketGone(client);
      try { client.socket.end(); } catch (err) {}
      return;
    } else if (opcode === 0x9) {
      sendFrame(client, 0xA, payload);
    } else if (opcode === 0xA) {
      client.alive = true;
    } else if (opcode === 0x1) {
      let msg;
      try { msg = JSON.parse(payload.toString('utf8')); } catch (err) { continue; }
      if (msg && typeof msg === 'object') {
        try { handleMessage(client, msg); } catch (err) { console.error('[room] message handler error:', err.message); }
      }
    }
  }
  client.buffer = buf;
}

/* ================================================================== */
/*  房间逻辑                                                           */
/* ================================================================== */

function normalizeCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
}

function generateCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(CODE_LEN);
    for (let i = 0; i < CODE_LEN; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    if (!rooms.has(code)) return code;
  }
  return 'R' + Date.now().toString(36).toUpperCase().slice(-4);
}

function log() {
  const stamp = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  console.log('[' + stamp + ']', ...Array.from(arguments));
}

function sendError(client, code, message) {
  send(client, { type: 'error', code, message });
}

/** 离开当前房间并通知仍在房间里的另一位玩家。 */
function leaveRoom(client, notifyPeer) {
  if (!client || !client.roomCode) return;
  const code = client.roomCode;
  const wasHost = client.role === 'host';
  const wasGuest = client.role === 'guest';
  const room = rooms.get(code);
  client.roomCode = null;
  client.role = null;
  if (!room) return;
  if (wasHost && room.host === client) room.host = null;
  if (wasGuest && room.guest === client) room.guest = null;
  const peer = wasHost ? room.guest : room.host;
  if (!room.host) {
    // 房主离开：房间关闭，客人收到通知
    rooms.delete(code);
    if (room.guest) {
      room.guest.roomCode = null;
      room.guest.role = null;
    }
    if (notifyPeer && peer) {
      send(peer, { type: 'peerLeft', beforeStart: !room.playing, roomClosed: true });
    }
    log('房间', code, '已关闭（房主离开）');
  } else {
    // 客人离开
    if (!room.playing) {
      // 尚未开局：保留房主大厅，允许新客人用同一房号加入
      if (notifyPeer) send(room.host, { type: 'peerLeft', beforeStart: true, roomClosed: false });
    } else {
      // 已经开局或结束：房间结束，房主回到单人状态
      rooms.delete(code);
      room.host.roomCode = null;
      room.host.role = null;
      if (notifyPeer) send(room.host, { type: 'peerLeft', beforeStart: false, roomClosed: true });
      log('房间', code, '已关闭（客人离开）');
    }
  }
}

function relayToPeer(client, payload) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  if (!room) return;
  const peer = client.role === 'host' ? room.guest : room.host;
  if (peer) send(peer, payload);
}

function handleMessage(client, msg) {
  switch (msg.type) {
    case 'create': {
      leaveRoom(client, true);
      const code = generateCode();
      const room = { code, host: client, guest: null, playing: false, matchSeq: 0, rematch: new Set(), createdAt: Date.now(), updatedAt: Date.now() };
      rooms.set(code, room);
      client.roomCode = code;
      client.role = 'host';
      send(client, { type: 'room', code, role: 'host', peer: false, lanHost: getLanHost(), port: PORT });
      log('创建房间', code, '· 当前房间数', rooms.size);
      break;
    }
    case 'join': {
      const code = normalizeCode(msg.code);
      const room = rooms.get(code);
      if (client.roomCode === code) {
        sendError(client, 'ALREADY_IN_ROOM', '你已经在这个房间里了');
        return;
      }
      if (!room) {
        sendError(client, 'ROOM_NOT_FOUND', '没有找到这个房间，请核对 5 位房间号');
        return;
      }
      if (room.playing || room.guest) {
        sendError(client, 'ROOM_FULL', '这个房间已经开战，请让好友新建房间');
        return;
      }
      if (room.host === client) {
        sendError(client, 'ALREADY_IN_ROOM', '这是你创建的房间，请把房间号发给好友');
        return;
      }
      // 若客人原本也在别的房间，先退出旧房间
      if (client.roomCode) leaveRoom(client, true);
      room.guest = client;
      room.playing = true;
      room.matchSeq++;
      room.rematch.clear();
      room.updatedAt = Date.now();
      client.roomCode = code;
      client.role = 'guest';
      send(client, { type: 'room', code, role: 'guest', peer: true, lanHost: getLanHost(), port: PORT });
      send(room.host, { type: 'peerJoined', code });
      room.picks = { host: null, guest: null };
      send(room.host, { type: 'pickPhase', code, matchId: room.matchSeq, rematch: false });
      send(room.guest, { type: 'pickPhase', code, matchId: room.matchSeq, rematch: false });
      log('房间', code, '双方进入选人');
      break;
    }
    case 'pick': {
      const room = rooms.get(client.roomCode);
      if (!room || !room.playing || !client.role) return;
      const charId = String(msg.charId || '');
      if (charId !== 'soran' && charId !== 'hiyan') return;
      if (!room.picks) room.picks = { host: null, guest: null };
      room.picks[client.role] = charId;
      room.updatedAt = Date.now();
      relayToPeer(client, { type: 'opponentPick', role: client.role, charId });
      if (room.picks.host && room.picks.guest) {
        const chars = { host: room.picks.host, guest: room.picks.guest };
        room.picks = null;
        send(room.host, { type: 'start', code: room.code, matchId: room.matchSeq, rematch: room.matchSeq > 1, chars });
        send(room.guest, { type: 'start', code: room.code, matchId: room.matchSeq, rematch: room.matchSeq > 1, chars });
        log('房间', room.code, '双方选人完成：', chars.host, 'VS', chars.guest, '，开始同步对战');
      }
      break;
    }
    case 'input': {
      // 输入帧高频转发，不做日志输出
      const room = rooms.get(client.roomCode);
      if (!room || !room.playing) return;
      const peer = client.role === 'host' ? room.guest : room.host;
      if (!peer) return;
      const roundId = Number(msg.roundId);
      const tick = Number(msg.tick);
      const mask = Number(msg.mask);
      if (!Number.isInteger(roundId) || !Number.isInteger(tick) || tick < 0 || tick > 1000000 || !Number.isFinite(mask)) return;
      const matchKey = typeof msg.matchKey === 'string' ? msg.matchKey.slice(0, 80) : '';
      send(peer, { type: 'input', matchKey, roundId, tick, mask: mask | 0 });
      break;
    }
    case 'rematch': {
      const room = rooms.get(client.roomCode);
      if (!room || !room.playing) return;
      const peer = client.role === 'host' ? room.guest : room.host;
      if (!peer) return;
      room.rematch.add(client);
      send(peer, { type: 'rematchRequest' });
      if (room.rematch.size >= 2) {
        room.rematch.clear();
        room.matchSeq++;
        room.picks = { host: null, guest: null };
        room.updatedAt = Date.now();
        send(room.host, { type: 'pickPhase', code: room.code, matchId: room.matchSeq, rematch: true });
        send(room.guest, { type: 'pickPhase', code: room.code, matchId: room.matchSeq, rematch: true });
        log('房间', room.code, '双方确认再战，进入第', room.matchSeq, '场选人');
      }
      break;
    }
    case 'leave': {
      leaveRoom(client, true);
      break;
    }
    case 'ping': {
      send(client, { type: 'pong', t: msg.t });
      break;
    }
    default:
      break;
  }
}

function onSocketGone(client) {
  if (client.closed) return;
  client.closed = true;
  leaveRoom(client, true);
  clients.delete(client.id);
  try { client.socket.destroy(); } catch (err) {}
}

/* ================================================================== */
/*  WebSocket 升级握手                                                  */
/* ================================================================== */

server.on('upgrade', (req, socket) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (err) { socket.destroy(); return; }
  if (url.pathname !== '/ws' || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  const client = {
    id: nextClientId++,
    socket,
    buffer: Buffer.alloc(0),
    roomCode: null,
    role: null,
    alive: true,
    closed: false
  };
  clients.set(client.id, client);
  setupSocket(client);
});

/* 心跳与过期房间清理 */
const heartbeat = setInterval(() => {
  for (const client of clients.values()) {
    if (!client.alive) {
      onSocketGone(client);
      try { client.socket.destroy(); } catch (err) {}
      continue;
    }
    client.alive = false;
    sendFrame(client, 0x9, Buffer.from('shinobi'));
  }
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (!room.guest && now - room.createdAt > ROOM_IDLE_MS) {
      if (room.host) {
        room.host.roomCode = null;
        room.host.role = null;
        send(room.host, { type: 'error', code: 'ROOM_EXPIRED', message: '房间等待超时，请重新创建' });
      }
      rooms.delete(code);
    }
  }
}, 30000);
if (heartbeat.unref) heartbeat.unref();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('\n[错误] 端口 ' + PORT + ' 已被占用，可能联机服务器已经在运行。');
    console.error('如果浏览器没有自动打开，请手动访问 http://localhost:' + PORT);
  } else {
    console.error('[错误] 服务器无法启动：', err.message);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  const lan = getLanAddresses();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║        忍界对决 · 联机服务器已启动           ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
  console.log('  本机游玩：  http://localhost:' + PORT);
  if (lan.length) {
    for (const ip of lan) console.log('  局域网好友：http://' + ip + ':' + PORT);
  } else {
    console.log('  未检测到局域网网卡，请确认网络连接。');
  }
  console.log('');
  console.log('  一台电脑点击「联机对战 → 创建房间」，把房间号或邀请链接发给好友。');
  console.log('  同一 Wi‑Fi 下可直接使用上面的局域网地址；跨互联网请做端口映射或使用内网穿透。');
  console.log('  按 Ctrl+C 可停止服务器。');
  console.log('');
});

function shutdownServer(signal) {
  console.log('\n正在关闭联机服务器…');
  for (const client of clients.values()) {
    try { send(client, { type: 'error', code: 'SERVER_CLOSING', message: '联机服务器已关闭' }); } catch (err) {}
    try { client.socket.destroy(); } catch (err) {}
  }
  server.close(() => process.exit(0));
  // 云托管平台的 SIGTERM 等待时间有限，超时后强制退出
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', () => shutdownServer('SIGINT'));
process.on('SIGTERM', () => shutdownServer('SIGTERM'));
