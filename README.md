# SmartAttend AI

SmartAttend AI is a browser-first classroom attendance system for teachers and students. Teachers create course sections and attendance sessions, while students join classes, enroll a face profile, and check in with a short live scan.

## Workspace layout

```text
backend/   FastAPI API, services, database models, tests
frontend/  React + Vite + Tailwind user interface
spec.md    Original product/implementation spec
```

## Backend

1. Create a virtual environment.
2. Install dependencies from `backend/requirements.txt`.
3. Copy `backend/.env.example` to `backend/.env`.
4. Run:

```bash
uvicorn app.main:app --reload
```

The backend defaults to SQLite for local development and accepts a PostgreSQL `DATABASE_URL` for deployment.

## Frontend

1. Install dependencies from `frontend/package.json`.
2. Copy `frontend/.env.example` to `frontend/.env`.
3. Run:

```bash
npm run dev
```

On Windows PowerShell with script execution disabled, use `npm.cmd run dev`.

## Notes

- Face embedding and anti-spoofing are implemented behind a service interface so the MVP can run locally with a heuristic provider and be replaced by production-grade models later.
- Raw enrollment/check-in images are processed in memory and are not stored.
