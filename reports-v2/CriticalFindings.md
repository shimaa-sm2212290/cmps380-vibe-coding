# Critical Findings (v2)
Security tests have been run on the patched version (v2) using OWASP Zap (AJAX Spider, OpenAPI import & active scan) and Burp Suite (Proxy, Intruder & Repeater), repeating the v1 tests.\
Full OWASP Zap reports are found for each role under its respective folder under this directory. Additionally, a compiled report of Zap verdicts, the improvements since v1 and detailed Burp Suite tests with screenshots are found in V2 Security Tests Results Report.pdf under this same directory.

All tests ran against a local instance: the backend at `http://127.0.0.1:8000` and the frontend as the production build served by `npm run preview` at `http://localhost:4173`. v1 was tested on the Vite dev server (port 5173).

---
## OWASP API Security Top 10
Checks are based on the [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). The v1 result is shown under each v2 result.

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
      <td align="center" valign="top">Yes<br><sub>v1: Yes</sub></td>
      <td valign="top">

- **IDOR re-tested:** Ann's token gets 200 on her own orders and 404 on other customers', also across 50 IDs in Burp Intruder ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) pp. 6-9).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API2:2023</b><br>Broken Authentication</td>
      <td align="center" valign="top">Yes<br><sub>v1: No</sub></td>
      <td valign="top">

- **Token forgery fixed:** the server refuses to start on the old public key ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) p. 1), and a token forged with it gets 401 (pp. 3-4).
- **Logout revokes tokens:** the staff token got 401 after logging out (pp. 4-5).
- **Brute force blocked:** after 5 wrong passwords, login returns 429, even for the correct password (pp. 5-6).
- **Email change needs the current password:** a new email without it got 400, with a wrong one 403, and with the correct one 200 (pp. 15-18).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API3:2023</b><br>Broken Object Property Level Authorization</td>
      <td align="center" valign="top">Yes<br><sub>v1: Yes</sub></td>
      <td valign="top">

- **Mass assignment:** injected `role`, `id`, `is_active` and `token_version` were ignored, and Ann stayed a customer ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) pp. 14-15).
- **Price tampering:** injected `price` and `unit_price` were ignored, and a negative quantity got 422 (pp. 11-13).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API4:2023</b><br>Unrestricted Resource Consumption</td>
      <td align="center" valign="top">Partially<br><sub>v1: No</sub></td>
      <td valign="top">

- **Fixed:** login is rate-limited before the password hash runs: blocked attempts took 2-6 ms against 142-176 ms ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) p. 6). Register is limited too ([`auth.py` L62-64](../patched%20(v2)/restaurant_backend/app/routers/auth.py#L62-L64)), and the login password is capped at 1024 characters ([`schemas.py` L59](../patched%20(v2)/restaurant_backend/app/schemas.py#L59)).
- **Still open:** no rate limiting elsewhere (50 Intruder requests to `/orders`, none got 429, p. 9) and no request-body size limit.

</td>
    </tr>
    <tr>
      <td valign="top"><b>API5:2023</b><br>Broken Function Level Authorization</td>
      <td align="center" valign="top">Yes<br><sub>v1: Yes</sub></td>
      <td valign="top">

- **Privilege escalation re-tested:** a customer token gets 403 on admin endpoints ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) pp. 10-11), and so did the staff token in the ZAP scan ([staff report](staff/2026-11-20-ZAP-Report-.html)).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API6:2023</b><br>Unrestricted Access to Sensitive Business Flows</td>
      <td align="center" valign="top">Partially<br><sub>v1: Partially</sub></td>
      <td valign="top">

