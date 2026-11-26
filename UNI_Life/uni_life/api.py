"""JSON API used by the pages. Every write needs the X-Requested-With header."""

import logging
from functools import wraps

from flask import (Blueprint, Response, jsonify, request, send_file, session)
from werkzeug.exceptions import HTTPException

from . import accounts, storage
from .services import (dashboard, expenses, export, goals, lifestyle, milestones,
                       reports, settings, study)
from .validation import ApiError

bp = Blueprint("api", __name__, url_prefix="/api")
log = logging.getLogger("uni_life")


# ---------------------------------------------------------------- plumbing
@bp.before_request
def block_cross_site_writes():
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if request.headers.get("X-Requested-With") != "uni-life":
            return jsonify(ok=False, error="Request blocked."), 403


@bp.after_request
def never_cache(response):
    response.headers["Cache-Control"] = "no-store"
    return response


@bp.errorhandler(Exception)
def unexpected(error):
    if isinstance(error, HTTPException):
        return jsonify(ok=False, error=error.description), error.code
    log.exception("Unexpected error")
    return jsonify(ok=False, error="Something went wrong. Please try again."), 500


def body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def endpoint(view=None, *, public=False):
    """Wraps a view: login check, file lock, JSON in/out, friendly errors."""
    def decorate(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            username = session.get("username")
            if not public and (not username or not accounts.exists(username)):
                session.clear()
                return jsonify(ok=False, error="Please log in first.", login=True), 401
            with storage.LOCK:
                try:
                    result = func(*args, **kwargs) if public else func(username, *args, **kwargs)
                except ApiError as error:
                    return jsonify(ok=False, error=error.message, **error.extra), error.status
            if isinstance(result, Response):
                return result
            return jsonify(ok=True, **(result or {}))
        return wrapper
    return decorate(view) if view else decorate


# ---------------------------------------------------------------- account
@bp.post("/login")
@endpoint(public=True)
def login():
    data = body()
    username = accounts.log_in(data.get("username"), data.get("password"))
    session.clear()
    session.permanent = True          # stays signed in until Log out
    session["username"] = username
    return {"next": "/"}


@bp.post("/signup")
@endpoint(public=True)
def signup():
    data = body()
    username = accounts.sign_up(data.get("username"), data.get("password"), data.get("confirm"))
    session.clear()
    session.permanent = True
    session["username"] = username
    return {"next": "/"}


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True, next="/login")


@bp.post("/account/password")
@endpoint
def change_password(username):
    data = body()
    accounts.change_password(username, data.get("current"), data.get("new"), data.get("confirm"))
    return {"message": "Password updated."}


# ---------------------------------------------------------------- today
@bp.get("/today")
@endpoint
def today(username):
    return dashboard.overview(username)


@bp.get("/calendar")
@endpoint
def calendar_month(username):
    return {"calendar": dashboard.month_view(username, request.args.get("month"))}


@bp.put("/focus")
@endpoint
def focus(username):
    return {"focus": settings.set_focus(username, body().get("text"))}


# ---------------------------------------------------------------- study
@bp.get("/study")
@endpoint
def study_overview(username):
    return study.overview(username)


@bp.post("/study")
@endpoint
def study_add(username):
    return study.add(username, body())


@bp.put("/study/<rid>")
@endpoint
def study_edit(username, rid):
    return study.edit(username, rid, body())


@bp.delete("/study/<rid>")
@endpoint
def study_delete(username, rid):
    return study.delete(username, rid)


# ---------------------------------------------------------------- check-in
@bp.get("/lifestyle")
@endpoint
def lifestyle_overview(username):
    return lifestyle.overview(username, request.args.get("date"))


@bp.put("/lifestyle/<day>")
@endpoint
def lifestyle_save(username, day):
    return lifestyle.save_day(username, day, body())


@bp.delete("/lifestyle/<day>")
@endpoint
def lifestyle_delete(username, day):
    return lifestyle.delete_day(username, day)


# ---------------------------------------------------------------- wallet
@bp.get("/expenses")
@endpoint
def expenses_overview(username):
    return expenses.overview(username, request.args.get("month"))


@bp.post("/expenses")
@endpoint
def expenses_add(username):
    return expenses.add(username, body())


@bp.put("/expenses/<rid>")
@endpoint
def expenses_edit(username, rid):
    return expenses.edit(username, rid, body())


@bp.delete("/expenses/<rid>")
@endpoint
def expenses_delete(username, rid):
    return expenses.delete(username, rid)


@bp.put("/budget")
@endpoint
def budget(username):
    return expenses.set_budget(username, body().get("amount"))


@bp.put("/categories")
@endpoint
def categories(username):
    return expenses.save_categories(username, body().get("categories"))


# ---------------------------------------------------------------- goals
@bp.get("/goals")
@endpoint
def goals_overview(username):
    data = storage.load_all(username)
    items = goals.progress(data)
    return {"goals": items, "overall": goals.overall(items),
            "badges": goals.badges(data), "milestones": milestones.listing(username)}


@bp.put("/goals")
@endpoint
def goals_update(username):
    return {"goals": goals.update(username, body())}


@bp.post("/milestones")
@endpoint
def milestone_add(username):
    return {"item": milestones.add(username, body())}


@bp.put("/milestones/<item_id>")
@endpoint
def milestone_edit(username, item_id):
    return milestones.edit(username, item_id, body())


@bp.post("/milestones/<item_id>/progress")
@endpoint
def milestone_progress(username, item_id):
    return milestones.progress(username, item_id, body())


@bp.post("/milestones/<item_id>/reopen")
@endpoint
def milestone_reopen(username, item_id):
    milestones.reopen(username, item_id)
    return {}


@bp.delete("/milestones/<item_id>")
@endpoint
def milestone_delete(username, item_id):
    milestones.delete(username, item_id)
    return {}


# ---------------------------------------------------------------- settings
@bp.get("/settings")
@endpoint
def settings_get(username):
    return {"settings": settings.public(username)}


@bp.put("/settings")
@endpoint
def settings_put(username):
    return {"settings": settings.update(username, body())}


# ---------------------------------------------------------------- reports & export
@bp.get("/reports/preview")
@endpoint
def report_preview(username):
    return reports.preview(username, request.args.get("period", "week"))


@bp.get("/reports/<period>.<kind>")
@endpoint
def report_download(username, period, kind):
    from datetime import date
    if kind == "txt":
        content, mime = reports.as_text(username, period), "text/plain"
    elif kind == "csv":
        content, mime = reports.as_csv(username, period), "text/csv"
    else:
        raise ApiError("Unknown report type.", 404)
    name = f"{username}_{period}_report_{date.today().isoformat()}.{kind}"
    return Response(content, mimetype=f"{mime}; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@bp.get("/export.zip")
@endpoint
def export_all(username):
    return send_file(export.bundle(username), mimetype="application/zip", as_attachment=True,
                     download_name=f"uni_life_{username}.zip")


@bp.get("/export/<kind>.csv")
@endpoint
def export_csv(username, kind):
    path = export.csv_path(username, kind)
    if path is None:
        raise ApiError("Unknown file.", 404)
    return send_file(path, mimetype="text/csv", as_attachment=True,
                     download_name=f"{username}_{kind}.csv")
