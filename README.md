# SplitEasy — Full-Stack Expense Splitter (MERN)

SplitEasy is a full-stack expense-splitting web app: create private
groups, track shared expenses with flexible splits, see spending
analytics, and settle up with the fewest possible payments. Built
during the CodGen MERN virtual internship (Weeks 1–4) and then upgraded
into a polished, resume-grade product.

## Features

- **Accounts & privacy** — register/login with bcrypt-hashed passwords
  and 7-day JWT sessions; every group is visible only to its owner
  (another user's group returns 404, no token returns 401).
- **Groups** — 2–6 members per group, expenses live inside groups.
- **Flexible splits** — equal, percentage, exact amounts, or shares,
  validated server-side so splits always add up; settle-up maths in
  integer paise (no rounding leftovers).
- **Expense management** — categories (food, travel, rent, bills,
  shopping, other), notes, dates, full edit/delete, search, filters
  (category/member/date range) and sorting.
- **Settle up** — greedy algorithm produces at most (members − 1)
  payments; mark payments as paid and keep a settlement history.
- **Analytics dashboard** — total spent, your balance, top spender,
  spending by category (donut), paid-by-member (bar) and monthly trend
  (area) charts, lazy-loaded with Recharts.
- **Activity feed** per group and **CSV report export** (plus
  print/PDF-friendly layout).
- **Modern UI** — sidebar dashboard, dark/light theme (persisted),
  loading skeletons, empty states, micro-animations, fully responsive.
- **Hardened API** — restricted CORS (`CLIENT_URL`), input validation
  with friendly errors, `.env.example` on both sides, no secrets in repo.
- **Tested** — 11 settle-up unit tests, 12 auth tests and 55 route tests
  (including two-account privacy, unequal splits, settlement history,
  activity and CSV export) against an in-memory MongoDB.

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Recharts, CSS custom properties (dark/light) |
| Backend | Node.js, Express 4, JWT (`jsonwebtoken`), `bcryptjs` |
| Database | MongoDB Atlas via Mongoose |
| Hosting | Vercel (frontend), Render (backend) |
| Tests | Node test runner, `mongodb-memory-server` |

## Project structure

```
src/
  pages/        AuthPage, DashboardPage, GroupPage
  components/   Charts (lazy-loaded), Skeleton
  hooks/        useTheme (persisted dark/light)
  services/     api.js — typed API client, token handling, 401 logout
  constants.js  categories, test example
server/
  routes/       auth.js, groups.js (validation + ownership checks)
  models/       User, Group, Expense, Settlement, Activity
  middleware/   auth (JWT), errorHandler (consistent error shape)
  utils/        settlements.js (pure maths), asyncHandler
```

## API overview

| Method and path | What it does |
|---|---|
| POST /api/auth/register · /login | Create account / log in → JWT |
| GET /api/auth/me | Current user |
| GET / POST /api/groups | List / create your groups |
| DELETE /api/groups/:id | Delete group and its data |
| GET / POST /api/groups/:id/expenses | List / add expenses |
| PUT / DELETE /api/groups/:id/expenses/:expenseId | Edit / delete expense |
| GET /api/groups/:id/settlements | Balances + remaining payments |
| POST /api/groups/:id/settlements/pay | Mark a payment as paid |
| GET /api/groups/:id/settlements/history | Paid settlements |
| GET /api/groups/:id/activity | Activity feed |
| GET /api/groups/:id/export.csv | CSV report download |
| GET /api/health | Health check |

All group routes require a JWT and enforce ownership (404 for another
user's group, 401 without a token). Auth routes are rate-limited,
security headers are set with Helmet, CORS is restricted to
`CLIENT_URL`, and every error response has the shape `{ error }`.

## Architecture notes

- `server/utils/settlements.js` is a pure, framework-free module:
  balances and payments are computed in integer paise with
  largest-remainder rounding; paid settlements feed back into the same
  calculation so remaining payments shrink correctly.
- Ownership is enforced in one place (`findOwnedGroup`): a group that
  does not exist or belongs to someone else is indistinguishable (404).
- Charts are code-split (`React.lazy`) so Recharts is not in the
  initial bundle.
- New expense fields (category/notes/split) have safe defaults, so data
  created by earlier versions keeps working unchanged.

## Run locally

```bash
# Backend (terminal 1)
cd server && npm install
cp .env.example .env   # set MONGO_URI, JWT_SECRET, CLIENT_URL
npm start              # http://localhost:5000

# Frontend (terminal 2, repo root)
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm run dev            # http://localhost:5173

# Tests
cd server && npm test
```


## Live links (Week 4)

- **Live app:** https://splitease-divitpandey.vercel.app
- **Backend health check:** https://spliteasy-server.onrender.com/api/health
- **GitHub repo:** https://github.com/divitpandeydev-commits/splitease-divitpandey

> The backend runs on Render's free plan, which sleeps when idle — the
> first request after a quiet period can take ~30–60 seconds to wake up.
> If the app seems stuck loading, wait a moment and refresh.

![SplitEasy dashboard](docs/screenshots/dashboard.png)
![SplitEasy group workspace with charts and settle up](docs/screenshots/settle-up.png)
![SplitEasy dark mode](docs/screenshots/dark-mode.png)

Built 1 Dec 2026 from the Week 1 brief (`SplitEasy_Week1_Task_Brief.pdf`,
mail from info@codgen.in, 1 Dec 00:12 IST). Frontend only, React (Vite),
data in the browser. Due **7 Dec 2026** — submit live link + public GitHub
repo link via https://forms.gle/Q9MHqGjaeoUFs7op9
(reference finished app: https://spliteasy.codgen.in/).

## What it covers (all of Week 1)

- Group box: add 2–6 people, remove a person (only after their expenses are deleted)
- Theme picker: flat rent (default), trip, hostel mess, party — change it in the
  dropdown; no theme was locked in for you
- Expense form: description, amount, who paid
- Expense list below the form, with a Delete button on each
- Totals: total spent + equal share per person (total ÷ people)
- Balance view per person: paid − share → owed / owes / settled
- Stretch goal (optional in the brief, needed in Week 3): choose who shares each
  expense, via checkboxes — defaults to everyone
- Data saved in the browser (localStorage), so a refresh keeps the group/expenses
- "Load the brief's test example" button: Aman / Riya / Karan

## Verified — not assumed

`node test-balances.mjs` passes both checks (run 1 Dec 2026, 20:52 IST):

1. Brief test: Aman ₹900 (dinner) + Riya ₹300 (snacks), Karan ₹0 →
   total ₹1,200, share ₹400 each → Aman is owed ₹500, Riya owes ₹100,
   Karan owes ₹400. Exact match.
2. Stretch check: ₹600 taxi shared by Aman + Riya only →
   Aman +₹300, Riya −₹300, Karan ₹0.

A Vite production build was also run on 1 Dec 2026 in a fresh Vite React
scaffold with these exact `src/` files — `npm run build` completed with
no errors (17 modules transformed, built in 302ms).

## Use it (5 minutes)

```bash
npm create vite@latest splitease-divitpandey -- --template react
cd splitease-divitpandey
npm install
# copy src/App.jsx, src/balances.js, src/index.css from this folder
# into the new project's src/ (replace its App.jsx / index.css)
npm run dev        # check it at the local link, load the test example
```

Then push to GitHub as a **public** repo, deploy on Vercel or Netlify,
record the 30-second screen recording, and submit both links in the form
above. If you already created a repo / picked a theme on 29 Nov, copy these
files into that repo instead of creating a new one — and tell Muse the repo
name so the Day 1 step can be marked done.

## Files

- `src/App.jsx` — the whole Week 1 page
- `src/balances.js` — pure balance maths (also used by the test)
- `src/index.css` — plain responsive styling, works on a phone screen
- `test-balances.mjs` — the two checks above; run with `node test-balances.mjs`

`src/main.jsx` is the standard Vite one — keep the scaffold's, it already
imports `./index.css` and `App.jsx`. No extra dependencies were added.
## Week 2 — Save the Data (due 14 Dec 2026)

SplitEasy now has a backend: an Express API in `server/` connected to
MongoDB Atlas, and the React app loads people and expenses from it — so
data survives a page refresh. Week 1 behaviour is unchanged (group box,
theme, totals, balances, shared-by checkboxes, test example).

### Run it locally

```bash
# 1. Server
cd server
npm install
cp .env.example .env   # then put your Atlas connection string in .env as MONGO_URI
npm start              # prints "Connected to MongoDB", runs on port 5000

# 2. Client (new terminal, repo root)
npm install
npm run dev            # Vite proxies /api to localhost:5000
```

The client reads the API base URL from `VITE_API_URL` when set (for the
deployed backend); otherwise it uses `http://localhost:5000`.

### API

| Method and path | What it does | Success |
|---|---|---|
| GET /api/people | List all people | 200 |
| POST /api/people | Add a person. Body: `{ name }`. Reject duplicates. | 201 |
| DELETE /api/people/:id | Remove a person and their expenses | 200 |
| GET /api/expenses | List all expenses, newest first | 200 |
| POST /api/expenses | Add an expense. Body: `{ description, amount, paidBy }` | 201 |
| PUT /api/expenses/:id | Edit an expense | 200 |
| DELETE /api/expenses/:id | Delete an expense | 200 |

400 for bad input (missing description, amount not above 0, unknown
person) and 404 when an id does not exist. `paidBy` is a person's name,
e.g. `{ "description": "Dinner", "amount": 900, "paidBy": "Aman" }`.

### Deploying

- **Database:** create a free MongoDB Atlas cluster, allow your IP in
  Network Access, create a database user, and copy the connection string
  into `server/.env` as `MONGO_URI`. Never commit `.env` — ship
  `.env.example` instead.
- **Server:** host on Render (free tier): new Web Service from this repo,
  root directory `server`, build command `npm install`, start command
  `npm start`, environment variable `MONGO_URI` set in the Render
  dashboard. Then set `VITE_API_URL` to the Render URL when deploying the
  client on Vercel.
- **Tests:** `cd server && npm test` runs the route checks against an
  in-memory MongoDB (no Atlas account needed).

### Verified

`npm test` in `server/` passes all checks: all 7 routes with the right
status codes, validation (missing description, amount 0/negative, unknown
person, duplicate person → 400; unknown id → 404), deleting a person also
deletes their expenses, and the brief's example (Aman ₹900 + Riya ₹300,
Karan ₹0 → total ₹1,200, share ₹400 → Aman owed ₹500, Riya owes ₹100,
Karan owes ₹400).

## Week 3 — Accounts and Your Own Groups (due 21 Dec 2026)

SplitEasy now has user accounts. You register or log in, and every group
you create belongs to your account only — another user cannot see, open,
edit or delete your groups or expenses. The Week 2 Person model and the
`/api/people` and `/api/expenses` routes are gone; members are names
inside a group, and expenses live inside their group.

### What it covers

- **Register / login** with name, email and password. Passwords are
  hashed with bcrypt (`bcryptjs`) — the plain password is never stored,
  and the hash is never sent back to the client.
- **JWT sessions**: register/login return a token (valid 7 days). The
  React app keeps it in `localStorage` and sends it as
  `Authorization: Bearer <token>` on every request. Refreshing while
  logged in stays logged in; an expired or invalid token logs you out
  to the login screen automatically.
- **Friendly auth errors** (stretch goal): wrong password, email already
  registered, and short password all show a clear message.
- **Your groups**: create a group with a name and 2–6 member names
  (unique within the group), open it, or delete it (its expenses are
  deleted with it).
- **Expenses inside a group**: add, edit and delete, with who paid and
  who shares — `paidBy` and `sharedBy` must be members of that group.
  Totals and balances work exactly as in Week 1/2.
- **Privacy rule**: a group that does not exist or belongs to someone
  else returns 404 either way, so nobody can even learn that another
  user's group exists. No token (or a bad token) returns 401.

### Run it locally

```bash
# 1. Server
cd server
npm install
cp .env.example .env   # put your Atlas MONGO_URI and a long random JWT_SECRET in .env
npm start              # runs on port 5000

# 2. Client (new terminal, repo root)
npm install
npm run dev            # open the Vite link, register, create a group
```

`JWT_SECRET` signs the login tokens — use a long random string, keep it
only in `.env` (and in the Render dashboard when deployed), never commit
it. The client reads the API base URL from `VITE_API_URL` when set (for
the deployed backend); otherwise it uses `http://localhost:5000`.

### API (Week 3 — replaces the Week 2 table above)

| Method and path | What it does | Success |
|---|---|---|
| POST /api/auth/register | Create account. Body: `{ name, email, password }` → `{ token, user }` | 201 |
| POST /api/auth/login | Log in. Body: `{ email, password }` → `{ token, user }` | 200 |
| GET /api/auth/me | The logged-in user (needs token) | 200 |
| GET /api/groups | List only your groups (needs token) | 200 |
| POST /api/groups | Create group. Body: `{ name, members: [2–6 names] }` | 201 |
| DELETE /api/groups/:id | Delete your group and its expenses | 200 |
| GET /api/groups/:id/expenses | List the group's expenses, newest first | 200 |
| POST /api/groups/:id/expenses | Add expense. Body: `{ description, amount, paidBy, sharedBy? }` | 201 |
| PUT /api/groups/:id/expenses/:expenseId | Edit an expense | 200 |
| DELETE /api/groups/:id/expenses/:expenseId | Delete an expense | 200 |

Status codes: 400 for bad input (empty group name, fewer than 2 or more
than 6 members, duplicate member names, amount not above 0, `paidBy` or
`sharedBy` naming a non-member, email already registered), 401 for a
missing/bad/expired token or wrong password, and 404 for a group or
expense that does not exist **or belongs to another user**.

### Verified

`cd server && npm test` runs both suites against an in-memory MongoDB
(no Atlas account needed):

- `test-auth.mjs` — 12 checks: register returns a token with no
  password/hash in the reply, duplicate email → 400, wrong password →
  401, `/api/auth/me` without token → 401 and with token → 200.
- `test-routes.mjs` — 38 checks: group validation (1 member, 7 members,
  duplicate names, empty names → 400), expenses inside a group
  (non-member `paidBy`/`sharedBy` → 400), edit/delete, the brief's
  example (Aman ₹900 + Riya ₹300, Karan ₹0 → Aman owed ₹500, Riya owes
  ₹100, Karan owes ₹400), deleting a group deletes its expenses, and
  the **two-account privacy test**: user B sees none of user A's groups
  and gets 404 on A's expenses (read, add, edit, delete) and on
  deleting A's group; no token gets 401.

The React app builds cleanly with `npm run build` at the repo root.

## Week 4 — Settle Up and Launch (final, due 28 Dec 2026)

SplitEasy is now deployed end to end, and a group can settle up: the app
works out the fewest payments that make everyone even.

### What it covers

- **Settle Up screen** in each group: payments like "Karan pays Aman ₹400",
  or "All settled" when nobody owes anything. It refreshes automatically
  whenever an expense is added, edited or deleted.
- **Settlements API**: `GET /api/groups/:id/settlements` (login required,
  owner only — another user's group returns 404, no token returns 401).
  Returns `{ total, sharePerPerson, balances, payments }` with at most
  (members − 1) payments. The maths (`server/utils/settlements.js`) is
  done in integer paise, so rounding never creates a fake payment, and it
  respects `sharedBy` subsets.
- **Restricted CORS**: the backend only accepts browser requests from
  `CLIENT_URL` (the deployed Vercel frontend; comma-separated list
  allowed) plus local dev origins (`localhost:5173` / `4173`).
- **Deployed**: frontend on Vercel (root directory = repo root,
  `VITE_API_URL` set to the Render backend URL), backend on Render
  (root directory `server`, build `npm install`, start `npm start`, env
  `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`). `.env.example` files on both
  sides list every variable with fake example values only.
- **Render free-plan sleep**: the backend sleeps when idle, so the first
  request can take ~30–60 seconds. That is expected, not a bug.

### Verified

- `server/utils/settlements.test.mjs` — 11/11 checks (incl. unequal splits and paid settlements) (`node --test`): the
  brief's four cases (Aman 900 / Riya 300 / Karan 0 → Karan pays Aman 400,
  Riya pays Aman 100; four people; already even; no expenses), rounding
  (₹100 split three ways leaves no paise leftover) and `sharedBy` subsets.
- `cd server && npm test` against an in-memory MongoDB: auth 12/12 and
  routes 55/55, including settlements (owner 200 with correct payments,
  other user 404, no token 401) and the two-account privacy test.
- Live end to end on the deployed links above: health check, register,
  create group + expenses, settle-up payments, and a second account
  cannot see the first account's group or settlements.

## Advanced upgrade (after Week 4)

After the CodGen Week 4 submission scope, SplitEasy was upgraded into a
resume-grade product: a redesigned dashboard UI (sidebar layout,
dark/light theme, skeletons, responsive), Recharts analytics (category,
member and monthly-trend charts), expense categories/notes/dates,
unequal splits (percentage/exact/shares), search/filter/sort,
mark-as-paid settlements with history, a per-group activity feed, and
CSV export. All earlier data and accounts keep working — new fields
have safe defaults and nothing was deleted.
