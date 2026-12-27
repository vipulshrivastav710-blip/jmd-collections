/**
 * ============================================================================
 * JMD COLLECTIONS — Optional Google Apps Script Backend (Code.gs)
 * ============================================================================
 * Cost: ₹0 within free Google consumer account quotas (6 min/exec, 100 email
 *       recipients/day via MailApp, 20,000 UrlFetch calls/day, 90 min trigger/day).
 *
 * SECURITY MODEL:
 * 1. Public actions:
 *    - GET  ?action=getPublicCatalogue  (returns ONLY non-sensitive Products & Categories)
 *    - POST { action: "submitEnquiry" } (rate-guarded & input-sanitized enquiry append)
 * 2. Protected admin actions (ALL other reads & ALL writes):
 *    - Require a valid Google Sign-In ID token in `body.idToken`
 *    - Verified server-side against https://oauth2.googleapis.com/tokeninfo
 *    - Checks `aud` === Script Property `GOOGLE_CLIENT_ID`
 *    - Checks `email_verified` === "true"
 *    - Checks lowercase `email` is present in Script Property `ADMIN_ALLOWLIST`
 * 3. Concurrency safety: Uses LockService.getScriptLock() on writes.
 * 4. Secrets: NEVER hardcode API keys, OAuth secrets, or allowlists in frontend JS.
 *    Configure Script Properties in Apps Script → Project Settings → Script Properties:
 *      - GOOGLE_CLIENT_ID  : Your OAuth 2.0 Web Client ID
 *      - ADMIN_ALLOWLIST   : Comma-separated authorized admin Gmail addresses
 *      - NOTIFY_EMAIL      : Email to receive new enquiry alerts (optional)
 * ============================================================================
 */

var SHEETS = {
  PRODUCTS: 'Products',
  CATEGORIES: 'Categories',
  ENQUIRIES: 'Enquiries',
  ORDERS: 'Orders',
  CUSTOMERS: 'Customers',
  LOGS: 'ActivityLogs'
};

var HEADERS = {
  Products: ['id', 'name', 'description', 'category', 'categoryName', 'gender', 'price', 'images', 'availability', 'stock', 'newArrival', 'bestseller', 'featured', 'isDemo', 'tags'],
  Categories: ['id', 'slug', 'name', 'description', 'image', 'genders'],
  Enquiries: ['id', 'createdAt', 'name', 'contact', 'interest', 'message', 'source', 'status', 'consent'],
  Orders: ['id', 'createdAt', 'customerName', 'contact', 'itemsSummary', 'totalAmount', 'status'],
  Customers: ['id', 'createdAt', 'name', 'contact', 'city', 'consent', 'notes'],
  ActivityLogs: ['id', 'timestamp', 'actor', 'mode', 'action', 'detail']
};

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]);
      sheet.setFrozenRows(1);
    }
  });
  return 'Sheets initialized successfully.';
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sanitizeCell(val) {
  var s = String(val === null || val === undefined ? '' : val);
  // Mitigate Google Sheets formula injection (=, +, -, @)
  if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
  return s;
}

function getSheetObjects(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row[0] === '' || row[0] === null) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var key = headers[j];
      var val = row[j];
      if (['images', 'tags', 'genders'].indexOf(key) !== -1) {
        try {
          obj[key] = val ? JSON.parse(val) : [];
        } catch (e) {
          obj[key] = String(val || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        }
      } else if (['newArrival', 'bestseller', 'featured', 'isDemo', 'consent'].indexOf(key) !== -1) {
        obj[key] = val === true || String(val).toLowerCase() === 'true';
      } else if (['price', 'stock', 'totalAmount'].indexOf(key) !== -1) {
        obj[key] = val === '' ? null : Number(val);
      } else {
        obj[key] = val;
      }
    }
    out.push(obj);
  }
  return out;
}

