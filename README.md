# Slot Booking, Done Right — Proof Demo

## The business problem
A customer ready to pay should never lose money or trust at checkout. In slot
booking, the costly failures are: payment deducted but the slot went to someone
else (refund + angry review + lost repeat customer), past slots selectable
(confusion and support tickets), and no clear summary before login (drop-off).
Every one of these is a ready customer lost — for the platform and the venue.

## What this demo proves (click it yourself)
1. **Past slots are disabled** — they can never be selected.
2. **Clicking a slot holds it for 5 minutes** with a visible countdown, and the
   full summary (court, time, price) is shown before any login.
3. **A second user trying the same slot is blocked** — use the
   "Simulate: another user" button. They are never charged, so there is no
   refund to process and no 1-star review.
4. **Payments are idempotent** — the demo deliberately delivers the payment
   webhook twice; the booking confirms once and the duplicate is ignored.

## Run it (one command)
```
npm start
```
Open http://localhost:3000. Zero dependencies, Node 18+.

## Tests
```
npm test
```
Covers past-slot rejection, hold blocking a second user, hold expiry,
idempotent duplicate webhooks, and paying without a hold.

## How this maps to production
The in-memory hold map here is a Redis `SET NX EX 300` lock in production;
the webhook handler checks the processed-event store before confirming, the
same pattern used with Razorpay in a live healthcare app (booking, video
consultation, payments) already shipped to Google Play.
