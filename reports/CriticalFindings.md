# Critical Findings
Security tests has been run using OWASP Zap (AJAX Spider, OpenAPI import & active scan) and Burp Suite (Proxy, Intruder & Repeater) across a variety of targets.\
Full OWASP Zap reports are found for each role under its respective folder under this directory. Additionally, a compiled report of in-scope Zap findings and detailed Burp Suite tests with screenshots are found in Security Test Results Report.pdf under this same directory.

---
## OWASP API Security Top 10
Checks are based on the [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/).

<table>
  <thead>
    <tr>
      <th align="left" width="30%">Security Check</th>
      <th align="center" width="10%">Fulfilled?</th>
      <th align="left" width="60%">Note</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><b>API1:2023</b><br>Broken Object Level Authorization</td>
      <td align="center" valign="top">✅ Yes</td>
      <td valign="top">

</td>
    </tr>
    <tr>
      <td valign="top"><b>API2:2023</b><br>Broken Authentication</td>
      <td align="center" valign="top">❌ No</td>
      <td valign="top">

- **Tokens can be forged:** the JWT secret falls back to a hardcoded value ([`config.py` L8-9](../baseline%20(v1)/restaurant_backend/app/config.py#L8-L9)) and the server starts anyway with just a warning ([`main.py` L21-23](../baseline%20(v1)/restaurant_backend/main.py#L21-L23)). A token forged with this key was accepted as Demo Admin ([PDF](Security%20Test%20Results%20Report.pdf) pp. 15-16; root cause on p. 16).
- **Tokens survive logout:** logout only clears browser storage ([`AuthProvider.jsx` L92](../baseline%20(v1)/restaurant-frontend/src/context/AuthProvider.jsx#L92)); the old token still got 200 after logging out (PDF pp. 16-17).
- **No brute-force protection** on `POST /auth/login`, with no rate limit or lockout ([`auth.py` L55-66](../baseline%20(v1)/restaurant_backend/app/routers/auth.py#L55-L66)), and `PATCH /users/me` changes the email without the current password ([`users.py` L28-34](../baseline%20(v1)/restaurant_backend/app/routers/users.py#L28-L34)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API3:2023</b><br>Broken Object Property Level Authorization</td>
      <td align="center" valign="top">✅ Yes</td>
      <td valign="top">

</td>
    </tr>
    <tr>
      <td valign="top"><b>API4:2023</b><br>Unrestricted Resource Consumption</td>
      <td align="center" valign="top">❌ No</td>
      <td valign="top">

- **No rate limiting** anywhere: Burp Intruder's 50 back-to-back requests were all answered, none throttled ([PDF](Security%20Test%20Results%20Report.pdf) pp. 17-18).
- **Expensive public endpoints:** every `register` call, and every `login` for an existing email, runs a 64 MiB Argon2 hash ([`security.py` L12](../baseline%20(v1)/restaurant_backend/app/security.py#L12), library defaults), so flooding them can exhaust server memory and CPU.
- **Unbounded input:** no request-body size limit, and no max length on the login password ([`schemas.py` L54-56](../baseline%20(v1)/restaurant_backend/app/schemas.py#L54-L56)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API5:2023</b><br>Broken Function Level Authorization</td>
      <td align="center" valign="top">✅ Yes</td>
      <td valign="top">

</td>
    </tr>
    <tr>
      <td valign="top"><b>API6:2023</b><br>Unrestricted Access to Sensitive Business Flows</td>
      <td align="center" valign="top">⚠️ Partially</td>
      <td valign="top">

No anti-automation (rate limits, CAPTCHA) on the business flows:
- Coupon codes can be brute-forced via `GET /cart?coupon_code=`, which returns a different error for invalid, inactive, expired and used-up codes ([`pricing.py` L24-35](../baseline%20(v1)/restaurant_backend/app/pricing.py#L24-L35)).
- Orders are free to place because payment is only recorded ([`models.py` L40-41](../baseline%20(v1)/restaurant_backend/app/models.py#L40-L41)), so a bot can flood the kitchen queue with fake orders.
- Coupon limits are global only, so one account can use up a limited coupon ([`orders.py` L62-79](../baseline%20(v1)/restaurant_backend/app/routers/orders.py#L62-L79)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API7:2023</b><br>Server Side Request Forgery</td>
      <td align="center" valign="top">✅ Yes</td>
      <td valign="top">

</td>
    </tr>
    <tr>
      <td valign="top"><b>API8:2023</b><br>Security Misconfiguration</td>
      <td align="center" valign="top">❌ No</td>
      <td valign="top">

- **Insecure defaults were live** on the tested server: the hardcoded JWT secret (see API2) and seeded demo accounts, admin included, whose passwords are in the repo ([`seed.py` L36-41](../baseline%20(v1)/restaurant_backend/seed.py#L36-L41); Demo Admin appears on [PDF](Security%20Test%20Results%20Report.pdf) p. 16).
- **Missing security headers:** API responses lack `X-Content-Type-Options: nosniff` (ZAP reports for all three roles; PDF pp. 4, 8, 12), and the frontend lacks CSP and X-Frame-Options (PDF pp. 2, 6-7, 10-11).
- **Dev features on by default:** Swagger UI and `/openapi.json` are public ([`main.py` L59](../baseline%20(v1)/restaurant_backend/main.py#L59)), and CORS accepts any localhost origin with credentials ([`main.py` L64-72](../baseline%20(v1)/restaurant_backend/main.py#L64-L72)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API9:2023</b><br>Improper Inventory Management</td>
      <td align="center" valign="top">⚠️ Partially</td>
      <td valign="top">

- The committed [`openapi.json`](../baseline%20(v1)/restaurant_backend/openapi.json) is out of date: 6 schemas predate the delivery and profile changes in [`schemas.py`](../baseline%20(v1)/restaurant_backend/app/schemas.py). For example, `PlaceOrderRequest` lacks the required `delivery_address`, `contact_phone` and `payment_method`, `UserOut`/`UserUpdate` lack `phone`/`location`, and `PaymentMethod` is missing.
- API docs are public rather than limited to authorized users ([`main.py` L59](../baseline%20(v1)/restaurant_backend/main.py#L59)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API10:2023</b><br>Unsafe Consumption of APIs</td>
      <td align="center" valign="top">✅ Yes</td>
      <td valign="top">

</td>
    </tr>
  </tbody>
</table>

## Most critical finding
Session flaws: Admin token forgery\
All steps were run against a local instance only (`http://127.0.0.1:8000`). The exploit needs no password and no valid login.

**Why it works:** the API signs and verifies JWTs with `SECRET_KEY`, which falls back to the hardcoded value `dev-only-secret-change-me-please-use-a-real-one` when the variable is unset ([`config.py` L8-9](../baseline%20(v1)/restaurant_backend/app/config.py#L8-L9)), and the server starts anyway with only a console warning ([`main.py` L21-23](../baseline%20(v1)/restaurant_backend/main.py#L21-L23)). Anyone who knows that secret (it is in the public source) can mint a token for any user. The token only needs `sub` (the user id as a string), `type: "access"` and a future `exp` ([`security.py` L28-37](../baseline%20(v1)/restaurant_backend/app/security.py#L28-L37)), and the server trusts the `sub` it carries ([`deps.py` L24-33](../baseline%20(v1)/restaurant_backend/app/deps.py#L24-L33)).

Step by step:

1. **Confirm the target runs on the default secret.** Start the backend without setting `SECRET_KEY`; the console prints the "using the default SECRET_KEY" warning. The seeded admin **Demo Admin** has `id = 1` ([`seed.py` L36-41](../baseline%20(v1)/restaurant_backend/seed.py#L36-L41)), so the forged token uses `sub = "1"`.
2. **Forge an admin token** with the hardcoded secret (backend venv active). PDF p. 15:
   ```powershell
   python -c "import jwt, datetime as d; now = d.datetime.now(d.timezone.utc); print(jwt.encode({'sub': '1', 'type': 'access', 'iat': now, 'exp': now + d.timedelta(hours=1)}, 'dev-only-secret-change-me-please-use-a-real-one', algorithm='HS256'))"
   ```
   Copy the printed token.
3. **Send an admin-only request in Burp Repeater** to `GET http://127.0.0.1:8000/admin/users`, with no prior login, adding the header:
   ```
   Authorization: Bearer <forged token>
   ```
   PDF p. 15 (request).
4. **Result: `200 OK`.** The response returns the full user list — every account with its `email`, `role` and `is_active` — which only an admin may read. PDF p. 16 (response). The forged token was accepted as admin without any credentials.
5. **Fix:** set a strong random `SECRET_KEY` from the environment and refuse to start on the default (abort instead of warning in [`main.py` L21-23](../baseline%20(v1)/restaurant_backend/main.py#L21-L23)).
