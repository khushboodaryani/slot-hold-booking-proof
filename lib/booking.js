// Core booking logic — pure, testable, no dependencies.
// Business rules demonstrated:
// 1. Past slots can never be booked.
// 2. Clicking a slot places a 5-minute hold (Redis SET NX EX in production;
//    an in-memory map with expiry here). A second user gets blocked, not charged.
// 3. Payment webhooks are idempotent: the same event delivered twice
//    confirms the booking once and is ignored the second time.

const HOLD_MS = 5 * 60 * 1000;

function createStore(now = () => Date.now()) {
  return {
    now,
    holds: new Map(), // slotId -> { userId, expiresAt }
    bookings: new Map(), // slotId -> { userId, orderId, paidAt }
    processedEvents: new Set(), // payment webhook event ids
    orders: new Map(), // orderId -> { slotId, userId, amount, status }
  };
}

function isPastSlot(slot, nowMs) {
  return new Date(slot.startsAt).getTime() <= nowMs;
}

function slotState(store, slot) {
  const nowMs = store.now();
  if (isPastSlot(slot, nowMs)) return 'past';
  if (store.bookings.has(slot.id)) return 'booked';
  const hold = store.holds.get(slot.id);
  if (hold && hold.expiresAt > nowMs) return 'held';
  return 'available';
}

function placeHold(store, slot, userId) {
  const nowMs = store.now();
  if (isPastSlot(slot, nowMs)) return { ok: false, reason: 'past_slot' };
  if (store.bookings.has(slot.id)) return { ok: false, reason: 'already_booked' };
  const existing = store.holds.get(slot.id);
  if (existing && existing.expiresAt > nowMs && existing.userId !== userId) {
    return { ok: false, reason: 'held_by_another_user', retryAfterMs: existing.expiresAt - nowMs };
  }
  const hold = { userId, expiresAt: nowMs + HOLD_MS };
  store.holds.set(slot.id, hold);
  return { ok: true, hold };
}

function createOrder(store, slot, userId) {
  const hold = store.holds.get(slot.id);
  if (!hold || hold.userId !== userId || hold.expiresAt <= store.now()) {
    return { ok: false, reason: 'no_valid_hold' };
  }
  const orderId = `order_${slot.id}_${userId}`;
  if (!store.orders.has(orderId)) {
    store.orders.set(orderId, { slotId: slot.id, userId, amount: slot.price, status: 'created' });
  }
  return { ok: true, orderId, amount: slot.price };
}

// Simulates a Razorpay-style webhook. Safe to deliver any number of times.
function handlePaymentWebhook(store, event) {
  if (store.processedEvents.has(event.id)) {
    return { ok: true, duplicate: true, message: 'Duplicate webhook ignored — booking already confirmed once.' };
  }
  const order = store.orders.get(event.orderId);
  if (!order) return { ok: false, reason: 'unknown_order' };
  store.processedEvents.add(event.id);
  order.status = 'paid';
  store.bookings.set(order.slotId, { userId: order.userId, orderId: event.orderId, paidAt: store.now() });
  store.holds.delete(order.slotId);
  return { ok: true, duplicate: false, message: 'Payment confirmed, slot booked.' };
}

module.exports = { HOLD_MS, createStore, isPastSlot, slotState, placeHold, createOrder, handlePaymentWebhook };
