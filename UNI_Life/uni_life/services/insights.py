"""Gentle, rule-based observations. No AI: every insight says why it appeared."""

from datetime import date, timedelta

from .. import calc, config
from ..dates import between, last_days, month_bounds, to_date
from . import goals as goals_service


def _tip(code, tone, icon, title, why, advice):
    return {"code": code, "tone": tone, "icon": icon, "title": title,
            "why": why, "advice": advice}


def patterns(data, symbol="₹", today=None):
    today = today or date.today()
    g = data["goals"]
    out = []
    study_week = last_days(data["study"], 7, today)
    habits_week = last_days(data["habits"], 7, today)
    first, last = month_bounds(today.year, today.month)
    month = between(data["expenses"], first, last)
    study_total = calc.total(study_week, "hours")

    sleep = calc.average(habits_week, "sleep", skip_zero=True)
    if sleep is not None and sleep < config.LOW_SLEEP_HOURS:
        out.append(_tip("low_sleep", "nudge", "moon", "Running low on sleep",
                        f"You're averaging {sleep:.1f} h this week.",
                        "Try going to bed a little earlier tonight. Aim for 7-8 hours."))

    screens = calc.values(habits_week, "screen")
    if screens:
        if sum(screens) > study_total > 0 or (sum(screens) > 0 and study_total == 0):
            out.append(_tip("screen_over_study", "nudge", "phone", "Screens are winning",
                            f"{sum(screens):.1f} h of screen time vs {study_total:.1f} h of study this week.",
                            "Swap one scroll session for a short study block."))
        avg_screen = sum(screens) / len(screens)
        if avg_screen > config.SCREEN_LIMIT_HOURS:
            out.append(_tip("high_screen", "nudge", "phone", "Lots of screen time",
                            f"About {avg_screen:.1f} h a day, above {config.SCREEN_LIMIT_HOURS} h.",
                            "Try a phone-free hour before bed."))

    water = calc.average(habits_week, "water")
    if water is not None and water < config.LOW_WATER_SHARE * g["water_glasses"]:
        out.append(_tip("low_water", "nudge", "drop", "Water is running low",
                        f"{water:.1f} glasses a day against a goal of {g['water_glasses']:g}.",
                        "Keep a bottle on your desk and sip between sessions."))

    logged = [h for h in data["habits"] if h["exercise"] is not None]
    recent = logged[-config.NO_EXERCISE_DAYS:]
    if len(recent) >= config.NO_EXERCISE_DAYS and all(h["exercise"] == 0 for h in recent):
        out.append(_tip("no_exercise", "nudge", "run", "No movement lately",
                        f"Your last {config.NO_EXERCISE_DAYS} check-ins had no exercise.",
                        "Even a 15 minute walk counts."))

    if calc.mood_trend(data["habits"]) == "dropping":
        out.append(_tip("mood_dropping", "nudge", "heart", "Mood has dipped",
                        "Your recent moods are lower than the ones before.",
                        "Be gentle with yourself: rest, call a friend, take a real break."))

    spent = calc.total(month, "amount")
    if len(month) >= config.MIN_EXPENSES_FOR_PATTERN and spent > 0:
        weekend = sum(e["amount"] for e in month
                      if to_date(e["date"]).weekday() in (5, 6))
        if weekend / spent > config.WEEKEND_SHARE_LIMIT:
            out.append(_tip("weekend_spending", "nudge", "bag", "Weekend spender",
                            f"{weekend / spent * 100:.0f}% of this month's spending was on weekends.",
                            "Plan a weekend budget before heading out."))
        by_category = calc.group_sum(month, "category", "amount")
        name, amount = calc.best(by_category)
        if name and amount / spent > config.CATEGORY_SHARE_LIMIT and len(by_category) > 1:
            out.append(_tip("category_heavy", "nudge", "wallet", f"{name} is taking a big share",
                            f"{amount / spent * 100:.0f}% of this month's spending ({calc.money(amount, symbol)}).",
                            "Set a small weekly cap for it and see how it feels."))

    if spent > g["monthly_budget"]:
        out.append(_tip("over_budget", "nudge", "wallet", "Over budget",
                        f"{calc.money(spent, symbol)} spent of {calc.money(g['monthly_budget'], symbol)}.",
                        "Pause the non-essentials until next month."))
    elif spent > 0:
        out.append(_tip("under_budget", "good", "wallet", "Comfortably in budget",
                        f"{calc.money(spent, symbol)} spent of {calc.money(g['monthly_budget'], symbol)}.",
                        "Lovely. Keep it up."))

    streak = calc.study_streak(data["study"], today)
    if streak >= config.STREAK_TARGET:
        out.append(_tip("study_streak", "good", "flame", f"{streak}-day study streak",
                        f"You've studied {streak} days in a row.",
                        "One session today keeps it glowing."))

    days = {r["date"] for r in study_week}
    if len(days) >= 5:
        out.append(_tip("consistent", "good", "sparkle", "Beautifully consistent",
                        f"You studied on {len(days)} of the last 7 days.",
                        "Protect that routine."))

    late = calc.late_night_count(study_week)
    if late >= 2:
        out.append(_tip("late_night", "nudge", "moon", "Late-night sessions",
                        f"{late} sessions this week started after {config.LATE_NIGHT_START_HOUR}:00.",
                        "Nudge them earlier so sleep doesn't pay for it."))

    before = between(data["study"], today - timedelta(days=13), today - timedelta(days=7))
    before_total = calc.total(before, "hours")
    if before_total > 0 and study_total < config.STUDY_DROP_SHARE * before_total:
        out.append(_tip("study_drop", "nudge", "book", "Study time is dipping",
                        f"{calc.duration_text(study_total)} this week vs {calc.duration_text(before_total)} the week before.",
                        "One short session a day will get you back on track."))
    return out


