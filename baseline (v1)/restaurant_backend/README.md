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
$env:SECRET_KEY = "any-long-random-string-at-least-32-characters"   # optional but recommended
python seed.py                       # demo users, menu, coupons and sample orders
uvicorn main:app --reload
```

Ubuntu / macOS:

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
export SECRET_KEY="any-long-random-string-at-least-32-characters"
python seed.py
uvicorn main:app --reload
```

Then open http://127.0.0.1:8000/docs for the interactive API page.
Next time you only need to activate the venv and run `uvicorn main:app --reload`.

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
curl -s "$B/menu"; curl -s "$B/menu?category=drink"; curl -s "$B/menu?search=pizza"; curl -s $B/menu/4

# cart and order
curl -s -X POST $B/cart/items -H "$J" -H "Authorization: Bearer $TOKEN" -d '{"menu_item_id":4,"quantity":2,"customization_notes":"no onions"}'
curl -s "$B/cart?coupon_code=WELCOME10" -H "Authorization: Bearer $TOKEN"
OID=$(curl -s -X POST $B/orders -H "$J" -H "Authorization: Bearer $TOKEN" -d '{"coupon_code":"WELCOME10"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
curl -s $B/orders/$OID/status -H "Authorization: Bearer $TOKEN"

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
$OID = ('{"coupon_code":"WELCOME10"}' | curl.exe -s -X POST "$B/orders" -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d "@-" | ConvertFrom-Json).id
$STAFF = ('{"email":"demo.staff@example.com","password":"StaffPass123!"}' | curl.exe -s -X POST "$B/auth/login" -H "Content-Type: application/json" -d "@-" | ConvertFrom-Json).access_token
'{"status":"preparing"}' | curl.exe -s -X PATCH "$B/staff/orders/$OID/status" -H "Content-Type: application/json" -H "Authorization: Bearer $STAFF" -d "@-"
curl.exe -s "$B/orders/$OID/status" -H "Authorization: Bearer $TOKEN"
```

## 4. Endpoints

The full list with parameters and request bodies is in [API.md](API.md). Summary:

| Area      | Endpoints                                                                                   | Who                    |
|-----------|---------------------------------------------------------------------------------------------|------------------------|
| Auth      | `POST /auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`        | anyone                 |
| Profile   | `GET`, `PATCH /users/me`                                                                    | logged in              |
| Menu      | `GET /menu` (`category`, `search`, `available`), `GET /menu/{id}`                           | anyone                 |
| Menu      | `POST /menu`, `PATCH`, `DELETE /menu/{id}`, `POST`, `DELETE /menu/{id}/image`               | admin                  |
| Reviews   | `GET`, `POST /menu/{id}/reviews`, `PATCH`, `DELETE /reviews/{id}`                           | read: anyone; write: logged in |
| Cart      | `GET`, `DELETE /cart`, `POST /cart/items`, `PATCH`, `DELETE /cart/items/{id}`               | logged in              |
| Orders    | `POST /orders`, `GET /orders`, `GET /orders/{id}`, `GET /orders/{id}/status`                | logged in (own orders) |
| Staff     | `GET /staff/orders`, `GET /staff/orders/{id}`, `PATCH /staff/orders/{id}/status`            | staff, admin           |
| Coupons   | `POST`, `GET /coupons`, `GET`, `PATCH`, `DELETE /coupons/{id}`                              | admin                  |
| Admin     | `GET /admin/users`, `GET`, `PATCH`, `DELETE /admin/users/{id}`, `PATCH /admin/users/{id}/role` | admin               |
| Admin     | `GET /admin/orders`, `GET /admin/stats/daily`                                               | admin                  |

## 5. Configuration (environment variables)

| Variable                     | Default                    | Meaning                                                   |
|------------------------------|----------------------------|-----------------------------------------------------------|
| `SECRET_KEY`                 | development key (warns)    | Signs login tokens. Set your own before deploying.       |
| `ACCESS_TOKEN_EXPIRE_MINUTES`| 60                         | Login token lifetime                                      |
| `RESET_TOKEN_EXPIRE_MINUTES` | 30                         | Password reset link lifetime                              |
| `FRONTEND_URL`               | http://localhost:3000      | Frontend address used in the printed password-reset link  |
| `CORS_ORIGINS`               | localhost / 127.0.0.1 on ports 3000, 5173, 5500 | Frontend addresses allowed to call the API (comma separated). Add `null` for pages opened from disk (file://) |
| `CORS_ALLOW_LOCALHOST`       | true                       | Also allow any port on localhost / 127.0.0.1 (turn off in production) |
| `PUBLIC_BASE_URL`            | address of the request     | Public address of the API, used in `image_url` (set it in production) |
| `UPLOAD_DIR`                 | `./uploads`                | Where menu pictures are stored                            |
| `REVIEWS_REQUIRE_PURCHASE`   | true                       | Only customers with a completed order can review an item  |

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
