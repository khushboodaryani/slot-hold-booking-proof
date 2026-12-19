const http = require('http');
const fs = require('fs');
const path = require('path');
const { createStore, slotState, placeHold, createOrder, handlePaymentWebhook } = require('./lib/booking');

const store = createStore();

// Demo slots: today, hourly 6:00–22:00, two courts. Past hours render disabled.
function todaysSlots() {
  const slots = [];
  // Slots are in IST regardless of server timezone (Render runs UTC).
  const istNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  for (const court of ['Court 1', 'Court 2']) {
    for (let hour = 6; hour <= 22; hour++) {
      const start = new Date(Date.UTC(istNow.getFullYear(), istNow.getMonth(), istNow.getDate(), hour, 0, 0) - 5.5 * 3600e3);
      slots.push({
        id: `${court.replace(' ', '').toLowerCase()}-${hour}`,
        court,
        startsAt: start.toISOString(),
        label: `${hour}:00–${hour + 1}:00`,
        price: hour >= 17 ? 550 : 370,
      });
    }
  }
  return slots;
}
const SLOTS = todaysSlots();
const byId = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/slots') {
    return json(res, 200, SLOTS.map((s) => ({ ...s, state: slotState(store, s) })));
  }
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const slot = byId[body.slotId];
      if (url.pathname === '/api/hold') {
        if (!slot) return json(res, 404, { ok: false, reason: 'unknown_slot' });
        const result = placeHold(store, slot, body.userId || 'you');
        return json(res, result.ok ? 200 : 409, result);
      }
      if (url.pathname === '/api/pay') {
        if (!slot) return json(res, 404, { ok: false, reason: 'unknown_slot' });
        const order = createOrder(store, slot, body.userId || 'you');
        if (!order.ok) return json(res, 409, order);
        // Simulate gateway delivering the same webhook twice (it happens in prod).
        const event = { id: `evt_${order.orderId}`, orderId: order.orderId };
        const first = handlePaymentWebhook(store, event);
        const second = handlePaymentWebhook(store, event);
        return json(res, 200, { ok: true, orderId: order.orderId, amount: order.amount, first, second });
      }
      return json(res, 404, { ok: false });
    });
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const filePath = path.join(__dirname, 'public', file);
  if (!filePath.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(filePath)) {
    res.writeHead(404); return res.end('Not found');
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  res.writeHead(200, { 'Content-Type': types[path.extname(filePath)] || 'text/plain' });
  res.end(fs.readFileSync(filePath));
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Hudle proof demo: http://localhost:${port}`));
