"""Builds the Flask app."""

import os
from datetime import timedelta

from flask import Flask, session

from . import accounts, calc, config, storage
from .services import settings as settings_service


def create_app():
    app = Flask(__name__,
                static_folder=os.path.join(config.BASE, "static"),
                template_folder=os.path.join(config.BASE, "templates"))
    app.secret_key = accounts.secret_key()
    app.config.update(
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_NAME="uni_life",
        PERMANENT_SESSION_LIFETIME=timedelta(days=config.SESSION_DAYS),
        SESSION_REFRESH_EACH_REQUEST=True,
        MAX_CONTENT_LENGTH=64 * 1024,
        SEND_FILE_MAX_AGE_DEFAULT=timedelta(0),
    )
    storage.ensure_data_folder()

    from .api import bp as api_bp
    from .pages import bp as pages_bp, NAV, MORE
    app.register_blueprint(pages_bp)
    app.register_blueprint(api_bp)

    @app.template_global()
    def asset(path):
        """Static file URL that changes when the file changes (no stale caches)."""
        full = os.path.join(app.static_folder, path)
        version = int(os.path.getmtime(full)) if os.path.exists(full) else 0
        return f"/static/{path}?v={version}"

    @app.context_processor
    def inject_user():
        username = session.get("username")
        if not username:
            return {}
        prefs = settings_service.public(username)
        streak = calc.study_streak(storage.load(username, "study"))
        return {"username": username, "prefs": prefs, "streak": streak, "nav": NAV, "more": MORE}

    return app