- **Fixed (code only):** every unusable coupon now gets the same error ([`pricing.py` L19-26](../patched%20(v2)/restaurant_backend/app/pricing.py#L19-L26)).
- **Still open:** no anti-automation. Coupon codes can still be guessed through `GET /cart?coupon_code=`, orders are free to place (payment is only recorded), and coupon limits are global, not per user.

</td>
    </tr>
    <tr>
      <td valign="top"><b>API7:2023</b><br>Server Side Request Forgery</td>
      <td align="center" valign="top">Yes<br><sub>v1: Yes</sub></td>
      <td valign="top">

</td>
    </tr>
    <tr>
      <td valign="top"><b>API8:2023</b><br>Security Misconfiguration</td>
      <td align="center" valign="top">Partially<br><sub>v1: No</sub></td>
      <td valign="top">

- **Fixed:** no hardcoded secret (see API2), and the v1 header alerts (CSP, X-Frame-Options, `nosniff`) are gone from the ZAP reports for all three roles ([PDF](V2%20Security%20Tests%20Results%20Report.pdf) p. 2). SRI on the Google Fonts stylesheet is still missing (low impact under the CSP).
- **Still open:** the seeded demo accounts, admin included, are live with the passwords in [`seed.py`](../patched%20(v2)/restaurant_backend/seed.py) (PDF p. 4; [admin report](admin/2026-11-20-ZAP-Report-.html)). API docs are open unless `ENVIRONMENT=production` ([`config.py` L72-91](../patched%20(v2)/restaurant_backend/app/config.py#L72-L91)), and CORS still accepts any localhost origin, as in v1: `http://localhost:4173` is echoed in the [customer report](customer/2026-11-20-ZAP-Report-.html) (low impact: no cookies are used).

</td>
    </tr>
    <tr>
      <td valign="top"><b>API9:2023</b><br>Improper Inventory Management</td>
      <td align="center" valign="top">Yes<br><sub>v1: Partially</sub></td>
      <td valign="top">

- **`openapi.json` is up to date:** it now matches the app's schema exactly, including the fields missing in v1 (checked by comparing the two).
- **Docs can be locked down:** `ENVIRONMENT=production` turns them off or puts them behind a login ([`docs.py`](../patched%20(v2)/restaurant_backend/app/docs.py)). The open default is counted under API8.

</td>
    </tr>
    <tr>
      <td valign="top"><b>API10:2023</b><br>Unsafe Consumption of APIs</td>
      <td align="center" valign="top">Yes<br><sub>v1: Yes</sub></td>
      <td valign="top">

</td>
    </tr>
  </tbody>
</table>

## Most critical v1 findings: status in v2
The v1 findings are listed in [`reports/CriticalFindings.md`](../reports/CriticalFindings.md). Page numbers refer to the [v2 PDF](V2%20Security%20Tests%20Results%20Report.pdf).

| v1 finding | v2 status | Evidence |
|---|---|---|
| **Admin token forgery** with the hardcoded JWT secret (v1's most critical finding) | Fixed | The server refuses to start on the public key (p. 1); a forged admin token gets 401 (pp. 3-4) |
| Tokens survive logout | Fixed | 401 after logout (pp. 4-5) |
| No brute-force protection on login | Fixed | The 6th attempt for the same email within a minute gets 429 (pp. 5-6) |
| Email change without the current password | Fixed | 400 without the current password, 403 with a wrong one, 200 with the correct one (pp. 15-18) |
| Missing security headers (CSP, X-Frame-Options, nosniff) | Fixed | No header alerts in any v2 ZAP report (p. 2) |
| Outdated `openapi.json` | Fixed | Matches the schema the app generates |
| Expensive hashing and unbounded input | Mitigated | The limiter runs before the hash (p. 6) and passwords are capped; no body-size limit |
| Public API docs | Only with production settings | Hidden or behind a login with `ENVIRONMENT=production` (new in v2) |
| Coupon guessing through different error messages | Partially | One generic message now, but still no rate limit |
| No rate limiting anywhere | Partially | Only login and register are limited now (pp. 5-6); 50 Intruder requests to `/orders` got no 429 (p. 9) |
| Demo accounts, admin included, with passwords in the repo | Still open | ZAP and Burp logged in with them on the tested server (p. 4; [admin ZAP report](admin/2026-11-20-ZAP-Report-.html)) |
| Permissive CORS (any localhost origin) | Still open | Unchanged from v1: `CORS_ALLOW_LOCALHOST` still defaults to on |
| Free orders and global coupon limits | Still open | Unchanged |

v1's most critical finding (admin token forgery) is fixed, along with the other session flaws (tokens surviving logout, unlimited password guessing) and the missing security headers. What remains open is anti-automation outside login and register, and the demo defaults (seeded accounts, open docs, localhost CORS), which a production deployment must switch off.
