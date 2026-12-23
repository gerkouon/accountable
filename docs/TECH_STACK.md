This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in Postgres on Supabase, or in a local SQLite file when `DATABASE_URL` is not set and in the tests, using SQLAlchemy Core. There is no raw SQL, apart from the migration that turns on row level security, which SQLAlchemy can't express. Alembic migrations create and update the tables, and a new database is filled with the sample data.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

Supabase provides sign-in and the database. The browser signs in with `@supabase/auth-js`, and the backend checks each token with PyJWT. The app is deployed to Render as one web service, described by `render.yaml`.

The Copilot's model comes from OpenRouter, with the key in `OPENROUTER_API_KEY` and the model in `COPILOT_MODEL` (default `openrouter/free`). The backend calls it with `httpx2`, which also makes the Copilot's calls to the app's own API inside the process. There is no agent framework or SDK. In test mode a scripted stand-in answers instead, so no test calls a real model.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm run dev:test` starts them in test mode, with sample data of its own and a stand-in sign-in
- `npm run build` builds the web app, and `npm start` serves it and the API from one address
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the database to the sample data
- `npm run check` runs every check (below) and `npm test`. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting

Checks use Prettier and ESLint for the frontend, ruff and ty for the backend, and gitleaks for secrets. gitleaks is the one tool that npm and uv don't install. TypeScript 7 is the compiler (`tsc`). The `typescript` package name points to TypeScript 6, because `typescript-eslint` can't read TypeScript 7 yet.

GitHub Actions runs `npm run check:quick` on every push (`.github/workflows/ci.yml`), so the end-to-end tests are not run there. lefthook, installed by npm, runs the git pre-commit hook. The coding agent's hooks are set in `.claude/settings.json`, and their scripts are in `scripts/`.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
