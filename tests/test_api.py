"""Local API contract checks using isolated temporary SQLite databases."""

from __future__ import annotations

import copy
import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch


PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
_OLD_DB_PATH = os.environ.get("OC_APP_DB_PATH")
_IMPORT_DB_DIR = tempfile.TemporaryDirectory(prefix="oc-app-import-")
os.environ["OC_APP_DB_PATH"] = str(Path(_IMPORT_DB_DIR.name) / "import.sqlite3")
from backend import server  # noqa: E402
from backend.restore_backup import restore_backup, sqlite_snapshot  # noqa: E402

if _OLD_DB_PATH is None:
    os.environ.pop("OC_APP_DB_PATH", None)
else:
    os.environ["OC_APP_DB_PATH"] = _OLD_DB_PATH


class FakeHTTPResponse:
    def __init__(self, payload: dict) -> None:
        self.body = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *_args) -> None:
        return None

    def read(self, _size: int = -1) -> bytes:
        return self.body


class ApiContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.temp_directory = tempfile.TemporaryDirectory(prefix="oc-app-api-tests-")
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.AppHandler)
        cls.base_url = f"http://127.0.0.1:{cls.httpd.server_address[1]}"
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()
        cls.thread.join(timeout=2)
        cls.temp_directory.cleanup()
        _IMPORT_DB_DIR.cleanup()

    def setUp(self) -> None:
        server.DB_PATH = Path(self.temp_directory.name) / f"{self._testMethodName}.sqlite3"
        server.initialize_database()

    def request_json(
        self,
        method: str,
        path: str,
        payload: dict | None = None,
        headers: dict | None = None,
    ):
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        request_headers = {"Content-Type": "application/json"}
        if headers:
            request_headers.update(headers)
        request = Request(
            self.base_url + path,
            data=body,
            method=method,
            headers=request_headers,
        )
        try:
            with urlopen(request, timeout=3) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except HTTPError as error:
            with error:
                return error.code, json.loads(error.read().decode("utf-8"))

    def test_schema_migration_is_recorded_once(self) -> None:
        connection = sqlite3.connect(server.DB_PATH)
        try:
            first = connection.execute(
                "SELECT version, name FROM schema_migrations ORDER BY version"
            ).fetchall()
        finally:
            connection.close()
        self.assertEqual(first, [(1, "legacy_schema_upgrade")])

        server.initialize_database()

        connection = sqlite3.connect(server.DB_PATH)
        try:
            second = connection.execute(
                "SELECT version, name FROM schema_migrations ORDER BY version"
            ).fetchall()
        finally:
            connection.close()
        self.assertEqual(second, first)

    def test_legacy_schema_migration_preserves_attempts(self) -> None:
        legacy_path = Path(self.temp_directory.name) / "legacy-schema.sqlite3"
        connection = sqlite3.connect(legacy_path)
        try:
            connection.executescript(
                """
                CREATE TABLE exam_profiles (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, exam_year INTEGER,
                    entry_year INTEGER, subjects_json TEXT NOT NULL,
                    dates_json TEXT NOT NULL DEFAULT '[]', official_url TEXT NOT NULL DEFAULT '',
                    last_verified TEXT, status TEXT NOT NULL DEFAULT 'active',
                    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
                );
                CREATE TABLE subjects (
                    id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL,
                    description TEXT NOT NULL, sort_order INTEGER NOT NULL
                );
                CREATE TABLE skills (
                    id TEXT PRIMARY KEY, subject_id TEXT NOT NULL, name TEXT NOT NULL
                );
                CREATE TABLE questions (
                    id TEXT PRIMARY KEY, skill_id TEXT NOT NULL, level INTEGER NOT NULL,
                    difficulty TEXT NOT NULL, type TEXT NOT NULL, prompt TEXT NOT NULL,
                    options_json TEXT NOT NULL, correct_index INTEGER NOT NULL,
                    explanation TEXT NOT NULL, source TEXT NOT NULL,
                    review_status TEXT NOT NULL, UNIQUE(skill_id, level)
                );
                CREATE TABLE study_plans (
                    id TEXT PRIMARY KEY, subject_id TEXT NOT NULL, skill_id TEXT NOT NULL,
                    question_count INTEGER NOT NULL, due_date TEXT,
                    owner TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL
                );
                CREATE TABLE attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, question_id TEXT NOT NULL,
                    skill_id TEXT NOT NULL, subject_id TEXT NOT NULL,
                    selected_index INTEGER NOT NULL, correct_index INTEGER NOT NULL,
                    is_correct INTEGER NOT NULL, created_at TEXT NOT NULL
                );
                INSERT INTO subjects VALUES ('reading', '阅读', '📖', '阅读练习', 0);
                INSERT INTO skills VALUES ('main', 'reading', '理解文章主旨');
                INSERT INTO questions VALUES (
                    'main-0', 'main', 0, 'basic', 'multiple_choice', 'legacy prompt',
                    '["A","B"]', 1, 'legacy explanation', 'legacy source', 'draft'
                );
                INSERT INTO attempts (
                    question_id, skill_id, subject_id, selected_index,
                    correct_index, is_correct, created_at
                ) VALUES ('main-0', 'main', 'reading', 0, 1, 0, '2026-11-10T00:00:00+00:00');
                """
            )
            connection.commit()
        finally:
            connection.close()

        original_path = server.DB_PATH
        server.DB_PATH = legacy_path
        try:
            server.initialize_database()
            connection = server.connect_db()
            try:
                attempt = connection.execute(
                    "SELECT question_id, exam_profile_id, duration_ms, error_type FROM attempts"
                ).fetchone()
                migration = connection.execute(
                    "SELECT version FROM schema_migrations WHERE version=1"
                ).fetchone()
            finally:
                connection.close()
        finally:
            server.DB_PATH = original_path

        self.assertEqual(tuple(attempt), ("main-0", "oc", 0, None))
        self.assertEqual(migration["version"], 1)

    def test_health_and_static_assets_are_served(self) -> None:
        status, payload = self.request_json("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertEqual(payload["status"], "ok")
        for path, expected_type in (
            ("/assets/app.css", "text/css"),
            ("/assets/app-core.js", "text/javascript"),
            ("/assets/app-plans.js", "text/javascript"),
            ("/assets/app-content.js", "text/javascript"),
        ):
            with urlopen(self.base_url + path, timeout=3) as response:
                self.assertEqual(response.status, 200)
                self.assertTrue(response.headers["Content-Type"].startswith(expected_type))
                self.assertGreater(len(response.read()), 100)

    def test_local_server_rejects_foreign_host_and_origin(self) -> None:
        port = self.httpd.server_address[1]
        status, payload = self.request_json(
            "GET", "/api/health", headers={"Host": f"attacker.example:{port}"}
        )
        self.assertEqual(status, 403)
        self.assertEqual(payload["error"], "local_host_required")

        status, payload = self.request_json(
            "GET",
            "/api/health",
            headers={"Origin": f"http://attacker.example:{port}"},
        )
        self.assertEqual(status, 403)
        self.assertEqual(payload["error"], "local_origin_required")

    def test_backup_download_is_a_consistent_sqlite_snapshot(self) -> None:
        with urlopen(self.base_url + "/api/backup", timeout=3) as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.headers["Content-Type"], "application/vnd.sqlite3")
            self.assertIn("attachment; filename=", response.headers["Content-Disposition"])
            backup_bytes = response.read()

        backup_path = Path(self.temp_directory.name) / "downloaded-backup.sqlite3"
        backup_path.write_bytes(backup_bytes)
        connection = sqlite3.connect(backup_path)
        try:
            integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
            question_count = connection.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
            attempt_count = connection.execute("SELECT COUNT(*) FROM attempts").fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(integrity, "ok")
        self.assertEqual(question_count, 36)
        self.assertEqual(attempt_count, 0)

    def test_restore_validates_backup_and_preserves_previous_database(self) -> None:
        directory = Path(self.temp_directory.name)
        target_path = directory / "restore-target.sqlite3"
        source_path = directory / "restore-source.sqlite3"
        backup_path = directory / "restore-input.sqlite3"

        server.DB_PATH = source_path
        server.initialize_database()
        sqlite_snapshot(source_path, backup_path)

        server.DB_PATH = target_path
        server.initialize_database()
        connection = server.connect_db()
        try:
            connection.execute(
                "UPDATE exam_profiles SET name='Target sentinel' WHERE id='oc'"
            )
            connection.commit()
        finally:
            connection.close()

        previous_path = restore_backup(backup_path, target_path)
        self.assertIsNotNone(previous_path)
        connection = sqlite3.connect(target_path)
        try:
            restored_name = connection.execute(
                "SELECT name FROM exam_profiles WHERE id='oc'"
            ).fetchone()[0]
            restored_questions = connection.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(restored_name, "NSW OC · 2028 年入学")
        self.assertEqual(restored_questions, 36)

        connection = sqlite3.connect(previous_path)
        try:
            previous_name = connection.execute(
                "SELECT name FROM exam_profiles WHERE id='oc'"
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(previous_name, "Target sentinel")

        invalid_path = directory / "invalid.sqlite3"
        invalid_path.write_bytes(b"not a database")
        with self.assertRaises(ValueError):
            restore_backup(invalid_path, target_path)

    def test_seed_questions_are_drafts_and_hidden_from_practice_catalog(self) -> None:
        status, manager = self.request_json("GET", "/api/exams/oc/questions")
        self.assertEqual(status, 200)
        self.assertEqual(len(manager["questions"]), 36)
        self.assertTrue(all(item["review_status"] == "draft" for item in manager["questions"]))

        status, catalog = self.request_json("GET", "/api/catalog?lang=zh&exam_id=oc")
        self.assertEqual(status, 200)
        practice_count = sum(
            len(skill["questions"])
            for subject in catalog["subjects"].values()
            for skill in subject["skills"]
        )
        self.assertEqual(practice_count, 0)

    def test_draft_question_cannot_be_submitted(self) -> None:
        status, payload = self.request_json(
            "POST",
            "/api/attempts",
            {
                "question_id": "main-0",
                "subject_id": "reading",
                "skill_id": "main",
                "selected_index": 0,
                "duration_ms": 900,
                "exam_profile_id": "oc",
            },
        )
        self.assertEqual(status, 409)
        self.assertEqual(payload["error"], "question_not_reviewed")

        connection = server.connect_db()
        try:
            attempt_count = connection.execute("SELECT COUNT(*) FROM attempts").fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(attempt_count, 0)

    def test_ai_endpoint_does_not_call_provider_for_draft_question(self) -> None:
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}):
            with patch.object(server, "urlopen") as provider:
                status, payload = self.request_json(
                    "POST",
                    "/api/ai/explain",
                    {"question_id": "main-0", "selected_index": 0, "locale": "zh"},
                )
        self.assertEqual(status, 409)
        self.assertEqual(payload["error"], "question_not_reviewed")
        provider.assert_not_called()

    def mark_question_reviewed_for_ai_fixture(self) -> None:
        connection = server.connect_db()
        try:
            connection.execute(
                "UPDATE questions SET review_status='reviewed', rights_status='original' WHERE id='main-0'"
            )
            connection.commit()
        finally:
            connection.close()

    def test_ai_explanation_uses_server_key_and_completed_text(self) -> None:
        self.mark_question_reviewed_for_ai_fixture()
        fake_response = FakeHTTPResponse(
            {
                "status": "completed",
                "output": [
                    {"type": "reasoning", "summary": []},
                    {
                        "type": "message",
                        "content": [{"type": "output_text", "text": "这道题考查从故事线索理解人物特点。"}],
                    },
                ],
            }
        )
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key", "OPENAI_MODEL": "test-model"}):
            with patch.object(server, "urlopen", return_value=fake_response) as provider:
                status, payload = self.request_json(
                    "POST",
                    "/api/ai/explain",
                    {"question_id": "main-0", "selected_index": 1, "locale": "en"},
                )

        self.assertEqual(status, 200)
        self.assertEqual(payload["explanation"], "这道题考查从故事线索理解人物特点。")
        self.assertNotIn("test-key", json.dumps(payload))
        request = provider.call_args.args[0]
        request_payload = json.loads(request.data.decode("utf-8"))
        model_input = json.loads(request_payload["input"])
        self.assertEqual(request_payload["model"], "test-model")
        self.assertFalse(request_payload["store"])
        self.assertIn("中文", request_payload["instructions"])
        self.assertEqual(request.get_header("Authorization"), "Bearer test-key")
        self.assertEqual(model_input["selected_answer"], "下雨天很冷")
        self.assertEqual(model_input["correct_answer"], "小雨乐于助人")

    def test_ai_endpoint_rejects_incomplete_provider_response(self) -> None:
        self.mark_question_reviewed_for_ai_fixture()
        fake_response = FakeHTTPResponse({"status": "incomplete", "output": []})
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}):
            with patch.object(server, "urlopen", return_value=fake_response):
                status, payload = self.request_json(
                    "POST",
                    "/api/ai/explain",
                    {"question_id": "main-0", "selected_index": 0, "locale": "zh"},
                )
        self.assertEqual(status, 502)
        self.assertEqual(payload["error"], "ai_incomplete_response")

    def test_reviewed_question_answer_is_scored_and_persisted(self) -> None:
        status, manager = self.request_json("GET", "/api/exams/oc/questions")
        self.assertEqual(status, 200)
        question = next(item for item in manager["questions"] if item["id"] == "main-0")

        status, queue = self.request_json("GET", "/api/exams/oc/review-queue")
        self.assertEqual(status, 200)
        self.assertIn("main-0", {item["id"] for item in queue["questions"]})

        review_path = "/api/exams/oc/questions/main-0/review"
        checklist = {
            "prompt_and_options": True,
            "correct_answer": True,
            "explanation": True,
            "source_and_permissions": True,
            "age_appropriate": True,
        }
        status, invalid_review = self.request_json(
            "PATCH", review_path, {"status": "reviewed", "checklist": {}}
        )
        self.assertEqual(status, 400)
        self.assertEqual(invalid_review["error"], "review_checklist_required")

        status, rights_blocked = self.request_json(
            "PATCH", review_path, {"status": "reviewed", "checklist": checklist}
        )
        self.assertEqual(status, 409)
        self.assertEqual(rights_blocked["error"], "question_rights_unconfirmed")

        status, edited = self.request_json(
            "POST",
            "/api/exams/oc/questions",
            {
                "question_id": question["id"],
                "subject_name": question["subject"],
                "skill_name": question["skill"],
                "level": question["level"],
                "difficulty": question["difficulty"],
                "prompt": question["prompt"],
                "options": question["options"],
                "hints": question["hints"],
                "correct_index": question["correct_index"],
                "explanation": question["explanation"],
                "source": question["source"],
                "rights_status": "original",
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(edited["review_status"], "draft")

        status, approved = self.request_json(
            "PATCH", review_path, {"status": "reviewed", "checklist": checklist}
        )
        self.assertEqual(status, 200)
        self.assertEqual(approved["review_status"], "reviewed")

        status, catalog = self.request_json("GET", "/api/catalog?lang=zh&exam_id=oc")
        self.assertEqual(status, 200)
        available_questions = [
            item
            for subject in catalog["subjects"].values()
            for skill in subject["skills"]
            for item in skill["questions"]
        ]
        self.assertEqual([item[7] for item in available_questions], ["main-0"])
        self.assertEqual(len(available_questions[0]), 10)

        status, result = self.request_json(
            "POST",
            "/api/attempts",
            {
                "question_id": "main-0",
                "subject_id": "reading",
                "skill_id": "main",
                "selected_index": 0,
                "duration_ms": 900,
                "exam_profile_id": "oc",
            },
        )
        self.assertEqual(status, 201)
        self.assertTrue(result["saved"])
        self.assertTrue(result["is_correct"])

        connection = server.connect_db()
        try:
            review_events = connection.execute(
                "SELECT question_version, checklist_json FROM question_review_events WHERE question_id='main-0'"
            ).fetchall()
            self.assertEqual(len(review_events), 1)
            self.assertEqual(review_events[0]["question_version"], 2)
            self.assertEqual(set(json.loads(review_events[0]["checklist_json"])), set(checklist))
            attempt_count = connection.execute("SELECT COUNT(*) FROM attempts").fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(attempt_count, 1)

    def test_learning_report_includes_error_patterns_and_next_steps(self) -> None:
        self.mark_question_reviewed_for_ai_fixture()
        connection = server.connect_db()
        try:
            correct_index = connection.execute(
                "SELECT correct_index FROM questions WHERE id='main-0'"
            ).fetchone()[0]
        finally:
            connection.close()
        wrong_index = (correct_index + 1) % 4
        status, result = self.request_json(
            "POST",
            "/api/attempts",
            {
                "question_id": "main-0",
                "subject_id": "reading",
                "skill_id": "main",
                "selected_index": wrong_index,
                "duration_ms": 1200,
                "exam_profile_id": "oc",
            },
        )
        self.assertEqual(status, 201)
        self.assertFalse(result["is_correct"])

        status, tagged = self.request_json(
            "PATCH",
            f"/api/attempts/{result['id']}/error-type",
            {"error_type": "misread"},
        )
        self.assertEqual(status, 200)

        status, report = self.request_json("GET", "/api/report?exam_id=oc&period=all")
        self.assertEqual(status, 200)
        reading = next(subject for subject in report["subjects"] if subject["subject_id"] == "reading")
        self.assertEqual(reading["error_types"], {"misread": 1})
        main_skill = next(skill for skill in reading["skills"] if skill["skill_id"] == "main")
        self.assertEqual(main_skill["next_step"], "try_more")

    def test_clearing_progress_removes_attempts_but_keeps_plans(self) -> None:
        self.mark_question_reviewed_for_ai_fixture()
        status, created = self.request_json(
            "POST",
            "/api/plans",
            {
                "exam_profile_id": "oc",
                "subject_id": "maths",
                "skill_id": "geometry",
                "question_count": 1,
                "owner": "parent",
            },
        )
        self.assertEqual(status, 201)
        plan_id = created["plan"]["id"]
        connection = server.connect_db()
        try:
            correct_index = connection.execute(
                "SELECT correct_index FROM questions WHERE id='main-0'"
            ).fetchone()[0]
        finally:
            connection.close()
        status, _attempt = self.request_json(
            "POST",
            "/api/attempts",
            {
                "question_id": "main-0",
                "subject_id": "reading",
                "skill_id": "main",
                "selected_index": correct_index,
                "duration_ms": 850,
                "exam_profile_id": "oc",
            },
        )
        self.assertEqual(status, 201)
        status, _exam = self.request_json(
            "POST",
            "/api/exams",
            {"id": "other-exam", "name": "Other exam", "subjects": ["Mathematics"]},
        )
        self.assertEqual(status, 201)
        connection = server.connect_db()
        try:
            connection.execute(
                """INSERT INTO attempts
                   (question_id, exam_profile_id, skill_id, subject_id, selected_index,
                    correct_index, is_correct, duration_ms, created_at)
                   VALUES ('custom-question', 'other-exam', 'main', 'reading', 0, 1, 1, 600,
                           '2026-11-11T00:00:00+00:00')"""
            )
            connection.commit()
        finally:
            connection.close()

        status, result = self.request_json("DELETE", "/api/progress?exam_id=oc")
        self.assertEqual(status, 200)
        self.assertTrue(result["deleted"])
        status, plans = self.request_json("GET", "/api/plans?exam_id=oc&period=all")
        self.assertEqual(status, 200)
        self.assertIn(plan_id, {plan["id"] for plan in plans["plans"]})
        connection = server.connect_db()
        try:
            remaining_attempts = connection.execute(
                "SELECT exam_profile_id FROM attempts"
            ).fetchall()
            self.assertEqual([row[0] for row in remaining_attempts], ["other-exam"])
            self.assertEqual(
                connection.execute("SELECT COUNT(*) FROM study_plans").fetchone()[0], 1
            )
        finally:
            connection.close()

    def test_study_plan_can_be_created_read_and_completed(self) -> None:
        status, created = self.request_json(
            "POST",
            "/api/plans",
            {
                "exam_profile_id": "oc",
                "subject_id": "maths",
                "skill_id": "geometry",
                "question_count": 3,
                "due_date": "2026-11-20",
                "owner": "parent",
            },
        )
        self.assertEqual(status, 201)
        plan_id = created["plan"]["id"]
        self.assertEqual(created["plan"]["status"], "pending")

        status, listing = self.request_json("GET", "/api/plans?exam_id=oc&period=all")
        self.assertEqual(status, 200)
        self.assertEqual(listing["summary"]["planCount"], 1)
        self.assertEqual(listing["plans"][0]["id"], plan_id)

        status, updated = self.request_json(
            "PATCH", f"/api/plans/{plan_id}", {"status": "completed"}
        )
        self.assertEqual(status, 200)
        self.assertEqual(updated["status"], "completed")

        status, completed = self.request_json("GET", "/api/plans?exam_id=oc&period=all")
        self.assertEqual(status, 200)
        self.assertEqual(completed["summary"]["completedCount"], 1)

    def test_seed_validator_reports_duplicate_skill_level_before_database_write(self) -> None:
        invalid_seed = copy.deepcopy(server.SEED)
        duplicate = copy.deepcopy(invalid_seed["questions"][0])
        duplicate["id"] = "main-duplicate"
        invalid_seed["questions"].append(duplicate)
        with patch.object(server, "SEED", invalid_seed):
            with self.assertRaisesRegex(ValueError, "more than one question"):
                server.validate_seed_data()


if __name__ == "__main__":
    unittest.main()
