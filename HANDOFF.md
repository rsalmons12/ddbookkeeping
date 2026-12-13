# BC Book Ledger: handoff notes for the next Claude

This folder is the full source of **BC Book Ledger**, a small-business bookkeeping web app (a simpler QuickBooks). It is a starting point for a new project. Read this first, then `README.md`.

## What it does
- Drop in bank and card statements (CSV, Excel, OFX/QFX/QBO, PDF). Every line is sorted into a category automatically: keyword rules, rules learned from the owner's choices, and Claude when an API key is set.
- **To review** list: only what Ledger wasn't sure about (checks to name, Zelle/Cash App payments, card payments, items over $5,000, uncategorized), each with a Pay to box.
- Several businesses per login, with people and access levels (viewer, bookkeeper, manager, owner).
- Profit & loss and a tax summary by Schedule C line, budgets, invoices and customers, a check register that clears against statements, a Square sync, receipts and files.
- Contractors list and 1099 tracking (W-9s attached), write-off labels (Claude can decide them), categories for loans and charitable donations.
- Year-end tab: progress stages, "Have Claude finish", a CPA package ZIP (workbook, receipts, statements, W-9s, 1099 CSV, cover note), closing a year (locked by a database trigger).
- Statement checks: beginning balance + lines read = ending balance; **Fix my books** re-reads kept PDFs, splits merged check rows, removes balance lines and duplicates.
- **Undo / History** for every change (`lib/history.js` snapshots the rows a request changes).
- Search bar across all months.

## Stack
- Node 22+, Express 5, PostgreSQL (`pg`), plain ES-module frontend (no build step, strict CSP), `exceljs`, `multer`, `pdfjs-dist`, `zod`, `@anthropic-ai/sdk` (optional).
- Database schema = `migrations/*.sql`, applied once each in order at start-up (`lib/db.js`).

## Layout
- `server.js`: app setup, security headers, mounts the routers. `/api/b/:bookId/...` goes through `loadBook` (membership + role) and then `historyRoutes` (undo recording).
- `lib/`: `categorize.js` (keyword engine, business categories, account names from file names), `parse.js` (CSV/Excel/OFX/PDF text readers, balance check), `ai.js` (Claude: PDF reading, sorting, write-off decisions, receipts and checks), `writeoff.js`, `access.js`, `auth.js` (scrypt passwords, cookie sessions), `history.js`, `zip.js`, `table.js` (CSV/XLSX).
- `routes/`: `ledger.js` (data, import, transactions, rules, categories, repair, account rename), `reports.js`, `accountant.js` (1099s, contractors, year-end, CPA package, close/reopen), `checks.js`, `invoices.js`, `attachments.js`, `books.js`, `square.js`.
- `public/`: `index.html` + `app.js` (Overview) and one module per tab or panel (`review.js`, `checks.js`, `reports.js`, `yearend.js`, `history.js`, `suspect.js`, `contractors.js`, ...).
- `test/api.test.js`: end-to-end API tests against a real Postgres database.

## Run it
```bash
cp .env.example .env        # set DATABASE_URL (and ANTHROPIC_API_KEY to turn on Claude)
npm install
npm run dev                 # http://127.0.0.1:3000; the first sign-up becomes the owner
TEST_DATABASE_URL=postgres://... npm test   # the test database is wiped
```
Docker: `docker compose up`. Render: `render.yaml` (web service + Postgres). Secrets go in the host's environment settings, never in the code.

## Conventions used so far
- Plain-language UI text for a non-accountant owner; every destructive action can be undone.
- Money out is negative, money in positive. Categories have a kind: `spend`, `income` or `transfer` (transfer = not counted in profit).
- Transaction `source`: `auto`, `rule`, `claude`, `manual`, `final`; automatic re-filing never touches `manual` or `final`.
- Add schema changes as a new numbered file in `migrations/`; never edit an old one.
- Add a test in `test/api.test.js` for each feature.

## Not included
- No `.env` and no keys, data or database: set your own.
- `node_modules` is left out: run `npm install`.
