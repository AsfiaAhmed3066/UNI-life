"""Shared maths and formatting. Pure functions: lists in, numbers out."""

import hashlib
import json
from datetime import date, timedelta

from . import config
from .dates import iso, to_date
from .validation import ApiError


# ------------------------------------------------------------ basics
def values(records, field):
    return [r[field] for r in records if r.get(field) is not None]


def total(records, field):
    return sum(values(records, field))


def average(records, field, skip_zero=False):
    found = [v for v in values(records, field) if not (skip_zero and v == 0)]
    return sum(found) / len(found) if found else None


def group_sum(records, key, field):
    out = {}
    for record in records:
        if record.get(field) is None:
            continue
        out[record[key]] = out.get(record[key], 0) + record[field]
    return out


def best(totals):
    top_key, top_value = None, 0
    for key, value in totals.items():
        if value > top_value:
            top_key, top_value = key, value
    return top_key, top_value


# ------------------------------------------------------------ text
def duration_text(hours):
    minutes = int(round((hours or 0) * 60))
    if minutes < 60:
        return f"{minutes} min"
    h, m = divmod(minutes, 60)
    return f"{h} h {m} min" if m else f"{h} h"


def money(amount, symbol="₹"):
    amount = amount or 0
    if float(amount).is_integer():
        return f"{'-' if amount < 0 else ''}{symbol}{abs(int(amount)):,}"
    return f"{'-' if amount < 0 else ''}{symbol}{abs(amount):,.2f}"


def one_decimal(value, unit=""):
    if value is None:
        return "no data"
    return f"{value:.1f} {unit}".strip()


# ------------------------------------------------------------ study streaks
def study_days(study):
    return {r["date"] for r in study if r["hours"] > 0}


def study_streak(study, today=None):
    today = today or date.today()
    days = study_days(study)
    cursor = today if iso(today) in days else today - timedelta(days=1)
    streak = 0
    while iso(cursor) in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def best_streak(study):
    days = sorted(to_date(d) for d in study_days(study))
    best_run = run = 0
    previous = None
    for day in days:
        run = run + 1 if previous and (day - previous).days == 1 else 1
        best_run = max(best_run, run)
        previous = day
    return best_run


def late_night_count(study):
    count = 0
    for record in study:
        start = record["start_time"]
        if not start:
            continue
        try:
            hour = int(start[:2])
        except ValueError:
            continue
        if hour >= config.LATE_NIGHT_START_HOUR or hour < config.LATE_NIGHT_END_HOUR:
            count += 1
    return count


def mood_trend(habits):
    entries = [h for h in sorted(habits, key=lambda h: h["date"]) if h.get("mood")][-6:]
    if len(entries) < 4:
        return "not enough data"
    half = len(entries) // 2
    older, newer = average(entries[:half], "mood"), average(entries[-half:], "mood")
    if newer - older >= 0.5:
        return "improving"
    if older - newer >= 0.5:
        return "dropping"
    return "steady"


def is_pomodoro(record):
    return record.get("notes", "").lower().startswith("pomodoro")


# ------------------------------------------------------------ row ids
# The CSV files have no id column, so a row is identified by its position
# plus a fingerprint. If the file changed in between, the edit is refused.
def record_id(index, record):
    raw = json.dumps(record, sort_keys=True, default=str).encode("utf-8")
    return f"{index}-{hashlib.sha1(raw).hexdigest()[:8]}"


def find_index(records, rid):
    try:
        index = int(str(rid).split("-")[0])
    except ValueError:
        raise ApiError("That entry isn't valid.", 400)
    if index < 0 or index >= len(records) or record_id(index, records[index]) != rid:
        raise ApiError("That entry changed or no longer exists. Please refresh.", 409)
    return index


def with_ids(records):
    """Records with an id, newest first (same-day rows: latest entry first)."""
    rows = []
    for index, record in enumerate(records):
        row = dict(record)
        row["id"] = record_id(index, record)
        rows.append((record["date"], index, row))
    rows.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [row for _, _, row in rows]
