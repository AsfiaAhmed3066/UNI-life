"""Weekly and monthly reports: preview on screen, download as TXT or CSV."""

import csv
import io
from datetime import date, timedelta

from .. import calc, storage
from ..dates import between, last_days, month_bounds, today_iso
from ..validation import ApiError
from . import goals as goals_service
from . import insights
from . import settings as settings_service

PERIODS = {"week": "Last 7 days", "month": "This month"}


def _slice(records, period, today):
    if period == "week":
        return last_days(records, 7, today)
    first, last = month_bounds(today.year, today.month)
    return between(records, first, last)


def build_sections(data, period, symbol, today=None):
    today = today or date.today()
    study = _slice(data["study"], period, today)
    habits = _slice(data["habits"], period, today)
    expenses = _slice(data["expenses"], period, today)
    days = 7 if period == "week" else today.day

    by_subject = calc.group_sum(study, "subject", "hours")
    top_subject, top_hours = calc.best(by_subject)
    study_days = {r["date"] for r in study}
    done = sum(1 for r in study if r["assignment_done"] == "yes")
    study_rows = [
        ("Total study time", calc.duration_text(calc.total(study, "hours"))),
        ("Study sessions", len(study)),
        ("Assignments completed", f"{done} of {len(study)}"),
        ("Most studied subject", f"{top_subject} ({calc.duration_text(top_hours)})" if top_subject else "no sessions yet"),
        ("Average per study day", calc.duration_text(calc.total(study, "hours") / len(study_days) if study_days else 0)),
        ("Study streak", f"{calc.study_streak(data['study'])} day(s)"),
    ]

    life_rows = [
        ("Days checked in", len(habits)),
        ("Average sleep", calc.one_decimal(calc.average(habits, "sleep", skip_zero=True), "h")),
        ("Average screen time", calc.one_decimal(calc.average(habits, "screen"), "h")),
        ("Average movement", calc.one_decimal(calc.average(habits, "exercise"), "min")),
        ("Average water", calc.one_decimal(calc.average(habits, "water"), "glasses")),
        ("Average mood", calc.one_decimal(calc.average(habits, "mood", skip_zero=True), "/ 5")),
        ("Mood trend", calc.mood_trend(data["habits"])),
    ]

    spent = calc.total(expenses, "amount")
    top_cat, top_cat_amount = calc.best(calc.group_sum(expenses, "category", "amount"))
    top_day, top_day_amount = calc.best(calc.group_sum(expenses, "date", "amount"))
    first, last = month_bounds(today.year, today.month)
    month_spent = calc.total(between(data["expenses"], first, last), "amount")
    budget = data["goals"]["monthly_budget"]
    expense_rows = [
        ("Total spent", calc.money(spent, symbol)),
        ("Number of expenses", len(expenses)),
        ("Biggest category", f"{top_cat} ({calc.money(top_cat_amount, symbol)})" if top_cat else "no expenses yet"),
        ("Biggest spending day", f"{top_day} ({calc.money(top_day_amount, symbol)})" if top_day else "no expenses yet"),
        ("Average per expense", calc.money(calc.average(expenses, "amount") or 0, symbol)),
        ("Average per day", calc.money(spent / days, symbol)),
        ("Budget left this month", calc.money(budget - month_spent, symbol)),
    ]

    progress = goals_service.progress(data, today)
    goal_rows = []
    for item in progress:
        if item["key"] == "monthly_budget":
            text = f"{calc.money(item['current'], symbol)} of {calc.money(item['target'], symbol)} spent"
        else:
            text = f"{item['current']:g} / {item['target']:g} {item['unit']}"
        goal_rows.append((item["label"], f"{text} ({item['percent']:.0f}%)"))
    goal_rows.append(("Overall today", f"{goals_service.overall(progress)}%"))

    score, breakdown = insights.score(data, today)
    score_rows = [("Balance score", f"{score} / 100"), ("Verdict", insights.score_message(score))]
    score_rows += [(b["name"], f"{b['earned']} / {b['possible']}") for b in breakdown]

    tips = []
    for number, tip in enumerate(insights.everything(data, symbol, today), 1):
        tips.append((f"Note {number}", f"{tip['title']}. {tip['advice']}"))
        tips.append(("  Because", tip["why"]))
    if not tips:
        tips = [("Note 1", "Keep logging. Patterns appear after a few days.")]

    return [("Study", study_rows), ("Lifestyle", life_rows), ("Spending", expense_rows),
            ("Goals today", goal_rows), ("Balance score", score_rows), ("Gentle notes", tips)]


def _check(period):
    if period not in PERIODS:
        raise ApiError("Pick the last 7 days or this month.")
    return period


def title(username, period):
    kind = "Weekly" if period == "week" else "Monthly"
    return f"UNI Life {kind} Report - {username} - {today_iso()}"


def preview(username, period):
    period = _check(period)
    data = storage.load_all(username)
    symbol = settings_service.get(username)["currency"]
    sections = build_sections(data, period, symbol)
    score, breakdown = insights.score(data)
    return {
        "period": period,
        "period_label": PERIODS[period],
        "title": title(username, period),
        "sections": [{"title": t, "rows": [{"label": l.strip(), "value": str(v)} for l, v in rows]}
                     for t, rows in sections],
        "score": score,
        "score_message": insights.score_message(score),
        "breakdown": breakdown,
        "insights": insights.everything(data, symbol),
    }


def as_text(username, period):
    period = _check(period)
    data = storage.load_all(username)
    symbol = settings_service.get(username)["currency"]
    lines = [title(username, period), "=" * 50, ""]
    for name, rows in build_sections(data, period, symbol):
        lines += [name.upper(), "-" * len(name)]
        lines += [f"{label}: {value}" for label, value in rows]
        lines.append("")
    return "\n".join(lines)


def as_csv(username, period):
    period = _check(period)
    data = storage.load_all(username)
    symbol = settings_service.get(username)["currency"]
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["section", "item", "value"])
    for name, rows in build_sections(data, period, symbol):
        for label, value in rows:
            writer.writerow([name, label.strip(), value])
    return buffer.getvalue()
