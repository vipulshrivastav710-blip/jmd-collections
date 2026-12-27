/**
 * ============================================================================
 * JMD COLLECTIONS — Admin & Business Management Dashboard (15 Views)
 * ============================================================================
 * Architecture:
 * - Zero fake frontend password screen.
 * - Mode 1: Local Browser Sandbox (instant preview in localStorage, clearly marked).
 * - Mode 2: Connected Google Apps Script Cloud Admin (real server-side Google
 *           ID token verification + server-side admin allowlist in Code.gs).
 * - Never invents fake sales, customers, enquiries, or revenue metrics.
 * - Strictly separates website traffic (GA4 / local browser session) from
 *   actual business transactions (Google Sheets / local recorded orders).
 */
(function (global) {
  'use strict';

  const esc = global.JMD_UTILS.escapeHtml;
  const formatPrice = global.JMD_UTILS.formatPrice;
  const resolvePath = global.JMD_UTILS.resolvePath;
  const keys = global.JMD_DEFAULT_CONFIG.storageKeys;

  const state = {
    mode: null, // 'sandbox' | 'cloud'
    idToken: null,
    user: null,
    view: 'overview',
    products: [],
    categories: [],
    enquiries: [],
    orders: [],
    customers: [],
    logs: [],
    dateRange: '30d',
    customFrom: '',
    customTo: '',
    googleChartsReady: false,
    productSearch: '',
    productFilterCat: 'all'
  };

  /* ------------------------------------------------------------------------
     Storage Helpers & Audit Logging
     ------------------------------------------------------------------------ */
  function readJson(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      global.localStorage.setItem(key, JSON.stringify(val));
    } catch (err) {
      alert('Unable to save locally (storage limit or privacy mode): ' + err.message);
    }
  }

  function logActivity(action, detail) {
    const entry = {
      id: 'LOG-' + Date.now().toString().slice(-6),
      timestamp: new Date().toISOString(),
      actor: state.user ? state.user.email : 'Local Sandbox Operator',
      mode: state.mode || 'sandbox',
      action: action,
      detail: detail
    };
    state.logs.unshift(entry);
    state.logs = state.logs.slice(0, 200);
    if (state.mode === 'sandbox') writeJson(keys.logs, state.logs);
  }

  async function cloudRequest(action, payload) {
    const url = global.JMD_CONFIG.backend.appsScriptWebAppUrl;
    if (!url) throw new Error('Apps Script Web App URL not configured.');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action, idToken: state.idToken }, payload || {}))
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'Server authorization or request error.');
    return data;
  }

  async function persistCollection(kind, recordOrList, op) {
    if (state.mode === 'cloud') {
      await cloudRequest(op, recordOrList);
      return;
    }
    if (kind === 'products') writeJson(keys.products, state.products);
    if (kind === 'categories') writeJson(keys.categories, state.categories);
    if (kind === 'enquiries') writeJson(keys.enquiries, state.enquiries);
    if (kind === 'orders') writeJson(keys.orders, state.orders);
    if (kind === 'customers') writeJson(keys.customers, state.customers);
  }

  async function loadInitialData() {
    if (state.mode === 'cloud') {
      const data = await cloudRequest('adminBootstrap', {});
      state.products = data.products || [];
      state.categories = data.categories || [];
      state.enquiries = data.enquiries || [];
      state.orders = data.orders || [];
      state.customers = data.customers || [];
      state.logs = data.logs || [];
      return;
    }

    // Local Sandbox Mode: seed products/categories from repo JSON if not yet customized.
    // Enquiries, orders, customers, and logs stay strictly empty (honest zero state) until added.
    const savedProducts = readJson(keys.products, null);
    const savedCategories = readJson(keys.categories, null);

    if (Array.isArray(savedProducts) && Array.isArray(savedCategories)) {
      state.products = savedProducts;
      state.categories = savedCategories;
    } else {
      const cat = await global.JMD_PRODUCTS.loadCatalogue(true);
      state.products = Array.isArray(savedProducts) ? savedProducts : cat.products;
      state.categories = Array.isArray(savedCategories) ? savedCategories : cat.categories;
    }

    state.enquiries = readJson(keys.enquiries, []);
    state.orders = readJson(keys.orders, []);
    state.customers = readJson(keys.customers, []);
    state.logs = readJson(keys.logs, []);
  }

  /* ------------------------------------------------------------------------
     Modal Helper
     ------------------------------------------------------------------------ */
  function openModal(html) {
    const overlay = document.getElementById('adminModalOverlay');
    document.getElementById('adminModalBody').innerHTML = html;
    overlay.classList.add('is-open');
    document.body.classList.add('no-scroll');
  }

  function closeModal() {
    const overlay = document.getElementById('adminModalOverlay');
    if (overlay) overlay.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
  }

  function updateNavCounts() {
    const pEl = document.getElementById('navCountProducts');
    const eEl = document.getElementById('navCountEnquiries');
    const oEl = document.getElementById('navCountOrders');
    if (pEl) pEl.textContent = String(state.products.length);
    if (eEl) eEl.textContent = String(state.enquiries.length);
    if (oEl) oEl.textContent = String(state.orders.length);
  }

  function modeBannerHtml() {
    if (state.mode === 'cloud') {
      return '<div class="admin-banner" style="border-left-color:#1E7E4C;background:#F3FAF6;"><span><strong>Connected Google Apps Script Mode:</strong> Verified as <span class="mono">' + esc(state.user ? state.user.email : '') + '</span>. All writes are verified server-side against your allowlist and saved to Google Sheets.</span></div>';
    }
    return '<div class="admin-banner"><span><strong>Local Browser Sandbox Mode:</strong> Changes are stored only in <em>this browser</em> (<code>localStorage</code>) and do not modify other visitors’ views or live repository files. Export JSON in <strong>Store Settings</strong> or connect Google Apps Script for multi-device cloud admin.</span><button type="button" class="btn btn--outline-dark btn--sm" data-goto="settings">Configure Cloud</button></div>';
  }

  function filterByDate(records, dateField) {
    const now = new Date();
    let start = null;
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    if (state.dateRange === 'today') {
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    } else if (state.dateRange === '7d') {
      start = new Date(now.getTime() - 7 * 86400000);
    } else if (state.dateRange === '30d') {
      start = new Date(now.getTime() - 30 * 86400000);
    } else if (state.dateRange === '90d') {
      start = new Date(now.getTime() - 90 * 86400000);
    } else if (state.dateRange === 'custom') {
      if (state.customFrom) start = new Date(state.customFrom + 'T00:00:00');
      if (state.customTo) end = new Date(state.customTo + 'T23:59:59');
    }

    return records.filter(function (r) {
      const d = new Date(r[dateField] || r.createdAt || '');
      if (Number.isNaN(d.getTime())) return false;
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    });
  }

  /* ------------------------------------------------------------------------
     SVG Fallback Bar Chart (Works Offline & Without CDN)
     ------------------------------------------------------------------------ */
  function renderSvgBarChart(labels, values, color, emptyMsg) {
    const total = values.reduce((a, b) => a + b, 0);
    if (!labels.length || total === 0) {
      return '<div style="text-align:center;padding:3rem 1rem;color:#8E867A;border:1px dashed rgba(11,11,12,0.14);">' + esc(emptyMsg || 'No recorded data yet for this period.') + '</div>';
    }
    const maxVal = Math.max.apply(null, values.concat([1]));
    const w = 600;
    const h = 230;
    const padL = 42;
    const padB = 38;
    const plotW = w - padL - 20;
    const plotH = h - padB - 20;
    const barW = Math.max(18, Math.min(54, plotW / labels.length - 12));

    const bars = labels
      .map(function (lbl, i) {
        const val = values[i];
        const barH = Math.round((val / maxVal) * plotH);
        const x = padL + i * (plotW / labels.length) + (plotW / labels.length - barW) / 2;
        const y = 16 + (plotH - barH);
        const shortLbl = String(lbl).length > 10 ? String(lbl).slice(0, 9) + '…' : String(lbl);
        return (
          '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + barH + '" fill="' + (color || '#C6A969') + '" rx="1"/>' +
          '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + Math.max(12, y - 6).toFixed(1) + '" text-anchor="middle" font-size="11" fill="#141416">' + esc(val) + '</text>' +
          '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (h - 14) + '" text-anchor="middle" font-size="10" fill="#736B5F">' + esc(shortLbl) + '</text>'
        );
      })
      .join('');

    return (
      '<svg class="svg-chart" viewBox="0 0 ' + w + ' ' + h + '" role="img">' +
      '<line x1="' + padL + '" y1="' + (16 + plotH) + '" x2="' + (w - 16) + '" y2="' + (16 + plotH) + '" stroke="rgba(11,11,12,0.16)" />' +
      bars +
      '</svg>'
    );
  }

  function tryDrawGoogleBarChart(containerId, title, rows, color) {
    const el = document.getElementById(containerId);
    if (!el || !state.googleChartsReady || !global.google || !global.google.visualization) return false;
    if (!rows.length || rows.every((r) => r[1] === 0)) return false;

    const dataTable = global.google.visualization.arrayToDataTable([['Label', title]].concat(rows));
    const chart = new global.google.visualization.ColumnChart(el);
    chart.draw(dataTable, {
      height: 260,
      legend: { position: 'none' },
      colors: [color || '#C6A969'],
      backgroundColor: 'transparent',
      chartArea: { left: 48, top: 20, width: '86%', height: '72%' },
      hAxis: { textStyle: { color: '#736B5F', fontSize: 11 } },
      vAxis: { minValue: 0, textStyle: { color: '#736B5F', fontSize: 11 }, gridlines: { color: '#EFECE5' } }
    });
    return true;
  }

  /* ------------------------------------------------------------------------
     Views (All 15 Sections)
     ------------------------------------------------------------------------ */
  function renderOverview() {
    const completedOrders = state.orders.filter((o) => o.status === 'Completed');
    const recordedRevenue = completedOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const lowStock = state.products.filter((p) => p.availability === 'Low Stock' || p.availability === 'Out of Stock' || p.stock === 0);
    const tel = global.JMD_ANALYTICS ? global.JMD_ANALYTICS.getLocalTelemetry() : { pageViews: 0, whatsappClicks: 0 };

    const catCounts = {};
    state.products.forEach((p) => {
      catCounts[p.categoryName || p.category] = (catCounts[p.categoryName || p.category] || 0) + 1;
    });

    return [
      modeBannerHtml(),
      '<div class="kpi-grid">',
      '  <div class="kpi-card"><span class="kpi-card__label">Catalogue SKUs</span><span class="kpi-card__value">' + state.products.length + '</span><span class="kpi-card__source">' + state.products.filter((p) => p.isDemo).length + ' marked Demo</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Recorded Enquiries</span><span class="kpi-card__value">' + state.enquiries.length + '</span><span class="kpi-card__source">' + (state.mode === 'cloud' ? 'Google Sheets' : 'Local Sandbox only') + '</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Completed Orders</span><span class="kpi-card__value">' + completedOrders.length + '</span><span class="kpi-card__source">' + state.orders.length + ' total orders logged</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Recorded Revenue</span><span class="kpi-card__value">' + esc(formatPrice(recordedRevenue)) + '</span><span class="kpi-card__source">Completed sales only (never traffic)</span></div>',
      '</div>',
      '<div class="kpi-grid">',
      '  <div class="kpi-card"><span class="kpi-card__label">Low / Out of Stock</span><span class="kpi-card__value">' + lowStock.length + '</span><span class="kpi-card__source">Catalogue inventory alerts</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">GA4 Website Traffic</span><span class="kpi-card__value">' + (global.JMD_ANALYTICS && global.JMD_ANALYTICS.isGaConfigured ? 'Connected' : 'Unlinked') + '</span><span class="kpi-card__source">This browser views: ' + (tel.pageViews || 0) + '</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">WhatsApp Clicks (Local)</span><span class="kpi-card__value">' + (tel.whatsappClicks || 0) + '</span><span class="kpi-card__source">Clicks in THIS browser only</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Consented Customers</span><span class="kpi-card__value">' + state.customers.filter((c) => c.consent).length + '</span><span class="kpi-card__source">Explicit consent records</span></div>',
      '</div>',
      '<div class="admin-grid-2">',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">Catalogue Depth by Category</h2><button type="button" class="btn btn--outline-dark btn--sm" data-goto="products">Manage Products</button></div>',
      '    <div class="chart-box" id="chartOverviewCats">' + renderSvgBarChart(Object.keys(catCounts), Object.values(catCounts), '#0B0B0C', 'No categories yet.') + '</div>',
      '  </div>',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">Recent Activity</h2><button type="button" class="btn btn--outline-dark btn--sm" data-goto="logs">Full Log</button></div>',
      state.logs.length
        ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Time</th><th>Action</th><th>Detail</th></tr></thead><tbody>' +
          state.logs.slice(0, 6).map((l) => '<tr><td class="mono">' + esc(new Date(l.timestamp).toLocaleString()) + '</td><td><strong>' + esc(l.action) + '</strong></td><td>' + esc(l.detail) + '</td></tr>').join('') +
          '</tbody></table></div>'
        : '<p style="color:#8E867A;font-size:0.86rem;">No admin actions logged yet in this session. Add or edit a product, enquiry, or order to see audit entries appear here.</p>',
      '  </div>',
      '</div>'
    ].join('');
  }

  function renderProductsTable(genderLock) {
    const search = state.productSearch.trim().toLowerCase();
    const catFilter = state.productFilterCat;
    const filtered = state.products.filter(function (p) {
      if (genderLock === 'Men' && !(p.gender === 'Men' || p.gender === 'Unisex')) return false;
      if (genderLock === 'Women' && !(p.gender === 'Women' || p.gender === 'Unisex')) return false;
      if (genderLock === 'Unisex' && p.gender !== 'Unisex') return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (search && ![p.id, p.name, p.categoryName, p.gender].join(' ').toLowerCase().includes(search)) return false;
      return true;
    });

    const titleNote = genderLock === 'Men' || genderLock === 'Women'
      ? 'Includes shared Unisex items (stored once — zero duplicate records).'
      : genderLock === 'Unisex'
      ? 'Single-source Unisex SKUs discoverable across Men, Women & Unisex pages.'
      : 'Manage every product across Men, Women and Unisex.';

    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head">',
      '    <div><h2 class="admin-panel__title">' + (genderLock ? genderLock + "'s Collection" : 'All Products') + ' (' + filtered.length + ')</h2><p style="font-size:0.8rem;color:#736B5F;">' + titleNote + '</p></div>',
      '    <div class="admin-toolbar">',
      '      <input class="control-input" id="adminProdSearch" type="search" value="' + esc(state.productSearch) + '" placeholder="Search ID or name…" />',
      '      <select class="control-select" id="adminProdCat"><option value="all">All Categories</option>' +
        state.categories.map((c) => '<option value="' + esc(c.id) + '" ' + (catFilter === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('') +
      '      </select>',
      '      <button type="button" class="btn btn--primary btn--sm" id="addProductBtn">+ Add Product</button>',
      '    </div>',
      '  </div>',
      '  <div class="table-wrap">',
      '    <table class="admin-table"><thead><tr><th>Product</th><th>ID</th><th>Category</th><th>Collection</th><th>Price</th><th>Stock</th><th>Labels</th><th>Actions</th></tr></thead><tbody>',
      filtered.length
        ? filtered
            .map(function (p) {
              const img = resolvePath((p.images && p.images[0]) || 'assets/images/collection-unisex.jpg');
              const chipCls = p.availability === 'Out of Stock' || p.stock === 0 ? 'status-chip--danger' : p.availability === 'Low Stock' || p.stock <= 5 ? 'status-chip--warn' : 'status-chip--ok';
              return (
                '<tr>' +
                '<td><div class="product-cell"><img class="table-thumb" src="' + esc(img) + '" alt="" /><div><strong>' + esc(p.name) + '</strong>' + (p.isDemo ? '<div style="font-size:0.68rem;color:#8E867A;">Demonstration item</div>' : '') + '</div></div></td>' +
                '<td class="mono">' + esc(p.id) + '</td>' +
                '<td>' + esc(p.categoryName || p.category) + '</td>' +
                '<td><span class="status-chip status-chip--neutral">' + esc(p.gender) + '</span></td>' +
                '<td>' + esc(formatPrice(p.price)) + '</td>' +
                '<td><span class="status-chip ' + chipCls + '">' + esc(p.stock) + ' • ' + esc(p.availability) + '</span></td>' +
                '<td>' + [p.featured ? 'Featured' : '', p.newArrival ? 'New' : '', p.bestseller ? 'Best' : ''].filter(Boolean).join(', ') + '</td>' +
                '<td><div class="row-actions"><button type="button" class="btn-table" data-edit-prod="' + esc(p.id) + '">Edit</button><button type="button" class="btn-table btn-table--danger" data-del-prod="' + esc(p.id) + '">Delete</button></div></td>' +
                '</tr>'
              );
            })
            .join('')
        : '<tr><td colspan="8" style="text-align:center;color:#8E867A;padding:2rem;">No products match your filter.</td></tr>',
      '    </tbody></table>',
      '  </div>',
      '</div>'
    ].join('');
  }

  function renderCategories() {
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head"><h2 class="admin-panel__title">Categories (' + state.categories.length + ')</h2><button type="button" class="btn btn--primary btn--sm" id="addCategoryBtn">+ Add Category</button></div>',
      '  <div class="table-wrap"><table class="admin-table"><thead><tr><th>Category</th><th>ID / Slug</th><th>Collections</th><th>Products</th><th>Actions</th></tr></thead><tbody>',
      state.categories
        .map(function (c) {
          const count = state.products.filter((p) => p.category === c.id).length;
          return (
            '<tr><td><div class="product-cell"><img class="table-thumb" src="' + esc(resolvePath(c.image || 'assets/images/collection-unisex.jpg')) + '" alt="" /><div><strong>' + esc(c.name) + '</strong><div style="font-size:0.75rem;color:#736B5F;">' + esc(c.description || '') + '</div></div></div></td>' +
            '<td class="mono">' + esc(c.id) + '</td>' +
            '<td>' + esc((c.genders || ['Men', 'Women', 'Unisex']).join(', ')) + '</td>' +
            '<td class="mono">' + count + '</td>' +
            '<td><div class="row-actions"><button type="button" class="btn-table" data-edit-cat="' + esc(c.id) + '">Edit</button><button type="button" class="btn-table btn-table--danger" data-del-cat="' + esc(c.id) + '">Delete</button></div></td></tr>'
          );
        })
        .join(''),
      '  </tbody></table></div>',
      '</div>'
    ].join('');
  }

  function renderInventory() {
    const sorted = state.products.slice().sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
    const totalUnits = sorted.reduce((s, p) => s + (Number(p.stock) || 0), 0);
    const outCount = sorted.filter((p) => (Number(p.stock) || 0) === 0 || p.availability === 'Out of Stock').length;
    const lowCount = sorted.filter((p) => Number(p.stock) > 0 && Number(p.stock) <= 5).length;

    return [
      modeBannerHtml(),
      '<div class="kpi-grid">',
      '  <div class="kpi-card"><span class="kpi-card__label">Total SKUs Tracked</span><span class="kpi-card__value">' + sorted.length + '</span><span class="kpi-card__source">Across all collections</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Total Units Listed</span><span class="kpi-card__value">' + totalUnits + '</span><span class="kpi-card__source">Includes demo stock counts</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Low Stock (&le; 5)</span><span class="kpi-card__value">' + lowCount + '</span><span class="kpi-card__source">Restock watch</span></div>',
      '  <div class="kpi-card"><span class="kpi-card__label">Out of Stock</span><span class="kpi-card__value">' + outCount + '</span><span class="kpi-card__source">Marked sold out</span></div>',
      '</div>',
      '<div class="admin-panel">',
      '  <div class="admin-panel__head"><h2 class="admin-panel__title">Quick Stock Control</h2></div>',
      '  <div class="table-wrap"><table class="admin-table"><thead><tr><th>ID</th><th>Product</th><th>Collection</th><th>Stock Qty</th><th>Availability</th><th>Quick Adjust</th></tr></thead><tbody>',
      sorted
        .map(function (p) {
          const cls = p.stock === 0 ? 'status-chip--danger' : p.stock <= 5 ? 'status-chip--warn' : 'status-chip--ok';
          return (
            '<tr><td class="mono">' + esc(p.id) + '</td><td><strong>' + esc(p.name) + '</strong></td><td>' + esc(p.gender) + '</td>' +
            '<td class="mono"><strong>' + esc(p.stock) + '</strong></td>' +
            '<td><span class="status-chip ' + cls + '">' + esc(p.availability) + '</span></td>' +
            '<td><div class="row-actions"><button type="button" class="btn-table" data-stock-delta="-1" data-stock-id="' + esc(p.id) + '">-1</button><button type="button" class="btn-table" data-stock-delta="1" data-stock-id="' + esc(p.id) + '">+1</button><button type="button" class="btn-table" data-stock-delta="5" data-stock-id="' + esc(p.id) + '">+5</button></div></td></tr>'
          );
        })
        .join(''),
      '  </tbody></table></div>',
      '</div>'
    ].join('');
  }

  function renderEnquiries() {
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head">',
      '    <div><h2 class="admin-panel__title">Customer Enquiries (' + state.enquiries.length + ')</h2><p style="font-size:0.8rem;color:#736B5F;">WhatsApp chats are NOT auto-captured — log WhatsApp enquiries manually below. Website form enquiries appear automatically.</p></div>',
      '    <button type="button" class="btn btn--primary btn--sm" id="addEnquiryBtn">+ Log Enquiry</button>',
      '  </div>',
      state.enquiries.length
        ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Ref</th><th>Date</th><th>Customer</th><th>Source</th><th>Interest / Message</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
          state.enquiries
            .map(function (enq) {
              return (
                '<tr><td class="mono">' + esc(enq.id) + '</td>' +
                '<td class="mono">' + esc(new Date(enq.createdAt).toLocaleDateString()) + '</td>' +
                '<td><strong>' + esc(enq.name) + '</strong><div style="font-size:0.76rem;color:#736B5F;">' + esc(enq.contact) + '</div></td>' +
                '<td>' + esc(enq.source || 'Manual') + '</td>' +
                '<td style="max-width:280px;"><strong>' + esc(enq.interest || '') + '</strong><div style="font-size:0.78rem;color:#736B5F;">' + esc(enq.message || '') + '</div></td>' +
                '<td><span class="status-chip status-chip--neutral">' + esc(enq.status || 'New') + '</span></td>' +
                '<td><div class="row-actions"><button type="button" class="btn-table" data-enq-to-order="' + esc(enq.id) + '">Convert to Order</button><button type="button" class="btn-table btn-table--danger" data-del-enq="' + esc(enq.id) + '">Delete</button></div></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>'
        : '<div style="text-align:center;padding:3rem 1.5rem;border:1px dashed rgba(11,11,12,0.16);color:#736B5F;"><p><strong>No enquiries recorded yet.</strong></p><p style="font-size:0.84rem;margin-top:0.4rem;">Submit the enquiry form on the Contact page or click <strong>+ Log Enquiry</strong> to record a real WhatsApp enquiry.</p></div>',
      '</div>'
    ].join('');
  }

  function renderOrders() {
    const completedRev = state.orders.filter((o) => o.status === 'Completed').reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head">',
      '    <div><h2 class="admin-panel__title">Orders &amp; Recorded Sales (' + state.orders.length + ')</h2><p style="font-size:0.8rem;color:#736B5F;">Revenue totals include <strong>Completed</strong> orders only: <strong>' + esc(formatPrice(completedRev)) + '</strong></p></div>',
      '    <button type="button" class="btn btn--primary btn--sm" id="addOrderBtn">+ Record Order</button>',
      '  </div>',
      state.orders.length
        ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Order ID</th><th>Date</th><th>Customer</th><th>Product(s)</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
          state.orders
            .map(function (o) {
              const cls = o.status === 'Completed' ? 'status-chip--ok' : o.status === 'Cancelled' ? 'status-chip--danger' : 'status-chip--warn';
              return (
                '<tr><td class="mono">' + esc(o.id) + '</td><td class="mono">' + esc(new Date(o.createdAt).toLocaleDateString()) + '</td>' +
                '<td><strong>' + esc(o.customerName) + '</strong><div style="font-size:0.74rem;color:#736B5F;">' + esc(o.contact || '') + '</div></td>' +
                '<td>' + esc(o.itemsSummary || '') + '</td>' +
                '<td><strong>' + esc(formatPrice(o.totalAmount)) + '</strong></td>' +
                '<td><select class="control-select" style="min-width:130px;padding:0.3rem 0.5rem;font-size:0.74rem;" data-order-status="' + esc(o.id) + '">' +
                  ['Pending', 'Confirmed', 'Dispatched', 'Completed', 'Cancelled'].map((s) => '<option value="' + s + '" ' + (o.status === s ? 'selected' : '') + '>' + s + '</option>').join('') +
                '</select> <span class="status-chip ' + cls + '" style="display:none;">' + esc(o.status) + '</span></td>' +
                '<td><button type="button" class="btn-table btn-table--danger" data-del-order="' + esc(o.id) + '">Delete</button></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>'
        : '<div style="text-align:center;padding:3rem 1.5rem;border:1px dashed rgba(11,11,12,0.16);color:#736B5F;"><p><strong>No orders recorded yet.</strong></p><p style="font-size:0.84rem;margin-top:0.4rem;">We never invent sample sales or fake revenue. Click <strong>+ Record Order</strong> or convert an enquiry when a real order is placed.</p></div>',
      '</div>'
    ].join('');
  }

  function renderCustomers() {
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head">',
      '    <div><h2 class="admin-panel__title">Customer Directory (' + state.customers.length + ')</h2><p style="font-size:0.8rem;color:#736B5F;">Record customer details only with explicit consent. No placeholder customers are preloaded.</p></div>',
      '    <button type="button" class="btn btn--primary btn--sm" id="addCustomerBtn">+ Add Customer</button>',
      '  </div>',
      state.customers.length
        ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>Name</th><th>Contact</th><th>City</th><th>Consent</th><th>Notes</th><th>Actions</th></tr></thead><tbody>' +
          state.customers
            .map(function (c) {
              return (
                '<tr><td><strong>' + esc(c.name) + '</strong></td><td>' + esc(c.contact) + '</td><td>' + esc(c.city || '—') + '</td>' +
                '<td><span class="status-chip ' + (c.consent ? 'status-chip--ok' : 'status-chip--warn') + '">' + (c.consent ? 'Consented' : 'Pending') + '</span></td>' +
                '<td>' + esc(c.notes || '') + '</td>' +
                '<td><button type="button" class="btn-table btn-table--danger" data-del-cust="' + esc(c.id) + '">Remove</button></td></tr>'
              );
            })
            .join('') +
          '</tbody></table></div>'
        : '<div style="text-align:center;padding:3rem 1.5rem;border:1px dashed rgba(11,11,12,0.16);color:#736B5F;">No customer records saved yet.</div>',
      '</div>'
    ].join('');
  }

  function renderAnalytics() {
    const filteredOrders = filterByDate(state.orders, 'createdAt');
    const filteredEnquiries = filterByDate(state.enquiries, 'createdAt');
    const completedOrders = filteredOrders.filter((o) => o.status === 'Completed');
    const revenue = completedOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);

    const tel = global.JMD_ANALYTICS ? global.JMD_ANALYTICS.getLocalTelemetry() : { pageViews: 0, whatsappClicks: 0, productViews: {}, categoryViews: {}, dailyEvents: {} };
    const dailyLabels = Object.keys(tel.dailyEvents || {}).sort().slice(-14);
    const dailyViews = dailyLabels.map((d) => tel.dailyEvents[d].pageViews || 0);

    const orderByDay = {};
    completedOrders.forEach((o) => {
      const k = String(o.createdAt || '').slice(0, 10);
      orderByDay[k] = (orderByDay[k] || 0) + (Number(o.totalAmount) || 0);
    });
    const revLabels = Object.keys(orderByDay).sort();
    const revValues = revLabels.map((k) => orderByDay[k]);

    const catViewLabels = Object.keys(tel.categoryViews || {});
    const catViewVals = catViewLabels.map((k) => tel.categoryViews[k]);

    const topProductEntries = Object.entries(tel.productViews || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const dateBtns = [
      ['today', 'Today'],
      ['7d', 'Last 7 days'],
      ['30d', 'Last 30 days'],
      ['90d', 'Last 90 days'],
      ['custom', 'Custom']
    ];

    return [
      modeBannerHtml(),
      '<div class="admin-panel" style="padding:1rem 1.25rem;">',
      '  <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.85rem;">',
      '    <strong style="font-size:0.78rem;letter-spacing:0.12em;text-transform:uppercase;">Date Filter (Transactions)</strong>',
      '    <div class="date-filter-group">' +
        dateBtns.map(([val, lbl]) => '<button type="button" class="date-btn ' + (state.dateRange === val ? 'is-active' : '') + '" data-range="' + val + '">' + lbl + '</button>').join('') +
        (state.dateRange === 'custom'
          ? '<input type="date" id="customFrom" value="' + esc(state.customFrom) + '" class="control-input" style="min-width:130px;padding:0.35rem;" />' +
            '<input type="date" id="customTo" value="' + esc(state.customTo) + '" class="control-input" style="min-width:130px;padding:0.35rem;" />'
          : '') +
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="admin-grid-2">',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">1. Website Traffic (GA4 / Browser)</h2><span class="status-chip ' + (global.JMD_ANALYTICS && global.JMD_ANALYTICS.isGaConfigured ? 'status-chip--ok' : 'status-chip--warn') + '">' + (global.JMD_ANALYTICS && global.JMD_ANALYTICS.isGaConfigured ? 'GA4 Active' : 'GA4 Not Set') + '</span></div>',
      '    <p style="font-size:0.8rem;color:#736B5F;margin-bottom:1rem;">Traffic &amp; click metrics are strictly separated from revenue. Values below reflect events captured in <strong>this browser only</strong> until GA4 reports live visitors in your Google Analytics console.</p>',
      '    <div class="kpi-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:1rem;">',
      '      <div class="kpi-card"><span class="kpi-card__label">Local Page Views</span><span class="kpi-card__value">' + (tel.pageViews || 0) + '</span></div>',
      '      <div class="kpi-card"><span class="kpi-card__label">Local WhatsApp Clicks</span><span class="kpi-card__value">' + (tel.whatsappClicks || 0) + '</span></div>',
      '    </div>',
      '    <div class="chart-box" id="chartDailyTraffic">' + renderSvgBarChart(dailyLabels, dailyViews, '#0B0B0C', 'No local browser page views yet.') + '</div>',
      '  </div>',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">2. Business Transactions (Sheets)</h2><span class="status-chip status-chip--neutral">' + (state.mode === 'cloud' ? 'Google Sheets' : 'Local Records') + '</span></div>',
      '    <p style="font-size:0.8rem;color:#736B5F;margin-bottom:1rem;">Recorded revenue counts <strong>Completed orders only</strong> inside the selected date range. Never mixed with traffic or clicks.</p>',
      '    <div class="kpi-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:1rem;">',
      '      <div class="kpi-card"><span class="kpi-card__label">Enquiries / Orders</span><span class="kpi-card__value">' + filteredEnquiries.length + ' / ' + filteredOrders.length + '</span></div>',
      '      <div class="kpi-card"><span class="kpi-card__label">Recorded Revenue</span><span class="kpi-card__value">' + esc(formatPrice(revenue)) + '</span></div>',
      '    </div>',
      '    <div class="chart-box" id="chartRevenue">' + renderSvgBarChart(revLabels, revValues, '#C6A969', 'No completed orders recorded in this date range.') + '</div>',
      '  </div>',
      '</div>',
      '<div class="admin-grid-2">',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">Category Views (This Browser)</h2></div>',
      '    <div class="chart-box" id="chartCatViews">' + renderSvgBarChart(catViewLabels, catViewVals, '#9B7C3F', 'Browse products on the storefront to populate real category view telemetry.') + '</div>',
      '  </div>',
      '  <div class="admin-panel">',
      '    <div class="admin-panel__head"><h2 class="admin-panel__title">Product Views (This Browser)</h2><button type="button" class="btn-table" id="resetTelemetryBtn">Reset Local</button></div>',
      topProductEntries.length
        ? '<table class="admin-table"><thead><tr><th>Product ID</th><th>Local Views</th></tr></thead><tbody>' +
          topProductEntries.map(([id, cnt]) => '<tr><td class="mono">' + esc(id) + '</td><td><strong>' + cnt + '</strong></td></tr>').join('') +
          '</tbody></table>'
        : '<p style="color:#8E867A;font-size:0.86rem;">Open a product detail page or Quick View on the storefront to track real local product views here.</p>',
      '  </div>',
      '</div>'
    ].join('');
  }

  function renderSettings() {
    const cfg = global.JMD_CONFIG;
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head"><h2 class="admin-panel__title">Central Store Settings</h2><span style="font-size:0.78rem;color:#736B5F;">Saved to this browser (copy into <code>js/config.js</code> for global deployment)</span></div>',
      '  <form id="settingsForm" style="display:flex;flex-direction:column;gap:1.1rem;">',
      '    <div class="form-row">',
      '      <div class="form-group"><label class="form-label">WhatsApp Number (digits only w/ country code)</label><input class="form-input" name="whatsappNumber" value="' + esc(cfg.contact.whatsappNumber || '') + '" placeholder="e.g. 9198XXXXXXXX (leave empty if unready)" /></div>',
      '      <div class="form-group"><label class="form-label">Business Email</label><input class="form-input" name="email" value="' + esc(cfg.contact.email || '') + '" placeholder="hello@yourdomain.com" /></div>',
      '    </div>',
      '    <div class="form-row">',
      '      <div class="form-group"><label class="form-label">Instagram Handle</label><input class="form-input" name="instagramHandle" value="' + esc(cfg.contact.instagramHandle || '') + '" placeholder="@jmdcollections" /></div>',
      '      <div class="form-group"><label class="form-label">Business Hours</label><input class="form-input" name="hours" value="' + esc(cfg.contact.hours || '') + '" /></div>',
      '    </div>',
      '    <div class="form-row">',
      '      <div class="form-group"><label class="form-label">Delhi Address</label><input class="form-input" name="delhiAddress" value="' + esc(cfg.contact.delhiAddress || '') + '" /></div>',
      '      <div class="form-group"><label class="form-label">Mumbai Address</label><input class="form-input" name="mumbaiAddress" value="' + esc(cfg.contact.mumbaiAddress || '') + '" /></div>',
      '    </div>',
      '    <div class="form-row">',
      '      <div class="form-group"><label class="form-label">GA4 Measurement ID</label><input class="form-input mono" name="ga4MeasurementId" value="' + esc(cfg.analytics.ga4MeasurementId || '') + '" placeholder="G-XXXXXXXXXX" /></div>',
      '      <div class="form-group"><label class="form-label">Apps Script Web App URL (Optional Backend)</label><input class="form-input mono" name="appsScriptWebAppUrl" value="' + esc(cfg.backend.appsScriptWebAppUrl || '') + '" placeholder="https://script.google.com/macros/s/.../exec" /></div>',
      '    </div>',
      '    <div class="form-group"><label class="form-label">Google OAuth Client ID (for Admin Sign-In)</label><input class="form-input mono" name="googleOAuthClientId" value="' + esc(cfg.backend.googleOAuthClientId || '') + '" placeholder="XXXX.apps.googleusercontent.com" /></div>',
      '    <div class="checkbox-row">',
      '      <label><input type="checkbox" name="isDemoCatalogueActive" ' + (cfg.isDemoCatalogueActive ? 'checked' : '') + ' /> Show "Demonstration Catalogue" notice banner on storefront</label>',
      '      <label><input type="checkbox" name="enableSheetCatalogueSync" ' + (cfg.backend.enableSheetCatalogueSync ? 'checked' : '') + ' /> Sync public catalogue from Google Sheets URL</label>',
      '    </div>',
      '    <div style="display:flex;flex-wrap:wrap;gap:0.75rem;margin-top:0.5rem;">',
      '      <button type="submit" class="btn btn--primary">Save Settings Locally</button>',
      '      <button type="button" class="btn btn--outline-dark" id="exportProductsBtn">Export products.json</button>',
      '      <button type="button" class="btn btn--outline-dark" id="exportBackupBtn">Export Full Sandbox Backup</button>',
      '      <button type="button" class="btn btn--outline-dark" id="resetSandboxBtn" style="color:#9E342D;border-color:#9E342D;">Reset Sandbox Overrides</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');
  }

  function renderLogs() {
    return [
      modeBannerHtml(),
      '<div class="admin-panel">',
      '  <div class="admin-panel__head"><h2 class="admin-panel__title">Activity Audit Logs (' + state.logs.length + ')</h2></div>',
      state.logs.length
        ? '<div class="table-wrap"><table class="admin-table"><thead><tr><th>ID</th><th>Timestamp</th><th>Actor</th><th>Mode</th><th>Action</th><th>Detail</th></tr></thead><tbody>' +
          state.logs
            .map((l) => '<tr><td class="mono">' + esc(l.id) + '</td><td class="mono">' + esc(new Date(l.timestamp).toLocaleString()) + '</td><td>' + esc(l.actor) + '</td><td>' + esc(l.mode) + '</td><td><strong>' + esc(l.action) + '</strong></td><td>' + esc(l.detail) + '</td></tr>')
            .join('') +
          '</tbody></table></div>'
        : '<p style="color:#8E867A;">No activity logged yet.</p>',
      '</div>'
    ].join('');
  }

  function renderProfile() {
    return [
      modeBannerHtml(),
      '<div class="admin-panel" style="max-width:680px;">',
      '  <div class="admin-panel__head"><h2 class="admin-panel__title">Admin Profile &amp; Security Posture</h2></div>',
      '  <dl style="display:grid;grid-template-columns:180px 1fr;gap:0.85rem 1rem;font-size:0.9rem;">',
      '    <dt style="color:#736B5F;">Active Mode</dt><dd><strong>' + (state.mode === 'cloud' ? 'Google Apps Script (Server-Verified)' : 'Local Browser Sandbox') + '</strong></dd>',
      '    <dt style="color:#736B5F;">Signed-in Account</dt><dd class="mono">' + esc(state.user ? state.user.email : 'Not authenticated (sandbox only)') + '</dd>',
      '    <dt style="color:#736B5F;">Authorization Model</dt><dd>' + (state.mode === 'cloud' ? 'Google ID Token verified server-side + explicit ADMIN_ALLOWLIST check on every write.' : 'Browser-local preview only. Never use static client-side passwords for production security.') + '</dd>',
      '    <dt style="color:#736B5F;">Hosting Policy</dt><dd>Zero-budget static storefront (Cloudflare Pages recommended for commercial use; GitHub Pages previews only).</dd>',
      '  </dl>',
      '</div>'
    ].join('');
  }

  /* ------------------------------------------------------------------------
     Modal Forms (Product, Category, Enquiry, Order, Customer)
     ------------------------------------------------------------------------ */
  function openProductModal(product) {
    const isEdit = Boolean(product);
    const p = product || {
      id: 'JMD-NEW-' + Math.floor(100 + Math.random() * 899),
      name: '',
      description: '',
      category: state.categories[0] ? state.categories[0].id : 'sunglasses',
      gender: 'Unisex',
      price: '',
      images: ['assets/images/collection-unisex.jpg'],
      availability: 'In Stock',
      stock: 0,
      newArrival: true,
      bestseller: false,
      featured: false,
      isDemo: false,
      tags: []
    };

    openModal([
      '<h3>' + (isEdit ? 'Edit Product' : 'Add New Product') + '</h3>',
      '<form id="prodForm" style="display:flex;flex-direction:column;gap:0.95rem;">',
      '  <div class="form-row">',
      '    <div class="form-group"><label class="form-label">Product ID *</label><input class="form-input mono" name="id" required ' + (isEdit ? 'readonly' : '') + ' value="' + esc(p.id) + '" /></div>',
      '    <div class="form-group"><label class="form-label">Product Name *</label><input class="form-input" name="name" required value="' + esc(p.name) + '" /></div>',
      '  </div>',
      '  <div class="form-group"><label class="form-label">Description</label><textarea class="form-textarea" name="description" style="min-height:86px;">' + esc(p.description || '') + '</textarea></div>',
      '  <div class="form-row">',
      '    <div class="form-group"><label class="form-label">Category</label><select class="form-select" name="category">' +
        state.categories.map((c) => '<option value="' + esc(c.id) + '" ' + (p.category === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('') +
      '    </select></div>',
      '    <div class="form-group"><label class="form-label">Collection / Gender</label><select class="form-select" name="gender">' +
        ['Men', 'Women', 'Unisex'].map((g) => '<option value="' + g + '" ' + (p.gender === g ? 'selected' : '') + '>' + g + '</option>').join('') +
      '    </select></div>',
      '  </div>',
      '  <div class="form-row">',
      '    <div class="form-group"><label class="form-label">Price (INR, blank = on enquiry)</label><input class="form-input" name="price" type="number" min="0" value="' + esc(p.price === null || p.price === undefined ? '' : p.price) + '" /></div>',
      '    <div class="form-group"><label class="form-label">Stock Quantity</label><input class="form-input" name="stock" type="number" min="0" value="' + esc(p.stock || 0) + '" /></div>',
      '  </div>',
      '  <div class="form-row">',
      '    <div class="form-group"><label class="form-label">Availability</label><select class="form-select" name="availability">' +
        ['In Stock', 'Low Stock', 'Out of Stock', 'Made to Order'].map((a) => '<option value="' + a + '" ' + (p.availability === a ? 'selected' : '') + '>' + a + '</option>').join('') +
      '    </select></div>',
      '    <div class="form-group"><label class="form-label">Tags (comma separated)</label><input class="form-input" name="tags" value="' + esc((p.tags || []).join(', ')) + '" /></div>',
      '  </div>',
      '  <div class="form-group"><label class="form-label">Image Path / URL (one per line — Drive direct links supported)</label><textarea class="form-textarea mono" name="images" style="min-height:68px;">' + esc((p.images || []).join('\n')) + '</textarea></div>',
      '  <div class="checkbox-row">',
      '    <label><input type="checkbox" name="featured" ' + (p.featured ? 'checked' : '') + ' /> Featured</label>',
      '    <label><input type="checkbox" name="newArrival" ' + (p.newArrival ? 'checked' : '') + ' /> New Arrival</label>',
      '    <label><input type="checkbox" name="bestseller" ' + (p.bestseller ? 'checked' : '') + ' /> Bestseller</label>',
      '    <label><input type="checkbox" name="isDemo" ' + (p.isDemo ? 'checked' : '') + ' /> Label as Demo</label>',
      '  </div>',
      '  <div style="display:flex;gap:0.75rem;margin-top:0.5rem;"><button type="submit" class="btn btn--primary">' + (isEdit ? 'Save Changes' : 'Create Product') + '</button><button type="button" class="btn btn--outline-dark" id="cancelModalBtn">Cancel</button></div>',
      '</form>'
    ].join(''));

    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('prodForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const catId = String(fd.get('category'));
      const catObj = state.categories.find((c) => c.id === catId);
      const priceRaw = String(fd.get('price') || '').trim();
      const stockNum = Math.max(0, Number(fd.get('stock')) || 0);

      const rec = {
        id: String(fd.get('id')).trim(),
        name: String(fd.get('name')).trim(),
        description: String(fd.get('description')).trim(),
        category: catId,
        categoryName: catObj ? catObj.name : catId,
        gender: String(fd.get('gender')),
        price: priceRaw === '' ? null : Number(priceRaw),
        stock: stockNum,
        availability: stockNum === 0 ? 'Out of Stock' : String(fd.get('availability')),
        images: String(fd.get('images') || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        tags: String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean),
        featured: fd.get('featured') === 'on',
        newArrival: fd.get('newArrival') === 'on',
        bestseller: fd.get('bestseller') === 'on',
        isDemo: fd.get('isDemo') === 'on'
      };
      if (!rec.images.length) rec.images = ['assets/images/collection-unisex.jpg'];

      const idx = state.products.findIndex((x) => x.id === rec.id);
      if (idx >= 0) state.products[idx] = rec;
      else state.products.unshift(rec);

      await persistCollection('products', { product: rec }, 'upsertProduct');
      logActivity(isEdit ? 'Product Updated' : 'Product Added', rec.id + ' — ' + rec.name);
      closeModal();
      renderCurrentView();
    });
  }

  function openCategoryModal(cat) {
    const isEdit = Boolean(cat);
    const c = cat || { id: '', name: '', description: '', image: 'assets/images/collection-unisex.jpg', genders: ['Men', 'Women', 'Unisex'] };
    openModal([
      '<h3>' + (isEdit ? 'Edit Category' : 'Add Category') + '</h3>',
      '<form id="catForm" style="display:flex;flex-direction:column;gap:0.95rem;">',
      '  <div class="form-row">',
      '    <div class="form-group"><label class="form-label">Category ID / Slug *</label><input class="form-input mono" name="id" required ' + (isEdit ? 'readonly' : '') + ' value="' + esc(c.id) + '" placeholder="e.g. watches" /></div>',
      '    <div class="form-group"><label class="form-label">Display Name *</label><input class="form-input" name="name" required value="' + esc(c.name) + '" /></div>',
      '  </div>',
      '  <div class="form-group"><label class="form-label">Description</label><textarea class="form-textarea" name="description" style="min-height:80px;">' + esc(c.description || '') + '</textarea></div>',
      '  <div class="form-group"><label class="form-label">Image Path</label><input class="form-input" name="image" value="' + esc(c.image || '') + '" /></div>',
      '  <div class="checkbox-row">' + ['Men', 'Women', 'Unisex'].map((g) => '<label><input type="checkbox" name="g_' + g + '" ' + ((c.genders || []).includes(g) ? 'checked' : '') + ' /> ' + g + '</label>').join('') + '</div>',
      '  <div style="display:flex;gap:0.75rem;"><button type="submit" class="btn btn--primary">Save Category</button><button type="button" class="btn btn--outline-dark" id="cancelModalBtn">Cancel</button></div>',
      '</form>'
    ].join(''));
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('catForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const id = String(fd.get('id')).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
      const rec = {
        id: id,
        slug: id,
        name: String(fd.get('name')).trim(),
        description: String(fd.get('description')).trim(),
        image: String(fd.get('image')).trim() || 'assets/images/collection-unisex.jpg',
        genders: ['Men', 'Women', 'Unisex'].filter((g) => fd.get('g_' + g) === 'on')
      };
      if (!rec.genders.length) rec.genders = ['Unisex'];
      const idx = state.categories.findIndex((x) => x.id === id);
      if (idx >= 0) state.categories[idx] = rec;
      else state.categories.push(rec);
      await persistCollection('categories', { category: rec }, 'upsertCategory');
      logActivity(isEdit ? 'Category Updated' : 'Category Added', rec.id);
      closeModal();
      renderCurrentView();
    });
  }

  function openEnquiryModal() {
    openModal([
      '<h3>Log Customer Enquiry</h3>',
      '<form id="enqForm" style="display:flex;flex-direction:column;gap:0.9rem;">',
      '  <div class="form-row"><div class="form-group"><label class="form-label">Customer Name *</label><input class="form-input" name="name" required /></div><div class="form-group"><label class="form-label">Phone / Email *</label><input class="form-input" name="contact" required /></div></div>',
      '  <div class="form-row"><div class="form-group"><label class="form-label">Source</label><select class="form-select" name="source"><option>WhatsApp (Manual Log)</option><option>Instagram DM</option><option>Phone / Walk-in</option><option>Website Form</option></select></div><div class="form-group"><label class="form-label">Product / Topic</label><input class="form-input" name="interest" placeholder="e.g. JMD-SG-001" /></div></div>',
      '  <div class="form-group"><label class="form-label">Notes *</label><textarea class="form-textarea" name="message" required></textarea></div>',
      '  <div style="display:flex;gap:0.75rem;"><button type="submit" class="btn btn--primary">Save Enquiry</button><button type="button" class="btn btn--outline-dark" id="cancelModalBtn">Cancel</button></div>',
      '</form>'
    ].join(''));
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('enqForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rec = {
        id: 'ENQ-' + Date.now().toString().slice(-6),
        createdAt: new Date().toISOString(),
        name: String(fd.get('name')).trim(),
        contact: String(fd.get('contact')).trim(),
        source: String(fd.get('source')),
        interest: String(fd.get('interest')).trim(),
        message: String(fd.get('message')).trim(),
        status: 'New'
      };
      state.enquiries.unshift(rec);
      await persistCollection('enquiries', { enquiry: rec }, 'saveEnquiry');
      logActivity('Enquiry Logged', rec.id + ' (' + rec.source + ')');
      closeModal();
      renderCurrentView();
    });
  }

  function openOrderModal(prefill) {
    const p = prefill || {};
    openModal([
      '<h3>Record Order / Sale</h3>',
      '<form id="ordForm" style="display:flex;flex-direction:column;gap:0.9rem;">',
      '  <div class="form-row"><div class="form-group"><label class="form-label">Customer Name *</label><input class="form-input" name="customerName" required value="' + esc(p.customerName || '') + '" /></div><div class="form-group"><label class="form-label">Contact</label><input class="form-input" name="contact" value="' + esc(p.contact || '') + '" /></div></div>',
      '  <div class="form-group"><label class="form-label">Item(s) &amp; Product IDs *</label><input class="form-input" name="itemsSummary" required value="' + esc(p.itemsSummary || '') + '" placeholder="e.g. JMD-SG-001 × 1" /></div>',
      '  <div class="form-row"><div class="form-group"><label class="form-label">Order Amount (INR) *</label><input class="form-input" name="totalAmount" type="number" min="0" required /></div><div class="form-group"><label class="form-label">Status</label><select class="form-select" name="status"><option>Confirmed</option><option>Pending</option><option>Dispatched</option><option>Completed</option></select></div></div>',
      '  <div style="display:flex;gap:0.75rem;"><button type="submit" class="btn btn--primary">Save Order</button><button type="button" class="btn btn--outline-dark" id="cancelModalBtn">Cancel</button></div>',
      '</form>'
    ].join(''));
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('ordForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rec = {
        id: 'ORD-' + Date.now().toString().slice(-6),
        createdAt: new Date().toISOString(),
        customerName: String(fd.get('customerName')).trim(),
        contact: String(fd.get('contact')).trim(),
        itemsSummary: String(fd.get('itemsSummary')).trim(),
        totalAmount: Number(fd.get('totalAmount')) || 0,
        status: String(fd.get('status'))
      };
      state.orders.unshift(rec);
      await persistCollection('orders', { order: rec }, 'saveOrder');
      logActivity('Order Recorded', rec.id + ' • ' + formatPrice(rec.totalAmount) + ' (' + rec.status + ')');
      closeModal();
      renderCurrentView();
    });
  }

  function openCustomerModal() {
    openModal([
      '<h3>Add Customer Record</h3>',
      '<form id="custForm" style="display:flex;flex-direction:column;gap:0.9rem;">',
      '  <div class="form-row"><div class="form-group"><label class="form-label">Name *</label><input class="form-input" name="name" required /></div><div class="form-group"><label class="form-label">Contact *</label><input class="form-input" name="contact" required /></div></div>',
      '  <div class="form-group"><label class="form-label">City</label><input class="form-input" name="city" placeholder="Delhi / Mumbai / Other" /></div>',
      '  <div class="form-group"><label class="form-label">Notes</label><textarea class="form-textarea" name="notes" style="min-height:70px;"></textarea></div>',
      '  <label class="form-consent"><input type="checkbox" name="consent" required /><span>Customer provided explicit consent for JMD Collections to store these contact details.</span></label>',
      '  <div style="display:flex;gap:0.75rem;"><button type="submit" class="btn btn--primary">Save Customer</button><button type="button" class="btn btn--outline-dark" id="cancelModalBtn">Cancel</button></div>',
      '</form>'
    ].join(''));
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('custForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rec = {
        id: 'CUS-' + Date.now().toString().slice(-6),
        name: String(fd.get('name')).trim(),
        contact: String(fd.get('contact')).trim(),
        city: String(fd.get('city')).trim(),
        notes: String(fd.get('notes')).trim(),
        consent: fd.get('consent') === 'on',
        createdAt: new Date().toISOString()
      };
      state.customers.unshift(rec);
      await persistCollection('customers', { customer: rec }, 'saveCustomer');
      logActivity('Customer Added', rec.name + ' (Consent verified)');
      closeModal();
      renderCurrentView();
    });
  }

  /* ------------------------------------------------------------------------
     Render Router & Event Binding
     ------------------------------------------------------------------------ */
  const VIEW_TITLES = {
    overview: 'Overview',
    products: 'Products',
    categories: 'Categories',
    men: "Men's Collection",
    women: "Women's Collection",
    unisex: 'Unisex Collection',
    inventory: 'Inventory',
    enquiries: 'Enquiries',
    orders: 'Orders',
    customers: 'Customers',
    analytics: 'Business Analytics',
    settings: 'Store Settings',
    logs: 'Activity Logs',
    profile: 'Admin Profile'
  };

  function renderCurrentView() {
    updateNavCounts();
    document.getElementById('adminPageTitle').textContent = VIEW_TITLES[state.view] || 'Dashboard';
    document.querySelectorAll('.admin-nav__btn[data-view]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-view') === state.view);
    });

    const mount = document.getElementById('adminContent');
    if (state.view === 'overview') mount.innerHTML = renderOverview();
    else if (state.view === 'products') mount.innerHTML = renderProductsTable(null);
    else if (state.view === 'men') mount.innerHTML = renderProductsTable('Men');
    else if (state.view === 'women') mount.innerHTML = renderProductsTable('Women');
    else if (state.view === 'unisex') mount.innerHTML = renderProductsTable('Unisex');
    else if (state.view === 'categories') mount.innerHTML = renderCategories();
    else if (state.view === 'inventory') mount.innerHTML = renderInventory();
    else if (state.view === 'enquiries') mount.innerHTML = renderEnquiries();
    else if (state.view === 'orders') mount.innerHTML = renderOrders();
    else if (state.view === 'customers') mount.innerHTML = renderCustomers();
    else if (state.view === 'analytics') mount.innerHTML = renderAnalytics();
    else if (state.view === 'settings') mount.innerHTML = renderSettings();
    else if (state.view === 'logs') mount.innerHTML = renderLogs();
    else if (state.view === 'profile') mount.innerHTML = renderProfile();

    bindViewEvents();
    drawChartsIfReady();
  }

  function drawChartsIfReady() {
    if (state.view === 'overview') {
      const catCounts = {};
      state.products.forEach((p) => { catCounts[p.categoryName || p.category] = (catCounts[p.categoryName || p.category] || 0) + 1; });
      tryDrawGoogleBarChart('chartOverviewCats', 'Products', Object.entries(catCounts), '#0B0B0C');
    } else if (state.view === 'analytics') {
      const tel = global.JMD_ANALYTICS ? global.JMD_ANALYTICS.getLocalTelemetry() : { dailyEvents: {}, categoryViews: {} };
      const dailyRows = Object.keys(tel.dailyEvents || {}).sort().slice(-14).map((d) => [d.slice(5), tel.dailyEvents[d].pageViews || 0]);
      tryDrawGoogleBarChart('chartDailyTraffic', 'Local Views', dailyRows, '#0B0B0C');

      const completed = filterByDate(state.orders, 'createdAt').filter((o) => o.status === 'Completed');
      const revMap = {};
      completed.forEach((o) => { const d = String(o.createdAt || '').slice(0, 10); revMap[d] = (revMap[d] || 0) + (Number(o.totalAmount) || 0); });
      tryDrawGoogleBarChart('chartRevenue', 'Revenue (INR)', Object.entries(revMap).sort(), '#C6A969');

      tryDrawGoogleBarChart('chartCatViews', 'Views', Object.entries(tel.categoryViews || {}), '#9B7C3F');
    }
  }

  function downloadFile(filename, content) {
    const blob = new Blob([content], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }

  function bindViewEvents() {
    const root = document.getElementById('adminContent');

    root.querySelectorAll('[data-goto]').forEach((b) =>
      b.addEventListener('click', () => {
        state.view = b.getAttribute('data-goto');
        renderCurrentView();
      })
    );

    const ps = root.querySelector('#adminProdSearch');
    if (ps) {
      ps.addEventListener('input', () => {
        state.productSearch = ps.value;
        const pos = ps.selectionStart;
        renderCurrentView();
        const next = document.getElementById('adminProdSearch');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }
    const pc = root.querySelector('#adminProdCat');
    if (pc) pc.addEventListener('change', () => { state.productFilterCat = pc.value; renderCurrentView(); });

    const addP = root.querySelector('#addProductBtn');
    if (addP) addP.addEventListener('click', () => openProductModal(null));
    root.querySelectorAll('[data-edit-prod]').forEach((b) =>
      b.addEventListener('click', () => openProductModal(state.products.find((p) => p.id === b.getAttribute('data-edit-prod'))))
    );
    root.querySelectorAll('[data-del-prod]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-prod');
        if (!confirm('Delete product ' + id + '?')) return;
        state.products = state.products.filter((p) => p.id !== id);
        await persistCollection('products', { id: id }, 'deleteProduct');
        logActivity('Product Deleted', id);
        renderCurrentView();
      })
    );

    const addC = root.querySelector('#addCategoryBtn');
    if (addC) addC.addEventListener('click', () => openCategoryModal(null));
    root.querySelectorAll('[data-edit-cat]').forEach((b) =>
      b.addEventListener('click', () => openCategoryModal(state.categories.find((c) => c.id === b.getAttribute('data-edit-cat'))))
    );
    root.querySelectorAll('[data-del-cat]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-cat');
        if (!confirm('Delete category ' + id + '?')) return;
        state.categories = state.categories.filter((c) => c.id !== id);
        await persistCollection('categories', { id: id }, 'deleteCategory');
        logActivity('Category Deleted', id);
        renderCurrentView();
      })
    );

    root.querySelectorAll('[data-stock-delta]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-stock-id');
        const delta = Number(b.getAttribute('data-stock-delta'));
        const prod = state.products.find((p) => p.id === id);
        if (!prod) return;
        prod.stock = Math.max(0, (Number(prod.stock) || 0) + delta);
        prod.availability = prod.stock === 0 ? 'Out of Stock' : prod.stock <= 5 ? 'Low Stock' : 'In Stock';
        await persistCollection('products', { product: prod }, 'upsertProduct');
        logActivity('Stock Adjusted', id + ' → ' + prod.stock + ' units');
        renderCurrentView();
      })
    );

    const addEnq = root.querySelector('#addEnquiryBtn');
    if (addEnq) addEnq.addEventListener('click', openEnquiryModal);
    root.querySelectorAll('[data-del-enq]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-enq');
        state.enquiries = state.enquiries.filter((x) => x.id !== id);
        await persistCollection('enquiries', { id: id }, 'deleteEnquiry');
        logActivity('Enquiry Deleted', id);
        renderCurrentView();
      })
    );
    root.querySelectorAll('[data-enq-to-order]').forEach((b) =>
      b.addEventListener('click', () => {
        const enq = state.enquiries.find((x) => x.id === b.getAttribute('data-enq-to-order'));
        if (enq) openOrderModal({ customerName: enq.name, contact: enq.contact, itemsSummary: enq.interest || enq.message });
      })
    );

    const addOrd = root.querySelector('#addOrderBtn');
    if (addOrd) addOrd.addEventListener('click', () => openOrderModal(null));
    root.querySelectorAll('[data-order-status]').forEach((sel) =>
      sel.addEventListener('change', async () => {
        const ord = state.orders.find((x) => x.id === sel.getAttribute('data-order-status'));
        if (!ord) return;
        ord.status = sel.value;
        await persistCollection('orders', { order: ord }, 'saveOrder');
        logActivity('Order Status Updated', ord.id + ' → ' + ord.status);
        renderCurrentView();
      })
    );
    root.querySelectorAll('[data-del-order]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-order');
        state.orders = state.orders.filter((x) => x.id !== id);
        await persistCollection('orders', { id: id }, 'deleteOrder');
        logActivity('Order Deleted', id);
        renderCurrentView();
      })
    );

    const addCust = root.querySelector('#addCustomerBtn');
    if (addCust) addCust.addEventListener('click', openCustomerModal);
    root.querySelectorAll('[data-del-cust]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-del-cust');
        state.customers = state.customers.filter((x) => x.id !== id);
        await persistCollection('customers', { id: id }, 'deleteCustomer');
        logActivity('Customer Removed', id);
        renderCurrentView();
      })
    );

    root.querySelectorAll('[data-range]').forEach((b) =>
      b.addEventListener('click', () => { state.dateRange = b.getAttribute('data-range'); renderCurrentView(); })
    );
    const cf = root.querySelector('#customFrom');
    const ct = root.querySelector('#customTo');
    if (cf) cf.addEventListener('change', () => { state.customFrom = cf.value; renderCurrentView(); });
    if (ct) ct.addEventListener('change', () => { state.customTo = ct.value; renderCurrentView(); });
    const rt = root.querySelector('#resetTelemetryBtn');
    if (rt) rt.addEventListener('click', () => { if (global.JMD_ANALYTICS) global.JMD_ANALYTICS.clearLocalTelemetry(); renderCurrentView(); });

    const sf = root.querySelector('#settingsForm');
    if (sf) {
      sf.addEventListener('submit', function (e) {
        e.preventDefault();
        const fd = new FormData(sf);
        const override = {
          contact: {
            whatsappNumber: String(fd.get('whatsappNumber') || '').replace(/[^\d]/g, ''),
            email: String(fd.get('email') || '').trim(),
            instagramHandle: String(fd.get('instagramHandle') || '').trim(),
            hours: String(fd.get('hours') || '').trim(),
            delhiAddress: String(fd.get('delhiAddress') || '').trim(),
            mumbaiAddress: String(fd.get('mumbaiAddress') || '').trim()
          },
          analytics: { ga4MeasurementId: String(fd.get('ga4MeasurementId') || '').trim() },
          backend: {
            appsScriptWebAppUrl: String(fd.get('appsScriptWebAppUrl') || '').trim(),
            googleOAuthClientId: String(fd.get('googleOAuthClientId') || '').trim(),
            enableSheetCatalogueSync: fd.get('enableSheetCatalogueSync') === 'on'
          },
          isDemoCatalogueActive: fd.get('isDemoCatalogueActive') === 'on'
        };
        writeJson(keys.settings, override);
        global.JMD_UTILS.refreshConfig();
        logActivity('Settings Updated', 'Updated local store settings override');
        alert('Settings saved in this browser. Remember to copy final production values into js/config.js.');
        renderCurrentView();
      });
    }
    const expP = root.querySelector('#exportProductsBtn');
    if (expP) expP.addEventListener('click', () => downloadFile('products.json', JSON.stringify(state.products, null, 2)));
    const expAll = root.querySelector('#exportBackupBtn');
    if (expAll) {
      expAll.addEventListener('click', () =>
        downloadFile(
          'jmd-sandbox-backup.json',
          JSON.stringify({ products: state.products, categories: state.categories, enquiries: state.enquiries, orders: state.orders, customers: state.customers, logs: state.logs }, null, 2)
        )
      );
    }
    const rst = root.querySelector('#resetSandboxBtn');
    if (rst) {
      rst.addEventListener('click', () => {
        if (!confirm('Clear all local browser sandbox overrides and reload fresh defaults?')) return;
        Object.values(keys).forEach((k) => { try { global.localStorage.removeItem(k); } catch (_) {} });
        global.location.reload();
      });
    }
  }

  /* ------------------------------------------------------------------------
     Entry Gate & Google Sign-In Support
     ------------------------------------------------------------------------ */
  async function enterDashboard(mode, userInfo, idToken) {
    state.mode = mode;
    state.user = userInfo || null;
    state.idToken = idToken || null;

    const badge = document.getElementById('adminModeBadge');
    badge.textContent = mode === 'cloud' ? 'Cloud Verified' : 'Local Sandbox';
    badge.classList.toggle('admin-mode-badge--live', mode === 'cloud');
    document.getElementById('sidebarUserLabel').textContent = mode === 'cloud' && userInfo ? userInfo.email : 'Local Sandbox Session';

    await loadInitialData();
    document.getElementById('adminGate').classList.add('is-hidden');
    document.getElementById('adminShell').classList.remove('is-hidden');
    renderCurrentView();
  }

  function initGoogleSignInGate() {
    const cfg = global.JMD_CONFIG.backend;
    const status = document.getElementById('cloudGateStatus');
    if (!cfg.appsScriptWebAppUrl || !cfg.googleOAuthClientId) return;

    status.textContent = 'Google Apps Script backend configured. Sign in with an allowlisted Google account.';
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = function () {
      if (!global.google || !global.google.accounts) return;
      global.google.accounts.id.initialize({
        client_id: cfg.googleOAuthClientId,
        callback: async function (resp) {
          try {
            state.idToken = resp.credential;
            const verify = await cloudRequest('verifyAdmin', {});
            enterDashboard('cloud', verify.user, resp.credential);
          } catch (err) {
            status.innerHTML = '<span style="color:#E68981;">Sign-in denied: ' + esc(err.message) + '</span>';
          }
        }
      });
      global.google.accounts.id.renderButton(document.getElementById('googleSignInContainer'), {
        theme: 'filled_black',
        size: 'medium',
        width: 240
      });
    };
    document.head.appendChild(s);
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Load Google Charts gracefully if online
    if (global.google && global.google.charts) {
      global.google.charts.load('current', { packages: ['corechart'] });
      global.google.charts.setOnLoadCallback(function () {
        state.googleChartsReady = true;
        drawChartsIfReady();
      });
    } else {
      setTimeout(function () {
        if (global.google && global.google.charts) {
          global.google.charts.load('current', { packages: ['corechart'] });
          global.google.charts.setOnLoadCallback(function () {
            state.googleChartsReady = true;
            drawChartsIfReady();
          });
        }
      }, 1500);
    }

    initGoogleSignInGate();

    document.getElementById('enterSandboxBtn').addEventListener('click', () => enterDashboard('sandbox', null, null));
    document.getElementById('cloudConfigHelpBtn').addEventListener('click', () =>
      openModal(
        '<h3>Connecting Google Apps Script</h3><p style="font-size:0.9rem;color:#332E28;line-height:1.65;">Follow <code>google-apps-script/README.md</code> to deploy <code>Code.gs</code> bound to a Google Sheet:</p><ol style="padding-left:1.25rem;margin-top:0.75rem;display:flex;flex-direction:column;gap:0.5rem;font-size:0.86rem;color:#332E28;"><li>Create a Google Sheet and paste <code>google-apps-script/Code.gs</code> into Extensions &rarr; Apps Script.</li><li>Set Script Properties: <code>ADMIN_ALLOWLIST</code> (comma-separated emails), <code>GOOGLE_CLIENT_ID</code>, and <code>NOTIFY_EMAIL</code>.</li><li>Deploy as Web App (Execute as: Me, Who has access: Anyone).</li><li>Add the Web App URL and OAuth Client ID to <code>js/config.js</code>. Every private read and write verifies the Google ID token server-side.</li></ol>'
      )
    );

    document.getElementById('adminNav').addEventListener('click', function (e) {
      const btn = e.target.closest('.admin-nav__btn[data-view]');
      if (!btn) return;
      state.view = btn.getAttribute('data-view');
      document.getElementById('adminSidebar').classList.remove('is-open');
      renderCurrentView();
    });

    document.getElementById('adminLogoutBtn').addEventListener('click', function () {
      state.mode = null;
      state.idToken = null;
      state.user = null;
      document.getElementById('adminShell').classList.add('is-hidden');
      document.getElementById('adminGate').classList.remove('is-hidden');
    });

    document.getElementById('adminMobileToggle').addEventListener('click', () =>
      document.getElementById('adminSidebar').classList.toggle('is-open')
    );

    document.getElementById('adminModalClose').addEventListener('click', closeModal);
    document.getElementById('adminModalOverlay').addEventListener('click', function (e) {
      if (e.target.id === 'adminModalOverlay') closeModal();
    });
  });
})(window);
