"""Accounts: sign up, log in, change password.

Passwords are stored hashed. Accounts created by older versions are upgraded
automatically the first time that person logs in.
"""

import os
import secrets
import time

from werkzeug.security import check_password_hash, generate_password_hash

from . import config, storage
from .validation import ApiError

HASH_PREFIXES = ("scrypt:", "pbkdf2:")
_failures = {}   # username -> (wrong tries, locked until)


def load_users():
    rows = storage.read_csv(config.USERS_FILE, config.USER_FIELDS)
    return {row["username"]: row["password"] for row in rows}


def _save_users(users):
    rows = [{"username": u, "password": p} for u, p in users.items()]
    if not storage.write_csv(config.USERS_FILE, config.USER_FIELDS, rows):
        raise ApiError("Couldn't save your account. Please try again.", 500)


def _matches(stored, password):
    if stored.startswith(HASH_PREFIXES):
        return check_password_hash(stored, password)
    return secrets.compare_digest(stored.encode(), password.encode())


def _clean(value):
    return "" if value is None else str(value).strip()


def exists(username):
    return username in load_users()


def sign_up(username, password, confirm):
    username, password, confirm = _clean(username).lower(), _clean(password), _clean(confirm)
    if not storage.USERNAME_RE.match(username):
        raise ApiError("Use 3-15 letters, numbers or underscores for your username.")
    if username in load_users():
        raise ApiError("That username is taken. Try another one.")
    if len(password) < 4:
        raise ApiError("Your password needs at least 4 characters.")
    if confirm != password:
        raise ApiError("The two passwords don't match.")
    users = load_users()
    users[username] = generate_password_hash(password)
    _save_users(users)
    storage.create_user_files(username)
    return username


def _check_lock(username):
    _, locked_until = _failures.get(username, (0, 0))
    if locked_until > time.time():
        wait = int(locked_until - time.time()) + 1
        raise ApiError(f"Too many tries. Please wait {wait} seconds.", 429)


def log_in(username, password):
    username, password = _clean(username).lower(), _clean(password)
    _check_lock(username)
    users = load_users()
    stored = users.get(username)
    if stored is not None and password and _matches(stored, password):
        _failures.pop(username, None)
        if not stored.startswith(HASH_PREFIXES):     # upgrade old accounts
            users[username] = generate_password_hash(password)
            _save_users(users)
        storage.create_user_files(username)
        return username
    tries = _failures.get(username, (0, 0))[0] + 1
    if tries >= config.MAX_LOGIN_TRIES:
        _failures[username] = (0, time.time() + config.LOCKOUT_SECONDS)
        raise ApiError(f"Too many tries. Please wait {config.LOCKOUT_SECONDS} seconds.", 429)
    _failures[username] = (tries, 0)
    raise ApiError("That username and password don't match.", 401)


def change_password(username, current, new, confirm):
    users = load_users()
    if username not in users or not _matches(users[username], _clean(current)):
        raise ApiError("Your current password isn't right.", 401)
    new, confirm = _clean(new), _clean(confirm)
    if len(new) < 4:
        raise ApiError("Your new password needs at least 4 characters.")
    if new != confirm:
        raise ApiError("The two new passwords don't match.")
    users[username] = generate_password_hash(new)
    _save_users(users)


def secret_key():
    """A key that survives restarts, so people stay signed in."""
    env = os.environ.get("UNI_LIFE_SECRET")
    if env:
        return env
    storage.ensure_data_folder()
    if os.path.exists(config.SECRET_FILE):
        with open(config.SECRET_FILE, "r", encoding="utf-8") as handle:
            key = handle.read().strip()
        if key:
            return key
    key = secrets.token_hex(32)
    with open(config.SECRET_FILE, "w", encoding="utf-8") as handle:
        handle.write(key)
    try:
        os.chmod(config.SECRET_FILE, 0o600)
    except OSError:
        pass
    return key
