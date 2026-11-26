"""Everything the Today page needs, in one call."""

import calendar
from datetime import date

from .. import calc, config, storage
from ..dates import between, iso, month_bounds, parse_month, shift_month, to_date, today_iso
from . import goals as goals_service
from . import insights, milestones
from . import settings as settings_service


def overview(username):
    data = storage.load_all(username)
    s = settings_service.get(username)
    items = goals_service.progress(data)
    dailies = goals_service.daily(items)
    budget_item = next(p for p in items if p["key"] == "monthly_budget")

    today = today_iso()
    entry = next((h for h in data["habits"] if h["date"] == today), None)
    history = calc.with_ids(data["study"])
    last = None
    if history:
        row = history[0]
        last = {"subject": row["subject"], "date": row["date"], "text": calc.duration_text(row["hours"]),
                "start_time": row["start_time"], "pomodoro": calc.is_pomodoro(row)}

    tip = insights.best_tip(data, s["currency"])
    spent = budget_item["current"]
    return {
        "name": s["profile"]["display_name"] or username,
        "avatar": s["profile"]["avatar"],
        "focus": settings_service.todays_focus(s),
        "goals": dailies,
        "overall": goals_service.overall(items),
        "streak": calc.study_streak(data["study"]),
        "study_today": round(next(p["current"] for p in dailies if p["key"] == "study_hours"), 4),
        "last_session": last,
        "habits": {f: (entry[f] if entry else None) for f in ("sleep", "exercise", "water", "screen", "mood")},
        "checked_in": bool(entry and any(entry[f] is not None for f in ("sleep", "exercise", "water", "screen", "mood"))),
        "quote": config.QUOTES[date.today().toordinal() % len(config.QUOTES)],
        "tip": tip,
        "upcoming": milestones.upcoming(username, 3),
        "categories": s["categories"],
        "currency": s["currency"],
        "budget": {"spent": round(spent, 2), "budget": budget_item["target"],
                   "left": round(budget_item["target"] - spent, 2)},
        "targets": {"sleep": data["goals"]["sleep_hours"], "exercise": data["goals"]["exercise_minutes"],
                    "water": data["goals"]["water_glasses"], "screen": config.SCREEN_LIMIT_HOURS},
        "calendar": month_view(username, None, data, s),
    }


def month_view(username, month_text=None, data=None, settings=None):
    data = data or storage.load_all(username)
    settings = settings or settings_service.get(username)
    year, month = parse_month(month_text)
    first, last = month_bounds(year, month)
    today = date.today()
    start_monday = settings["study"]["week_starts"] == "mon"
    cal = calendar.Calendar(firstweekday=0 if start_monday else 6)
    prev_y, prev_m = shift_month(year, month, -1)
    next_y, next_m = shift_month(year, month, 1)

    def days_of(records, field=None):
        return sorted({to_date(r["date"]).day for r in between(records, first, last)
                       if field is None or r.get(field)})

    return {
        "label": first.strftime("%B %Y"),
        "month": f"{year:04d}-{month:02d}",
        "prev": f"{prev_y:04d}-{prev_m:02d}",
        "next": f"{next_y:04d}-{next_m:02d}",
        "offset": (first.weekday() if start_monday else (first.weekday() + 1) % 7),
        "days": last.day,
        "today": today.day if (year, month) == (today.year, today.month) else None,
        "week_starts": "mon" if start_monday else "sun",
        "study": days_of(data["study"]),
        "checkin": days_of(data["habits"]),
        "due": {str(k): v for k, v in milestones.due_by_day(username, year, month).items()},
    }
