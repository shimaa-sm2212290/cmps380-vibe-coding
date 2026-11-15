# Restaurant Ordering API

FastAPI + SQLAlchemy + SQLite backend for a restaurant online ordering app.

Features: registration and login (JWT), profile, password reset (link printed to the
console), menu with search, filters, pictures and reviews, shopping cart, coupons,
orders, staff order queue, admin user management and daily sales statistics.

## 1. Run it from scratch (Windows PowerShell)

Run these one line at a time, from the project folder.

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1          # if blocked: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
pip install -r requirements.txt
$env:SECRET_KEY = python -c "import secrets; print(secrets.token_urlsafe(48))"   # REQUIRED
python seed.py                       # demo users, menu, coupons and sample orders
uvicorn main:app --reload
```

Ubuntu / macOS:

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
export SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')"   # REQUIRED
python seed.py
uvicorn main:app --reload
```

Then open http://127.0.0.1:8000/docs for the interactive API page.
Next time you only need to activate the venv and run `uvicorn main:app --reload`.

If port 8000 is already used by another program (see Troubleshooting below), start the server with
`uvicorn main:app --reload --port 8001` and use `8001` instead of `8000` in every address in this file.

If you already have a `restaurant.db` from an older version, run `python upgrade_db.py` first.
To start over completely: stop the server, delete `restaurant.db` and `uploads/`, run `python seed.py`.

## 2. Demo logins (created by `seed.py`)

| Role     | Email                    | Password        |
|----------|--------------------------|-----------------|
| Admin    | demo.admin@example.com   | AdminPass123!   |
| Staff    | demo.staff@example.com   | StaffPass123!   |
| Customer | demo.ann@example.com     | AnnPass123!     |
| Customer | demo.ben@example.com     | BenPass123!     |

Coupon codes: `WELCOME10` (10%), `SAVE20` (20%, 100 uses), `ONCE50` (50%, one use),
`EXPIRED15` (expired) and `PAUSED30` (switched off).

In `/docs`, log in with `POST /auth/login`, click **Authorize** and paste the token.
Tokens last 60 minutes.

## 3. Test with curl

The IDs below (4 = Margherita Pizza, 19 = Cola) match a freshly seeded database.
On Windows use `curl.exe` (plain `curl` is a different PowerShell command).

Bash (Ubuntu, macOS, Git Bash):

```bash
B=http://127.0.0.1:8000; J='Content-Type: application/json'

# register, log in, profile
curl -s -X POST $B/auth/register -H "$J" -d '{"name":"Test Customer","email":"test@example.com","password":"password123"}'
TOKEN=$(curl -s -X POST $B/auth/login -H "$J" -d '{"email":"test@example.com","password":"password123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
curl -s $B/users/me -H "Authorization: Bearer $TOKEN"

# menu
curl -s "$B/menu"; curl -s "$B/menu?category=hot_drink"; curl -s "$B/menu?search=pizza"; curl -s $B/menu/4

# cart and order
curl -s -X POST $B/cart/items -H "$J" -H "Authorization: Bearer $TOKEN" -d '{"menu_item_id":4,"quantity":2,"customization_notes":"no onions"}'
curl -s "$B/cart?coupon_code=WELCOME10" -H "Authorization: Bearer $TOKEN"
OID=$(curl -s -X POST $B/orders -H "$J" -H "Authorization: Bearer $TOKEN" -d '{"delivery_address":"12 Palm Street, Doha","contact_phone":"+974 5551 0001","payment_method":"cash","coupon_code":"WELCOME10"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -s $B/orders/$OID/status -H "Authorization: Bearer $TOKEN"

# cancel your own order (only works while its status is still "pending")
curl -s -X POST $B/orders/$OID/cancel -H "Authorization: Bearer $TOKEN"

# staff changes the status
STAFF=$(curl -s -X POST $B/auth/login -H "$J" -d '{"email":"demo.staff@example.com","password":"StaffPass123!"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
curl -s "$B/staff/orders?status=pending&sort=oldest" -H "Authorization: Bearer $STAFF"
curl -s -X PATCH $B/staff/orders/$OID/status -H "$J" -H "Authorization: Bearer $STAFF" -d '{"status":"preparing"}'
```

PowerShell:

