# Deployment Guide — JMD Collections (₹0 Initial Budget)

> **Important:** Free-tier hosting policies, quotas and pricing change periodically. Never assume "unlimited lifetime free hosting." Re-verify current provider terms before commercial scaling.

---

## 1. Free Static Hosting Eligibility Comparison (Verified)

| Platform | Commercial Storefront Allowed? | Free-Tier Limits to Know | Verdict |
| --- | --- | --- | --- |
| **Cloudflare Pages** (Free) | **Yes** — allowed under Self-Serve terms | Static assets served without bandwidth metering on Free; 20,000 files max; 25 MiB/file; 500 builds/month | **Recommended Primary Host** |
| **Netlify** (Free) | **Yes** — commercial sites permitted | Shared **300 credits/month** hard cap (20 credits/GB bandwidth, 15 credits/prod deploy); sites pause if exhausted | Good Secondary Option |
| **GitHub Pages** | **No** — ToS explicitly prohibits online businesses & e-commerce (including WhatsApp-order catalogues) | Staging / docs / personal previews only | **Previews Only — Do NOT run live store here** |
| **Vercel** (Hobby) | **No** — explicitly restricted to personal, non-commercial use | Requires Pro plan for commercial use | Do NOT use Hobby for JMD Collections |

---

## 2. Step-by-Step Deployment (GitHub + Cloudflare Pages)

### Step 1: Create the GitHub Repository
1. Go to [github.com/new](https://github.com/new).
2. Name the repository `jmd-collections` (Public or Private — Cloudflare Pages supports both).
3. Do **not** initialize with README/license (we already have them locally).

### Step 2: Upload Source Code via Git
In `d:\jmd collection`, run:
```powershell
git init
git add .
git commit -m "Initial launch build: JMD Collections storefront and admin"
git branch -M main
git remote add origin https://github.com/<YOUR_USERNAME>/jmd-collections.git
git push -u origin main
```

### Step 3: Deploy on Cloudflare Pages (₹0 Commercial Static Hosting)
1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com) (free account, no card required for Pages Free).
2. Navigate to **Workers & Pages → Create → Pages → Connect to Git**.
3. Authorize GitHub and select `jmd-collections`.
4. Configure build settings (zero build step needed!):
   - **Framework preset**: `None`
   - **Build command**: *(leave blank)*
   - **Build output directory**: `/` *(or `.`)*
5. Click **Save and Deploy**.
6. Your site goes live at `https://jmd-collections.pages.dev` with automatic HTTPS and our `_headers` security policy applied.

### Step 4: Replace Demonstration Data Before Selling
1. Update `js/config.js`:
   - `contact.whatsappNumber` (digits only with country code, e.g. `9198XXXXXXXX`)
   - `contact.email`, `instagramHandle`, `delhiAddress`, `mumbaiAddress`, `hours`
   - Set `isDemoCatalogueActive: false` once ALL demo items are replaced.
2. Replace `data/products.json` and `assets/images/` with real products, photography and INR pricing.
3. Remove `isDemo: true` and `[DEMO]` from real product entries.
4. Update `https://YOUR_DOMAIN` inside `sitemap.xml` and `robots.txt`.
5. Commit & push to `main` — Cloudflare Pages redeploys automatically in seconds.

### Step 5: Configure Google Analytics 4 (Optional, ₹0)
1. Create a free GA4 property at [analytics.google.com](https://analytics.google.com).
2. Add a **Web** data stream with your live domain.
3. Copy the Measurement ID (`G-XXXXXXXXXX`) into `js/config.js` → `analytics.ga4MeasurementId`.
4. Push to GitHub. `js/analytics.js` will automatically start sending page views, `view_item`, `whatsapp_click`, and `search` events.

### Step 6: Configure Google Sheets + Apps Script (Optional, ₹0)
Follow [`google-apps-script/README.md`](../google-apps-script/README.md) when you need multi-device cloud admin, live Google Sheets inventory, or Gmail enquiry alerts.

### Step 7: Add a Custom Domain in the Future (Low Cost)
*(Note: Registering a custom `.com` / `.in` domain is optional and NOT free; the `*.pages.dev` subdomain is ₹0.)*
1. When ready, purchase a domain from a reputable registrar.
2. In Cloudflare Pages → your project → **Custom domains → Set up a custom domain**.
3. Follow the DNS CNAME instructions; TLS certificates are issued automatically at zero extra cost.
4. Update your OAuth **Authorized JavaScript origins** (if Google Sign-In is enabled) and `sitemap.xml`.

---

## 3. Maintenance Workflow
- **Updating products (Simple Static Mode):** Edit `data/products.json` directly OR edit inside `Admin → Products` → click **Export products.json** → replace `data/products.json` → commit & push.
- **Updating products (Google Sheets Mode):** Edit directly in the Admin Dashboard (verified via Google Sign-In) or inside Google Sheets.
- **Backups:** Periodically export JSON backups from `Admin → Store Settings` and keep Git history clean.
