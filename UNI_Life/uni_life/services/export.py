"""Everything a person owns, bundled into one zip file."""

import io
import os
import zipfile

from .. import config, storage


def bundle(username):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        storage.create_user_files(username)
        for kind in ("study", "habits", "expenses", "goals", "settings", "milestones"):
            path = storage.user_path(username, kind)
            if os.path.isfile(path):
                archive.write(path, arcname=f"{kind}.{path.rsplit('.', 1)[1]}")
    buffer.seek(0)
    return buffer


def csv_path(username, kind):
    if kind not in config.FIELDS:
        return None
    storage.load(username, kind)  # makes sure the file exists and is healthy
    return storage.user_path(username, kind)
