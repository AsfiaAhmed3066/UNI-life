"""Reading and writing the app's files (CSV tables and small JSON documents).

Everything is written atomically (temp file, then rename) so a crash can
never leave a half-written file behind. Damaged rows are skipped, damaged
headers are backed up and replaced, and missing files are created.
"""

import csv
import json
import logging
import math
import os
import re
import tempfile
import threading

from . import config
from .dates import to_date, iso

log = logging.getLogger("uni_life")

# The app shares plain files, so one request at a time touches them.
LOCK = threading.RLock()

USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,15}$")


# ---------------------------------------------------------------- paths
def user_path(username, kind):
    """data/<user>_<kind>.csv|json"""
    if not USERNAME_RE.match(username):
        raise ValueError("bad username")
    ext = "json" if kind in ("settings", "milestones") else "csv"
    return os.path.join(config.DATA, f"{username}_{kind}.{ext}")


def ensure_data_folder():
    os.makedirs(config.DATA, exist_ok=True)


# ---------------------------------------------------------------- atomic write
def _atomic_write(path, writer, newline=None):
    ensure_data_folder()
    fd, temp = tempfile.mkstemp(dir=os.path.dirname(path), suffix=".tmp")
    try:
        with os.fdopen(fd, "w", newline=newline, encoding="utf-8") as handle:
            writer(handle)
        os.replace(temp, path)
        return True
    except OSError:
        log.exception("Could not write %s", path)
        try:
            os.remove(temp)
        except OSError:
            pass
        return False


def _cell(value):
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, float):
        return round(value, 4)
    return value


# ---------------------------------------------------------------- CSV
def write_csv(path, fields, records):
    def writer(handle):
        out = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        out.writeheader()
        for record in records:
            out.writerow({k: _cell(record.get(k)) for k in fields})
    return _atomic_write(path, writer, newline="")


def append_csv(path, fields, record):
    try:
        fresh = (not os.path.exists(path)) or os.path.getsize(path) == 0
        with open(path, "a", newline="", encoding="utf-8") as handle:
            out = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
            if fresh:
                out.writeheader()
            out.writerow({k: _cell(record.get(k)) for k in fields})
        return True
    except OSError:
        log.exception("Could not append to %s", path)
        return False


def _clean_row(row, fields, numbers, optional):
    record = {}
    for field in fields:
        value = row.get(field)
        if value is None:
            return None
        record[field] = value.strip()
    for field in numbers:
        text = record[field]
        if text == "" and field in optional:
            record[field] = None
            continue
        try:
            number = float(text)
        except ValueError:
            return None
        if not math.isfinite(number) or number < 0:
            return None
        record[field] = number
    if "date" in fields:
        day = to_date(record["date"])
        if day is None:
            return None
        record["date"] = iso(day)
    return record


def read_csv(path, fields, numbers=(), optional=()):
    """Return a list of dicts. Never raises for normal file problems."""
    if not os.path.exists(path):
        write_csv(path, fields, [])
        return []
    records, skipped, header_ok, empty = [], 0, True, False
    try:
        with open(path, "r", newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames is None:
                empty = True
            elif not set(fields).issubset(reader.fieldnames):
                header_ok = False
            else:
                for row in reader:
                    record = _clean_row(row, fields, numbers, optional)
                    if record is None:
                        skipped += 1
                    else:
                        records.append(record)
    except (OSError, csv.Error, UnicodeDecodeError):
        log.exception("Could not read %s", path)
        return []
    if empty:
        write_csv(path, fields, [])
        return []
    if not header_ok:
        try:
            os.replace(path, path + ".bak")
        except OSError:
            pass
        write_csv(path, fields, [])
        return []
    if skipped:
        log.warning("Skipped %s damaged row(s) in %s", skipped, os.path.basename(path))
    return records


def load(username, kind):
    return read_csv(user_path(username, kind), config.FIELDS[kind],
                    config.NUMBERS[kind], config.OPTIONAL_NUMBERS.get(kind, ()))


def save(username, kind, records):
    return write_csv(user_path(username, kind), config.FIELDS[kind], records)


def append(username, kind, record):
    return append_csv(user_path(username, kind), config.FIELDS[kind], record)


# ---------------------------------------------------------------- JSON
def read_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return default
    except (OSError, ValueError):
        log.exception("Could not read %s", path)
        return default


def write_json(path, value):
    return _atomic_write(path, lambda h: json.dump(value, h, indent=2, ensure_ascii=False))


# ---------------------------------------------------------------- user bundle
def create_user_files(username):
    for kind in config.FIELDS:
        path = user_path(username, kind)
        if not os.path.exists(path):
            write_csv(path, config.FIELDS[kind], [])
    if not load(username, "goals"):
        save_goals(username, config.DEFAULT_GOALS)


def load_goals(username):
    goals = dict(config.DEFAULT_GOALS)
    for row in load(username, "goals"):
        if row["goal"] in goals and row["value"] > 0:
            goals[row["goal"]] = row["value"]
    return goals


def save_goals(username, goals):
    rows = [{"goal": key, "value": value} for key, value in goals.items()]
    return save(username, "goals", rows)


def load_all(username):
    """Everything about one person in a single dictionary."""
    return {
        "study": load(username, "study"),
        "habits": merge_days(load(username, "habits")),
        "expenses": load(username, "expenses"),
        "goals": load_goals(username),
    }


def merge_days(habits):
    """One record per date (a later row for the same day wins, field by field)."""
    days = {}
    for row in habits:
        current = days.setdefault(row["date"], dict(row))
        for field in config.OPTIONAL_NUMBERS["habits"]:
            if row[field] is not None:
                current[field] = row[field]
    return [days[key] for key in sorted(days)]
