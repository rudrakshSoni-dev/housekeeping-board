# Housekeeping board

A small housekeeping tool for a hotel. Staff see every room grouped by status (occupied, dirty, ready), check guests out, assign cleaners and mark rooms cleaned. Guests write requests in plain words, and an LLM turns them into tasks and notes on the right room. Anything unclear goes to staff for review.

## Live

| Page | Link | For |
| --- | --- | --- |
| Room board | https://housekeeping-czp9.onrender.com | Staff: rooms by status, checkout, cleaning, review queue |
| Guest page | https://housekeeping-czp9.onrender.com/guest | Guests: send a request in plain words |
| Admin | https://housekeeping-czp9.onrender.com/admin | Every guest request and what it became (password required) |
| API health | https://housekeeping-czp9.onrender.com/api/health | Uptime check |

No setup is needed to try it. The free instance sleeps after 15 idle minutes, so the first visit after a quiet spell takes about a minute.

## Run it

Locally, with Python 3.12 + [uv](https://docs.astral.sh/uv/) and Node 22:

```bash
cd backend && uv run uvicorn app.main:app --reload     # API on :8000, SQLite file, seeds itself
cd frontend && npm install && npm run dev              # board on :5173, proxies /api to :8000
```

The guest-request feature needs a Gemini API key: create one for free in Google AI Studio and set `GEMINI_API_KEY`. Without it the app still works: every guest request lands in the review queue with the reason "The AI service isn't set up on this server." The admin page needs `ADMIN_PASSWORD` too, for example `ADMIN_PASSWORD=choose-one uv run uvicorn app.main:app`.

Or as one container, the way it is deployed:

```bash
docker build -t housekeeping . && docker run -p 8000:8000 -e GEMINI_API_KEY=... housekeeping
```

Tests (37, a few seconds; the LLM is stubbed and Gemini's HTTP is mocked, so no key is needed):

```bash
cd backend && uv run pytest
```

## How it works

### Rooms

```
occupied --check out--> dirty --mark cleaned--> ready --check in--> occupied
```

All of this lives in one function, `transition()` in [backend/app/rooms.py](backend/app/rooms.py). Checking out opens a cleaning task. **Mark cleaned** completes that task, which is the only way a room becomes ready. Any other move returns **409** with a sentence, for example `Room 103 is dirty; only occupied rooms can be checked out.`

**Check in** isn't in the brief. Without it, ready rooms never fill again and the demo can't loop.

### Guest requests: nothing lost, nothing invented

[backend/app/guest_requests.py](backend/app/guest_requests.py), [backend/app/llm.py](backend/app/llm.py)

1. **The raw text is saved first**, before the model is called. Whatever happens next, the request exists.
2. The model (Gemini `gemini-3.8-flash` on the free tier; `LLM_MODEL` overrides it, `LLM_TIMEOUT_SECONDS` sets the timeout, default 90) returns **JSON constrained to a schema**, which Pydantic then validates into a typed object: a room number and a list of items. Each item is a `task` or a `note` and carries a `quote`, the guest's exact words it came from.
3. **Code checks the answer.** The request goes to review, with the reason, if:
   - the room is missing or doesn't exist;
   - the room field and the message disagree;
   - the model says the request is unclear, or found no items;
   - **an item's quote isn't in the guest's text.** This catches invented items.
   - the call fails, times out or is declined, or anything else raises.
4. If every check passes, the tasks and notes go on the room and show on the board (it polls every 5 s).
5. The guest gets "We've got your message" as soon as the text is saved. The model runs after that, in the background, because the free tier can take 20 seconds or more to answer. A request that never finishes, for example because the server restarted mid-call, shows up in review once it is older than the model timeout plus 30 seconds.

The **review queue** appears as a banner on the board. It shows the guest's words exactly as written, why the request is there and the model's suggestion. Staff fix the room or items and confirm, or close it with **Nothing to do**.

The **admin page** at `/admin` lists every guest request, newest first. For each one it shows the guest's words, its status and what it became: the tasks and notes it put on which room, or why it went to review. Tiles at the top count each status and filter the list, and a search box matches the guest's words or a room number. It is behind one shared password, set on the server as `ADMIN_PASSWORD`; without it the page stays closed. Signing in sets an HttpOnly, SameSite=Strict cookie that lasts 12 hours, and changing the password signs everyone out. Login attempts are limited to 5 a minute per device. The review queue on the room board stays open to staff, as before.

The key stays on the server. The public link is protected by a 500-character limit, 5 requests a minute per device and 300 model calls a day in total, which keeps it inside Gemini's free quota.

On Gemini's free tier, Google may use the text it receives to improve its products. That's fine for this demo's made-up data, but a real hotel would use a paid key, where it doesn't.

### Booking events (stretch)

`POST /api/events` takes JSON Lines, a JSON array or a single object, and reports what happened to each event:

- `event_id` is a primary key, so a repeated event is a no-op (`duplicate`).
- Each room remembers the time of its latest change. An older event is recorded but not applied (`stale`).
- Bad lines come back as `rejected`, with the reason. They are never dropped silently.

```bash
curl -X POST localhost:8000/api/events --data-binary @events.sample.jsonl
```

With the brief's sample, room 101 ends up dirty with one cleaning task, and 102 stays occupied ([test](backend/tests/test_events.py)).

### Arrivals first (stretch)

Rooms with a guest arriving today sort to the top of each column and carry an "Arriving today" badge.

## API

| | |
|---|---|
| `GET /api/rooms` | Every room with its open tasks and current notes |
| `GET /api/rooms/{number}` | One room |
| `POST /api/rooms/{number}/checkout` | occupied → dirty, opens a cleaning task |
| `POST /api/rooms/{number}/checkin` | ready → occupied |
| `GET /api/staff` | Cleaners |
| `POST /api/tasks/{id}/assign` | `{"staff_id": 1}`, or `null` to unassign |
| `POST /api/tasks/{id}/complete` | Done. For a dirty room's cleaning task, the room becomes ready |
| `POST /api/guest-requests` | `{"text": "...", "room": "101"}`, saved, then parsed |
| `GET /api/guest-requests` | Newest first, each with the tasks and notes it created. Needs the admin sign-in, except `?status=needs_review`. Optional `status`, `q` (text or room), `limit` (max 200) and `before` (id, for the next page). `?status=needs_review` is the review queue |
| `GET /api/guest-requests/counts` | Number of requests in each status (admin) |
| `POST /api/admin/login` · `POST /api/admin/logout` · `GET /api/admin/session` | Admin sign-in with `{"password": "..."}` |
| `POST /api/guest-requests/{id}/resolve` | `{"room_number": "101", "items": [{"kind": "task", "text": "..."}]}` |
| `POST /api/events` | Booking events |
| `GET /api/health` | For the host and an uptime pinger |

Every error is `{"detail": "<one readable sentence>"}`.

## Layout

```
backend/app/   main.py            app, error format, serves the built frontend
               rooms.py           the state machine, room and task routes
               guest_requests.py  save → ask → check → apply, review queue, rate limits
               llm.py             the one model call and its schema
               events.py          booking events
               models.py schemas.py db.py seed.py
backend/tests/ rooms, guest requests (LLM stubbed), events
frontend/src/  Board.tsx RoomSheet.tsx ReviewQueue.tsx GuestPage.tsx AdminPage.tsx  api.ts queries.ts ui.tsx
DESIGN.md      visual design;  PLAN.md  the build plan
```

## Deploy

[render.yaml](render.yaml) describes a Docker web service and a Postgres database, both on Render's free plan and in the same region.

1. On Render, choose **New → Blueprint** and pick this repo.
2. Enter `GEMINI_API_KEY` and `ADMIN_PASSWORD` when asked. The database URL is wired up automatically.
3. On first start the app creates its tables and seeds 10 rooms and 4 cleaners. It never reseeds a database that already has data.

Free limits to know about: the web service sleeps after 15 idle minutes, and the next visit takes about a minute. An uptime pinger on `/api/health` every 10 minutes keeps it awake. The free database expires 30 days after it is created.

## Trade-offs and limits

- **No staff login.** The brief asks for a link anyone can use, so anyone can change the board. Only the admin page, which shows every guest's messages, has a password, and it is one shared password rather than accounts. Real use needs staff accounts.
- **Polling, not push.** A 5-second poll is simple and fine for one hotel. Server-sent events would be the next step.
- **Rate limits are in memory.** That suffices for one instance but resets on restart. More instances would need a shared store such as Redis or Postgres.
- **Notes belong to a stay.** Checking out archives a room's notes, so "skip cleaning today" doesn't outlive the guest who wrote it. Open guest-request tasks stay open until staff close them.
- **Events are facts, not commands.** A booking event sets the room's status, unlike a staff action, which must follow the cycle. If a check-in event arrives for a dirty room, the room becomes occupied and its cleaning task stays open.
- **Tables are created on startup.** There are no migrations. A schema change would need Alembic.
- **Demo data isn't reset.** Reviewers share one board, so it may look different from the seed.
