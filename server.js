const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');
const INDEX_FILE = path.join(__dirname, 'index.html');

// Ensure data directory exists
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
} catch (err) {
  console.error('Could not create data dir:', err.message);
}

// In-memory store: rooms[roomId] = { state, updatedAt }
let rooms = {};
try {
  if (fs.existsSync(DATA_FILE)) {
    rooms = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) || {};
  }
} catch (err) {
  console.error('Failed to read saved rooms, starting fresh:', err.message);
  rooms = {};
}

let saveTimer = null;
function persistRooms() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const tmp = DATA_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(rooms, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error('Failed to persist rooms:', err.message);
    }
  }, 150);
}

// Active SSE clients per room: Map<roomId, Set<{ res, clientId }>>
const roomClients = new Map();

function sanitizeRoom(raw) {
  const cleaned = String(raw || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  return cleaned || 'main';
}

function getClientSet(roomId) {
  if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
  return roomClients.get(roomId);
}

function broadcast(roomId, eventName, payload, excludeClientId = null) {
  const clients = roomClients.get(roomId);
  if (!clients || clients.size === 0) return;
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (excludeClientId && client.clientId === excludeClientId) continue;
    try {
      client.res.write(data);
    } catch (_) {
      clients.delete(client);
    }
  }
}

function broadcastPresence(roomId) {
  const count = getClientSet(roomId).size;
  broadcast(roomId, 'presence', { clients: count });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const roomId = sanitizeRoom(url.searchParams.get('room'));

  // Serve main app
  if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
    fs.readFile(INDEX_FILE, (err, content) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Failed to load index.html');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
    return;
  }

  // Healthcheck
  if (req.method === 'GET' && pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // GET current room state
  if (req.method === 'GET' && pathname === '/api/state') {
    const entry = rooms[roomId] || null;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({
      room: roomId,
      state: entry ? entry.state : null,
      updatedAt: entry ? entry.updatedAt : null,
      clients: getClientSet(roomId).size
    }));
    return;
  }

  // POST updated room state
  if (req.method === 'POST' && pathname === '/api/state') {
    let body = '';
    let aborted = false;
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        const parsed = JSON.parse(body || '{}');
        if (!parsed || typeof parsed.state !== 'object' || !parsed.state) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid state payload' }));
          return;
        }
        const now = Date.now();
        rooms[roomId] = { state: parsed.state, updatedAt: now };
        persistRooms();
        broadcast(roomId, 'state', {
          room: roomId,
          state: parsed.state,
          updatedAt: now,
          from: parsed.clientId || null
        }, parsed.clientId || null);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, updatedAt: now }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // SSE real-time stream
  if (req.method === 'GET' && pathname === '/api/events') {
    const clientId = String(url.searchParams.get('clientId') || Math.random().toString(36).slice(2));
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');

    const clients = getClientSet(roomId);
    const clientObj = { res, clientId };
    clients.add(clientObj);

    // Send current room state immediately if it exists
    if (rooms[roomId] && rooms[roomId].state) {
      res.write(`event: state\ndata: ${JSON.stringify({
        room: roomId,
        state: rooms[roomId].state,
        updatedAt: rooms[roomId].updatedAt
      })}\n\n`);
    }
    broadcastPresence(roomId);

    const heartbeat = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (_) {}
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      clients.delete(clientObj);
      broadcastPresence(roomId);
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SwipeDecide realtime server running on http://0.0.0.0:${PORT}`);
});
