# API Reference

Every endpoint of the Restaurant Ordering API (42 routes, plus the static picture route).
The same list is available live, with a "Try it out" button, at http://127.0.0.1:8000/docs
while the server is running.

**Who can call it**

- **Anyone**: no login needed.
- **Logged in**: any valid token (customer, staff or admin).
- **Staff or admin**: staff and admin accounts only.
- **Admin**: admin accounts only.

Admins can call everything staff can, and every "logged in" endpoint.
Send the token as `Authorization: Bearer <token>`. List endpoints that take `limit` and `offset` use them for paging.

## Auth and profile

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| POST | `/auth/register` | body: `name`, `email`, `password` (min 8 chars) | Anyone |
| POST | `/auth/login` | body: `email`, `password` | Anyone |
| POST | `/auth/forgot-password` | body: `email` (reset link is printed in the server console) | Anyone |
| POST | `/auth/reset-password` | body: `token`, `new_password` (min 8 chars). Also logs the user out everywhere. | Anyone |
| POST | `/auth/logout` | none. Every token of this user (all devices) stops working immediately. | Logged in |
| GET | `/users/me` | none | Logged in |
| PATCH | `/users/me` | body (all optional): `name`, `email`, `phone` (7-15 digits, may contain `+`, spaces, `-`, `( )`), `location` (max 255 chars), `current_password`. Send `""` or `null` for `phone` / `location` to clear them. **Changing `email` requires `current_password`**: missing → `400`, wrong → `403`, more than 5 wrong per minute → `429`. Sending the unchanged email needs no password | Logged in |

## Menu

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/menu` | query: `category` (`main_dish`, `side_dish`, `dessert`, `soft_drink`, `hot_drink` or `cold_drink`), `search`, `available`, `limit`, `offset` | Anyone |
| GET | `/menu/{item_id}` | path: `item_id`. Returns rating summary and the 10 newest reviews | Anyone |
| POST | `/menu` | body: `name`, `category` (one of the six categories above), `price`, optional `description`, `available` | Admin |
| PATCH | `/menu/{item_id}` | body (all optional): `name`, `description`, `category` (one of the six categories), `price`, `available` | Admin |
| DELETE | `/menu/{item_id}` | path: `item_id`. Refused with 409 if the item is in past orders | Admin |
| POST | `/menu/{item_id}/image` | multipart form field `file` (JPEG, PNG or WebP, max 5 MB) | Admin |
| DELETE | `/menu/{item_id}/image` | path: `item_id` | Admin |
| GET | `/uploads/menu/{filename}` | static picture file (the item's `image` path; `image_url` is the full address) | Anyone |

## Reviews

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/menu/{item_id}/reviews` | query: `limit`, `offset` | Anyone |
| POST | `/menu/{item_id}/reviews` | body: `rating` (1-5), optional `comment`. By default needs a completed order containing the item | Logged in |
| PATCH | `/reviews/{review_id}` | body (all optional): `rating`, `comment` | Logged in, author only |
| DELETE | `/reviews/{review_id}` | path: `review_id` | Author, or admin |

## Cart

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/cart` | query (optional): `coupon_code` to preview a discount | Logged in |
| DELETE | `/cart` | none (empties the cart) | Logged in |
| POST | `/cart/items` | body: `menu_item_id`, optional `quantity` (1-99, default 1), `customization_notes` (max 500 chars) | Logged in |
| PATCH | `/cart/items/{cart_item_id}` | body (all optional): `quantity`, `customization_notes` (`null` clears them) | Logged in, own cart only |
| DELETE | `/cart/items/{cart_item_id}` | path: `cart_item_id` | Logged in, own cart only |

## Orders (customer side)

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| POST | `/orders` | body: `delivery_address` (5-500 chars), `contact_phone` (7-15 digits, may contain `+`, spaces, `-`, `( )`), `payment_method` (`cash` or `card`, only recorded), optional `coupon_code`. Builds the order from the cart | Logged in |
| GET | `/orders` | query: `limit`, `offset`. Your own orders, newest first | Logged in |
| GET | `/orders/{order_id}` | path: `order_id` | Logged in, own orders only |
| GET | `/orders/{order_id}/status` | path: `order_id` | Logged in, own orders only |
| POST | `/orders/{order_id}/cancel` | path: `order_id`, no body. Only while the status is `pending`; otherwise 409. Gives a used coupon back | Logged in, own orders only |

## Staff

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/staff/orders` | query: `status`, `sort` (newest or oldest), `limit`, `offset` | Staff or admin |
| GET | `/staff/orders/{order_id}` | path: `order_id` | Staff or admin |
| PATCH | `/staff/orders/{order_id}/status` | body: `status` (pending, preparing, ready or completed) | Staff or admin |

