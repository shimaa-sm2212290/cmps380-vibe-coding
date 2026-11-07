# Savoria: Frontend

React (Vite) + React Router + axios. It talks to the backend REST API at http://127.0.0.1:8000.

## What you need

- Node.js 20.19 or newer (22 LTS recommended) from https://nodejs.org. Check with `node -v` and `npm -v`.
- The backend running at http://127.0.0.1:8000 (see the backend README: `uvicorn main:app --reload`).

## Install and run

```powershell
cd restaurant-frontend
npm install
npm run dev
```

Open **http://localhost:5173** in the browser. Stop the server with `Ctrl+C`.

Other commands: `npm run build` (production build into `dist/`), `npm run preview` (serve that build), `npm run lint`.

## Create the project from scratch (how this project was made)

```powershell
npm create vite@latest restaurant-frontend -- --template react --no-interactive
cd restaurant-frontend
npm install
npm install react-router-dom axios
mkdir src\api, src\components, src\pages
Remove-Item src\App.css
Remove-Item -Recurse src\assets
Remove-Item public\icons.svg
```

Then add or replace the files listed below, and run `npm run dev`.

## Folder structure

```
restaurant-frontend/
├── index.html
├── package.json
├── vite.config.js
├── .env.example            (copy to .env.local to change the API address)
├── public/
│   └── favicon.svg
└── src/
    ├── main.jsx            (starts React and the router)
    ├── App.jsx             (the list of pages / routes)
    ├── index.css           (all styles)
    ├── api/
    │   ├── config.js       (API base URL: the ONE place to change it)
    │   └── client.js       (axios instance used by every page)
    ├── utils/format.js     (rating and date text)
    ├── utils/categories.js (the six menu categories: backend value + label)
    ├── context/
    │   ├── AuthContext.js, useAuth.js  (useAuth() gives user, login, register, logout)
    │   ├── AuthProvider.jsx (keeps the logged-in user, saves the token)
    │   └── roles.js        (which page each role lands on after login)
    ├── components/
    │   ├── Layout.jsx      (navigation bar + page area)
    │   ├── Navbar.jsx      (links depend on who is logged in; Logout; menu button on phones)
    │   ├── AddToCartForm.jsx (quantity + notes -> POST /cart/items)
    │   ├── admin/ (UsersAdmin, CouponsAdmin, SalesAdmin, MenuAdmin: the tabs of the Admin page)
    │   ├── Spinner.jsx, ErrorMessage.jsx (loading circle, red error box with "Try again")
    │   ├── ErrorBoundary.jsx (message instead of a blank page if a page crashes)
    │   ├── StatusBadge.jsx (coloured order status)
    │   ├── ReviewForm.jsx  (stars + comment -> POST /menu/{id}/reviews)
    │   ├── ProtectedRoute.jsx (login / role check for a page)
    │   ├── Logo.jsx        (the Savoria logo, drawn with SVG)
    │   ├── SplashScreen.jsx (welcome screen, 2.5 s or click to skip)
    │   └── MenuItemCard.jsx (clickable card)
    └── pages/
        ├── HomePage.jsx    (hero, popular items from GET /menu, Food / Drinks category cards)
        ├── MenuPage.jsx    (working: grid, search box, category buttons)
        ├── MenuItemPage.jsx (item details, reviews, add to cart, review form; address /menu/:id)
        ├── LoginPage.jsx   (working)
        ├── RegisterPage.jsx (working)
        ├── CartPage.jsx    (working: lines, quantity, coupon, Place order)
        ├── OrderPage.jsx   (one order, live status every 5 s, Cancel while pending; /orders/:id)
        ├── OrdersPage.jsx  (working: list of my orders)
        └── NotFoundPage.jsx
```

## Login, register and roles

- Register calls `POST /auth/register`, Login calls `POST /auth/login`. The token is saved in
  `localStorage` (key `token`, the user in key `user`) and `src/api/client.js` sends it on every request as
  `Authorization: Bearer <token>`.
- After login: customer -> `/menu`, staff -> `/staff/orders`, admin -> `/admin` (edit `src/context/roles.js`).
- **Navigation bar:** logged out: Menu, Login, Register. Customer: Menu, Cart, My Orders. Staff: Menu, Staff. Admin: Menu, Staff, Admin. Everyone logged in also sees Logout. On a phone the links open with the menu button.
- **Protected pages:** `/staff/orders` and `/admin` send anyone who is not logged in to the login page; a logged-in customer is sent there too and sees a "No access" message with a Go to my page / Log out choice.
- **Log out** is in the navigation bar (it leads to the login page). If the server rejects the token (expired, account disabled), the app logs out by itself.
- Protect a page with `<ProtectedRoute roles={["admin"]}>...</ProtectedRoute>` in `App.jsx`.
- Demo accounts (after `python seed.py` in the backend): `demo.ann@example.com` / `AnnPass123!` (customer),
  `demo.staff@example.com` / `StaffPass123!`, `demo.admin@example.com` / `AdminPass123!`.

## Changing the backend address

The address is defined once, in `src/api/config.js`. To use a different one (for example the
backend runs on port 8001), create a file named `.env.local` in the project root:

```
VITE_API_URL=http://127.0.0.1:8001
```

then restart `npm run dev`. (`.env.example` shows the format; `.env.local` is ignored by Git.)

## Using the API in a page

```jsx
import api, { getErrorMessage } from "../api/client";

const response = await api.get("/menu", { params: { category: "drink" } });
await api.post("/cart/items", { menu_item_id: 4, quantity: 2 });   // the login token is added automatically
```

Menu pictures: use `item.image_url` directly (`<img src={item.image_url} />`), it is the full address.

## Troubleshooting

| Problem | Fix |
|---|---|
| Home page shows "Cannot reach the server" under Popular right now | The backend is not running, or runs on another port. Start it, or set `VITE_API_URL` (see above). |
| Browser console shows a CORS error | Open the app at `http://localhost:5173` or `http://127.0.0.1:5173` (the backend allows both). Make sure the API address uses the backend's real port. |
| `npm` is not recognized | Install Node.js, then close and reopen VS Code / the terminal. |
| "Port 5173 is in use" | Vite picks the next free port automatically (for example 5174). Use the address it prints; the backend accepts any localhost port while developing. |
| Blank page after a code change | Look at the terminal running `npm run dev` and at the browser console (F12) for the error message. |
