# QA & Testing Report — JMD Collections

**Date:** 2026-12-27  
**Environment:** Local HTTP server (`http://127.0.0.1:8787/`) + Node.js `v24.18.0` + Headless Google Chrome (CDP)  
**Overall Pre-Deploy Status:** **PASS** (`35/35` automated checks + `18/18` headless Chrome QA checks + `0` secret hits)

---

## 1. Automated Integrity, Security & Route Checks (`verify.mjs`)

| Check Category | Result | Details |
| --- | --- | --- |
| JS & Apps Script Syntax (`node --check` / `new Function`) | **PASS** (8/8) | `config.js`, `analytics.js`, `whatsapp.js`, `products.js`, `search.js`, `main.js`, `admin.js`, `Code.gs` |
| JSON Catalogue Integrity | **PASS** | 10 unique categories, 24 unique products (`Men=8`, `Women=8`, `Unisex=8`), all valid categories, all image files present, all starter entries marked `isDemo: true` |
| SEO Metadata & Link Resolution | **PASS** | All 10 HTML pages contain `<title>` and valid local `href`/`src` targets |
| Zero-Budget & Honesty Policy Scan | **PASS** | Zero Supabase, Firebase, MongoDB references; zero invented WhatsApp number in `js/config.js` |
| Local HTTP Route & Asset Probe | **PASS** (38/38) | Every route (`/`, `/men/`, `/women/`, `/unisex/`, `/categories/`, `/products/?id=JMD-SG-001`, `/about/`, `/contact/`, `/admin/`, `/404.html`), CSS, JSON, SVG, manifest, sitemap, robots, and all 18 JPG images returned HTTP `200 OK` |
| Unit Logic Checks | **PASS** | WhatsApp message builder & unconfigured safety guard, single-source Unisex discovery (`Men=8`, `Men+Unisex=16`), INR price sorting (`₹699`–`₹3,499`), XSS `escapeHtml()` sanitizer |

---

## 2. Secrets & Deployment Readiness Audit (`audit.mjs`)

| Check | Result | Details |
| --- | --- | --- |
| Secret / Credential Scan | **PASS** | `0` hits across all text/HTML/CSS/JS/GS files |
| HTML `data-root` Relative Paths | **PASS** (10/10) | Root pages use `.`, subdirectory pages use `..` |
| Open Graph `og:image` Files | **PASS** (4/4) | All referenced editorial images exist |
| Cloudflare Pages Free Quotas | **PASS** | **52** deployable files (limit: 20,000) • **8.89 MiB** total • Largest file `campaign-delhi.jpg` **790.6 KiB** (limit: 25 MiB) |
| `.gitignore` Protection | **PASS** | Excludes `.env*`, keys, `credentials.json`, `node_modules/`, `.wrangler/`, `.dev.vars`, OS junk |

---

## 3. Live Headless Chrome Browser QA (`chrome-qa.mjs`)

| Test Case | Result | Details |
| --- | --- | --- |
| Homepage images loaded | **PASS** | `43/43` images loaded (`naturalWidth > 0`), `0` broken |
| Homepage dynamic grids | **PASS** | 10 categories, 8 trending cards, 4 new arrivals, 4 bestsellers |
| Trending filter pills | **PASS** | `Men=7`, `Women=8`, `Unisex=5` |
| Instant search overlay | **PASS** | `3` matches returned for `"sunglasses"` |
| WhatsApp concierge modal | **PASS** | Opened with prefilled `JMD-` Product ID, INR price, and honest "not configured yet" notice |
| Men's collection & Unisex toggle | **PASS** | `16 pieces` with Unisex checked → `8 pieces` unchecked (`0` broken images) |
| Women / Unisex / Categories routes | **PASS** | `/women/`: `16 pieces`, `/unisex/`: `8 pieces`, `/categories/`: `24 pieces` (`0` broken images) |
| Product detail page (`?id=JMD-SG-001`) | **PASS** | Title, SKU `JMD-SG-001`, 4 related products, `0` broken images |
| About page & FAQs | **PASS** | Loaded cleanly with expandable FAQ accordions |
| Contact enquiry form | **PASS** | Submitted test record saved honestly to local browser sandbox (`Ref: ENQ-...`) |
| Admin access gate | **PASS** | Honest mode selector shown (`0` fake frontend password inputs) |
| Admin Overview KPIs | **PASS** | `24` SKUs, `1` enquiry (from test submit), `0` completed orders, `₹0` recorded revenue |
| Admin Products, Inventory & Analytics | **PASS** | `24` product rows, `24` inventory rows; Website Traffic & Business Transactions strictly separated; Google Charts rendered |
| Mobile viewport (`390×844`) | **PASS** | Zero horizontal overflow (`scrollWidth <= innerWidth`), hamburger menu visible |
| Local JS console errors | **PASS** | `0` local console errors or uncaught exceptions |
| Local failed HTTP requests | **PASS** | `0` failed requests |

---

## 4. Visual Polish Issues Found & Fixed During QA

1. **Mobile announcement bar text clipping (`390px` width):** Long single-line announcement text clipped on the left under `justify-content: center; white-space: nowrap`. Fixed in `css/responsive.css` by wrapping cleanly across 2 centered lines with `min-height: var(--announcement-height)` and updating mobile `--announcement-height: 46px`.
2. **Admin sidebar scrollbar & banner alignment:** Replaced default bright Windows scrollbar on `.admin-sidebar` with a slim dark champagne-gold scrollbar, and set `.admin-banner > span { flex: 1 1 320px; }` in `css/admin.css` so the `Configure Cloud` button aligns cleanly to the right on desktop.

---

## 5. Production Deployment Verification (Pending Live URL)

Once deployed to **Cloudflare Pages Free**, post-deployment verification results against the live `https://jmd-collections.pages.dev` URL will be appended here.
