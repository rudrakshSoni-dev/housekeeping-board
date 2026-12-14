"""The app: API under /api, and the built frontend for everything else."""

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import admin, events, guest_requests, rooms
from .db import Base, SessionLocal, engine
from .seed import seed

# Our own loggers (app.*) at INFO, so model-call timings reach the server log.
logging.basicConfig(format="%(levelname)s:     %(name)s: %(message)s")
logging.getLogger("app").setLevel(logging.INFO)

STATIC_DIR = Path(os.environ.get("STATIC_DIR", Path(__file__).parents[2] / "frontend" / "dist"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    yield


app = FastAPI(title="Housekeeping board", lifespan=lifespan)
app.include_router(rooms.router)
app.include_router(guest_requests.router)
app.include_router(events.router)
app.include_router(admin.router)


# Every error is {"detail": "<one sentence a person can read>"}.
@app.exception_handler(rooms.Conflict)
async def conflict(_: Request, exc: rooms.Conflict):
    return JSONResponse({"detail": str(exc)}, status_code=409)


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, exc: RequestValidationError):
    problem = exc.errors()[0]
    field = str(problem["loc"][-1]) if problem.get("loc") else "request"
    message = problem["msg"].removeprefix("Value error, ")
    return JSONResponse({"detail": f"{field}: {message}"}, status_code=422)


@app.get("/api/health")
def health():
    return {"ok": True}


# The single-page app. Unknown paths outside /api get index.html so /guest works on reload.
if STATIC_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse({"detail": "Not found."}, status_code=404)
        file = (STATIC_DIR / path).resolve()
        if path and file.is_file() and file.is_relative_to(STATIC_DIR.resolve()):
            return FileResponse(file)
        # Browsers must check for a new index.html on every visit, or after a deploy they keep
        # showing the old page and its old scripts. The scripts themselves have hashed names.
        return FileResponse(STATIC_DIR / "index.html", headers={"Cache-Control": "no-cache"})
