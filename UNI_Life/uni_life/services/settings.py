"""Per-person preferences: profile, theme, currency, categories, timers."""

import copy
import re

from .. import config, storage
from ..dates import today_iso
from ..validation import ApiError, choice, flag, number, text


def _merge(base, extra):
    for key, value in extra.items():
        if isinstance(value, dict) and isinstance(base.get(key), dict):
            _merge(base[key], value)
        elif key in base:
            base[key] = value
    return base


def get(username):
    merged = copy.deepcopy(config.DEFAULT_SETTINGS)
    stored = storage.read_json(storage.user_path(username, "settings"), {})
    if isinstance(stored, dict):
        _merge(merged, stored)
    if not merged["categories"]:
        merged["categories"] = copy.deepcopy(config.DEFAULT_CATEGORIES)
    return merged


def put(username, settings):
    if not storage.write_json(storage.user_path(username, "settings"), settings):
        raise ApiError("Couldn't save your settings.", 500)


def public(username):
    """What the browser needs on every page."""
    s = get(username)
    s["username"] = username
    return s


def update(username, patch):
    """Apply a partial update. Only known keys are accepted and checked."""
    s = get(username)

    if "theme" in patch:
        s["theme"] = choice(patch["theme"], config.THEMES, "Theme")
    if "currency" in patch:
        s["currency"] = choice(patch["currency"], config.CURRENCIES, "Currency")

    if "profile" in patch:
        p = patch["profile"] or {}
        if "display_name" in p:
            s["profile"]["display_name"] = text(p["display_name"], "Name", max_length=24)
        if "avatar" in p:
            s["profile"]["avatar"] = choice(p["avatar"], config.AVATARS, "Avatar")

    if "study" in patch:
        p = patch["study"] or {}
        if "default_subject" in p:
            s["study"]["default_subject"] = text(p["default_subject"], "Subject", max_length=60).title()
        if "week_starts" in p:
            s["study"]["week_starts"] = choice(p["week_starts"], ["mon", "sun"], "Week start")

    if "pomodoro" in patch:
        p, target = patch["pomodoro"] or {}, s["pomodoro"]
        limits = {"focus": (1, 180, "Focus length"), "short_break": (1, 60, "Short break"),
                  "long_break": (1, 90, "Long break"), "long_every": (2, 10, "Long break every")}
        for key, (low, high, label) in limits.items():
            if key in p:
                target[key] = int(number(p[key], label, minimum=low, maximum=high, whole=True))
        for key in ("auto_start", "sound"):
            if key in p:
                target[key] = flag(p[key])

    if "notifications" in patch:
        p, target = patch["notifications"] or {}, s["notifications"]
        for key in ("timer", "checkin"):
            if key in p:
                target[key] = flag(p[key])
        if "checkin_time" in p:
            if not re.match(r"^([01]\d|2[0-3]):[0-5]\d$", str(p["checkin_time"])):
                raise ApiError("Reminder time: please use HH:MM.")
            target["checkin_time"] = p["checkin_time"]

    put(username, s)
    return public(username)


def set_focus(username, value):
    s = get(username)
    s["focus"] = {"date": today_iso(), "text": text(value, "Focus", max_length=90)}
    put(username, s)
    return s["focus"]["text"]


def todays_focus(s):
    return s["focus"]["text"] if s["focus"]["date"] == today_iso() else ""
