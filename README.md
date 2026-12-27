# JMD COLLECTIONS — Two Cities. One Fashion Destination.

**DELHI VIBES × MUMBAI TRENDS. MEN × WOMEN × UNISEX. FASHION FOR EVERYONE. EVERYTHING UNDER ONE ROOF.**

A luxury editorial fashion retail storefront and 15-section business management dashboard built strictly on **zero-budget (₹0) open-web technologies**: HTML5, CSS3, Vanilla JavaScript, JSON data, bespoke local photography, optional Google Sheets / Apps Script backend, Google Analytics 4, Gmail alerts, and Google Charts.

---

## Project Architecture

```text
jmd-collections/
  index.html                  # Complete 17-section editorial homepage
  men/index.html              # Dedicated Shop Men collection (+ shared Unisex toggle)
  women/index.html            # Dedicated Shop Women collection (+ shared Unisex toggle)
  unisex/index.html           # Dedicated Shop Unisex collection (single-source SKUs)
  categories/index.html       # Full filterable & searchable catalogue
  products/index.html         # Dynamic product detail page (?id=JMD-...)
  about/index.html            # Brand Story, values & FAQs
  contact/index.html          # Concierge info, WhatsApp & enquiry form
  admin/index.html            # 15-section Admin & Analytics Dashboard
  404.html                    # Custom luxury 404 page
  _headers                    # Cloudflare Pages CSP & security headers
  robots.txt / sitemap.xml    # SEO indexing assets
  manifest.webmanifest        # Web app metadata
  assets/
    icons/favicon.svg         # Minimal geometric JMD monogram favicon
    images/                   # 18 bespoke editorial & product photographs (zero watermarks)
  css/
    style.css                 # Master design tokens & storefront styles
    animations.css            # Intro sequence, marquee, scroll reveals, reduced-motion support
    responsive.css            # Desktop, tablet & mobile layouts
    admin.css                 # Executive admin dashboard theme
  js/
    config.js                 # Central single source of truth (brand, WhatsApp, GA4, backend)
    analytics.js              # Conditional GA4 loader + honest local browser event counters
    whatsapp.js               # Prefilled WhatsApp message builder & unconfigured modal fallback
    products.js               # Loader (Sheets → local sandbox → JSON), filters & card renderer
    search.js                 # Instant keyboard-accessible search overlay (Ctrl/Cmd+K)
    main.js                   # Storefront orchestration, intro curtain, quick view, forms
    admin.js                  # 15-section Admin Dashboard + Google Charts w/ SVG fallback
  data/
    categories.json           # 10 departments spanning Men, Women & Unisex
    products.json             # 24 clearly labelled [DEMO] products (single-source Unisex)
  google-apps-script/
    Code.gs                   # Server-verified Apps Script backend (Sheets, Gmail, LockService)
    README.md                 # Sheets setup, OAuth Client ID, quotas & security guide
  docs/
    DEPLOYMENT.md             # ₹0 GitHub + Cloudflare Pages guide & hosting terms table
    SECURITY.md               # Honest auth model, CSP headers, privacy & injection safeguards
    TESTING_REPORT.md         # Actual automated + visual verification report
```

---

## Quick Start (Local Preview)

Because `fetch()` loads `data/products.json`, serve over HTTP (not `file://`):

```powershell
# Using Node.js (zero extra packages needed)
npx --yes serve "d:\jmd collection" -l 8080
```
Then visit `http://localhost:8080/` (storefront) and `http://localhost:8080/admin/` (admin console).

---

## Key Honesty & Integrity Safeguards
- **Demonstration catalogue clearly marked:** All 24 starter items carry `[DEMO]` / `isDemo: true` badges until replaced with verified store inventory.
- **No invented phone numbers:** `whatsappNumber` in `js/config.js` starts empty (`""`); clicking WhatsApp opens a copy-ready concierge modal until your real business number is entered.
- **Genuine reviews only:** Zero fabricated testimonials — ready to display verified reviews via `js/config.js` or Sheets.
- **No fake admin password gate:** Honest Local Browser Sandbox mode for testing + real server-verified Google Sign-In + Apps Script `ADMIN_ALLOWLIST` for multi-device production admin.
- **Traffic ≠ Revenue:** Website traffic (GA4 / browser-local events) is strictly separated from recorded transaction revenue (`Completed` orders only).

---

## Documentation
- [Deployment Guide (₹0 Hosting)](./docs/DEPLOYMENT.md)
- [Google Sheets & Apps Script Backend](./google-apps-script/README.md)
- [Security & Privacy Architecture](./docs/SECURITY.md)
- [QA & Testing Report](./docs/TESTING_REPORT.md)
