# Security & Privacy Architecture — JMD Collections

## 1. Threat Model & Honest Auth Guarantee
Static HTML/CSS/JavaScript files downloaded by a browser are **always publicly readable**. Because of this fundamental web property:
- We **refuse to ship a fake client-side password gate** inside `admin/index.html` or `js/admin.js`.
- **Local Browser Sandbox Mode** stores changes strictly in the operator's own browser (`localStorage`). It carries a persistent amber banner explaining changes do not affect other visitors.
- **Connected Cloud Admin Mode** uses Google Identity Services (GIS) to obtain a short-lived Google ID token, transmitted to `google-apps-script/Code.gs`, which **verifies the token server-side** against Google's `tokeninfo` endpoint, enforces `aud === GOOGLE_CLIENT_ID`, checks `email_verified === true`, and verifies the caller's email against the server-only `ADMIN_ALLOWLIST` stored in `PropertiesService.getScriptProperties()`.

## 2. Zero Secrets in Client Code
- Never place API secrets, OAuth client secrets, SMTP passwords, private tokens, or admin allowlists inside `js/config.js` or any file in the repo.
- `js/config.js` only holds public identifiers: WhatsApp Business number (once intentionally published), GA4 Measurement ID, public Apps Script `/exec` URL, and public OAuth Web Client ID.

## 3. XSS, Injection & Header Hardening
- **DOM Output Escaping:** All dynamic product, enquiry, order, customer, and log strings rendered via template literals pass through `JMD_UTILS.escapeHtml()`.
- **Sheets Formula Injection Mitigation:** `sanitizeCell()` in `Code.gs` prefixes values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote.
- **HTTP Security Headers (`_headers`):** Enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, a strict `Content-Security-Policy`, and `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store` on `/admin/*`.
- **External Links:** WhatsApp and storefront preview links use `rel="noopener noreferrer"`.

## 4. Data Privacy & Honest Commerce
- Customer records and website enquiry submissions require an explicit consent checkbox.
- Local telemetry in `js/analytics.js` stores aggregate counts only (no names, emails, or IP addresses) strictly inside the visitor's browser.
- WhatsApp conversations are never secretly scraped or claimed to be auto-captured.
- No fake customer reviews, invented phone numbers, or fabricated revenue metrics are embedded.