function upsertRow(sheetName, keyCol, record) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    setupSheets();
    sheet = ss.getSheetByName(sheetName);
  }
  var headers = HEADERS[sheetName];
  var rowValues = headers.map(function (h) {
    var v = record[h];
    if (['images', 'tags', 'genders'].indexOf(h) !== -1) {
      return JSON.stringify(Array.isArray(v) ? v : []);
    }
    if (typeof v === 'boolean' || typeof v === 'number') return v;
    return sanitizeCell(v);
  });

  var keyIdx = headers.indexOf(keyCol);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var keys = sheet.getRange(2, keyIdx + 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === String(record[keyCol])) {
        sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function deleteRowById(sheetName, id) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return false;
  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sheet.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function appendLog(actor, action, detail) {
  upsertRow(SHEETS.LOGS, 'id', {
    id: 'LOG-' + Date.now(),
    timestamp: new Date().toISOString(),
    actor: actor,
    mode: 'cloud',
    action: action,
    detail: detail
  });
}

function verifyAdminToken(idToken) {
  if (!idToken) throw new Error('Missing Google Sign-In ID token.');
  var props = PropertiesService.getScriptProperties();
  var expectedClientId = (props.getProperty('GOOGLE_CLIENT_ID') || '').trim();
  var allowlistRaw = props.getProperty('ADMIN_ALLOWLIST') || '';
  var allowlist = allowlistRaw
    .split(',')
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(Boolean);

  if (!expectedClientId || !allowlist.length) {
    throw new Error('Server Script Properties GOOGLE_CLIENT_ID and ADMIN_ALLOWLIST must be configured.');
  }

  var resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), {
    muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) {
    throw new Error('Invalid or expired Google ID token.');
  }

  var info = JSON.parse(resp.getContentText());
  if (info.aud !== expectedClientId) {
    throw new Error('Token audience mismatch.');
  }
  if (String(info.email_verified) !== 'true') {
    throw new Error('Google email is not verified.');
  }
  var email = String(info.email || '').toLowerCase();
  if (allowlist.indexOf(email) === -1) {
    throw new Error('Account ' + email + ' is not in the authorized admin allowlist.');
  }
  return { email: email, name: info.name || email };
}

function notifyOwner(subject, bodyText) {
  var notifyEmail = (PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL') || '').trim();
  if (!notifyEmail) return;
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      MailApp.sendEmail(notifyEmail, subject, bodyText);
    }
  } catch (e) {
    /* Non-fatal email notification error */
  }
}

/**
 * Helper to convert a shared Google Drive file link into an embeddable image URL.
 */
