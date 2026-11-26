"""Fixed values shared across the app: paths, CSV layouts, defaults."""

import os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get("UNI_LIFE_DATA") or os.path.join(BASE, "data")
USERS_FILE = os.path.join(DATA, "users.csv")
SECRET_FILE = os.path.join(DATA, ".secret_key")

SESSION_DAYS = 365          # people stay signed in until they log out
MAX_LOGIN_TRIES = 5
LOCKOUT_SECONDS = 30

# ---- CSV layouts (unchanged, so existing data keeps working) ----
USER_FIELDS = ["username", "password"]
STUDY_FIELDS = ["date", "subject", "hours", "start_time", "assignment_done", "notes"]
HABIT_FIELDS = ["date", "sleep", "exercise", "water", "screen", "mood"]
EXPENSE_FIELDS = ["date", "category", "amount", "note"]
GOAL_FIELDS = ["goal", "value"]

FIELDS = {
    "study": STUDY_FIELDS,
    "habits": HABIT_FIELDS,
    "expenses": EXPENSE_FIELDS,
    "goals": GOAL_FIELDS,
}
NUMBERS = {
    "study": ("hours",),
    "habits": ("sleep", "exercise", "water", "screen", "mood"),
    "expenses": ("amount",),
    "goals": ("value",),
}
# Habit numbers may be blank: a day can be partly logged.
OPTIONAL_NUMBERS = {"habits": ("sleep", "exercise", "water", "screen", "mood")}

# ---- Goals ----
DEFAULT_GOALS = {
    "study_hours": 3,
    "sleep_hours": 8,
    "exercise_minutes": 30,
    "water_glasses": 8,
    "monthly_budget": 5000,
}
# key, label, unit, biggest allowed value
GOAL_INFO = [
    ("study_hours", "Study", "hours", 24),
    ("sleep_hours", "Sleep", "hours", 24),
    ("exercise_minutes", "Movement", "min", 1440),
    ("water_glasses", "Water", "glasses", 50),
    ("monthly_budget", "Monthly budget", "", 10_000_000),
]
DAILY_GOAL_KEYS = ["study_hours", "water_glasses", "sleep_hours", "exercise_minutes"]

# ---- Expense categories (editable per user) ----
PALETTE = ["sage", "sky", "rose", "sun", "clay", "sea", "sand", "moss"]
CATEGORY_ICONS = ["food", "bus", "bag", "game", "box", "coffee", "book", "home",
                  "health", "gift", "phone", "music"]
DEFAULT_CATEGORIES = [
    {"name": "Food", "icon": "food", "color": "clay"},
    {"name": "Travel", "icon": "bus", "color": "sky"},
    {"name": "Shopping", "icon": "bag", "color": "rose"},
    {"name": "Entertainment", "icon": "game", "color": "sun"},
    {"name": "Other", "icon": "box", "color": "sand"},
]

CURRENCIES = ["₹", "$", "€", "£", "¥"]
THEMES = ["cream", "sage", "blush", "dusk"]
AVATARS = ["mochi", "cat", "bear", "bunny"]

DEFAULT_SETTINGS = {
    "profile": {"display_name": "", "avatar": "mochi"},
    "theme": "cream",
    "currency": "₹",
    "categories": DEFAULT_CATEGORIES,
    "study": {"default_subject": "", "week_starts": "mon"},
    "pomodoro": {"focus": 25, "short_break": 5, "long_break": 15,
                 "long_every": 4, "auto_start": False, "sound": True},
    "notifications": {"timer": True, "checkin": False, "checkin_time": "20:00"},
    "focus": {"date": "", "text": ""},
}

# ---- Insight thresholds ----
LOW_SLEEP_HOURS = 6
SCREEN_LIMIT_HOURS = 5
NO_EXERCISE_DAYS = 3
CATEGORY_SHARE_LIMIT = 0.4
WEEKEND_SHARE_LIMIT = 0.5
LOW_WATER_SHARE = 0.7
STUDY_DROP_SHARE = 0.7
MIN_EXPENSES_FOR_PATTERN = 3
STREAK_TARGET = 3
LATE_NIGHT_START_HOUR = 23
LATE_NIGHT_END_HOUR = 4
BUDGET_WARNING_SHARE = 0.8

SCORE_WEIGHTS = {"Study": 25, "Sleep": 20, "Exercise": 15,
                 "Goals": 15, "Screen time": 10, "Budget": 15}

QUOTES = [
    "Small progress is still progress.",
    "You don't have to be perfect, just consistent.",
    "One page at a time, one day at a time.",
    "Future you will thank you for studying today.",
    "Rest is part of the plan, not a break from it.",
    "Done is better than perfect.",
    "Discipline is just choosing what you want most.",
    "A little every day beats a lot once in a while.",
    "You are closer than you were yesterday.",
    "Be proud of every step, even the tiny ones.",
    "Your only competition is who you were yesterday.",
    "Start where you are. Use what you have. Do what you can.",
]