```powershell
$B = "http://127.0.0.1:8000"
'{"name":"Test Customer","email":"test@example.com","password":"password123"}' | curl.exe -s -X POST "$B/auth/register" -H "Content-Type: application/json" -d "@-"
$TOKEN = ('{"email":"test@example.com","password":"password123"}' | curl.exe -s -X POST "$B/auth/login" -H "Content-Type: application/json" -d "@-" | ConvertFrom-Json).access_token
curl.exe -s "$B/menu"
'{"menu_item_id":4,"quantity":2,"customization_notes":"no onions"}' | curl.exe -s -X POST "$B/cart/items" -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d "@-"
$OID = ('{"delivery_address":"12 Palm Street, Doha","contact_phone":"+974 5551 0001","payment_method":"cash","coupon_code":"WELCOME10"}' | curl.exe -s -X POST "$B/orders" -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d "@-" | ConvertFrom-Json).id
$STAFF = ('{"email":"demo.staff@example.com","password":"StaffPass123!"}' | curl.exe -s -X POST "$B/auth/login" -H "Content-Type: application/json" -d "@-" | ConvertFrom-Json).access_token
'{"status":"preparing"}' | curl.exe -s -X PATCH "$B/staff/orders/$OID/status" -H "Content-Type: application/json" -H "Authorization: Bearer $STAFF" -d "@-"
curl.exe -s "$B/orders/$OID/status" -H "Authorization: Bearer $TOKEN"
# cancel your own order (only while it is still "pending"; after staff starts it you get 409)
curl.exe -s -X POST "$B/orders/$OID/cancel" -H "Authorization: Bearer $TOKEN"
```

## 4. Endpoints

The full list with parameters and request bodies is in [API.md](API.md). Summary:

| Area      | Endpoints                                                                                   | Who                    |
|-----------|---------------------------------------------------------------------------------------------|------------------------|
| Auth      | `POST /auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`        | anyone                 |
| Profile   | `GET`, `PATCH /users/me`                                                                    | logged in              |
| Menu      | `GET /menu` (`category`: main_dish, side_dish, dessert, soft_drink, hot_drink, cold_drink; `search`, `available`), `GET /menu/{id}`                           | anyone                 |
| Menu      | `POST /menu`, `PATCH`, `DELETE /menu/{id}`, `POST`, `DELETE /menu/{id}/image`               | admin                  |
| Reviews   | `GET`, `POST /menu/{id}/reviews`, `PATCH`, `DELETE /reviews/{id}`                           | read: anyone; write: logged in |
| Cart      | `GET`, `DELETE /cart`, `POST /cart/items`, `PATCH`, `DELETE /cart/items/{id}`               | logged in              |
| Orders    | `POST /orders`, `GET /orders`, `GET /orders/{id}`, `GET /orders/{id}/status`, `POST /orders/{id}/cancel` | logged in (own orders) |
| Staff     | `GET /staff/orders`, `GET /staff/orders/{id}`, `PATCH /staff/orders/{id}/status`            | staff, admin           |
| Coupons   | `POST`, `GET /coupons`, `GET`, `PATCH`, `DELETE /coupons/{id}`                              | admin                  |
| Admin     | `GET /admin/users`, `GET`, `PATCH`, `DELETE /admin/users/{id}`, `PATCH /admin/users/{id}/role` | admin               |
| Admin     | `GET /admin/orders`, `GET /admin/stats/daily`                                               | admin                  |

## 5. Configuration (environment variables)

