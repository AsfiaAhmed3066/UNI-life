"""Friendly input checks and the error type the API understands."""

import math
from datetime import date, datetime

from .dates import to_date, iso, today_iso


class ApiError(Exception):
    def __init__(self, message, status=400, **extra):
        super().__init__(message)
        self.message, self.status, self.extra = message, status, extra


def text(value, label, required=False, max_length=200):
    cleaned = "" if value is None else " ".join(str(value).split())
    if required and not cleaned:
        raise ApiError(f"{label} can't be empty.")
    if len(cleaned) > max_length:
        raise ApiError(f"{label} is too long (max {max_length} characters).")
    return cleaned


def number(value, label, minimum=0, maximum=None, allow_zero=True, whole=False):
    raw = "" if value is None else str(value).strip()
    if raw == "":
        raise ApiError(f"{label}: please enter a number.")
    try:
        result = float(raw)
    except ValueError:
        raise ApiError(f"{label}: please enter a number using digits.")
    if not math.isfinite(result):
        raise ApiError(f"{label}: that isn't a usable number.")
    if whole:
        if not result.is_integer():
            raise ApiError(f"{label}: please use a whole number.")
        result = int(result)
    if result < 0:
        raise ApiError(f"{label}: negative numbers aren't allowed.")
    if result == 0 and not allow_zero:
        raise ApiError(f"{label}: it needs to be more than 0.")
    if result < minimum:
        raise ApiError(f"{label}: it needs to be at least {minimum:g}.")
    if maximum is not None and result > maximum:
        raise ApiError(f"{label}: it can be at most {maximum:g}.")
    return result


def day(value, label="Date", allow_future=False):
    raw = "" if value is None else str(value).strip()
    if not raw:
        return today_iso()
    parsed = to_date(raw)
    if parsed is None:
        raise ApiError(f"{label}: please pick a valid date.")
    if parsed.year < 2000:
        raise ApiError(f"{label}: that date is too far in the past.")
    if parsed > date.today() and not allow_future:
        raise ApiError(f"{label}: that date is in the future.")
    return iso(parsed)


def clock(value, label="Start time"):
    raw = "" if value is None else str(value).strip()
    if not raw:
        return ""
    try:
        return datetime.strptime(raw, "%H:%M").strftime("%H:%M")
    except ValueError:
        raise ApiError(f"{label}: please use HH:MM, e.g. 21:30.")


def choice(value, options, label):
    if value not in options:
        raise ApiError(f"{label}: please choose one of the available options.")
    return value


def flag(value):
    if isinstance(value, str):
        return value.strip().lower() in ("yes", "true", "y", "1", "on")
    return bool(value)
