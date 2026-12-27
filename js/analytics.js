/**
 * ============================================================================
 * JMD COLLECTIONS — Analytics & Privacy-Aware Event Tracking
 * ============================================================================
 * - Loads Google Analytics 4 (gtag.js) ONLY when a valid GA4 Measurement ID
 *   is configured in js/config.js (e.g. "G-XXXXXXXXXX").
 * - Records anonymous local browser-only interaction counters so the Admin
 *   Dashboard can demonstrate live event tracking in THIS browser without
 *   ever inventing fake visitors or mixing traffic with revenue.
 */
(function (global) {
  'use strict';

  const cfg = global.JMD_CONFIG;
  const measurementId = String(cfg.analytics.ga4MeasurementId || '').trim();
  const isGaConfigured = /^G-[A-Z0-9]+$/i.test(measurementId);

  function initGA4() {
    if (!isGaConfigured) return;

    global.dataLayer = global.dataLayer || [];
    global.gtag = function () {
      global.dataLayer.push(arguments);
    };
    global.gtag('js', new Date());
    global.gtag('config', measurementId, {
      anonymize_ip: true,
      send_page_view: true
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    document.head.appendChild(script);
  }

  function loadTelemetry() {
    const empty = {
      note: 'Local browser-only events recorded in THIS browser session/device. Not global site traffic.',
      pageViews: 0,
      productViews: {},
      categoryViews: {},
      whatsappClicks: 0,
      searchQueries: 0,
      dailyEvents: {}
    };
    try {
      const raw = global.localStorage.getItem(cfg.storageKeys.telemetry);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return Object.assign(empty, parsed);
    } catch (_) {
      return empty;
    }
  }

  function saveTelemetry(data) {
    try {
      global.localStorage.setItem(cfg.storageKeys.telemetry, JSON.stringify(data));
    } catch (_) {
      /* Ignore quota/private-mode errors */
    }
  }

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function recordLocalEvent(type, payload) {
    if (!cfg.analytics.enableLocalSessionTelemetry) return;
    const data = loadTelemetry();
    const day = todayKey();
    if (!data.dailyEvents[day]) {
      data.dailyEvents[day] = { pageViews: 0, productViews: 0, whatsappClicks: 0, searches: 0 };
    }

    if (type === 'page_view') {
      data.pageViews += 1;
      data.dailyEvents[day].pageViews += 1;
    } else if (type === 'view_item' && payload && payload.item_id) {
      data.productViews[payload.item_id] = (data.productViews[payload.item_id] || 0) + 1;
      if (payload.item_category) {
        data.categoryViews[payload.item_category] = (data.categoryViews[payload.item_category] || 0) + 1;
      }
      data.dailyEvents[day].productViews += 1;
    } else if (type === 'whatsapp_click') {
      data.whatsappClicks += 1;
      data.dailyEvents[day].whatsappClicks += 1;
    } else if (type === 'search') {
      data.searchQueries += 1;
      data.dailyEvents[day].searches += 1;
    }

    saveTelemetry(data);
  }

  function track(eventName, params) {
    const safeParams = params || {};
    recordLocalEvent(eventName, safeParams);

    if (isGaConfigured && typeof global.gtag === 'function') {
      global.gtag('event', eventName, safeParams);
    }
  }

  initGA4();
  if (!document.body || !document.body.classList.contains('admin-body')) {
    recordLocalEvent('page_view', { page_path: global.location.pathname });
  }

  global.JMD_ANALYTICS = {
    isGaConfigured: isGaConfigured,
    measurementId: isGaConfigured ? measurementId : '',
    track: track,
    getLocalTelemetry: loadTelemetry,
    clearLocalTelemetry: function () {
      try {
        global.localStorage.removeItem(cfg.storageKeys.telemetry);
      } catch (_) {}
    }
  };
})(window);
