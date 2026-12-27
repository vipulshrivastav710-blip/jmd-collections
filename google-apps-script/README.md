# Google Sheets + Apps Script Optional Backend Setup

You do **not** need this backend on Day 1. The storefront runs at ₹0 straight from static JSON (`data/products.json` and `data/categories.json`).

Enable this backend only when you need **multi-device cloud admin, Google Sheets database sync, Gmail enquiry notifications, or Drive image links**.

---

## 1. Free-Tier Quotas (Consumer `@gmail.com` Account)

Google's published Apps Script quotas for free accounts (verify current values periodically as Google may update them):

| Limit | Free Gmail Quota |
| --- | --- |
| Script runtime per execution | **6 minutes** |
| Daily trigger runtime | **90 minutes / day** |
| Email recipients (`MailApp` / `GmailApp`) | **100 recipients / day** |
| `UrlFetchApp` calls | **20,000 calls / day** |
| Concurrent executions | **30** |
| Google Sheets workbook size | Up to **20,000,000 cells** / **100 MB** |

`Code.gs` reads/writes ranges in batch (`getDataRange().getValues()`) and checks `MailApp.getRemainingDailyQuota()` before sending email alerts.

---

## 2. Step-by-Step Setup

1. Create a new Google Sheet named `JMD Collections Database`.
2. Open **Extensions → Apps Script**.
3. Replace the default `Code.gs` contents with [`Code.gs`](./Code.gs).
4. Run **`setupSheets()`** once in the editor (and approve permissions). It creates 6 tabs automatically:
   - `Products`
   - `Categories`
   - `Enquiries`
   - `Orders`
   - `Customers`
   - `ActivityLogs`
5. Create an **OAuth 2.0 Web Client ID** in Google Cloud Console (free — no billing required for Google Sign-In Identity Services):
   - Add your deployed storefront domain under **Authorized JavaScript origins** (e.g., `https://your-site.pages.dev`).
6. In Apps Script → **Project Settings → Script Properties**, add:
   - `GOOGLE_CLIENT_ID`: Your OAuth 2.0 Web Client ID
   - `ADMIN_ALLOWLIST`: Comma-separated Google emails allowed to administer the store (e.g., `owner@gmail.com,manager@gmail.com`)
   - `NOTIFY_EMAIL`: Gmail address for instant website enquiry notifications (optional)
7. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(necessary for browser CORS calls; all private reads & writes are still strictly blocked unless `verifyAdminToken()` validates the signed Google ID token and matches `ADMIN_ALLOWLIST`)*
8. Copy the deployed `/exec` URL into `js/config.js`:
   ```js
   backend: {
     appsScriptWebAppUrl: 'https://script.google.com/macros/s/YOUR_ID/exec',
     googleOAuthClientId: 'YOUR_CLIENT_ID.apps.googleusercontent.com',
     enableSheetCatalogueSync: true // optional: load live catalogue from Sheets
   }
   ```

---

## 3. Storing Product Images in Google Drive (Optional)

For zero-cost fast loading, committing optimized WebP/JPG images directly into `assets/images/` is faster than Drive hotlinking. If you do use Drive:
- Share the image as *Anyone with the link → Viewer*.
- Convert the URL using `driveShareUrlToDirect(url)` in `Code.gs`, or use `https://drive.google.com/uc?export=view&id=<FILE_ID>`.
- Remember Drive serves rate-limited views and is not a high-traffic CDN.

---

## 4. Security Notes

- **Never put secrets in `js/config.js`.** Only the public Web App URL and public OAuth Client ID go in the frontend.
- Every admin write acquires `LockService.getScriptLock()` and verifies the Google ID token **server-side** via Google's `tokeninfo` endpoint.
- Text written to Sheets is prefixed if it begins with `=`, `+`, `-`, or `@` to prevent formula injection.
- Website traffic (GA4) is kept completely separate from business transaction records (`Orders` / `Enquiries`).
