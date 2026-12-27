/**
 * ============================================================================
 * JMD COLLECTIONS — WhatsApp Enquiry & Ordering Helper
 * ============================================================================
 * - Reads the store WhatsApp number solely from js/config.js (central config).
 * - NEVER invents a phone number.
 * - If unconfigured, displays a clean concierge modal with the exact prefilled
 *   message and copy button so visitors and store owners can test immediately.
 * - Clearly clarifies that WhatsApp chats are NOT auto-captured by the site.
 */
(function (global) {
  'use strict';

  function sanitizePhone(raw) {
    return String(raw || '').replace(/[^\d]/g, '');
  }

  function isConfigured() {
    const phone = sanitizePhone(global.JMD_CONFIG.contact.whatsappNumber);
    return phone.length >= 10 && phone.length <= 15;
  }

  function buildProductMessage(product) {
    const brand = global.JMD_CONFIG.brand.name;
    const priceText =
      product && product.price !== null && product.price !== undefined && product.price !== ''
        ? global.JMD_UTILS.formatPrice(product.price)
        : 'Please share pricing';

    const refUrl =
      global.location.protocol === 'file:'
        ? 'products/?id=' + encodeURIComponent(product.id || '')
        : global.location.origin +
          global.location.pathname.replace(/\/(men|women|unisex|categories|products|about|contact|admin)\/.*$/, '/') +
          'products/?id=' +
          encodeURIComponent(product.id || '');

    const lines = [
      'Hello ' + brand + ',',
      '',
      'I would like to enquire about this product:',
      '• Product Name: ' + (product.name || '—'),
      '• Product ID: ' + (product.id || '—'),
      '• Collection: ' + (product.gender || 'Unisex') + (product.categoryName ? ' / ' + product.categoryName : ''),
      '• Listed Price: ' + priceText,
      '• Reference: ' + refUrl
    ];

    if (product.isDemo) {
      lines.push('• Note: Demonstration catalogue item');
    }

    lines.push('', 'Please confirm availability and ordering details.');
    return lines.join('\n');
  }

  function buildGeneralMessage(subject, customBody) {
    const brand = global.JMD_CONFIG.brand.name;
    return [
      'Hello ' + brand + ',',
      '',
      'Enquiry Subject: ' + (subject || 'General Styling & Order Assistance'),
      customBody ? customBody : 'I would like help exploring your Delhi × Mumbai fashion collection.'
    ].join('\n');
  }

  function buildUrl(message) {
    const phone = sanitizePhone(global.JMD_CONFIG.contact.whatsappNumber);
    if (!phone || phone.length < 10) return '';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
  }

  function ensureConciergeModal() {
    let overlay = document.getElementById('waConciergeOverlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'waConciergeOverlay';
    overlay.className = 'overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'waModalTitle');
    overlay.innerHTML = [
      '<div class="modal-panel modal-panel--narrow">',
      '  <button type="button" class="modal-close" data-wa-close aria-label="Close modal">&times;</button>',
      '  <span class="eyebrow">WhatsApp Concierge</span>',
      '  <h3 id="waModalTitle" class="section-title" style="margin-top:0.65rem;">Order Enquiry Ready</h3>',
      '  <p style="margin-top:0.75rem;font-size:0.88rem;color:#736B5F;" id="waModalStatus"></p>',
      '  <div class="wa-preview-box" id="waModalMessage"></div>',
      '  <div style="display:flex;flex-wrap:wrap;gap:0.75rem;align-items:center;">',
      '    <button type="button" class="btn btn--primary" id="waCopyBtn">Copy Enquiry Message</button>',
      '    <a class="btn btn--whatsapp" id="waLaunchBtn" target="_blank" rel="noopener noreferrer" style="display:none;">Open WhatsApp</a>',
      '  </div>',
      '  <p style="margin-top:1.1rem;font-size:0.76rem;color:#8E867A;border-top:1px solid rgba(11,11,12,0.1);padding-top:0.85rem;">',
      '    Note: WhatsApp conversations happen directly in WhatsApp and are <strong>not automatically captured</strong> by this website. Store staff log confirmed enquiries in the Admin Dashboard or Google Sheets.',
      '  </p>',
      '</div>'
    ].join('');

    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay || e.target.closest('[data-wa-close]')) {
        closeConciergeModal();
      }
    });

    const copyBtn = overlay.querySelector('#waCopyBtn');
    copyBtn.addEventListener('click', function () {
      const msg = overlay.querySelector('#waModalMessage').textContent || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg).then(
          function () {
            if (global.JMD_UI && global.JMD_UI.showToast) {
              global.JMD_UI.showToast('Enquiry message copied to clipboard.');
            }
          },
          function () {
            fallbackCopy(msg);
          }
        );
      } else {
        fallbackCopy(msg);
      }
    });

    return overlay;
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      if (global.JMD_UI && global.JMD_UI.showToast) {
        global.JMD_UI.showToast('Enquiry message copied.');
      }
    } catch (_) {}
    document.body.removeChild(ta);
  }

  function closeConciergeModal() {
    const overlay = document.getElementById('waConciergeOverlay');
    if (overlay) {
      overlay.classList.remove('is-open');
      document.body.classList.remove('no-scroll');
    }
  }

  function openEnquiry(productOrMessage, options) {
    const opts = options || {};
    const isProduct = productOrMessage && typeof productOrMessage === 'object';
    const message = isProduct
      ? buildProductMessage(productOrMessage)
      : buildGeneralMessage(opts.subject, productOrMessage);

    if (global.JMD_ANALYTICS) {
      global.JMD_ANALYTICS.track('whatsapp_click', {
        item_id: isProduct ? productOrMessage.id : 'general',
        item_name: isProduct ? productOrMessage.name : 'General Enquiry',
        configured: isConfigured()
      });
    }

    const url = buildUrl(message);
    if (url && !opts.previewOnly) {
      global.open(url, '_blank', 'noopener,noreferrer');
      return { opened: true, url: url, message: message };
    }

    const overlay = ensureConciergeModal();
    const statusEl = overlay.querySelector('#waModalStatus');
    const msgEl = overlay.querySelector('#waModalMessage');
    const launchBtn = overlay.querySelector('#waLaunchBtn');

    msgEl.textContent = message;

    if (url) {
      statusEl.innerHTML = 'Your prefilled message is ready to open directly in WhatsApp.';
      launchBtn.href = url;
      launchBtn.style.display = 'inline-flex';
    } else {
      statusEl.innerHTML =
        '<strong>Store WhatsApp number is not configured yet.</strong> To keep real contact details accurate, no number has been invented. Add your WhatsApp Business number in <code>js/config.js</code> (or Admin → Store Settings) to activate one-click ordering.';
      launchBtn.style.display = 'none';
    }

    overlay.classList.add('is-open');
    document.body.classList.add('no-scroll');
    return { opened: false, url: url, message: message };
  }

  global.JMD_WHATSAPP = {
    isConfigured: isConfigured,
    buildProductMessage: buildProductMessage,
    buildGeneralMessage: buildGeneralMessage,
    buildUrl: buildUrl,
    openEnquiry: openEnquiry,
    closeModal: closeConciergeModal
  };
})(window);
