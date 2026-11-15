# Savoria: Frontend

The website for the Savoria restaurant ordering app. Built with React (Vite), React Router and axios.
It talks to the backend REST API (default address: `http://127.0.0.1:8000`).

## Requirements

- Node.js 20.19 or newer (22 LTS recommended). Check with `node -v`.
- The backend running (see the backend README: `uvicorn main:app --reload`) and filled with demo data (`python seed.py`).

## Install

```powershell
cd restaurant_frontend
npm install
```

## Run in development

```powershell
npm run dev
```

Open **http://localhost:5173**. Stop with `Ctrl+C`.

Other commands: `npm run build` (production build into `dist/`), `npm run preview` (serve that build), `npm run lint`.

## Backend address

The default is `http://127.0.0.1:8000`. If the backend runs somewhere else (for example on port 8001), create a file
named `.env.local` in the project root (next to `package.json`) with:

```
VITE_API_URL=http://127.0.0.1:8001
```

Then stop and restart `npm run dev`. (`.env.example` shows the format.) The address is read in one place: `src/api/config.js`.

## Test it end to end

Demo accounts (created by `python seed.py` in the backend):

| Role | Email | Password |
|---|---|---|
| Admin | demo.admin@example.com | AdminPass123! |
| Staff | demo.staff@example.com | StaffPass123! |
| Customer | demo.ann@example.com | AnnPass123! |
| Customer | demo.ben@example.com | BenPass123! |

Coupons: `WELCOME10`, `SAVE20`, `ONCE50` (valid), `EXPIRED15`, `PAUSED30` (should be refused).

**Customer**
- [ ] The Savoria welcome screen appears, then the Home page (click to skip it).
- [ ] Register a new account (name, email, password of 8+ characters). You land on the Menu. A duplicate email shows an error.
- [ ] Log out, then log in again. A wrong password shows an error.
- [ ] Menu: click each category button (Main Dishes, Side Dishes, Desserts, Soft Drinks, Hot Drinks, Cold Drinks) and All; try the search box.
- [ ] Open an item. Add it to the cart with a quantity of 2 and a note such as "no onions".
- [ ] Cart: change a quantity, remove a line, apply `SAVE20` (the discount shows), try `EXPIRED15` (an error shows).
- [ ] Checkout: "Place order" stays disabled until you fill in the delivery address, a phone number (7 to 15 digits) and choose Cash or Card.
- [ ] Place the order. You are taken to the order page with the status "pending", showing your address, phone and payment method.
- [ ] My Orders: the new order is at the top. Open it.
- [ ] While it is still pending, cancel it ("Cancel order", then "Yes, cancel it"). The status becomes "cancelled".
- [ ] Place another order and leave it open on its page (see the staff step below).
- [ ] Leave a review on an item you ordered (it must be in a completed order).
- [ ] My Profile (in the navigation bar): see your name, email, location and phone; Edit profile, change them, Save. The name in the navigation bar updates. A taken email shows an error.

**Staff** (use a second browser window or a private window)
- [ ] Log in as staff. You land on the Staff page, which lists all customers' orders.
- [ ] Each order shows the delivery address, the phone number (a link) and the payment method.
- [ ] Use the status filter and the newest / oldest sort.
- [ ] Move the customer's order: Start preparing, then Mark ready, then Mark completed.
- [ ] In the customer's window the status updates by itself within a few seconds, and the Cancel button disappears once it is "preparing".
- [ ] Place a new order as the customer: it shows up on the Staff page by itself.

**Admin**
- [ ] Log in as admin. You land on the Admin page.
- [ ] Orders: all orders with their delivery details; filter by status and sort.
- [ ] Users: search, filter by role, change a customer's role, disable an account (that user can no longer log in), enable it again.
- [ ] Coupons: create a coupon, edit its percentage, deactivate it, delete it.
- [ ] Sales: change the date range and check the orders and revenue per day.
- [ ] Menu: add an item, edit it, upload a picture, replace it, remove it, then delete the item.

**Access rules**
- [ ] Logged out: `/cart`, `/orders`, `/staff/orders` and `/admin` send you to the login page.
- [ ] As a customer: `/staff/orders` and `/admin` show "No access".
- [ ] On a phone-sized window (or F12, then the device toolbar) the menu button and all pages fit the screen.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Cannot reach the server" | The backend is not running, or runs on another port. Start it, or set `VITE_API_URL` (see above). |
| CORS error in the browser console | Open the app at `http://localhost:5173` or `http://127.0.0.1:5173`, and make sure `VITE_API_URL` uses the backend's real port. |
| The menu is empty or shows an error after updating | Use the updated backend, then run `python upgrade_db.py` once (it moves old food / drink items to the six new categories). |
| `npm` is not recognized | Install Node.js, then close and reopen VS Code / the terminal. |
| "Port 5173 is in use" | Vite uses the next free port (for example 5174). Use the address it prints. |
| Blank page after a code change | Look at the terminal running `npm run dev` and the browser console (F12). |

## Security headers (production)

`npm run build` adds a **Content-Security-Policy** to the site. It lets the page load only its own
scripts and styles, Google Fonts, and the backend (API calls and menu pictures). Injected scripts
are blocked. The policy is defined in one place, `security-headers.js`, and built from
`VITE_API_URL`, so **set `VITE_API_URL` to the real backend address before building**.

| Where | What it contains |
|---|---|
| `dist/index.html` | `<meta http-equiv="Content-Security-Policy">` with every directive except `frame-ancestors` |
| `npm run preview` | The full policy as real HTTP headers, plus `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` |
| `dist/_headers` | The same headers, picked up automatically by Netlify and Cloudflare Pages |

`npm run dev` has no policy: Vite's hot reload needs inline scripts.

**Clickjacking protection needs real headers.** Browsers ignore `frame-ancestors` and
`X-Frame-Options` in a `<meta>` tag, so the web server must send them. On Netlify / Cloudflare Pages
`dist/_headers` does it. For other servers, copy the three lines from `dist/_headers` after building,
for example nginx:

```nginx
add_header Content-Security-Policy "<the value from dist/_headers>" always;
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
```

As a backup for hosts that can't send headers, the app refuses to start inside a frame and shows a
short message instead (`src/main.jsx`).

If menu pictures come from another address than `VITE_API_URL` (a CDN, or a different
`PUBLIC_BASE_URL` on the backend), add it to `VITE_CSP_IMG_ORIGINS` (see `.env.example`).
If you add a new outside service (analytics, maps, another font host), add its address to
`security-headers.js`, or the browser will block it; look for "Content Security Policy" errors in the
browser console.
