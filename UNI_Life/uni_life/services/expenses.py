"""Spending: monthly view, budget, categories and transactions."""

import calendar
from datetime import date

from .. import calc, config, storage
from .. import validation as v
from ..dates import between, iso, month_bounds, parse_month, shift_month, to_date, today_iso
from . import settings as settings_service


def _categories(username):
    return settings_service.get(username)["categories"]


def _record(payload, allowed):
    category = v.text(payload.get("category"), "Category", required=True, max_length=24)
    if category not in allowed:
        raise v.ApiError("Please choose one of your categories.")
    return {
        "date": v.day(payload.get("date")),
        "category": category,
        "amount": round(v.number(payload.get("amount"), "Amount", maximum=10_000_000, allow_zero=False), 2),
        "note": v.text(payload.get("note"), "Note", max_length=120),
    }


def overview(username, month_text=None):
    year, month = parse_month(month_text)
    first, last = month_bounds(year, month)
    today = date.today()
    settings = settings_service.get(username)
    cats = settings["categories"]
    expenses = storage.load(username, "expenses")
    budget = storage.load_goals(username)["monthly_budget"]

    in_month = between(expenses, first, last)
    spent = calc.total(in_month, "amount")
    is_current = (year, month) == (today.year, today.month)
    days_in_month = last.day
    days_left = (last - today).days + 1 if is_current else 0

    by_cat = calc.group_sum(in_month, "category", "amount")
    known = {c["name"]: c for c in cats}
    breakdown = []
    for name, amount in sorted(by_cat.items(), key=lambda kv: -kv[1]):
        meta = known.get(name, {"icon": "box", "color": "sand"})
        breakdown.append({"name": name, "amount": round(amount, 2), "icon": meta["icon"],
                          "color": meta["color"], "percent": round(amount / spent * 100) if spent else 0})

    per_day = calc.group_sum(in_month, "date", "amount")
    daily = [round(per_day.get(iso(date(year, month, d)), 0), 2) for d in range(1, days_in_month + 1)]

    ratio = spent / budget if budget else 0
    status = "over" if spent > budget else "warn" if ratio >= config.BUDGET_WARNING_SHARE else "ok"
    safe_daily = (budget - spent) / days_left if is_current and days_left and budget > spent else None

    history = calc.with_ids(expenses)
    prev_y, prev_m = shift_month(year, month, -1)
    next_y, next_m = shift_month(year, month, 1)
    return {
        "month": f"{year:04d}-{month:02d}",
        "month_label": date(year, month, 1).strftime("%B %Y"),
        "prev": f"{prev_y:04d}-{prev_m:02d}",
        "next": None if (next_y, next_m) > (today.year, today.month) else f"{next_y:04d}-{next_m:02d}",
        "is_current": is_current,
        "budget": budget,
        "spent": round(spent, 2),
        "remaining": round(budget - spent, 2),
        "percent": round(ratio * 100, 1),
        "status": status,
        "safe_daily": None if safe_daily is None else round(safe_daily, 2),
        "count": len(in_month),
        "average_day": round(spent / (today.day if is_current else days_in_month), 2),
        "breakdown": breakdown,
        "daily": daily,
        "today_index": today.day - 1 if is_current else None,
        "categories": cats,
        "currency": settings["currency"],
        "transactions": [r for r in history if first <= to_date(r["date"]) <= last],
    }


def add(username, payload):
    allowed = {c["name"] for c in _categories(username)}
    record = _record(payload, allowed)
    if not storage.append(username, "expenses", record):
        raise v.ApiError("Couldn't save that expense.", 500)
    symbol = settings_service.get(username)["currency"]
    return {"message": f"Saved {calc.money(record['amount'], symbol)} for {record['category']}.",
            "warning": _warning(username, symbol)}


def _warning(username, symbol):
    today = date.today()
    first, last = month_bounds(today.year, today.month)
    budget = storage.load_goals(username)["monthly_budget"]
    spent = calc.total(between(storage.load(username, "expenses"), first, last), "amount")
    if spent > budget:
        return f"You're {calc.money(spent - budget, symbol)} over this month's budget."
    if spent >= config.BUDGET_WARNING_SHARE * budget:
        return f"You've used {spent / budget * 100:.0f}% of this month's budget."
    return ""


def edit(username, rid, payload):
    expenses = storage.load(username, "expenses")
    index = calc.find_index(expenses, rid)
    allowed = {c["name"] for c in _categories(username)} | {expenses[index]["category"]}
    expenses[index] = _record(payload, allowed)
    if not storage.save(username, "expenses", expenses):
        raise v.ApiError("Couldn't save that expense.", 500)
    return {"message": "Expense updated."}


def delete(username, rid):
    expenses = storage.load(username, "expenses")
    del expenses[calc.find_index(expenses, rid)]
    if not storage.save(username, "expenses", expenses):
        raise v.ApiError("Couldn't delete that expense.", 500)
    return {"message": "Expense removed."}


def set_budget(username, amount):
    value = v.number(amount, "Budget", allow_zero=False, maximum=10_000_000)
    goals = storage.load_goals(username)
    goals["monthly_budget"] = value
    if not storage.save_goals(username, goals):
        raise v.ApiError("Couldn't save your budget.", 500)
    return {"budget": value}


def save_categories(username, items):
    """items: [{name, icon, color, was?}]. `was` is the old name when renaming."""
    if not isinstance(items, list) or not 1 <= len(items) <= 14:
        raise v.ApiError("Keep between 1 and 14 categories.")
    cleaned, seen, renames = [], set(), {}
    for item in items:
        name = v.text(item.get("name"), "Category name", required=True, max_length=24)
        if name.lower() in seen:
            raise v.ApiError(f"You have two categories called {name}.")
        seen.add(name.lower())
        cleaned.append({"name": name,
                        "icon": v.choice(item.get("icon"), config.CATEGORY_ICONS, "Icon"),
                        "color": v.choice(item.get("color"), config.PALETTE, "Colour")})
        was = v.text(item.get("was"), "Category", max_length=24)
        if was and was != name:
            renames[was] = name

    if renames:
        expenses = storage.load(username, "expenses")
        for row in expenses:
            row["category"] = renames.get(row["category"], row["category"])
        if not storage.save(username, "expenses", expenses):
            raise v.ApiError("Couldn't rename those categories.", 500)

    s = settings_service.get(username)
    s["categories"] = cleaned
    settings_service.put(username, s)
    return {"categories": cleaned}