def connections(data, today=None):
    """'You study more after good sleep' style findings. Needs a few days of data."""
    today = today or date.today()
    out = []
    habits = [h for h in data["habits"] if to_date(h["date"]) >= today - timedelta(days=60)]
    hours = calc.group_sum(data["study"], "date", "hours")

    rested = [hours.get(h["date"], 0) for h in habits if h["sleep"] and h["sleep"] >= 7]
    tired = [hours.get(h["date"], 0) for h in habits if h["sleep"] and 0 < h["sleep"] < 7]
    if len(rested) >= 3 and len(tired) >= 3:
        a, b = sum(rested) / len(rested), sum(tired) / len(tired)
        if a - b >= 0.4:
            out.append(_tip("sleep_study", "info", "moon", "Sleep powers your study",
                            f"On days with 7+ h of sleep you study {calc.duration_text(a - b)} more.",
                            "Protect your bedtime on busy weeks."))

    moved = [h["mood"] for h in habits if h["mood"] and (h["exercise"] or 0) > 0]
    still = [h["mood"] for h in habits if h["mood"] and h["exercise"] == 0]
    if len(moved) >= 3 and len(still) >= 3:
        a, b = sum(moved) / len(moved), sum(still) / len(still)
        if a - b >= 0.4:
            out.append(_tip("move_mood", "info", "run", "Movement lifts your mood",
                            f"Mood averages {a:.1f} on active days vs {b:.1f} on rest days.",
                            "A short walk is a great reset."))

    by_weekday = {}
    for day, h in calc.group_sum(data["study"], "date", "hours").items():
        by_weekday.setdefault(to_date(day).weekday(), []).append(h)
    if sum(len(v) for v in by_weekday.values()) >= 6 and len(by_weekday) >= 3:
        names = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"]
        top = max(by_weekday, key=lambda k: sum(by_weekday[k]) / len(by_weekday[k]))
        avg = sum(by_weekday[top]) / len(by_weekday[top])
        out.append(_tip("best_day", "info", "sparkle", f"{names[top]} are your power day",
                        f"You average {calc.duration_text(avg)} of study on {names[top].lower()}.",
                        "Save your hardest subject for then."))
    return out


def everything(data, symbol="₹", today=None):
    found = patterns(data, symbol, today) + connections(data, today)
    order = {"nudge": 0, "info": 1, "good": 2}
    found.sort(key=lambda t: order[t["tone"]])
    return found


def best_tip(data, symbol="₹"):
    found = patterns(data, symbol)
    nudges = [t for t in found if t["tone"] == "nudge"]
    return (nudges or found or [None])[0]


# ------------------------------------------------------------ score
def score(data, today=None):
    """Balance score out of 100 for the last 7 days (same recipe as before)."""
    today = today or date.today()
    g = data["goals"]
    week_days = [(today - timedelta(days=n)).isoformat() for n in range(7)]
    study_week = last_days(data["study"], 7, today)
    habits_week = last_days(data["habits"], 7, today)
    first, last = month_bounds(today.year, today.month)
    spent = calc.total(between(data["expenses"], first, last), "amount")

    def fraction(value, goal):
        return min(1, value / goal) if value is not None and goal else 0

    study_f = fraction(calc.total(study_week, "hours") / 7, g["study_hours"])
    sleep_f = fraction(calc.average(habits_week, "sleep", skip_zero=True), g["sleep_hours"])
    exercise_f = fraction(calc.average(habits_week, "exercise"), g["exercise_minutes"])

    study_days = calc.group_sum(study_week, "date", "hours")
    met = sum(1 for d in week_days if study_days.get(d, 0) >= g["study_hours"])
    for field, key in (("sleep", "sleep_hours"), ("exercise", "exercise_minutes"), ("water", "water_glasses")):
        per_day = calc.group_sum(habits_week, "date", field)
        met += sum(1 for d in week_days if per_day.get(d, 0) >= g[key])
    goals_f = met / 28

    avg_screen = calc.average(habits_week, "screen")
    if avg_screen is None:
        screen_f = 0
    else:
        screen_f = 1 if avg_screen <= config.SCREEN_LIMIT_HOURS else config.SCREEN_LIMIT_HOURS / avg_screen
    budget_f = 1 if spent <= g["monthly_budget"] else g["monthly_budget"] / spent

    parts = {"Study": study_f, "Sleep": sleep_f, "Exercise": exercise_f,
             "Goals": goals_f, "Screen time": screen_f, "Budget": budget_f}
    breakdown, total = [], 0
    for name, possible in config.SCORE_WEIGHTS.items():
        earned = possible * parts[name]
        breakdown.append({"name": name, "earned": round(earned, 1), "possible": possible,
                          "percent": round(parts[name] * 100)})
        total += earned
    return int(round(total)), breakdown


def score_message(value):
    if value >= 85:
        return "An excellent week"
    if value >= 70:
        return "A great week"
    if value >= 50:
        return "Good progress"
    if value >= 30:
        return "Getting started"
    return "A fresh start. You've got this"