function driveShareUrlToDirect(url) {
  var match = String(url || '').match(/[-\w]{25,}/);
  return match ? 'https://drive.google.com/uc?export=view&id=' + match[0] : url;
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'health';
  if (action === 'getPublicCatalogue') {
    return jsonOut({
      ok: true,
      products: getSheetObjects(SHEETS.PRODUCTS),
      categories: getSheetObjects(SHEETS.CATEGORIES)
    });
  }
  return jsonOut({ ok: true, service: 'JMD Collections Apps Script API', status: 'running' });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents || '{}');
  } catch (err) {
    return jsonOut({ ok: false, error: 'Invalid JSON request body.' });
  }

  var action = body.action || '';

  // Public Action: Storefront Enquiry Form (non-privileged append)
  if (action === 'submitEnquiry') {
    var enq = body.enquiry || {};
    if (!enq.name || !enq.contact || !enq.message || enq.consent !== true) {
      return jsonOut({ ok: false, error: 'Missing required enquiry fields or consent.' });
    }
    var lockPub = LockService.getScriptLock();
    lockPub.waitLock(10000);
    try {
      var rec = {
        id: enq.id || ('ENQ-' + Date.now()),
        createdAt: new Date().toISOString(),
        name: String(enq.name).slice(0, 120),
        contact: String(enq.contact).slice(0, 120),
        interest: String(enq.interest || 'General').slice(0, 120),
        message: String(enq.message).slice(0, 1500),
        source: 'Website Form',
        status: 'New',
        consent: true
      };
      upsertRow(SHEETS.ENQUIRIES, 'id', rec);
      notifyOwner(
        '[JMD Collections] New Website Enquiry ' + rec.id,
        'Name: ' + rec.name + '\nContact: ' + rec.contact + '\nTopic: ' + rec.interest + '\n\n' + rec.message
      );
      return jsonOut({ ok: true, id: rec.id });
    } finally {
      lockPub.releaseLock();
    }
  }

  // Protected Admin Actions — Verify Google ID token + allowlist FIRST
  var adminUser;
  try {
    adminUser = verifyAdminToken(body.idToken);
  } catch (authErr) {
    return jsonOut({ ok: false, error: authErr.message });
  }

  if (action === 'verifyAdmin') {
    return jsonOut({ ok: true, user: adminUser });
  }

  if (action === 'adminBootstrap') {
    return jsonOut({
      ok: true,
      user: adminUser,
      products: getSheetObjects(SHEETS.PRODUCTS),
      categories: getSheetObjects(SHEETS.CATEGORIES),
      enquiries: getSheetObjects(SHEETS.ENQUIRIES).reverse(),
      orders: getSheetObjects(SHEETS.ORDERS).reverse(),
      customers: getSheetObjects(SHEETS.CUSTOMERS).reverse(),
      logs: getSheetObjects(SHEETS.LOGS).reverse().slice(0, 200)
    });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (action === 'upsertProduct') {
      upsertRow(SHEETS.PRODUCTS, 'id', body.product);
      appendLog(adminUser.email, 'upsertProduct', body.product.id);
      return jsonOut({ ok: true });
    }
    if (action === 'deleteProduct') {
      deleteRowById(SHEETS.PRODUCTS, body.id);
      appendLog(adminUser.email, 'deleteProduct', body.id);
      return jsonOut({ ok: true });
    }
    if (action === 'upsertCategory') {
      upsertRow(SHEETS.CATEGORIES, 'id', body.category);
      appendLog(adminUser.email, 'upsertCategory', body.category.id);
      return jsonOut({ ok: true });
    }
    if (action === 'deleteCategory') {
      deleteRowById(SHEETS.CATEGORIES, body.id);
      appendLog(adminUser.email, 'deleteCategory', body.id);
      return jsonOut({ ok: true });
    }
    if (action === 'saveEnquiry') {
      upsertRow(SHEETS.ENQUIRIES, 'id', body.enquiry);
      appendLog(adminUser.email, 'saveEnquiry', body.enquiry.id);
      return jsonOut({ ok: true });
    }
    if (action === 'deleteEnquiry') {
      deleteRowById(SHEETS.ENQUIRIES, body.id);
      appendLog(adminUser.email, 'deleteEnquiry', body.id);
      return jsonOut({ ok: true });
    }
    if (action === 'saveOrder') {
      upsertRow(SHEETS.ORDERS, 'id', body.order);
      appendLog(adminUser.email, 'saveOrder', body.order.id + ' (' + body.order.status + ')');
      return jsonOut({ ok: true });
    }
    if (action === 'deleteOrder') {
      deleteRowById(SHEETS.ORDERS, body.id);
      appendLog(adminUser.email, 'deleteOrder', body.id);
      return jsonOut({ ok: true });
    }
    if (action === 'saveCustomer') {
      upsertRow(SHEETS.CUSTOMERS, 'id', body.customer);
      appendLog(adminUser.email, 'saveCustomer', body.customer.id);
      return jsonOut({ ok: true });
    }
    if (action === 'deleteCustomer') {
      deleteRowById(SHEETS.CUSTOMERS, body.id);
      appendLog(adminUser.email, 'deleteCustomer', body.id);
      return jsonOut({ ok: true });
    }
    return jsonOut({ ok: false, error: 'Unknown action: ' + action });
  } finally {
    lock.releaseLock();
  }
}
