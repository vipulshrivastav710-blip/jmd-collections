/**
 * ============================================================================
 * JMD COLLECTIONS — Central Store Configuration (Single Source of Truth)
 * ============================================================================
 * IMPORTANT:
 * - Never invent or hardcode real phone numbers, payment secrets, or credentials.
 * - Update `whatsappNumber` with your store's WhatsApp Business number in
 *   digits-only international format (e.g., "9198XXXXXXXX") when ready.
 * - Keep privileged credentials OUT of this file; browser code is always public.
 */
(function (global) {
  'use strict';

  const DEFAULT_CONFIG = {
    brand: {
      name: 'JMD COLLECTIONS',
      tagline: 'TWO CITIES. ONE FASHION DESTINATION.',
      secondaryLine: 'DELHI VIBES × MUMBAI TRENDS.',
      audienceLine: 'MEN × WOMEN × UNISEX.',
      supportingMessage: 'FASHION FOR EVERYONE. EVERYTHING UNDER ONE ROOF.',
      shortDescription:
        'From the iconic streets of Delhi to the trendsetting style of Mumbai, discover eyewear, footwear, jewellery and fashion accessories for everyone, all under one roof.',
      cities: ['Delhi (Karol Bagh)', 'Mumbai'],
      currency: 'INR',
      currencySymbol: '₹',
      establishedNote: 'Launch Edition — Demonstration Catalogue Active'
    },

    contact: {
      /**
       * Store WhatsApp number — digits only with country code, NO '+' or spaces.
       * Example for India: "9198XXXXXXXX"
       * Leave empty ("") until your real business number is ready.
       */
      whatsappNumber: '',
      whatsappDisplayLabel: 'Not yet configured',
      email: '',
      instagramHandle: '',
      instagramUrl: '',
      delhiAddress: 'Karol Bagh inspiration — add your verified store address in config.js',
      mumbaiAddress: 'Mumbai trend studio — add your verified store address in config.js',
      hours: 'Configure business hours in js/config.js or Admin → Store Settings'
    },

    /**
     * Optional Google Analytics 4 Measurement ID (e.g., "G-XXXXXXXXXX").
     * When left empty, gtag.js is NOT loaded at all.
     */
    analytics: {
      ga4MeasurementId: '',
      enableLocalSessionTelemetry: true
    },

    /**
     * Optional Google Apps Script Web App URL & Google Sign-In OAuth Client ID.
     * Required ONLY when enabling secure multi-device cloud admin & Google Sheets sync.
     * See google-apps-script/README.md for setup instructions.
     */
    backend: {
      appsScriptWebAppUrl: '',
      googleOAuthClientId: '',
      enableSheetCatalogueSync: false
    },

    /**
     * Genuine customer reviews only. Leave empty until verified buyers submit reviews.
     * Never populate with fabricated reviews.
     */
    verifiedReviews: [],

    /**
     * Demonstration banner visibility. Set to false ONLY after replacing all
     * demo products with your real inventory, real photos, and real pricing.
     */
    isDemoCatalogueActive: true,

    /**
     * Local browser storage keys (used for sandbox testing & session preferences).
     */
    storageKeys: {
      products: 'jmd_sandbox_products_v1',
      categories: 'jmd_sandbox_categories_v1',
      enquiries: 'jmd_sandbox_enquiries_v1',
      orders: 'jmd_sandbox_orders_v1',
      customers: 'jmd_sandbox_customers_v1',
      logs: 'jmd_sandbox_logs_v1',
      settings: 'jmd_sandbox_settings_v1',
      telemetry: 'jmd_local_telemetry_v1',
      newsletter: 'jmd_local_newsletter_v1',
      introSeen: 'jmd_intro_seen_session'
    }
  };

  function getSavedSettingsOverride() {
    try {
      const raw = global.localStorage.getItem(DEFAULT_CONFIG.storageKeys.settings);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function mergeConfig() {
    const saved = getSavedSettingsOverride();
    const cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    if (!saved || typeof saved !== 'object') return cfg;

    if (saved.contact && typeof saved.contact === 'object') {
      Object.assign(cfg.contact, saved.contact);
    }
    if (saved.analytics && typeof saved.analytics === 'object') {
      Object.assign(cfg.analytics, saved.analytics);
    }
    if (saved.backend && typeof saved.backend === 'object') {
      Object.assign(cfg.backend, saved.backend);
    }
    if (typeof saved.isDemoCatalogueActive === 'boolean') {
      cfg.isDemoCatalogueActive = saved.isDemoCatalogueActive;
    }
    return cfg;
  }

  function getRootPath() {
    const attr = document.body ? document.body.getAttribute('data-root') : null;
    return attr || '.';
  }

  function resolvePath(relativePath) {
    const clean = String(relativePath || '').replace(/^\.\//, '').replace(/^\//, '');
    const root = getRootPath().replace(/\/$/, '');
    return root + '/' + clean;
  }

  function formatPrice(amount) {
    if (amount === null || amount === undefined || amount === '' || Number.isNaN(Number(amount))) {
      return 'Price on Enquiry';
    }
    const num = Number(amount);
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: DEFAULT_CONFIG.brand.currency,
        maximumFractionDigits: 0
      }).format(num);
    } catch (_) {
      return DEFAULT_CONFIG.brand.currencySymbol + Math.round(num).toLocaleString('en-IN');
    }
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  global.JMD_DEFAULT_CONFIG = DEFAULT_CONFIG;
  global.JMD_CONFIG = mergeConfig();
  global.JMD_UTILS = {
    getRootPath: getRootPath,
    resolvePath: resolvePath,
    formatPrice: formatPrice,
    escapeHtml: escapeHtml,
    refreshConfig: function () {
      global.JMD_CONFIG = mergeConfig();
      return global.JMD_CONFIG;
    }
  };
})(window);
