/**
 * ============================================================================
 * JMD COLLECTIONS — Storefront Orchestration & UI Interactions
 * ============================================================================
 */
(function (global) {
  'use strict';

  const esc = global.JMD_UTILS.escapeHtml;
  const resolvePath = global.JMD_UTILS.resolvePath;

  /* ------------------------------------------------------------------------
     Toast Notification
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function showToast(message) {
    let el = document.getElementById('jmdToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'jmdToast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 3200);
  }

  /* ------------------------------------------------------------------------
     Animated Brand Intro Curtain (once per session, instant skip)
     ------------------------------------------------------------------------ */
  function initIntroCurtain() {
    const curtain = document.getElementById('introCurtain');
    if (!curtain) return;

    const prefersReduced =
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alreadySeen = false;
    try {
      alreadySeen = global.sessionStorage.getItem(global.JMD_CONFIG.storageKeys.introSeen) === '1';
    } catch (_) {}

    if (prefersReduced || alreadySeen) {
      curtain.classList.add('is-hidden');
      curtain.remove();
      return;
    }

    function hide() {
      curtain.classList.add('is-hidden');
      try {
        global.sessionStorage.setItem(global.JMD_CONFIG.storageKeys.introSeen, '1');
      } catch (_) {}
      setTimeout(function () {
        if (curtain.parentNode) curtain.remove();
      }, 750);
    }

    const skipBtn = curtain.querySelector('#introSkipBtn');
    if (skipBtn) skipBtn.addEventListener('click', hide);
    setTimeout(hide, 1550);
  }

  /* ------------------------------------------------------------------------
     Header Scroll State & Mobile Navigation Drawer
     ------------------------------------------------------------------------ */
  function initHeader() {
    const header = document.getElementById('siteHeader');
    if (!header) return;

    const update = function () {
      if (global.scrollY > 40) {
        header.classList.add('site-header--scrolled');
      } else {
        header.classList.remove('site-header--scrolled');
      }
    };
    update();
    global.addEventListener('scroll', update, { passive: true });

    const toggle = document.getElementById('menuToggle');
    const drawer = document.getElementById('mobileDrawer');
    const closeBtn = document.getElementById('drawerClose');

    function setDrawer(open) {
      if (!drawer) return;
      drawer.classList.toggle('is-open', open);
      drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
      document.body.classList.toggle('no-scroll', open);
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    if (toggle) toggle.addEventListener('click', () => setDrawer(true));
    if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
    if (drawer) {
      drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setDrawer(false)));
    }

    document.querySelectorAll('[data-open-search]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setDrawer(false);
        if (global.JMD_SEARCH) global.JMD_SEARCH.open();
      });
    });

    document.querySelectorAll('[data-wa-general]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (global.JMD_WHATSAPP) {
          global.JMD_WHATSAPP.openEnquiry('', {
            subject: btn.getAttribute('data-wa-subject') || 'Store Styling & Ordering Concierge'
          });
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Intersection Observer Scroll Reveals
     ------------------------------------------------------------------------ */
  function initScrollReveals() {
    const elements = document.querySelectorAll('.reveal');
    if (!elements.length) return;

    if (!('IntersectionObserver' in global)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
  }

  /* ------------------------------------------------------------------------
     Quick View Modal
     ------------------------------------------------------------------------ */
  function openQuickView(product) {
    let overlay = document.getElementById('quickViewOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'quickViewOverlay';
      overlay.className = 'overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay || e.target.closest('[data-qv-close]')) {
          overlay.classList.remove('is-open');
          document.body.classList.remove('no-scroll');
        }
      });
    }

    const cleanName = String(product.name || '').replace(/\s*\[DEMO\]$/i, '');
    const imgSrc = resolvePath((product.images && product.images[0]) || 'assets/images/collection-unisex.jpg');
    const detailHref = resolvePath('products/?id=' + encodeURIComponent(product.id));

    overlay.innerHTML = [
      '<div class="modal-panel">',
      '  <button type="button" class="modal-close" data-qv-close aria-label="Close quick view">&times;</button>',
      '  <div class="quickview-grid">',
      '    <div class="quickview-media"><img src="' + esc(imgSrc) + '" alt="' + esc(cleanName) + '" /></div>',
      '    <div class="quickview-body">',
      '      <span class="eyebrow">' + esc(product.gender) + ' • ' + esc(product.categoryName || product.category) + '</span>',
      '      <h3 class="display-title" style="font-size:2rem;">' + esc(cleanName) + '</h3>',
      '      <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap;">',
      '        <span style="font-size:1.25rem;font-weight:600;">' + esc(global.JMD_UTILS.formatPrice(product.price)) + '</span>',
      '        <span class="product-card__stock ' + global.JMD_PRODUCTS.getStockClass(product) + '">' + esc(global.JMD_PRODUCTS.getStockText(product)) + '</span>',
      product.isDemo ? '<span class="badge badge--demo">Demo Item</span>' : '',
      '      </div>',
      '      <p style="font-size:0.9rem;color:#736B5F;line-height:1.7;">' + esc(product.description) + '</p>',
      '      <p style="font-size:0.74rem;color:#8E867A;">Product ID: <span class="mono">' + esc(product.id) + '</span></p>',
      '      <div style="display:flex;flex-direction:column;gap:0.65rem;margin-top:auto;padding-top:1rem;">',
      '        <button type="button" class="btn btn--whatsapp" id="qvWaBtn">Enquire on WhatsApp</button>',
      '        <a class="btn btn--outline-dark" href="' + esc(detailHref) + '">View Full Product Page</a>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    overlay.querySelector('#qvWaBtn').addEventListener('click', function () {
      overlay.classList.remove('is-open');
      global.JMD_WHATSAPP.openEnquiry(product);
    });

    if (global.JMD_ANALYTICS) {
      global.JMD_ANALYTICS.track('view_item', {
        item_id: product.id,
        item_name: cleanName,
        item_category: product.category
      });
    }

    overlay.classList.add('is-open');
    document.body.classList.add('no-scroll');
  }

  /* ------------------------------------------------------------------------
     Global Delegated Clicks for Product Cards (Quick View + WhatsApp)
     ------------------------------------------------------------------------ */
  function bindProductDelegates() {
    document.addEventListener('click', async function (e) {
      const waBtn = e.target.closest('[data-wa-product]');
      if (waBtn) {
        e.preventDefault();
        const product = await global.JMD_PRODUCTS.getProductById(waBtn.getAttribute('data-wa-product'));
        if (product) global.JMD_WHATSAPP.openEnquiry(product);
        return;
      }

      const qvBtn = e.target.closest('[data-quick-view]');
      if (qvBtn) {
        e.preventDefault();
        e.stopPropagation();
        const product = await global.JMD_PRODUCTS.getProductById(qvBtn.getAttribute('data-quick-view'));
        if (product) openQuickView(product);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Dynamic Config Hydration (Contact info, Demo notices, Reviews)
     ------------------------------------------------------------------------ */
  function hydrateBrandDetails() {
    const cfg = global.JMD_CONFIG;

    document.querySelectorAll('[data-cfg-email]').forEach(function (el) {
      el.textContent = cfg.contact.email || 'Add business email in js/config.js';
    });
    document.querySelectorAll('[data-cfg-whatsapp]').forEach(function (el) {
      el.textContent = global.JMD_WHATSAPP.isConfigured()
        ? '+' + cfg.contact.whatsappNumber
        : 'Not yet configured (set in js/config.js)';
    });
    document.querySelectorAll('[data-cfg-instagram]').forEach(function (el) {
      el.textContent = cfg.contact.instagramHandle || '@yourhandle (configure in js/config.js)';
    });
    document.querySelectorAll('[data-cfg-hours]').forEach(function (el) {
      el.textContent = cfg.contact.hours;
    });
    document.querySelectorAll('[data-cfg-delhi]').forEach(function (el) {
      el.textContent = cfg.contact.delhiAddress;
    });
    document.querySelectorAll('[data-cfg-mumbai]').forEach(function (el) {
      el.textContent = cfg.contact.mumbaiAddress;
    });
    document.querySelectorAll('[data-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
    document.querySelectorAll('[data-demo-banner]').forEach(function (el) {
      if (!cfg.isDemoCatalogueActive) el.style.display = 'none';
    });
  }

  /* ------------------------------------------------------------------------
     Homepage Dynamic Sections
     ------------------------------------------------------------------------ */
  async function initHomePage() {
    const { products, categories } = await global.JMD_PRODUCTS.loadCatalogue();

    // Category Directory Strip
    const catGrid = document.getElementById('homeCategoryGrid');
    if (catGrid) {
      catGrid.innerHTML = categories
        .map(function (cat) {
          const count = products.filter((p) => p.category === cat.id).length;
          return global.JMD_PRODUCTS.renderCategoryTile(cat, count);
        })
        .join('');
    }

    // Trending Now (Featured + filter tabs)
    const trendingGrid = document.getElementById('homeTrendingGrid');
    const trendingTabs = document.getElementById('homeTrendingTabs');
    if (trendingGrid) {
      const renderTrending = function (genderFilter) {
        const items = global.JMD_PRODUCTS.filterProducts(products, {
          gender: genderFilter,
          includeUnisex: true,
          featured: true
        }).slice(0, 8);
        trendingGrid.innerHTML = items.map(global.JMD_PRODUCTS.renderProductCard).join('');
      };
      renderTrending('All');
      if (trendingTabs) {
        trendingTabs.addEventListener('click', function (e) {
          const pill = e.target.closest('[data-gender-tab]');
          if (!pill) return;
          trendingTabs.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('is-active'));
          pill.classList.add('is-active');
          renderTrending(pill.getAttribute('data-gender-tab'));
        });
      }
    }

    // New Arrivals
    const newGrid = document.getElementById('homeNewArrivalsGrid');
    if (newGrid) {
      const items = products.filter((p) => p.newArrival).slice(0, 4);
      newGrid.innerHTML = items.map(global.JMD_PRODUCTS.renderProductCard).join('');
    }

    // Bestsellers
    const bestGrid = document.getElementById('homeBestsellersGrid');
    if (bestGrid) {
      const items = products.filter((p) => p.bestseller).slice(0, 4);
      bestGrid.innerHTML = items.map(global.JMD_PRODUCTS.renderProductCard).join('');
    }

    // Genuine Reviews Only
    const reviewsContainer = document.getElementById('homeReviewsContainer');
    if (reviewsContainer) {
      const reviews = Array.isArray(global.JMD_CONFIG.verifiedReviews)
        ? global.JMD_CONFIG.verifiedReviews
        : [];
      if (reviews.length > 0) {
        reviewsContainer.innerHTML =
          '<div class="journal-grid">' +
          reviews
            .map(
              (r) =>
                '<article class="reviews-honest-panel__card"><span class="eyebrow eyebrow--plain">Verified Buyer</span><p style="font-family:var(--font-display);font-size:1.3rem;">“' +
                esc(r.quote) +
                '”</p><div style="font-size:0.78rem;color:#736B5F;">— ' +
                esc(r.name) +
                (r.city ? ', ' + esc(r.city) : '') +
                '</div></article>'
            )
            .join('') +
          '</div>';
      }
    }
  }

  /* ------------------------------------------------------------------------
     Collection / Catalogue Page Controller (Men, Women, Unisex, All)
     ------------------------------------------------------------------------ */
  async function initCollectionPage() {
    const grid = document.getElementById('collectionProductGrid');
    if (!grid) return;

    const lockedGender = document.body.getAttribute('data-collection-gender') || 'All';
    const params = new URLSearchParams(global.location.search);
    const { products, categories } = await global.JMD_PRODUCTS.loadCatalogue();

    const searchInput = document.getElementById('colSearch');
    const categorySelect = document.getElementById('colCategory');
    const genderSelect = document.getElementById('colGender');
    const sortSelect = document.getElementById('colSort');
    const countLabel = document.getElementById('colCount');
    const pillsWrap = document.getElementById('colCategoryPills');
    const unisexToggle = document.getElementById('colIncludeUnisex');

    // Populate categories relevant to this collection
    const relevantCategories =
      lockedGender === 'All'
        ? categories
        : categories.filter((c) => !c.genders || c.genders.includes(lockedGender) || c.genders.includes('Unisex'));

    if (categorySelect) {
      categorySelect.innerHTML =
        '<option value="all">All Categories</option>' +
        relevantCategories.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
    }

    if (pillsWrap) {
      pillsWrap.innerHTML =
        '<button type="button" class="filter-pill is-active" data-cat-pill="all">All</button>' +
        relevantCategories
          .map((c) => '<button type="button" class="filter-pill" data-cat-pill="' + esc(c.id) + '">' + esc(c.name) + '</button>')
          .join('');
    }

    const initialCat = (params.get('category') || 'all').toLowerCase();
    const initialFilter = (params.get('filter') || '').toLowerCase();
    const initialGender = params.get('gender') || '';
    if (categorySelect && relevantCategories.some((c) => c.id === initialCat)) {
      categorySelect.value = initialCat;
    }
    if (genderSelect && ['Men', 'Women', 'Unisex'].includes(initialGender)) {
      genderSelect.value = initialGender;
    }

    function syncPills(activeCat) {
      if (!pillsWrap) return;
      pillsWrap.querySelectorAll('[data-cat-pill]').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-cat-pill') === activeCat);
      });
    }

    function render() {
      const activeCat = categorySelect ? categorySelect.value : 'all';
      const activeGender = genderSelect ? genderSelect.value : lockedGender;
      const includeUnisex = unisexToggle ? unisexToggle.checked : true;
      const sort = sortSelect ? sortSelect.value : 'featured';
      const search = searchInput ? searchInput.value : '';

      syncPills(activeCat);

      const items = global.JMD_PRODUCTS.filterProducts(products, {
        category: activeCat,
        gender: activeGender,
        includeUnisex: includeUnisex,
        search: search,
        sort: sort,
        newArrival: initialFilter === 'new',
        bestseller: initialFilter === 'bestseller'
      });

      if (countLabel) {
        countLabel.textContent = items.length + (items.length === 1 ? ' piece' : ' pieces');
      }

      if (!items.length) {
        grid.innerHTML =
          '<div class="empty-state"><h3>No pieces match your filter</h3><p>Try clearing the search query or selecting another category.</p><button type="button" class="btn btn--outline-dark btn--sm" id="resetFiltersBtn">Reset Filters</button></div>';
        const resetBtn = grid.querySelector('#resetFiltersBtn');
        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            if (searchInput) searchInput.value = '';
            if (categorySelect) categorySelect.value = 'all';
            if (genderSelect) genderSelect.value = lockedGender;
            if (unisexToggle) unisexToggle.checked = true;
            render();
          });
        }
        return;
      }

      grid.innerHTML = items.map(global.JMD_PRODUCTS.renderProductCard).join('');
    }

    if (searchInput) searchInput.addEventListener('input', render);
    if (categorySelect) categorySelect.addEventListener('change', render);
    if (genderSelect) genderSelect.addEventListener('change', render);
    if (sortSelect) sortSelect.addEventListener('change', render);
    if (unisexToggle) unisexToggle.addEventListener('change', render);
    if (pillsWrap) {
      pillsWrap.addEventListener('click', function (e) {
        const pill = e.target.closest('[data-cat-pill]');
        if (!pill) return;
        if (categorySelect) categorySelect.value = pill.getAttribute('data-cat-pill');
        render();
      });
    }

    render();
  }

  /* ------------------------------------------------------------------------
     Product Detail Page (/products/?id=...)
     ------------------------------------------------------------------------ */
  async function initProductDetailPage() {
    const mount = document.getElementById('pdpMount');
    if (!mount) return;

    const params = new URLSearchParams(global.location.search);
    const id = params.get('id');
    const { products } = await global.JMD_PRODUCTS.loadCatalogue();
    const product = id ? products.find((p) => String(p.id) === String(id)) : products[0];

    if (!product) {
      mount.innerHTML =
        '<div class="empty-state"><h3>Product not found</h3><p>This item ID is not currently listed in the JMD Collections catalogue.</p><a class="btn btn--primary" href="' +
        esc(resolvePath('categories/')) +
        '">Explore All Collections</a></div>';
      return;
    }

    const cleanName = String(product.name || '').replace(/\s*\[DEMO\]$/i, '');
    document.title = cleanName + ' | JMD Collections';

    const images = product.images && product.images.length ? product.images : ['assets/images/collection-unisex.jpg'];
    const genderHref = resolvePath(
      product.gender === 'Men' ? 'men/' : product.gender === 'Women' ? 'women/' : 'unisex/'
    );

    const crumb = document.getElementById('pdpBreadcrumb');
    if (crumb) {
      crumb.innerHTML =
        '<a href="' + esc(resolvePath('')) + '">Home</a> / <a href="' + esc(genderHref) + '">' + esc(product.gender) + '</a> / <span>' + esc(cleanName) + '</span>';
    }

    mount.innerHTML = [
      '<div class="pdp-grid">',
      '  <div class="pdp-gallery">',
      '    <div class="pdp-main-img"><img id="pdpActiveImg" src="' + esc(resolvePath(images[0])) + '" alt="' + esc(cleanName) + '" /></div>',
      images.length > 1
        ? '<div class="pdp-thumbs">' +
          images
            .map(
              (img, idx) =>
                '<button type="button" class="pdp-thumb ' +
                (idx === 0 ? 'is-active' : '') +
                '" data-pdp-img="' +
                esc(resolvePath(img)) +
                '" aria-label="View image ' +
                (idx + 1) +
                '"><img src="' +
                esc(resolvePath(img)) +
                '" alt="' +
                esc(cleanName) +
                ' view ' +
                (idx + 1) +
                '" /></button>'
            )
            .join('') +
          '</div>'
        : '',
      '  </div>',
      '  <div class="pdp-info">',
      '    <span class="eyebrow">' + esc(product.gender) + ' • ' + esc(product.categoryName || product.category) + '</span>',
      '    <h1 class="pdp-title">' + esc(cleanName) + '</h1>',
      '    <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap;">',
      '      <span class="pdp-price">' + esc(global.JMD_UTILS.formatPrice(product.price)) + '</span>',
      '      <span class="product-card__stock ' + global.JMD_PRODUCTS.getStockClass(product) + '">' + esc(global.JMD_PRODUCTS.getStockText(product)) + '</span>',
      product.isDemo ? '<span class="badge badge--demo">Demonstration Product</span>' : '',
      '    </div>',
      '    <p class="pdp-desc">' + esc(product.description) + '</p>',
      '    <div class="pdp-specs">',
      '      <div><div class="pdp-spec__label">Product ID</div><div class="mono">' + esc(product.id) + '</div></div>',
      '      <div><div class="pdp-spec__label">Collection</div><div>' + esc(product.gender) + (product.gender === 'Unisex' ? ' (Also in Men & Women)' : '') + '</div></div>',
      '      <div><div class="pdp-spec__label">Category</div><div>' + esc(product.categoryName || product.category) + '</div></div>',
      '      <div><div class="pdp-spec__label">Stock Quantity</div><div>' + (typeof product.stock === 'number' ? esc(product.stock + ' units (demo count)') : 'Enquire for availability') + '</div></div>',
      '    </div>',
      '    <div class="pdp-actions">',
      '      <button type="button" class="btn btn--whatsapp" id="pdpWaBtn">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
      '        <span>Order / Enquire on WhatsApp</span>',
      '      </button>',
      '      <button type="button" class="btn btn--outline-dark" id="pdpCopyMsgBtn">Preview &amp; Copy Enquiry Message</button>',
      '    </div>',
      '    <div class="pdp-note">',
      product.isDemo
        ? '<strong>Demonstration Catalogue Notice:</strong> This item, image, price and stock level are clearly labelled placeholder entries until verified JMD Collections inventory is supplied. '
        : '',
      'WhatsApp messages are initiated directly by you in WhatsApp and are not automatically captured by this website.',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    mount.querySelectorAll('[data-pdp-img]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        mount.querySelectorAll('.pdp-thumb').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        mount.querySelector('#pdpActiveImg').src = btn.getAttribute('data-pdp-img');
      });
    });

    mount.querySelector('#pdpWaBtn').addEventListener('click', () => global.JMD_WHATSAPP.openEnquiry(product));
    mount.querySelector('#pdpCopyMsgBtn').addEventListener('click', () =>
      global.JMD_WHATSAPP.openEnquiry(product, { previewOnly: true })
    );

    if (global.JMD_ANALYTICS) {
      global.JMD_ANALYTICS.track('view_item', {
        item_id: product.id,
        item_name: cleanName,
        item_category: product.category,
        value: Number(product.price) || undefined,
        currency: 'INR'
      });
    }

    // Related Products
    const relatedGrid = document.getElementById('pdpRelatedGrid');
    if (relatedGrid) {
      const related = products
        .filter((p) => p.id !== product.id && (p.category === product.category || p.gender === product.gender))
        .slice(0, 4);
      relatedGrid.innerHTML = related.map(global.JMD_PRODUCTS.renderProductCard).join('');
    }
  }

  /* ------------------------------------------------------------------------
     Enquiry & Newsletter Forms (Transparent Local Sandbox or Apps Script)
     ------------------------------------------------------------------------ */
  function initForms() {
    document.querySelectorAll('[data-enquiry-form]').forEach(function (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const feedback = form.querySelector('.form-feedback');
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        const contact = String(fd.get('contact') || '').trim();
        const interest = String(fd.get('interest') || 'General Styling');
        const message = String(fd.get('message') || '').trim();
        const consent = fd.get('consent') === 'on';

        if (!name || !contact || !message || !consent) {
          if (feedback) {
            feedback.className = 'form-feedback form-feedback--error is-visible';
            feedback.textContent = 'Please complete all required fields and accept the contact consent checkbox.';
          }
          return;
        }

        const record = {
          id: 'ENQ-' + Date.now().toString().slice(-6),
          createdAt: new Date().toISOString(),
          name: name,
          contact: contact,
          interest: interest,
          message: message,
          consent: true,
          source: 'Website Form',
          status: 'New'
        };

        const cfg = global.JMD_CONFIG;
        if (cfg.backend.appsScriptWebAppUrl) {
          try {
            const res = await fetch(cfg.backend.appsScriptWebAppUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action: 'submitEnquiry', enquiry: record })
            });
            const data = await res.json();
            if (!data.ok) throw new Error(data.error || 'Submission failed');
            if (feedback) {
              feedback.className = 'form-feedback form-feedback--success is-visible';
              feedback.textContent =
                'Enquiry ' + record.id + ' received and saved to JMD Collections. Our team will follow up shortly.';
            }
            form.reset();
            return;
          } catch (err) {
            if (feedback) {
              feedback.className = 'form-feedback form-feedback--error is-visible';
              feedback.textContent = 'Could not reach the Google Apps Script endpoint: ' + err.message;
            }
            return;
          }
        }

        // Transparent local browser sandbox save when backend is not connected
        try {
          const existing = JSON.parse(global.localStorage.getItem(cfg.storageKeys.enquiries) || '[]');
          existing.unshift(record);
          global.localStorage.setItem(cfg.storageKeys.enquiries, JSON.stringify(existing));
        } catch (_) {}

        if (feedback) {
          feedback.className = 'form-feedback form-feedback--info is-visible';
          feedback.innerHTML =
            'Saved locally in <strong>this browser sandbox</strong> (Ref: <span class="mono">' +
            esc(record.id) +
            '</span>) — visible in Admin → Enquiries. Because Google Apps Script is not yet connected, this message has <strong>not</strong> been transmitted to a remote server.';
        }
        form.reset();
      });
    });

    document.querySelectorAll('[data-newsletter-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const input = form.querySelector('input[type="email"]');
        const email = input ? input.value.trim() : '';
        if (!email || !email.includes('@')) {
          showToast('Please enter a valid email address.');
          return;
        }
        try {
          const list = JSON.parse(global.localStorage.getItem(global.JMD_CONFIG.storageKeys.newsletter) || '[]');
          if (!list.includes(email)) list.push(email);
          global.localStorage.setItem(global.JMD_CONFIG.storageKeys.newsletter, JSON.stringify(list));
        } catch (_) {}
        form.reset();
        showToast('Saved locally for launch updates (connect backend for live email list).');
      });
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  global.JMD_UI = { showToast: showToast, openQuickView: openQuickView };

  document.addEventListener('DOMContentLoaded', function () {
    initIntroCurtain();
    initHeader();
    hydrateBrandDetails();
    bindProductDelegates();
    initForms();
    initScrollReveals();

    initHomePage().catch((err) => console.error('[JMD Home]', err));
    initCollectionPage().catch((err) => console.error('[JMD Collection]', err));
    initProductDetailPage().catch((err) => console.error('[JMD PDP]', err));
  });
})(window);
