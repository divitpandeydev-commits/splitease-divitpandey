# SplitEasy — CodGen Week 1 starter (ready to drop into your repo)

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