## Coupons

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/coupons` | none | Admin |
| POST | `/coupons` | body: `code` (3-50 letters, digits, `-`, `_`), `percent_off` (1-100), optional `active`, `expires_at`, `max_uses` | Admin |
| GET | `/coupons/{coupon_id}` | path: `coupon_id` | Admin |
| PATCH | `/coupons/{coupon_id}` | body (all optional): `percent_off`, `active`, `expires_at`, `max_uses` | Admin |
| DELETE | `/coupons/{coupon_id}` | path: `coupon_id` | Admin |

## Admin: users, orders, statistics

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/admin/users` | query: `role`, `is_active`, `search` (name or email), `limit`, `offset` | Admin |
| GET | `/admin/users/{user_id}` | path: `user_id` | Admin |
| PATCH | `/admin/users/{user_id}` | body (all optional): `name`, `email`, `is_active` (false disables the account) | Admin |
| PATCH | `/admin/users/{user_id}/role` | body: `role` (customer, staff or admin) | Admin |
| DELETE | `/admin/users/{user_id}` | path: `user_id`. Refused with 409 if the user has orders | Admin |
| GET | `/admin/orders` | query: `status`, `user_id`, `date_from`, `date_to`, `utc_offset_minutes`, `sort`, `limit`, `offset` | Admin |
| GET | `/admin/stats/daily` | query: `date_from`, `date_to` (YYYY-MM-DD), `utc_offset_minutes`. Orders and revenue per day | Admin |

## Utility

| Method | Path | Parameters / body | Who |
|---|---|---|---|
| GET | `/` | none | Anyone |
| GET | `/health` | none | Anyone |

## Rules that apply across the API

- **Pictures:** menu items (in the list, details, admin responses and the cart) contain `image` (a path) and `image_url` (the full address to use in `<img src>`, `null` without a picture).
- **Browser access (CORS):** frontends on other ports are allowed; see section 7 of the README.
- **Admin self-protection:** an admin can't disable, delete or change the role of their own account (400).
- **Own-data endpoints:** for other people's carts, orders and cart lines, the API returns `404` rather than `403`, so IDs can't be probed.
- **Disabled accounts:** they get `401` on every logged-in endpoint, and login returns `403`.
- **IDs and numbers:** every ID (in the URL, the query string or a body, e.g. `menu_item_id`) must be a whole number from 1 to 9223372036854775807 (the largest number SQLite can store), and `offset` from 0 to that same maximum. Anything else (too large, 0, negative, not a number) gets `422`; a valid ID that doesn't exist gets `404`.
- **Coupon errors:** `GET /cart?coupon_code=...` and `POST /orders` answer every unusable code (unknown, inactive, expired, used up) with the same `400 Invalid or unavailable coupon code`, so codes can't be discovered by trying them. Admins see a coupon's real state in `GET /coupons`.
- **Security headers:** every response carries `X-Content-Type-Options: nosniff`.
- **API docs:** `/docs`, `/redoc` and `/openapi.json` are open in development. With `ENVIRONMENT=production` they return `404`, or ask for `DOCS_USERNAME` / `DOCS_PASSWORD` (HTTP Basic) when those are set.
- **Rate limits:** `POST /auth/login` allows 5 attempts per email and 20 per IP per minute; `POST /auth/register` allows 5 per IP per 10 minutes. Over the limit you get `429` with a `Retry-After` header (seconds). A successful login resets that email's counter. All limits are configurable (README section 5).
- **Logout:** `POST /auth/logout` invalidates all of the user's tokens at once (each token carries a version that must match the user's current one). A password reset does the same. Using such a token afterwards gives `401`.
- **Delivery details:** every order response (customer, staff and admin) contains `delivery_address`, `contact_phone` and `payment_method`. They are `null` only for orders placed before these fields existed.
- **Cancelling orders:** a customer can cancel only while the order is `pending`. Staff and admins can't cancel orders through the API; a cancelled order can't be changed by staff (409).
- **Wrong role:** a valid token without the needed role gets `403`. A missing or expired token gets `401`.
