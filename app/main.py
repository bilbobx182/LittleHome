from __future__ import annotations

import json
import os
import tempfile
import threading
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, Response
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "data"))
DATA_FILE = DATA_DIR / "chores.json"
SCHEDULE_FILE = Path(os.environ.get("SCHEDULE_FILE", ROOT / "config" / "schedule.json"))
HOUSEHOLD_TZ = ZoneInfo(os.environ.get("TZ", "Europe/Dublin"))
USERS = ("CIARAN", "MARY")
LOCK = threading.RLock()

app = FastAPI(title="Little House", docs_url=None, redoc_url=None)
STATIC_ASSETS = {
    "app.js": (ROOT / "app" / "static" / "app.js", "text/javascript"),
    "styles.css": (ROOT / "app" / "static" / "styles.css", "text/css"),
}


class Assignment(BaseModel):
    assigned_to: Literal["CIARAN", "MARY"] | None


def now_local() -> datetime:
    return datetime.now(HOUSEHOLD_TZ)


def monday_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def read_store() -> dict:
    if not DATA_FILE.exists():
        return {"version": 1, "weeks": {}}
    try:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=500, detail="Could not read the chores data file") from exc


def write_store(store: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix="chores-", suffix=".tmp", dir=DATA_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(store, handle, indent=2, ensure_ascii=False)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, DATA_FILE)
        directory_fd = os.open(DATA_DIR, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)


def tasks_for_week(week_start: date) -> list[dict]:
    schedule = json.loads(SCHEDULE_FILE.read_text(encoding="utf-8"))
    tasks: list[dict] = []
    for chore in schedule["chores"]:
        for day_name in chore["days"]:
            weekday = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday").index(day_name)
            task_date = week_start + timedelta(days=weekday)
            tasks.append({
                "id": f"{task_date.isoformat()}:{chore['name'].lower().replace(' ', '-')}",
                "chore": chore["name"],
                "frequency": chore["frequency"],
                "assigned_to": chore.get("assignments", {}).get(day_name),
                "scheduled_date": task_date.isoformat(),
                "completed_at": None,
                "completed_by": None,
            })
    return tasks


def ensure_week(store: dict, week_start: date) -> dict:
    key = week_start.isoformat()
    if key not in store["weeks"]:
        store["weeks"][key] = {"tasks": tasks_for_week(week_start)}
    return store["weeks"][key]


def cook_counts(tasks: list[dict]) -> dict[str, int]:
    return {
        user: sum(1 for task in tasks if task["chore"] == "Cooking" and task["completed_by"] == user)
        for user in USERS
    }


@app.get("/")
async def index() -> HTMLResponse:
    page = (ROOT / "app" / "static" / "index.html").read_text(encoding="utf-8")
    return HTMLResponse(page)


@app.get("/static/{asset_name}")
async def static_asset(asset_name: str) -> Response:
    asset = STATIC_ASSETS.get(asset_name)
    if asset is None:
        raise HTTPException(status_code=404, detail="Asset not found")
    path, media_type = asset
    return Response(content=path.read_bytes(), media_type=media_type)


@app.get("/api/week")
async def get_week(start: date | None = None) -> dict:
    today = now_local().date()
    week_start = monday_of(start or today)
    if week_start > monday_of(today):
        raise HTTPException(status_code=400, detail="Future weeks are not available")
    with LOCK:
        store = read_store()
        key = week_start.isoformat()
        is_current = week_start == monday_of(today)
        week = ensure_week(store, week_start) if is_current else store["weeks"].get(key)
        if week is None:
            week = {"tasks": []}
        elif is_current:
            write_store(store)
        tasks = sorted(week["tasks"], key=lambda task: (task["scheduled_date"], task["chore"]))
        day_tasks = [task for task in tasks if task["scheduled_date"] == today.isoformat()]
        user_totals = {
            user: {
                "assigned": sum(task["assigned_to"] == user for task in tasks),
                "completed": sum(task["completed_by"] == user for task in tasks),
                "cooking": cook_counts(tasks)[user],
            }
            for user in USERS
        }
        return {
            "today": today.isoformat(),
            "week_start": week_start.isoformat(),
            "week_end": (week_start + timedelta(days=6)).isoformat(),
            "current_week": is_current,
            "tasks": tasks,
            "today_tasks": day_tasks,
            "user_totals": user_totals,
            "cooking_target": 3,
            "household_timezone": str(HOUSEHOLD_TZ),
        }


@app.patch("/api/tasks/{task_id}/assignment")
async def set_assignment(task_id: str, assignment: Assignment, start: date | None = None) -> dict:
    today = now_local().date()
    week_start = monday_of(start or today)
    if week_start != monday_of(today):
        raise HTTPException(status_code=403, detail="Past weeks are read-only")
    with LOCK:
        store = read_store()
        week = ensure_week(store, week_start)
        task = next((item for item in week["tasks"] if item["id"] == task_id), None)
        if task is None:
            raise HTTPException(status_code=404, detail="Task not found")
        if task["completed_at"] is not None:
            raise HTTPException(status_code=409, detail="Completed chores keep their original assignment")
        task["assigned_to"] = assignment.assigned_to
        write_store(store)
        return task


@app.post("/api/tasks/{task_id}/complete")
async def complete_task(task_id: str, start: date | None = None) -> dict:
    today = now_local().date()
    week_start = monday_of(start or today)
    if week_start != monday_of(today):
        raise HTTPException(status_code=403, detail="Past weeks are read-only")
    with LOCK:
        store = read_store()
        week = ensure_week(store, week_start)
        task = next((item for item in week["tasks"] if item["id"] == task_id), None)
        if task is None:
            raise HTTPException(status_code=404, detail="Task not found")
        if task["assigned_to"] is None:
            raise HTTPException(status_code=409, detail="Assign this chore before completing it")
        if task["completed_at"] is None:
            task["completed_at"] = now_local().isoformat()
            task["completed_by"] = task["assigned_to"]
            write_store(store)
        return task


