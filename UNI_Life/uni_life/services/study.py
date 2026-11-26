"""Study sessions: manual entries and finished Pomodoros share one history."""

from datetime import date, timedelta

from .. import calc, config, storage
from ..dates import between, days_back, iso, month_bounds, today_iso
from .. import validation as v
from . import goals as goals_service
from . import settings as settings_service


def _record(payload):
    finished = payload.get("assignment_done")
    notes = v.text(payload.get("notes"), "Notes", max_length=200)
    if v.flag(payload.get("pomodoro")) and not notes.lower().startswith("pomodoro"):
        notes = ("Pomodoro " + notes).strip()
    minutes = payload.get("minutes")
    hours = (v.number(minutes, "Minutes", allow_zero=False, maximum=24 * 60) / 60
             if minutes not in (None, "")
             else v.number(payload.get("hours"), "Hours studied", maximum=24, allow_zero=False))
    return {
        "date": v.day(payload.get("date")),
        "subject": v.text(payload.get("subject"), "Subject", required=True, max_length=60).title(),
        "hours": round(hours, 4),
        "start_time": v.clock(payload.get("start_time")),
        "assignment_done": "yes" if v.flag(finished) else "no",
        "notes": notes,
    }


def overview(username):
    study = storage.load(username, "study")
    goal = storage.load_goals(username)["study_hours"]
    today = date.today()
    totals = calc.group_sum(study, "date", "hours")

    def span(days):
        return calc.total(between(study, today - timedelta(days=days - 1), today), "hours")

    first, last = month_bounds(today.year, today.month)
    week_labels = days_back(7)
    chart_labels = days_back(14)

    by_subject = calc.group_sum(study, "subject", "hours")
    grand = sum(by_subject.values())
    subjects = [{"subject": name, "hours": round(hrs, 3), "text": calc.duration_text(hrs),
                 "percent": round(hrs / grand * 100) if grand else 0}
                for name, hrs in sorted(by_subject.items(), key=lambda kv: -kv[1])]

    recent_month = between(study, today - timedelta(days=29), today)
    subject_month = calc.group_sum(recent_month, "subject", "hours")

    history = calc.with_ids(study)
    for row in history:
        row["pomodoro"] = calc.is_pomodoro(row)
        row["text"] = calc.duration_text(row["hours"])
        row["minutes"] = round(row["hours"] * 60)

    today_rows = [r for r in study if r["date"] == today_iso()]
    study_days_30 = {r["date"] for r in recent_month}
    return {
        "goal_hours": goal,
        "today_hours": round(totals.get(today_iso(), 0), 4),
        "week_hours": round(span(7), 4),
        "month_hours": round(calc.total(between(study, first, last), "hours"), 4),
        "streak": calc.study_streak(study),
        "best_streak": calc.best_streak(study),
        "sessions_today": len(today_rows),
        "pomodoros_today": sum(1 for r in today_rows if calc.is_pomodoro(r)),
        "average_day": round(calc.total(recent_month, "hours") / len(study_days_30), 3) if study_days_30 else 0,
        "week": [{"date": d, "hours": round(totals.get(d, 0), 3)} for d in week_labels],
        "chart": {"labels": chart_labels, "values": [round(totals.get(d, 0), 3) for d in chart_labels]},
        "subjects": subjects,
        "subjects_30": [{"subject": k, "hours": round(h, 3)} for k, h in
                        sorted(subject_month.items(), key=lambda kv: -kv[1])],
        "known_subjects": [s["subject"] for s in subjects],
        "history": history,
    }


def add(username, payload):
    record = _record(payload)
    before = goals_service.snapshot(username)
    if not storage.append(username, "study", record):
        raise v.ApiError("Couldn't save that session.", 500)
    after = goals_service.snapshot(username)
    label = calc.duration_text(record["hours"])
    return {"message": f"Saved {label} of {record['subject']}.",
            "celebrations": goals_service.celebrations(before, after)}


def edit(username, rid, payload):
    study = storage.load(username, "study")
    index = calc.find_index(study, rid)
    study[index] = _record(payload)
    if not storage.save(username, "study", study):
        raise v.ApiError("Couldn't save that session.", 500)
    return {"message": "Session updated."}


def delete(username, rid):
    study = storage.load(username, "study")
    del study[calc.find_index(study, rid)]
    if not storage.save(username, "study", study):
        raise v.ApiError("Couldn't delete that session.", 500)
    return {"message": "Session removed."}