| Variable                     | Default                    | Meaning                                                   |
|------------------------------|----------------------------|-----------------------------------------------------------|
| `SECRET_KEY`                 | **none (required)**        | Signs login tokens. The server refuses to start if it is missing, shorter than 32 characters, or a known default/example value. Keep the same value between restarts, or everyone is logged out. |
| `ACCESS_TOKEN_EXPIRE_MINUTES`| 60                         | Login token lifetime                                      |
| `RESET_TOKEN_EXPIRE_MINUTES` | 30                         | Password reset link lifetime                              |
| `FRONTEND_URL`               | http://localhost:3000      | Frontend address used in the printed password-reset link  |
| `CORS_ORIGINS`               | localhost / 127.0.0.1 on ports 3000, 5173, 5500 | Frontend addresses allowed to call the API (comma separated). Add `null` for pages opened from disk (file://) |
| `CORS_ALLOW_LOCALHOST`       | true                       | Also allow any port on localhost / 127.0.0.1 (turn off in production) |
| `PUBLIC_BASE_URL`            | address of the request     | Public address of the API, used in `image_url` (set it in production) |
| `UPLOAD_DIR`                 | `./uploads`                | Where menu pictures are stored                            |
| `REVIEWS_REQUIRE_PURCHASE`   | true                       | Only customers with a completed order can review an item  |
| `ENVIRONMENT`                | development                | `production` turns off `/docs`, `/redoc` and `/openapi.json` (404), unless the two settings below are set |
| `DOCS_USERNAME` / `DOCS_PASSWORD` | not set               | Production only: keep the docs, but behind this login (the browser asks for it). Set both or neither; password at least 12 characters. Use HTTPS. |
| `RATE_LIMIT_ENABLED`         | true                       | Turn the login/register rate limits on or off             |
| `LOGIN_MAX_PER_EMAIL`        | 5                          | Login attempts allowed for one email per window           |
| `LOGIN_MAX_PER_IP`           | 20                         | Login attempts allowed from one IP per window (higher: people can share an IP) |
| `LOGIN_WINDOW_SECONDS`       | 60                         | Login rate-limit window                                   |
| `REGISTER_MAX_PER_IP`        | 5                          | Registrations allowed from one IP per window              |
| `REGISTER_WINDOW_SECONDS`    | 600                        | Registration rate-limit window (10 minutes)               |

Rate-limit counters are kept in memory: they reset when the server restarts and are counted
separately by each worker if you run several (`--workers`). Behind a reverse proxy, start uvicorn
with `--proxy-headers --forwarded-allow-ips="<proxy ip>"` so the limits see the real client IP
instead of the proxy's.

## 6. Managing accounts

```powershell
python create_admin.py --email boss@example.com --name "Boss"                 # new admin
python create_admin.py --email cook@example.com --name "Sam" --role staff     # new staff
python create_admin.py --email someone@example.com --role staff               # change an existing user's role
```

Public registration always creates customers. Passwords for the demo accounts are fixed,
so do not use `seed.py` on a database you deploy.

## 7. Connecting a frontend on another port

The API allows browser calls from a separate frontend (for example http://localhost:3000 or
http://127.0.0.1:5500). `localhost` and `127.0.0.1` count as different origins, so use the one you
really type in the browser; both are allowed by default, on any port while developing.

- Send the login token as the header `Authorization: Bearer <token>`.
- Menu pictures: every menu item has `image` (a path such as `/uploads/menu/3-ab12.png`) and
  `image_url` (the full address). Use `image_url` directly: `<img src="${item.image_url}">`.
  `image_url` is `null` when the item has no picture.
- Pictures are never changed after upload (a replacement gets a new file name), so browsers cache them.
- Opening the frontend by double-clicking an .html file (file:///...) needs `CORS_ORIGINS=null`; serving it
  with a small web server (for example the VS Code "Live Server" extension, port 5500) is better.
- Set `FRONTEND_URL` to your frontend's address so password-reset links point to it:
  PowerShell `$env:FRONTEND_URL = "http://127.0.0.1:5500"`.

## 8. Troubleshooting

| Problem | Cause and fix |
|---|---|
| `uvicorn` is not recognized | The virtual environment is not active. Run `.\venv\Scripts\Activate.ps1` (you should see `(venv)` at the start of the prompt), or use `python -m uvicorn main:app --reload`. |
| "running scripts is disabled on this system" | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`, then activate the venv again. |
| `ModuleNotFoundError: No module named 'app'` | You are not in the project folder. Open the `restaurant_backend` folder (the one with `main.py`) in VS Code or `cd` into it. |
| `ModuleNotFoundError` for fastapi, sqlalchemy, ... | Packages are not installed in the active venv: `pip install -r requirements.txt`. |
| The browser keeps loading and the terminal shows no `GET ...` lines | An old server process still holds port 8000 (Windows allows two programs on one port). Start on another port with `--port 8001`, or stop the old one: `netstat -ano \| findstr :8000`, then `taskkill /PID <number> /F` for each listening PID. Restarting VS Code also helps. |
| "Address already in use" | Same cause: use another port, or close the terminal that runs the old server. |
| `401` on a request | The token is missing, expired (60 minutes), or the user logged out / reset the password since it was issued. Log in again and use the new token. |
| `409` when registering | That email is already registered. |
| `400` / `403` when changing the email on `PATCH /users/me` | The current password is missing (`400`) or wrong (`403`). Send it as `current_password`. |
| `429 Too many attempts` on login or register | Rate limit (5 logins per email per minute, 20 per IP; 5 registrations per IP per 10 minutes). Wait the number of seconds in the message / `Retry-After` header. A successful login clears that email's counter. |
| `409` when cancelling an order | A customer can only cancel while the order is `pending`. Once staff sets it to preparing, ready or completed it can't be cancelled any more. |
| `403` on a review | By default the customer needs a completed order containing the item. |
| `sqlite3.OperationalError: no such column` | `restaurant.db` is from an older version. Run `python upgrade_db.py`, or delete `restaurant.db` and run `python seed.py`. |
| The browser blocks the frontend's requests (CORS error) | Open the frontend through a web server (VS Code Live Server, port 5500) and use the same host name in the API address, see section 7. |
| `FATAL: refusing to start: SECRET_KEY ...` | `SECRET_KEY` is missing, too short, or a known default. Generate one (section 1) and set it in the same terminal before `uvicorn main:app`. |
| `/docs` gives `404 Not Found` | `ENVIRONMENT=production` is set, which hides the docs. Unset it while developing, or set `DOCS_USERNAME` and `DOCS_PASSWORD`. |
| `FATAL: refusing to start: Set BOTH DOCS_USERNAME and DOCS_PASSWORD ...` | Only one of the two is set (or the password is under 12 characters). |
| `401` right after upgrading | Tokens issued before the logout update have no version and are rejected. Log in again once. |

## 9. Sharing the project with others

Send the project folder as a ZIP, or push it to GitHub. **Do not include** these (the `.gitignore`
in this folder already excludes them for Git):

- `venv/` (every person creates their own, step 1 above)
- `restaurant.db` (created by `python seed.py`)
- `uploads/` (uploaded menu pictures)
- `__pycache__/` folders

Everyone else only needs to follow section 1 in order: create the venv, install the requirements,
run `python seed.py`, start the server, and open `/docs`.
