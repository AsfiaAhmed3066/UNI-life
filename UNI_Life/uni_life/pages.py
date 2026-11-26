"""HTML pages."""

from flask import Blueprint, redirect, render_template, session, url_for

bp = Blueprint("pages", __name__)

# key, address, label, icon
NAV = [
    ("today", "/", "Today", "sprout"),
    ("study", "/study", "Study", "book"),
    ("expenses", "/expenses", "Wallet", "wallet"),
    ("lifestyle", "/lifestyle", "Check-in", "sun"),
    ("goals", "/goals", "Goals", "target"),
]
MORE = [
    ("reports", "/reports", "Reports", "page"),
    ("settings", "/settings", "Settings", "sliders"),
]


def _page(template, key):
    from . import accounts
    username = session.get("username")
    if not username or not accounts.exists(username):
        session.clear()
        return redirect(url_for("pages.login"))
    return render_template(template, active=key)


@bp.get("/")
def today():
    return _page("today.html", "today")


@bp.get("/study")
def study():
    return _page("study.html", "study")


@bp.get("/expenses")
def expenses():
    return _page("expenses.html", "expenses")


@bp.get("/lifestyle")
def lifestyle():
    return _page("lifestyle.html", "lifestyle")


@bp.get("/goals")
def goals():
    return _page("goals.html", "goals")


@bp.get("/reports")
def reports():
    return _page("reports.html", "reports")


@bp.get("/settings")
def settings():
    return _page("settings.html", "settings")


@bp.get("/login")
def login():
    if "username" in session:
        return redirect(url_for("pages.today"))
    return render_template("auth.html", mode="login")


@bp.get("/signup")
def signup():
    if "username" in session:
        return redirect(url_for("pages.today"))
    return render_template("auth.html", mode="signup")
