"""Validate and restore a downloaded OC app SQLite backup while the app is stopped."""

from __future__ import annotations

import argparse
import os
import shutil
import sqlite3
import tempfile
from datetime import datetime, timezone
from pathlib import Path


REQUIRED_TABLES = {
    "exam_profiles",
    "subjects",
    "skills",
    "questions",
    "study_plans",
    "attempts",
}


def validate_backup(path: Path) -> None:
    if not path.is_file():
        raise ValueError("Backup file does not exist")
    connection = sqlite3.connect(path)
    try:
        integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            raise ValueError(f"SQLite integrity check failed: {integrity}")
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        missing = REQUIRED_TABLES - tables
        if missing:
            raise ValueError(f"Backup is missing required tables: {', '.join(sorted(missing))}")
        foreign_key_errors = connection.execute("PRAGMA foreign_key_check").fetchall()
        if foreign_key_errors:
            raise ValueError("Backup contains foreign key violations")
    except sqlite3.DatabaseError as error:
        raise ValueError("Backup file is not a valid SQLite database") from error
    finally:
        connection.close()


def sqlite_snapshot(source_path: Path, destination_path: Path) -> None:
    source = sqlite3.connect(source_path)
    try:
        destination = sqlite3.connect(destination_path)
        try:
            source.backup(destination)
        finally:
            destination.close()
    finally:
        source.close()


def temporary_path(directory: Path, prefix: str) -> Path:
    descriptor, name = tempfile.mkstemp(prefix=prefix, suffix=".sqlite3", dir=directory)
    os.close(descriptor)
    return Path(name)


def restore_backup(backup_path: Path, database_path: Path) -> Path | None:
    backup_path = backup_path.expanduser().resolve()
    database_path = database_path.expanduser().resolve()
    if backup_path == database_path:
        raise ValueError("Backup and live database paths must be different")
    validate_backup(backup_path)

    database_path.parent.mkdir(parents=True, exist_ok=True)
    staging_path = temporary_path(database_path.parent, f".{database_path.name}.restore-")
    previous_path: Path | None = None
    previous_staging_path: Path | None = None
    try:
        shutil.copyfile(backup_path, staging_path)
        if database_path.exists():
            timestamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
            previous_path = database_path.with_name(
                f"{database_path.stem}.before-restore-{timestamp}{database_path.suffix}"
            )
            previous_staging_path = temporary_path(
                database_path.parent, f".{previous_path.name}.snapshot-"
            )
            sqlite_snapshot(database_path, previous_staging_path)
            os.replace(previous_staging_path, previous_path)
            previous_staging_path = None
        os.replace(staging_path, database_path)
        return previous_path
    finally:
        for path in (staging_path, previous_staging_path):
            if path is not None:
                path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("backup_file", type=Path, help="Downloaded .sqlite3 backup file")
    parser.add_argument(
        "--database",
        type=Path,
        default=Path(os.environ.get(
            "OC_APP_DB_PATH", str(Path(__file__).resolve().parent / "oc_app.sqlite3")
        )),
        help="Target database path (defaults to OC_APP_DB_PATH or backend/oc_app.sqlite3)",
    )
    args = parser.parse_args()
    try:
        previous = restore_backup(args.backup_file, args.database)
    except (OSError, sqlite3.Error, ValueError) as error:
        print(f"Restore failed: {error}")
        return 1
    print(f"Restored database: {args.database.expanduser().resolve()}")
    if previous:
        print(f"Previous database snapshot: {previous}")
    print("Start the app again to apply any newer schema migrations.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
