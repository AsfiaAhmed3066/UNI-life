"""The daily check-in: sleep, water, movement, mood and screen time."""

from datetime import date, timedelta

from .. import calc, config, storage
from .. import validation as v
from ..dates import days_back
from . import goals as goals_service
from . import insights
from . import settings as settings_service

FIELDS = ("sleep", "exercise", "water", "screen", "mood")
LIMITS = {
    "sleep": ("Sleep", 24, False),
    "exercise": ("Movement", 600, False),
    "water": ("Water", 50, True),
    "screen": ("Screen time", 24, False),
}


def _entry_view(record):
    if record is None:
        return None
    return {"date": record["date"], **{f: record[f] for f in FIELDS}}


def overview(username, day=None):
    data = storage.load_all(username)
    day = v.day(day)
    habits = {h["date"]: h for h in data["habits"]}
    g = data["goals"]

    week = days_back(7)
    series = {f: [habits[d][f] if d in habits else None for d in week] for f in FIELDS}

    def span(offset):
        end = date.today() - timedelta(days=offset)
        return [habits[d] for d in days_back(7, end) if d in habits]

    this_week, last_week = span(0), span(7)
    averages = {}
    for f in FIELDS:
        now = calc.average(this_week, f, skip_zero=(f in ("sleep", "mood")))
        was = calc.average(last_week, f, skip_zero=(f in ("sleep", "mood")))
        averages[f] = {"value": None if now is None else round(now, 2),
                       "previous": None if was is None else round(was, 2)}

    history = sorted(data["habits"], key=lambda h: h["date"], reverse=True)[:21]
    symbol = settings_service.get(username)["currency"]
    return {
        "date": day,
        "entry": _entry_view(habits.get(day)),
        "targets": {"sleep": g["sleep_hours"], "exercise": g["exercise_minutes"],
                    "water": g["water_glasses"], "screen": config.SCREEN_LIMIT_HOURS},
        "week": week,
        "series": series,
        "averages": averages,
        "days_logged": len(this_week),
        "history": [_entry_view(h) for h in history],
        "insights": insights.everything(data, symbol)[:6],
    }


def save_day(username, day, payload):
    """Partial update: only the fields that were sent are changed."""
    day = v.day(day)
    sent = [f for f in FIELDS if f in payload]
    if not sent:
        raise v.ApiError("Nothing to save yet.")

    clean = {}
    for field in sent:
        if payload[field] is None or payload[field] == "":
            clean[field] = None
        elif field == "mood":
            clean[field] = int(v.number(payload[field], "Mood", minimum=1, maximum=5, whole=True))
        else:
            label, maximum, whole = LIMITS[field]
            clean[field] = v.number(payload[field], label, maximum=maximum, whole=whole)

    habits = storage.load(username, "habits")
    habits = storage.merge_days(habits)
    record = next((h for h in habits if h["date"] == day), None)
    if record is None:
        record = {"date": day, **{f: None for f in FIELDS}}
        habits.append(record)
    before = goals_service.snapshot(username)
    record.update(clean)
    if not storage.save(username, "habits", sorted(habits, key=lambda h: h["date"])):
        raise v.ApiError("Couldn't save your check-in.", 500)
    after = goals_service.snapshot(username)
    return {"entry": _entry_view(record), "celebrations": goals_service.celebrations(before, after)}


def delete_day(username, day):
    habits = storage.merge_days(storage.load(username, "habits"))
    kept = [h for h in habits if h["date"] != v.day(day)]
    if len(kept) == len(habits):
        raise v.ApiError("That day isn't logged.", 404)
    if not storage.save(username, "habits", kept):
        raise v.ApiError("Couldn't delete that day.", 500)
    return {"message": "Check-in removed."}
