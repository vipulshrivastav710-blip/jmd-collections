/**
 * ============================================================================
 * JMD COLLECTIONS — Instant Product Search Overlay (Keyboard Accessible)
 * ============================================================================
 */
(function (global) {
  'use strict';

  let overlayEl = null;
  let searchInput = null;
  let resultsEl = null;
  let debounceTimer = null;

  function ensureOverlay() {
    if (overlayEl) return overlayEl;

    overlayEl = document.createElement('div');
    overlayEl.id = 'jmdSearchOverlay';
    overlayEl.className = 'overlay overlay--top';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', 'Search products');

    overlayEl.innerHTML = [
      '<div class="search-panel">',
      '  <button type="button" class="modal-close" data-search-close aria-label="Close search">&times;</button>',
      '  <span class="eyebrow eyebrow--light">Search Catalogue</span>',
      '  <div class="search-input-wrap">',
      '    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>',
      '    <input type="search" id="jmdSearchInput" placeholder="Search sunglasses, chains, sneakers, rings…" autocomplete="off" aria-label="Search JMD Collections catalogue" />',
      '  </div>',
      '  <div style="display:flex;flex-wrap:wrap;gap:0.5rem;" id="jmdSearchQuickTags">',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Sunglasses">Sunglasses</button>',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Sneakers">Sneakers</button>',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Chains">Chains</button>',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Rings">Rings</button>',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Caps">Caps</button>',
      '    <button type="button" class="filter-pill" style="color:#DFCA99;border-color:rgba(198,169,105,0.4);" data-quick-q="Unisex">Unisex</button>',
      '  </div>',
      '  <div class="search-results" id="jmdSearchResults"></div>',
      '  <p style="font-size:0.72rem;color:rgba(247,244,238,0.52);">Press <kbd>ESC</kbd> to close • Showing catalogue results including clearly marked demonstration items.</p>',
      '</div>'
    ].join('');

    document.body.appendChild(overlayEl);
    searchInput = overlayEl.querySelector('#jmdSearchInput');
    resultsEl = overlayEl.querySelector('#jmdSearchResults');

    overlayEl.addEventListener('click', function (e) {
      if (e.target === overlayEl || e.target.closest('[data-search-close]')) {
        closeSearch();
        return;
      }
      const tagBtn = e.target.closest('[data-quick-q]');
      if (tagBtn) {
        searchInput.value = tagBtn.getAttribute('data-quick-q');
        runSearch(searchInput.value);
      }
    });

    searchInput.addEventListener('input', function () {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        runSearch(searchInput.value);
      }, 120);
    });

    return overlayEl;
  }

  function renderResults(items, query) {
    const esc = global.JMD_UTILS.escapeHtml;
    if (!items.length) {
      resultsEl.innerHTML =
        '<div style="grid-column:1/-1;padding:2rem 0;text-align:center;color:rgba(247,244,238,0.7);">No matches found for “' +
        esc(query) +
        '”. Try searching by category (eyewear, rings, sandals) or collection (Men, Women, Unisex).</div>';
      return;
    }

    resultsEl.innerHTML = items
      .slice(0, 10)
      .map(function (p) {
        const href = global.JMD_UTILS.resolvePath('products/?id=' + encodeURIComponent(p.id));
        const imgSrc = global.JMD_UTILS.resolvePath(p.images[0] || 'assets/images/collection-unisex.jpg');
        return (
          '<a class="search-result-item" href="' +
          esc(href) +
          '">' +
          '<img src="' +
          esc(imgSrc) +
          '" alt="' +
          esc(p.name) +
          '" loading="lazy" />' +
          '<div style="min-width:0;">' +
          '<div style="font-size:0.62rem;letter-spacing:0.16em;text-transform:uppercase;color:#DFCA99;">' +
          esc(p.gender) +
          ' • ' +
          esc(p.categoryName || p.category) +
          (p.isDemo ? ' • DEMO' : '') +
          '</div>' +
          '<div style="font-family:var(--font-display);font-size:1.15rem;color:#F7F4EE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
          esc(p.name) +
          '</div>' +
          '<div style="font-size:0.82rem;color:rgba(247,244,238,0.82);">' +
          esc(global.JMD_UTILS.formatPrice(p.price)) +
          '</div>' +
          '</div>' +
          '</a>'
        );
      })
      .join('');
  }

  async function runSearch(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!global.JMD_PRODUCTS) return;

    const { products } = await global.JMD_PRODUCTS.loadCatalogue();
    if (!query) {
      renderResults(products.filter((p) => p.featured).slice(0, 6), '');
      return;
    }

    const q = query.toLowerCase();
    const matches = products.filter(function (p) {
      return [p.id, p.name, p.description, p.category, p.categoryName, p.gender, (p.tags || []).join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    if (global.JMD_ANALYTICS && query.length >= 2) {
      global.JMD_ANALYTICS.track('search', { search_term: query, results_count: matches.length });
    }
    renderResults(matches, query);
  }

  function openSearch() {
    ensureOverlay();
    overlayEl.classList.add('is-open');
    document.body.classList.add('no-scroll');
    runSearch(searchInput.value);
    setTimeout(function () {
      searchInput.focus();
    }, 60);
  }

  function closeSearch() {
    if (!overlayEl) return;
    overlayEl.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
  }

  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape') {
      closeSearch();
      if (global.JMD_WHATSAPP) global.JMD_WHATSAPP.closeModal();
    }
  });

  global.JMD_SEARCH = {
    open: openSearch,
    close: closeSearch
  };
})(window);
