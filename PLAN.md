# Plan: housekeeping board MVP

A small housekeeping product for a hotel: a board of rooms, an API behind it,
and one AI feature that turns guest requests into tasks. The brief is at
heybutler.io/join/intern-exercise. Visual design is in [DESIGN.md](DESIGN.md).

**What the review looks for:** it works end to end from a public link, the
interface and code show taste (calm UI, every loading, empty and error state
handled, a clean API), there is restraint, there are a few useful tests, and the
write-up is honest. The AI feature has one hard rule: nothing gets silently lost
or invented. Build less, and make it solid.

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | **FastAPI + SQLAlchemy + Pydantic**, Python 3.12 | The brief prefers Python. Pydantic gives validation and clear error messages. |
| DB | SQLite locally, **Postgres in production**, chosen by `DATABASE_URL` | Same code in both places. Free hosts often wipe local disk. |
| Frontend | **React + Vite + TypeScript**, TanStack Query, **Tailwind v3.4** | TanStack Query handles loading, error and refetch states. Tailwind v3.4's default palette matches the design reference exactly (see DESIGN.md). |
| LLM | Google Gen AI SDK (Gemini), with JSON output constrained to a schema and validated by Pydantic | The response is a typed object, so there is no JSON to parse out of free text. The free tier keeps the public link free to run. |
| Deploy | **One service:** FastAPI serves the built SPA plus `/api/*` | One URL, no CORS, nothing for reviewers to set up. |

## 2. Data model

```
rooms          number (PK, "101"), status: occupied|dirty|ready,
               arriving_today: bool, last_event_at: timestamp|null
staff          id, name                           -- seed 4 cleaners
tasks          id, room_number, kind: cleaning|guest_request,
               description, status: open|done, assignee_id|null,
               guest_request_id|null, created_at, completed_at
notes          id, room_number, text, guest_request_id, created_at
guest_requests id, room_hint|null, raw_text, status: processed|needs_review,
               review_reason|null, llm_output (json)|null, created_at
events         event_id (PK), room_number, type, occurred_at, applied: bool   -- stretch
```

The state machine lives in one function, in one file:
- `checkout`: occupied → dirty, and create a cleaning task
- completing the cleaning task: dirty → ready
- `checkin`: ready → occupied

Any other transition returns **409** with a clear message, for example
`"Room 103 is dirty; only occupied rooms can be checked out."`

## 3. API

```
GET  /api/rooms                         rooms + open tasks + notes (board payload)
GET  /api/rooms/{number}
POST /api/rooms/{number}/checkout
POST /api/rooms/{number}/checkin
GET  /api/staff
POST /api/tasks/{id}/assign             {staff_id}
POST /api/tasks/{id}/complete           ("Mark cleaned" calls this)
POST /api/guest-requests                {text, room?}: saved first, then parsed
GET  /api/guest-requests?status=needs_review
POST /api/guest-requests/{id}/resolve   staff confirm or edit the room and items
POST /api/events                        JSONL or JSON array (stretch)
GET  /api/health
```

"Mark cleaned" completes the room's open cleaning task rather than setting the
status directly, so there is only one path to `ready`.

## 4. AI feature

Each step exists so that nothing is lost or invented.

1. **Save the raw text first**, before calling the LLM. If anything fails later,
   the request still exists.
2. **Call the LLM with a strict schema:**
   ```python
   class Item(BaseModel):
       kind: Literal["task", "note"]     # "extra towels" → task, "skip cleaning today" → note
       text: str                          # short, staff-facing
       quote: str                         # exact span from the guest's message
   class Parsed(BaseModel):
       room_number: str | None
       items: list[Item]
       unclear: bool
       unclear_reason: str | None
   ```
3. **Validate in code; don't trust the model.** The request goes to
   `needs_review` if any of these is true:
   - the room is missing or isn't a real room
   - the model says `unclear`
   - there are zero items
   - **any `quote` isn't in the raw text** (this catches invented items)
   - the API call errors or times out
4. If it passes, create the tasks and notes, linked to the request. They appear
   on the board.
5. **Review queue:** the board shows a banner like "2 guest requests need
   review". It opens the original text, the reason, and the model's suggestion.
   Staff fix the room or items and confirm in one tap.

**Model:** Gemini `gemini-3.8-flash` on the free tier, overridable with
`LLM_MODEL`. It is fast and cheap enough for this task.

**Protecting the API key on a public link:**
- a daily cap of 300 model calls in total, inside the free quota
- a 500-character cap per request
- simple per-IP rate limiting

The guest side is a `/guest` page with a room field and a textarea, linked from
the board as "Try a guest request".

## 5. Frontend (phone first)

