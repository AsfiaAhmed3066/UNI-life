"""Small date helpers."""

from datetime import date, datetime, timedelta


def iso(day):
    return day.strftime("%Y-%m-%d")


def today():
    return date.today()


def today_iso():
    return iso(date.today())


def to_date(text):
    try:
        return datetime.strptime(str(text).strip(), "%Y-%m-%d").date()
    except ValueError:
        return None


def days_back(count, end=None):
    """ISO strings for the last `count` days, oldest first, ending on `end`."""
    end = end or date.today()
    return [iso(end - timedelta(days=n)) for n in range(count - 1, -1, -1)]


def month_bounds(year, month):
    first = date(year, month, 1)
    nxt = date(year + (month == 12), (month % 12) + 1, 1)
    return first, nxt - timedelta(days=1)


def parse_month(text):
    """'2026-11' -> (2026, 11). Empty or invalid means this month."""
    try:
        parsed = datetime.strptime(str(text), "%Y-%m")
        return parsed.year, parsed.month
    except ValueError:
        now = date.today()
        return now.year, now.month


def shift_month(year, month, step):
    index = year * 12 + (month - 1) + step
    return index // 12, index % 12 + 1


def between(records, start, end):
    result = []
    for record in records:
        day = to_date(record["date"])
        if day and start <= day <= end:
            result.append(record)
    return result


def last_days(records, count, end=None):
    end = end or date.today()
    return between(records, end - timedelta(days=count - 1), end)
