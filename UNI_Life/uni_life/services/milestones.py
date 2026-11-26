"""Bigger goals with an optional due date ("finish 5 chapters by Friday")."""

import uuid
from datetime import date

from .. import storage
from ..dates import iso, to_date, today_iso
from ..validation import ApiError, number, text, day as check_day


def _path(username):
    return storage.user_path(username, "milestones")


def _load(username):
    items = storage.read_json(_path(username), [])
    return items if isinstance(items, list) else []


def _save(username, items):
    if not storage.write_json(_path(username), items):
        raise ApiError("Couldn't save your goals.", 500)


def _decorate(item):
    out = dict(item)
    target = item["target"] or 1
    out["percent"] = round(min(100, item["current"] / target * 100), 1)
    out["days_left"] = None
    if item.get("due"):
        due = to_date(item["due"])
        if due:
            out["days_left"] = (due - date.today()).days
    return out


def listing(username):
    items = [_decorate(i) for i in _load(username)]
    active = [i for i in items if not i["done"]]
    active.sort(key=lambda i: (i["due"] == "", i["due"] or "", i["title"].lower()))
    done = sorted((i for i in items if i["done"]), key=lambda i: i.get("done_at", ""), reverse=True)
    return {"active": active, "done": done}


def upcoming(username, limit=3):
    return listing(username)["active"][:limit]


def _fields(payload):
    due = str(payload.get("due") or "").strip()
    return {
        "title": text(payload.get("title"), "Goal", required=True, max_length=70),
        "target": number(payload.get("target"), "Target", allow_zero=False, maximum=100000),
        "unit": text(payload.get("unit"), "Unit", max_length=20),
        "due": check_day(due, "Due date", allow_future=True) if due else "",
    }


def add(username, payload):
    items = _load(username)
    if len(items) >= 60:
        raise ApiError("That's a lot of goals! Finish or delete a few first.")
    item = {"id": uuid.uuid4().hex[:8], "current": 0, "done": False,
            "created": today_iso(), "done_at": "", **_fields(payload)}
    items.append(item)
    _save(username, items)
    return item


def _find(items, item_id):
    for item in items:
        if item["id"] == item_id:
            return item
    raise ApiError("That goal no longer exists.", 404)


def edit(username, item_id, payload):
    items = _load(username)
    item = _find(items, item_id)
    item.update(_fields(payload))
    _finish_if_reached(item)
    _save(username, items)
    return {"celebrate": item["done"]}


def progress(username, item_id, payload):
    """Add `delta` (can be negative) or set `current`."""
    items = _load(username)
    item = _find(items, item_id)
    was_done = item["done"]
    if "current" in payload:
        item["current"] = number(payload["current"], "Progress", maximum=100000)
    else:
        try:
            delta = float(payload.get("delta", 1))
        except (TypeError, ValueError):
            raise ApiError("Step: please enter a number.")
        if abs(delta) > 100000:
            raise ApiError("Step: that's too big.")
        item["current"] = max(0, round(item["current"] + delta, 2))
    item["done"], item["done_at"] = False, ""
    _finish_if_reached(item)
    _save(username, items)
    return {"celebrate": item["done"] and not was_done}


def _finish_if_reached(item):
    if item["current"] >= item["target"]:
        item["done"], item["done_at"] = True, iso(date.today())
    else:
        item["done"], item["done_at"] = False, ""


def reopen(username, item_id):
    items = _load(username)
    item = _find(items, item_id)
    item["done"], item["done_at"] = False, ""
    item["current"] = min(item["current"], max(0, item["target"] - 1))
    _save(username, items)


def delete(username, item_id):
    items = _load(username)
    _find(items, item_id)
    _save(username, [i for i in items if i["id"] != item_id])


def due_by_day(username, year, month):
    """{day number: [titles]} for the mini calendar."""
    out = {}
    for item in _load(username):
        due = to_date(item.get("due"))
        if due and not item["done"] and due.year == year and due.month == month:
            out.setdefault(due.day, []).append(item["title"])
    return out