- **Board:** three sections (Occupied / Dirty / Ready) with counts. On a phone,
  sticky tabs show one status at a time. On desktop, three columns. A room card
  shows:
  - the room number, large
  - a status pill
  - at most two badges: assignee, open guest requests, or "Arriving today"
- **Room details:** a bottom sheet. Its main button depends on the state:
  **Check out** (occupied), **Mark cleaned** (dirty), **Check in** (ready).
  Cleaner chips assign with one tap. Tasks and notes are listed below.
- **States:**
  - skeleton cards while loading
  - a calm empty line ("No rooms to clean")
  - an error banner with Try again
  - buttons that show a spinner and are disabled while in flight
  - a toast when an action fails
- Poll `/api/rooms` every ~5 s so tasks from guest requests appear without a
  refresh. WebSockets would be overkill here.
- No login, settings or dark mode.

**Judgment call:** the brief lists three room actions, but without **Check in**
ready rooms never return to occupied and the demo can't loop. The events
stretch goal needs check-in anyway, so it's included.

## 6. Stretch goals (only once the core is solid)

1. **Messy events** (about 45 min):
   - `event_id` is a primary key, so a repeated event is a no-op.
   - Each room stores `last_event_at`. An event is applied only if its
     `occurred_at` is later; older ones are recorded but ignored.
   - Sample file: room 101 ends up dirty with one task, and room 102 stays
     occupied because its 09:00 checkout is older than its 14:00 check-in.
2. **Arrivals first** (about 15 min): sort each section by `arriving_today`,
   then by room number. Seed 2–3 rooms with an arrival today.

## 7. Tests (pytest + FastAPI TestClient)

- Checkout → dirty plus exactly one cleaning task; complete → ready
- An invalid transition returns 409 with a helpful message
- An unknown room returns 404
- Guest requests, with the LLM mocked:
  - a valid parse creates tasks and notes
  - an unknown room goes to `needs_review`
  - an LLM exception goes to `needs_review` with the raw text kept
  - an invented quote goes to `needs_review`
- Events: the sample file gives the expected end state (stretch)

## 8. Layout

```
backend/app/  main.py  db.py  models.py  schemas.py  seed.py
              rooms.py (state machine)  guest_requests.py  llm.py  events.py
backend/tests/
frontend/src/ api.ts  Board.tsx  RoomSheet.tsx  ReviewQueue.tsx  GuestPage.tsx
Dockerfile    (multi-stage: build frontend, then serve with uvicorn)
README.md     (run locally in 3 commands)
```

## 9. Deployment

- One Docker service on **Render** (or Railway or Koyeb) plus a free **Neon**
  Postgres.
- `GEMINI_API_KEY` is set as an environment variable, never in the repo or
  the frontend.
- Free tiers often sleep when idle. Add an uptime pinger on `/api/health`, or
  use a host that doesn't sleep.
- Seed on startup only if the database is empty.
- Check current free-tier limits before choosing. The link must stay up for at
  least two weeks.

## 10. Schedule (one sprint, 5–6 hours)

| Clock | Work | Time |
|---|---|---|
| 0:00–0:20 | Scaffold backend + frontend, Dockerfile, deploy a hello-world to the host | 20m |
| 0:20–1:30 | Models, state machine, API, seed, core tests | 70m |
| 1:30–3:00 | Board, room sheet, all states, mobile polish | 90m |
| 3:00–4:15 | Guest request, LLM, validation, review queue, mocked tests | 75m |
| 4:15–4:45 | Redeploy with Postgres, test on a real phone | 30m |
| 4:45–5:15 | Demo video and note | 30m |
| 5:15–6:00 | Buffer: fixes first, then stretch goals (arrivals first fits; events only if everything is green) | 45m |

**Rules for a single sitting:**
- Deploy in the first 20 minutes. There is no next day to absorb hosting surprises.
- If a block overruns by more than 15 minutes, cut scope inside it (mobile
  polish, extra tests) rather than borrowing from the LLM or deploy blocks.
- Commit at the end of every block so there is always a working version to ship.

## 11. Submission

**Demo video (under 5 min):**
1. The board on a phone
2. Check out 101 → it moves to Dirty with a task
3. Assign a cleaner → Mark cleaned → Ready
4. Guest request "extra towels, skip cleaning today" → a task and a note appear
   on the room
5. A vague request → the review queue → resolve it
6. Briefly show the events test and the code structure

**Note:**
- Decisions: the quote check, saving raw text first, Postgres, check-in
- What's next: auth, real-time push, integration with a hotel property
  management system (PMS)
- How AI tools were used, honestly

**Interview:** be ready to explain every file and to make a small change live.
Keeping the state machine in one place makes that easy.
