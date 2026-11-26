"""Daily targets, the monthly budget, badges and celebrations."""

from datetime import date

from .. import calc, config, storage
from ..dates import between, last_days, month_bounds
from ..validation import ApiError, number

LABELS = {key: (label, unit, biggest) for key, label, unit, biggest in config.GOAL_INFO}


def current_values(data, today=None):
    today = today or date.today()
    day = lambda records: between(records, today, today)
    habits = day(data["habits"])
    first, last = month_bounds(today.year, today.month)
    return {
        "study_hours": calc.total(day(data["study"]), "hours"),
        "sleep_hours": calc.total(habits, "sleep"),
        "exercise_minutes": calc.total(habits, "exercise"),
        "water_glasses": calc.total(habits, "water"),
        "monthly_budget": calc.total(between(data["expenses"], first, last), "amount"),
    }


def progress(data, today=None):
    """One dict per goal. The budget counts how much room is LEFT."""
    now = current_values(data, today)
    out = []
    for key, label, unit, biggest in config.GOAL_INFO:
        target, current = data["goals"][key], now[key]
        if key == "monthly_budget":
            percent = max(0, (target - current) / target * 100) if target else 0
        else:
            percent = min(100, current / target * 100) if target else 0
        out.append({"key": key, "label": label, "unit": unit, "current": current,
                    "target": target, "percent": round(percent, 1), "max": biggest,
                    "done": key != "monthly_budget" and current >= target})
    return out


def daily(progress_list):
    return [p for p in progress_list if p["key"] in config.DAILY_GOAL_KEYS]


def overall(progress_list):
    items = daily(progress_list)
    return round(sum(p["percent"] for p in items) / len(items)) if items else 0


def snapshot(username):
    """{goal key: reached?}, used to spot goals that were just completed."""
    items = progress(storage.load_all(username))
    reached = {p["key"]: p["done"] for p in daily(items)}
    reached["all"] = all(reached.values())
    return reached


def celebrations(before, after):
    names = {key: LABELS[key][0] for key in config.DAILY_GOAL_KEYS}
    found = []
    for key, now in after.items():
        if now and not before.get(key):
            found.append({"key": key,
                          "label": "Every goal today!" if key == "all" else f"{names[key]} goal"})
    return found


def update(username, payload):
    values = storage.load_goals(username)
    for key, label, unit, biggest in config.GOAL_INFO:
        if key in payload:
            values[key] = number(payload[key], label, allow_zero=False, maximum=biggest)
    if not storage.save_goals(username, values):
        raise ApiError("Couldn't save your goals.", 500)
    return values


def badges(data, today=None):
    today = today or date.today()
    study, habits, goals = data["study"], data["habits"], data["goals"]
    streak = calc.study_streak(study, today)
    week = last_days(habits, 7, today)
    exercise_days = sum(1 for h in week if (h["exercise"] or 0) > 0)
    first, last = month_bounds(today.year, today.month)
    month = between(data["expenses"], first, last)
    spent = calc.total(month, "amount")
    items = progress(data, today)
    water = next(p for p in items if p["key"] == "water_glasses")
    sleep_avg = calc.average(week, "sleep", skip_zero=True)
    return [
        {"key": "first", "name": "First page", "hint": "Log your first study session",
         "earned": len(study) >= 1},
        {"key": "streak3", "name": "Three in a row", "hint": "Study 3 days in a row",
         "earned": streak >= 3},
        {"key": "streak7", "name": "Full week", "hint": "Study 7 days in a row",
         "earned": calc.best_streak(study) >= 7},
        {"key": "bookworm", "name": "Bookworm", "hint": "Reach 20 hours of study",
         "earned": calc.total(study, "hours") >= 20},
        {"key": "rested", "name": "Well rested", "hint": "Average your sleep goal for a week",
         "earned": sleep_avg is not None and sleep_avg >= goals["sleep_hours"]},
        {"key": "active", "name": "On the move", "hint": "Move on 4+ days in a week",
         "earned": exercise_days >= 4},
        {"key": "hydrated", "name": "Water lily", "hint": "Hit your water goal today",
         "earned": water["done"]},
        {"key": "budget", "name": "Penny wise", "hint": "Stay in budget with 3+ expenses",
         "earned": len(month) >= 3 and spent <= goals["monthly_budget"]},
        {"key": "allgoals", "name": "Golden day", "hint": "Complete every daily goal",
         "earned": overall(items) >= 100},
    ]
