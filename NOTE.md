# Housekeeping board: submission note

**Live:** https://housekeeping-czp9.onrender.com (guest page at `/guest`)
**Code:** see README.md for how to run it, the API and the layout.

The free instance sleeps after 15 idle minutes, so the first visit after a quiet spell can take about a minute.

## What it does

Staff see every room by status (occupied, dirty, ready), check guests out, assign a cleaner and mark the room cleaned. Guests write requests in plain words. A model turns each one into tasks and notes on the right room, and anything doubtful goes to a review queue on the board. Both stretch goals are in: booking events that tolerate duplicates and arrive out of order, and arrivals sorted first.

## Decisions

**Nothing lost: the raw text is saved before the model is called.** If the model fails, times out or the server restarts mid-call, the request still exists and ends up in review. The guest gets "We've got your message" as soon as the text is saved, and the model runs in the background. I moved it there after seeing the free tier sometimes take more than 20 seconds to answer.

**Nothing invented: every item must quote the guest.** The model returns JSON constrained to a schema, and each task or note carries the exact words it came from. Code checks that each quote appears in the guest's message, ignoring case, whitespace and curly quotes. An item that fails this check sends the whole request to review, as does a missing or unknown room, a room field that disagrees with the message, the model saying the request is unclear, or finding no items. I don't trust the model to say it is unsure. I check its answer against the guest's words.

**One place for the room state machine.** `transition()` in `rooms.py` holds every move. "Mark cleaned" completes the cleaning task rather than setting the status, so there is only one way for a room to become ready. Any other move returns 409 with a sentence, such as "Room 103 is dirty; only occupied rooms can be checked out."

**Check in, which the brief doesn't ask for.** Without it, ready rooms never fill again and the demo can't loop. The events stretch goal needed it anyway.

**Postgres in production, SQLite locally.** The same code chooses between them from `DATABASE_URL`. Free hosts wipe local disk, so a reviewer's changes would otherwise disappear on the next restart.

**Gemini instead of Claude.** I planned on the Anthropic SDK and switched to Gemini's free tier, so the public link costs nothing to keep running for the review period. The key stays on the server. The link is protected by a 500-character limit, 5 requests a minute per device and 300 model calls a day in total. On the free tier Google may use the text it receives, which is fine for made-up demo data but not for a real hotel.

**One addition beyond the brief:** a password-protected admin page listing every guest request and what it became. It made the "nothing lost" rule easy to check by eye.

## Tests

37 pytest tests with no API key needed. They cover the state machine (including 409s and 404s), guest requests with the model stubbed (valid parse, unknown room, model error, invented quote), the Gemini call with HTTP mocked, the sample events file ending in the expected state, and admin sign-in.

## Known limits

- No staff login: anyone with the link can change the board. Only the admin page has a password, and it is one shared password.
- The board polls every 5 seconds instead of receiving updates pushed from the server.
- Rate limits live in memory, which suffices for one instance.
- There are no migrations; tables are created on startup.
- Reviewers share one board, so it may not match the seed data.

## What's next

1. Staff accounts and roles: cleaners see their own rooms, supervisors see everything.
2. Server-sent events instead of polling.
3. Connecting to the hotel's property management system (PMS), so check-outs and arrivals come in as booking events instead of taps.
4. A paid model key, Alembic migrations and rate limits in a shared store before real use.

## How I used AI tools

<!-- TODO: rewrite in your own words. This must be honest and specific. -->

I used Claude Code throughout. I wrote the plan (PLAN.md) and the design reference (DESIGN.md) first, then had Claude Code write most of the code from them, reviewing and testing each step. [Say what you wrote or changed yourself, what you rejected or corrected, and how you checked its work, e.g. running the tests, trying it on a phone, reading every file.]

Inside the product, the AI does only one job: turning a guest's message into suggested tasks and notes. Code checks every suggestion, and staff confirm anything doubtful.
