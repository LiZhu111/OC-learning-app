# OC Learning App

A local-first study companion for families preparing for the NSW Opportunity Class (OC) test. This is an actively developed full-stack prototype built to explore practical product and backend engineering decisions, including question review, progress tracking, and local data handling.

The interface is bilingual (English and Chinese). Learning questions and explanations remain in Chinese. The application runs on one computer and does not require third-party Python packages.

## What it does

- Guides a learner through subject practice, diagnostic activities, timed sessions, mistake review, and study plans.
- Stores exam profiles, questions, plans, and attempts in SQLite.
- Grades answers on the server and returns explanations only after submission.
- Keeps questions in draft until an adult has reviewed their content, answer, explanation, source rights, and age suitability.
- Records question revisions and review events, and supports a downloadable SQLite backup and validated restore.
- Offers optional AI explanations through a server-side OpenAI API call. Core practice and planning work without an API key.

## Architecture

```text
Browser (HTML, CSS, JavaScript)
        | same-origin JSON API
Python standard-library HTTP server
        | parameterized SQL, one connection per request
SQLite database (local file)
        `-- optional server-side OpenAI Responses API call
```

The backend owns answer validation and grading. Question review status is checked when building practice catalogs and again when accepting an attempt. SQLite schema changes are recorded as migrations. These choices keep the local prototype understandable while making data flow and validation responsibilities explicit.

## Run locally

Requires Python 3.10 or newer. From the repository root:

```bash
python backend/server.py
```

Open <http://127.0.0.1:8000>. The database is created locally at `backend/oc_app.sqlite3` and is ignored by Git.

For optional AI explanations, set the key in the server's environment before starting it:

```powershell
$env:OPENAI_API_KEY = "your-key"
$env:OPENAI_MODEL = "gpt-4.1-mini"
python backend/server.py
```

Never commit API keys or local database files.

## Verification

Run the API contract and static-resource tests with:

```bash
python -m unittest discover -s tests -v
```

The tests use temporary SQLite databases and mock the AI response; they do not require a real API key.

## Project status and next steps

The local end-to-end flows for practice, plans, attempts, review, and reporting are implemented. The included seed file contains 36 original example questions, and all are drafts. There are currently no reviewed questions ready for student practice. Content review by an adult and usability sessions with children in the target age group are still needed.

The next product milestone is to review an initial set of questions, observe real users completing core tasks, and use those observations to improve the interface and content. A later milestone would add authenticated accounts, family-level access control, hosted storage, and off-device backups before supporting multiple households.

## Scope and limitations

This is a single-machine prototype. It has no accounts, family isolation, hosted deployment, automatic backup, or remote sync. The parent/student switch is a UI mode, not an authorization boundary. The question-review workflow records decisions but is not a security boundary. Do not use it to store sensitive information or expose it as a public service.

## Project notes

- [中文项目说明](README.zh-CN.md)
- [Architecture learning notes](架构学习记录.md)
- [Implementation roadmap](实现路线.md)

