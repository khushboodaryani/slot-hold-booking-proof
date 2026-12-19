const test = require('node:test');
const assert = require('node:assert');
const { createStore, placeHold, createOrder, handlePaymentWebhook, slotState } = require('../lib/booking');

const futureSlot = { id: 'court1-18', court: 'Court 1', startsAt: new Date(Date.now() + 3600e3).toISOString(), price: 550 };
const pastSlot = { id: 'court1-6', court: 'Court 1', startsAt: new Date(Date.now() - 3600e3).toISOString(), price: 370 };

test('past slot cannot be held', () => {
  const store = createStore();
  assert.strictEqual(slotState(store, pastSlot), 'past');
  assert.deepStrictEqual(placeHold(store, pastSlot, 'you'), { ok: false, reason: 'past_slot' });
});

test('hold blocks a second user, who is never charged', () => {
  const store = createStore();
  assert.strictEqual(placeHold(store, futureSlot, 'you').ok, true);
  const second = placeHold(store, futureSlot, 'another-user');
  assert.strictEqual(second.ok, false);
  assert.strictEqual(second.reason, 'held_by_another_user');
});

test('hold expires after 5 minutes and slot frees up', () => {
  let now = Date.now();
  const store = createStore(() => now);
  const slot = { ...futureSlot, startsAt: new Date(now + 7200e3).toISOString() };
  placeHold(store, slot, 'you');
  now += 5 * 60 * 1000 + 1;
  assert.strictEqual(placeHold(store, slot, 'another-user').ok, true);
});

test('duplicate payment webhook is idempotent — booked once', () => {
  const store = createStore();
  placeHold(store, futureSlot, 'you');
  const order = createOrder(store, futureSlot, 'you');
  const event = { id: 'evt_1', orderId: order.orderId };
  const first = handlePaymentWebhook(store, event);
  const second = handlePaymentWebhook(store, event);
  assert.strictEqual(first.duplicate, false);
  assert.strictEqual(second.duplicate, true);
  assert.strictEqual(store.bookings.size, 1);
  assert.strictEqual(slotState(store, futureSlot), 'booked');
});

test('cannot pay without a valid hold', () => {
  const store = createStore();
  assert.strictEqual(createOrder(store, futureSlot, 'you').ok, false);
});
