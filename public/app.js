let selected = null;
let countdownTimer = null;

async function load() {
  const slots = await (await fetch('/api/slots')).json();
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  for (const court of [...new Set(slots.map((s) => s.court))]) {
    const section = document.createElement('section');
    section.innerHTML = `<h2>${court} — today</h2>`;
    const row = document.createElement('div');
    row.className = 'slots';
    for (const slot of slots.filter((s) => s.court === court)) {
      const btn = document.createElement('button');
      btn.className = `slot ${slot.state}`;
      btn.disabled = slot.state !== 'available';
      btn.innerHTML = `${slot.label}<br>₹${slot.price}<br><small>${slot.state}</small>`;
      btn.onclick = () => hold(slot);
      row.appendChild(btn);
    }
    section.appendChild(row);
    grid.appendChild(section);
  }
}

async function hold(slot) {
  const res = await fetch('/api/hold', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotId: slot.id, userId: 'you' }),
  });
  const data = await res.json();
  const result = document.getElementById('actionResult');
  if (!data.ok) { result.textContent = `❌ Could not hold: ${data.reason}`; return; }
  selected = slot;
  document.getElementById('summary').classList.remove('hidden');
  document.getElementById('summaryText').textContent =
    `${slot.court} · Today ${slot.label} · ₹${slot.price} · Slot held for you while you pay.`;
  result.textContent = '✅ Slot held. Nobody else can book or be charged for it now.';
  startCountdown(data.hold.expiresAt);
  load();
}

function startCountdown(expiresAt) {
  clearInterval(countdownTimer);
  const el = document.getElementById('countdown');
  countdownTimer = setInterval(() => {
    const left = Math.max(0, expiresAt - Date.now());
    const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
    el.textContent = left > 0 ? `⏳ Hold expires in ${m}:${String(s).padStart(2, '0')}` : 'Hold expired — slot released.';
    if (left <= 0) { clearInterval(countdownTimer); load(); }
  }, 250);
}

document.getElementById('secondUserBtn').onclick = async () => {
  if (!selected) return;
  const res = await fetch('/api/hold', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotId: selected.id, userId: 'another-user' }),
  });
  const data = await res.json();
  document.getElementById('actionResult').textContent = data.ok
    ? '⚠️ Second user got the slot (this should not happen)'
    : `🛡️ Second user blocked: "${data.reason}" — they see it as unavailable and are never charged. No refund, no angry review.`;
};

document.getElementById('payBtn').onclick = async () => {
  if (!selected) return;
  const res = await fetch('/api/pay', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotId: selected.id, userId: 'you' }),
  });
  const data = await res.json();
  document.getElementById('actionResult').textContent = data.ok
    ? `🎉 Booked for ₹${data.amount}. Gateway sent the webhook twice: first "${data.first.message}" second "${data.second.message}"`
    : `❌ Payment failed: ${data.reason}`;
  clearInterval(countdownTimer);
  document.getElementById('countdown').textContent = '';
  load();
};

load();
