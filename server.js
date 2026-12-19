// Escape the Cursed Keep — Wi-Fi server
// Run on any computer on your network:   node server.js
// Then every phone on the same Wi-Fi opens the address printed below.
// Needs only Node.js (no packages). Keep index.html in the same folder.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = +process.env.PORT || 8080;
const rooms = new Map(); // code -> { peers: Map(id -> data), clients: Map(id -> res) }
const room = code => { if (!rooms.has(code)) rooms.set(code, { peers: new Map(), clients: new Map() }); return rooms.get(code); };
const clean = s => String(s || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
const send = (res, obj) => { try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) {} };
const broadcast = (r, obj) => { for (const res of r.clients.values()) send(res, obj); };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/' || url.pathname === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
  }
  if (url.pathname === '/ping') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('cursed-keep'); }
  if (url.pathname === '/sse') {
    const code = clean(url.searchParams.get('room')), id = clean(url.searchParams.get('id'));
    if (!code || !id) { res.writeHead(400); return res.end(); }
    const r = room(code);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write('retry: 1500\n\n');
    send(res, { reset: true });
    for (const [pid, data] of r.peers) send(res, { id: pid, data });
    r.clients.set(id, res);
    const ka = setInterval(() => { try { res.write(': ka\n\n'); } catch (e) {} }, 15000);
    req.on('close', () => {
      clearInterval(ka);
      if (r.clients.get(id) === res) { r.clients.delete(id); r.peers.delete(id); broadcast(r, { id, data: null }); }
      if (!r.clients.size) rooms.delete(code);
    });
    return;
  }
  if (url.pathname === '/p' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 64000) req.destroy(); });
    req.on('end', () => {
      try {
        const m = JSON.parse(body), code = clean(m.room), id = clean(m.id);
        if (code && id) { const r = room(code); r.peers.set(id, m.data); broadcast(r, { id, data: m.data }); }
      } catch (e) {}
      res.writeHead(204); res.end();
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, '0.0.0.0', () => {
  console.log('\n  Escape the Cursed Keep is running.\n  Open one of these on every phone connected to the same Wi-Fi:\n');
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || [])
    if (a.family === 'IPv4' && !a.internal) console.log(`    http://${a.address}:${PORT}`);
  console.log(`    http://localhost:${PORT}   (this computer)\n`);
});
