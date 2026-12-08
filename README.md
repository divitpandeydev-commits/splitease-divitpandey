# SplitEasy — CodGen MERN internship (Week 1 + Week 2)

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

