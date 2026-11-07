# Restaurant ordering frontend

A static frontend (plain HTML, CSS and JavaScript modules, no build step) for the ordering API:
menu, cart, orders with live status, a kitchen screen for staff, and an admin area
(menu, orders, coupons, users, statistics).

It talks to the backend at `http://127.0.0.1:8000` (set in `js/api.js`).

## 1. Start the backend

From the backend folder (install its dependencies first if you haven't; see the backend README):

```bash
python seed.py                  # creates the database and the demo data
uvicorn main:app --reload       # serves the API on http://127.0.0.1:8000
```

Check that it works by opening <http://127.0.0.1:8000/docs>. The interactive API documentation should load.

Run `python seed.py` again whenever you want to reset the demo data. After a reset, log out and log in again
in the frontend (user ids may have changed), or run `localStorage.clear()` in the browser console.

## 2. Open the frontend with VS Code Live Server

The pages use JavaScript modules, which browsers block on `file://` addresses, so the folder has to be served.

1. Install the **Live Server** extension (Ritwick Dey) in VS Code.
2. Use **File > Open Folder** and open **this `frontend` folder itself**, so `index.html` is at the root of the site.
3. Make sure Live Server uses port 5500. Create `.vscode/settings.json` in this folder if you want it fixed:

   ```json
   {
     "liveServer.settings.port": 5500
   }
   ```

4. Right-click `index.html` and choose **Open with Live Server**, or click **Go Live** in the status bar.
5. Open <http://127.0.0.1:5500/>. It forwards to the menu.

> Use `127.0.0.1` consistently. `http://localhost:5500` and `http://127.0.0.1:5500` are different origins
> for CORS (see section 4).

Any other static server works too, for example `python -m http.server 5500` run inside this folder.

## 3. Demo logins

Copy these from the backend README (the accounts are created by `python seed.py`):

| Role     | Email                | Password             |
|----------|----------------------|----------------------|
| Customer | `<copy from backend>` | `<copy from backend>` |
| Staff    | `<copy from backend>` | `<copy from backend>` |
| Admin    | `<copy from backend>` | `<copy from backend>` |

To test sign-up, forgot-password and the "email already in use" errors, register a new account on the
**Register** page as well.

## 4. Running the frontend on another address

Three places must agree on the frontend's address:

| Setting        | Where                | What it does |
|----------------|----------------------|--------------|
| `FRONTEND_URL` | backend settings     | The base of the password-reset link the backend prints (`FRONTEND_URL/reset-password?token=...`). |
| `CORS_ORIGINS` | backend settings     | The origins the browser may call the API from. The frontend's origin must be listed exactly. |
| `API_BASE`     | `js/api.js`          | Where the frontend finds the API. |

Set the two backend values as environment variables or in the backend's `.env` file, whichever the backend README
describes, then **restart uvicorn**. Check the backend README for the exact format; origins are usually
separated by commas and must have no trailing slash.

**Default setup (Live Server on 5500):**

```env
FRONTEND_URL=http://127.0.0.1:5500
CORS_ORIGINS=http://127.0.0.1:5500,http://localhost:5500
```

**Another port or host**, for example the frontend on port 3000:

```env
FRONTEND_URL=http://127.0.0.1:3000
CORS_ORIGINS=http://127.0.0.1:3000
```

**Testing from a phone on the same Wi-Fi** (the phone cannot reach your computer's `127.0.0.1`):

1. Find your computer's address, for example `192.168.1.20`.
2. Start the backend so it listens on the network: `uvicorn main:app --reload --host 0.0.0.0`.
3. Open the frontend at `http://192.168.1.20:5500` (Live Server: set `"liveServer.settings.host": "0.0.0.0"`).
4. Set `FRONTEND_URL=http://192.168.1.20:5500` and `CORS_ORIGINS=http://192.168.1.20:5500`, and restart the backend.
5. In `js/api.js`, change `API_BASE` to `http://192.168.1.20:8000`.

The password-reset link opens `FRONTEND_URL/reset-password?token=...`. If your static server doesn't map
`/reset-password` to the page, open `reset-password.html?token=...` instead.

## 5. Project structure

```
frontend/
├── index.html                  forwards to the menu
├── menu.html  item.html        menu list and item details (with reviews)
├── cart.html                   cart, coupon, place order
├── order-confirmation.html     shown after placing an order
├── orders.html  order.html     My orders, order details with live status timeline
├── profile.html                change name and email
├── login.html  register.html  forgot-password.html  reset-password.html
├── kitchen.html                staff and admin: order queue
├── admin.html                  admin: menu, orders, coupons, users, statistics
├── css/style.css               design tokens, components, responsive layout
└── js/
    ├── api.js                  API_BASE, request(), ApiError (401 redirect, offline detection)
    ├── auth.js  guard.js       session storage, route guards by role
    ├── nav.js                  navigation bar and drawer, role-based links, cart badge
    ├── toast.js  connection.js  toasts and the "cannot reach the server" banner
    ├── ui.js  format.js  media.js  small shared helpers
    └── one module per page (menu.js, cart-page.js, kitchen.js, admin-*.js, ...)
```

## 6. Manual test checklist

Use a private window (or `localStorage.clear()`) between roles. Tick each item as you go.

### Everyone, signed out (guest)

- [ ] The menu loads with pictures. Switching All / Food / Drink, searching, and "Available only" change the list.
- [ ] Sold-out items are marked and their button is disabled. "Load more" adds the next page.
- [ ] An item page shows the large picture, rating, newest reviews, and "Log in to write a review".
- [ ] The nav shows only Menu / Login / Register.
- [ ] Opening `cart.html`, `orders.html` or `profile.html` redirects to login with "Please log in to continue." After logging in you land back on that page.
- [ ] Opening `kitchen.html` or `admin.html` as a guest redirects to login the same way.
- [ ] Register: a password under 8 characters is refused; an email that is already registered shows the server message under the form.
- [ ] Login: a wrong password shows "Incorrect email or password"; a disabled account shows its message.
- [ ] Forgot password: a registered and an unknown email both show the same neutral message.
- [ ] Copy the reset link from the backend console. A password under 8 characters is refused, a valid one sends you to login with a confirmation, and reusing the link (or a wrong token) shows "Invalid or expired reset token".
- [ ] Stop the backend and reload: the "can't reach the server" banner appears and goes away once the backend is back.

### Customer

- [ ] The nav shows Menu / Cart / My orders / Profile / your name / Logout, and no Kitchen or Admin.
- [ ] Add an item from the menu card and from the item page (quantity 1 to 99, notes up to 500 characters). The cart badge updates and a toast confirms.
- [ ] Cart: change quantity, edit notes (clearing a note works), remove a line, "Clear cart" asks for confirmation.
- [ ] Cart: an invalid, expired or used-up coupon shows the server's message. A valid one shows the discount and is remembered after a reload.
- [ ] Make an item unavailable (as admin) while it is in the cart: a warning names it.
- [ ] An empty cart shows "Your cart is empty".
- [ ] Place an order: the button is disabled while sending (no double orders), and the confirmation shows the number, items, discount and total. With an empty cart or unavailable items you see the server's message and the cart stays visible.
- [ ] My orders: newest first, status badges, "Load more", and "No orders yet" for a new account.
- [ ] Order page: the timeline updates about every 10 seconds when staff move the order along (use a second window), and polling stops at Completed or Cancelled (check the Network tab).
- [ ] Reviews: before a completed order the form is refused with the friendly 403 message. After a completed order you can post once, a second review shows the 409 message, and you can edit and delete your own.
- [ ] Profile: changing the name updates the navbar immediately. An email that is already in use shows "Email is already in use" next to the field.
- [ ] Opening `kitchen.html` or `admin.html` sends you back to the menu with "You don't have access to that page."
- [ ] Logout returns you to login with "You've been logged out."

### Staff

- [ ] The nav shows Kitchen but not Admin. Opening `admin.html` sends you to the menu with the access message.
- [ ] Kitchen tabs Pending / Preparing / Ready / Completed list orders, oldest first in the queue, with order number, customer name, time, and notes highlighted.
- [ ] The next-step button moves an order Pending, then Preparing, then Ready, then Completed, and the card moves to the next tab.
- [ ] The list refreshes about every 15 seconds without jumping while you scroll. Place an order from another window and watch it appear.
- [ ] Cancel an order that is open in the kitchen (use <http://127.0.0.1:8000/docs>), then press its button: the 409 message appears and the order disappears from the queue.
- [ ] Staff can also use the customer pages (menu, cart, orders, profile).

### Admin

- [ ] The nav shows Kitchen and Admin. The Admin tabs are Menu, Orders, Coupons, Users and Statistics, and work with the arrow keys.
- [ ] **Menu:** unavailable items are listed too. Create an item (price needs two decimals), edit it, and switch "Available" off.
- [ ] **Picture:** choose a JPEG, PNG or WebP (preview appears, saved with the item). A file over 5 MB or of another type is refused before upload, and server `413` and `415` errors show friendly messages. "Remove picture" works.
- [ ] **Delete item:** an item that is in orders shows the 409 message and "Mark unavailable" does it in one click.
- [ ] **Coupons:** the code must be 3 to 50 letters, digits, `-` or `_`; the percentage 1 to 100. Expiry and maximum uses are optional. A duplicate code shows the server message.
- [ ] Editing a coupon and clearing the expiry or the limit sends `null` (check the request in the Network tab). The active switch works, and delete asks for confirmation.
- [ ] **Users:** filter by role and status, search by name or email, "Load more". Edit name and email (a duplicate email shows the 409 under the field), change a role (asks for confirmation), disable an account (that user can no longer log in).
- [ ] Your own row: the role, switch, Edit and Delete controls are disabled.
- [ ] Deleting a user who has orders shows the 409 message and "Disable account".
- [ ] **Orders:** filter by status, customer id and date range, sort, and page through the results.
- [ ] **Statistics:** the default range is the last 30 days, with totals and two bar charts (revenue and orders per day). The "Show the numbers as a table" section matches.
- [ ] A range longer than 366 days shows "Choose a range of at most 366 days." The request includes `utc_offset_minutes` (for Doha it is `180`).

### Responsive and accessibility (any role)

- [ ] At about 375 px wide the navigation is a drawer: it opens from the menu button, closes with Escape, the backdrop or ×, and keeps Tab inside it.
- [ ] The menu grid shows 1 column on a phone, then 2, 3 and 4 as the window widens. Tables and charts scroll sideways instead of breaking the page.
- [ ] Everything can be used with the keyboard alone, and the focus ring is visible on every control. "Skip to main content" appears on the first Tab.
- [ ] Both the light and the dark system theme look right.

## 7. What the frontend expects from the API

These are the endpoints the pages call. Where a path, parameter or field name differs in your backend's
`/docs`, change it in the file listed.

| Area | Calls | File |
|------|-------|------|
| Auth | `POST /auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password` | `login.js`, `register.js`, `forgot-password.js`, `reset-password.js` |
| Profile | `GET`/`PATCH /users/me` | `profile.js` |
| Menu | `GET /menu`, `GET /menu/{id}`, `GET`/`POST /menu/{id}/reviews`, `PATCH`/`DELETE /reviews/{id}` | `menu.js`, `item.js`, `reviews.js` |
| Cart | `GET /cart?coupon_code=`, `POST /cart/items`, `PATCH`/`DELETE /cart/items/{id}`, `DELETE /cart` | `cart.js`, `cart-page.js` |
| Orders | `POST /orders`, `GET /orders`, `GET /orders/{id}`, `GET /orders/{id}/status` | `cart-page.js`, `orders.js`, `order.js` |
| Kitchen | `GET /staff/orders`, `PATCH /staff/orders/{id}/status` | `kitchen.js` |
| Admin menu | `POST /menu`, `PATCH`/`DELETE /menu/{id}`, `POST`/`DELETE /menu/{id}/image` | `admin.js` |
| Admin coupons | `GET`/`POST /coupons`, `PATCH`/`DELETE /coupons/{id}` | `admin-coupons.js` |
| Admin users | `GET /admin/users`, `PATCH`/`DELETE /admin/users/{id}`, `PATCH /admin/users/{id}/role` | `admin-users.js` |
| Admin orders and stats | `GET /admin/orders`, `GET /admin/stats/daily` | `admin-orders.js`, `admin-stats.js` |

Field names and query parameters are mapped in one place per file: look for the `normalize...()` functions and
the constants at the top (`AVAILABLE_KEY` in `admin.js`, `FIELDS` in `admin-coupons.js`, `ACTIVE_KEY` in
`admin-users.js`, `P` in `admin-orders.js` and `admin-stats.js`).

The frontend expects the user object to contain `id`, `name`, `email` and `role` (`customer`, `staff` or `admin`).

## 8. Troubleshooting

| Problem | Likely cause and fix |
|---------|----------------------|
| The page is blank or the console says modules are blocked | The page was opened as a file. Open it through Live Server or another static server. |
| "Blocked by CORS policy" in the console | The frontend's address is not in `CORS_ORIGINS`. Match it exactly (`127.0.0.1` and `localhost` differ) and restart the backend. |
| The "can't reach the server" banner stays | The backend is not running, or `API_BASE` in `js/api.js` points at the wrong address or port. |
| You are sent back to login again and again | The stored session is stale, for example after re-seeding. Run `localStorage.clear()` in the console and log in again. |
| The reset link opens a 404 | Open `reset-password.html?token=...` directly, or check that `FRONTEND_URL` is the address you actually use. |
| Menu pictures do not show | A relative `image_url` is loaded from `API_BASE`. Check the backend serves its uploads folder. |
