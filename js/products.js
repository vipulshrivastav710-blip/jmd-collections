/**
 * ============================================================================
 * JMD COLLECTIONS — Catalogue Loader, Filtering, Sorting & Card Renderer
 * ============================================================================
 * Priority order for catalogue data:
 * 1. Connected Google Apps Script API (when configured & enabled)
 * 2. Local Browser Sandbox override (when edited via Admin Dashboard on THIS browser)
 * 3. Static JSON files (/data/products.json & /data/categories.json)
 *
 * Notice: Unisex products carry `gender: "Unisex"` ONCE in the database and
 * are automatically discoverable in Men's, Women's, and Unisex collections
 * without creating duplicate records.
 */
(function (global) {
  'use strict';

  let cache = null;

  function readStorageJson(key) {
    try {
      const raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  async function fetchJson(relativePath) {
    const url = global.JMD_UTILS.resolvePath(relativePath);
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Failed to load ' + url + ' (' + res.status + ')');
    return res.json();
  }

  async function loadCatalogue(forceRefresh) {
    if (cache && !forceRefresh) return cache;

    const cfg = global.JMD_CONFIG;
    let products = null;
    let categories = null;
    let source = 'static-json';

    // 1. Optional Google Sheets live read via Apps Script
    if (cfg.backend.enableSheetCatalogueSync && cfg.backend.appsScriptWebAppUrl) {
      try {
        const apiUrl = cfg.backend.appsScriptWebAppUrl + '?action=getPublicCatalogue';
        const res = await fetch(apiUrl, { cache: 'no-cache' });
        if (res.ok) {
          const payload = await res.json();
          if (payload && payload.ok && Array.isArray(payload.products)) {
            products = payload.products;
            categories = Array.isArray(payload.categories) ? payload.categories : null;
            source = 'google-sheets';
          }
        }
      } catch (err) {
        console.warn('[JMD] Falling back from Google Sheets sync to local JSON:', err.message);
      }
    }

    // 2. Local Admin Sandbox override (explicitly scoped to this browser)
    if (!products) {
      const localProducts = readStorageJson(cfg.storageKeys.products);
      if (Array.isArray(localProducts) && localProducts.length) {
        products = localProducts;
        source = 'local-sandbox';
      }
    }
    if (!categories) {
      const localCategories = readStorageJson(cfg.storageKeys.categories);
      if (Array.isArray(localCategories) && localCategories.length) {
        categories = localCategories;
      }
    }

    // 3. Static repository JSON files
    if (!products || !categories) {
      const [jsonProducts, jsonCategories] = await Promise.all([
        products ? Promise.resolve(products) : fetchJson('data/products.json'),
        categories ? Promise.resolve(categories) : fetchJson('data/categories.json')
      ]);
      products = jsonProducts;
      categories = jsonCategories;
    }

    cache = { products: products, categories: categories, source: source };
    return cache;
  }

  function getStockClass(product) {
    if (product.availability === 'Out of Stock' || product.stock === 0) return 'product-card__stock--out';
    if (product.availability === 'Low Stock' || (typeof product.stock === 'number' && product.stock <= 5)) {
      return 'product-card__stock--low';
    }
    return '';
  }

  function getStockText(product) {
    if (product.availability === 'Out of Stock' || product.stock === 0) return 'Out of Stock';
    if (product.availability === 'Low Stock') {
      return typeof product.stock === 'number' ? 'Low Stock (' + product.stock + ')' : 'Low Stock';
    }
    if (typeof product.stock === 'number' && product.stock > 0) return 'In Stock';
    return product.availability || 'Available on Enquiry';
  }

  function matchesGenderCollection(product, collection, includeUnisex) {
    if (!collection || collection === 'All') return true;
    if (collection === 'Unisex') return product.gender === 'Unisex';
    if (product.gender === collection) return true;
    if (includeUnisex && product.gender === 'Unisex') return true;
    return false;
  }

  function filterProducts(products, options) {
    const opts = options || {};
    const search = String(opts.search || '').trim().toLowerCase();
    const category = String(opts.category || 'all').toLowerCase();
    const gender = opts.gender || 'All';
    const includeUnisex = opts.includeUnisex !== false;
    const onlyNew = Boolean(opts.newArrival);
    const onlyBest = Boolean(opts.bestseller);
    const onlyFeatured = Boolean(opts.featured);

    const list = products.filter(function (p) {
      if (!matchesGenderCollection(p, gender, includeUnisex)) return false;
      if (category !== 'all' && String(p.category || '').toLowerCase() !== category) return false;
      if (onlyNew && !p.newArrival) return false;
      if (onlyBest && !p.bestseller) return false;
      if (onlyFeatured && !p.featured) return false;
      if (search) {
        const hay = [p.id, p.name, p.description, p.category, p.categoryName, p.gender, (p.tags || []).join(' ')]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const sort = opts.sort || 'featured';
    if (sort === 'price-asc') {
      list.sort((a, b) => (Number(a.price) || 999999) - (Number(b.price) || 999999));
    } else if (sort === 'price-desc') {
      list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sort === 'name-asc') {
      list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    } else if (sort === 'newest') {
      list.sort((a, b) => Number(Boolean(b.newArrival)) - Number(Boolean(a.newArrival)));
    } else {
      list.sort((a, b) => {
        const scoreA = (a.featured ? 4 : 0) + (a.bestseller ? 2 : 0) + (a.newArrival ? 1 : 0);
        const scoreB = (b.featured ? 4 : 0) + (b.bestseller ? 2 : 0) + (b.newArrival ? 1 : 0);
        return scoreB - scoreA;
      });
    }

    return list;
  }

  function renderProductCard(product) {
    const esc = global.JMD_UTILS.escapeHtml;
    const href = global.JMD_UTILS.resolvePath('products/?id=' + encodeURIComponent(product.id));
    const imgSrc = global.JMD_UTILS.resolvePath((product.images && product.images[0]) || 'assets/images/collection-unisex.jpg');
    const cleanName = String(product.name || '').replace(/\s*\[DEMO\]$/i, '');

    const badges = [];
    if (product.availability === 'Out of Stock' || product.stock === 0) {
      badges.push('<span class="badge badge--out">Sold Out</span>');
    } else {
      if (product.newArrival) badges.push('<span class="badge">New</span>');
      if (product.bestseller) badges.push('<span class="badge badge--gold">Bestseller</span>');
    }

    return [
      '<article class="product-card" data-product-id="' + esc(product.id) + '">',
      '  <a class="product-card__media" href="' + esc(href) + '" aria-label="View ' + esc(cleanName) + '">',
      '    <img class="product-card__img" src="' + esc(imgSrc) + '" alt="' + esc(cleanName) + '" loading="lazy" width="600" height="750" />',
      '    <div class="product-card__badges">',
      '      <div class="badge-group">' + badges.join('') + '</div>',
      product.isDemo ? '<span class="badge badge--demo">Demo</span>' : '',
      '    </div>',
      '    <span class="product-card__quick" data-quick-view="' + esc(product.id) + '" role="button" tabindex="0">Quick View</span>',
      '  </a>',
      '  <div class="product-card__body">',
      '    <div class="product-card__meta">',
      '      <span>' + esc(product.gender) + ' • ' + esc(product.categoryName || product.category) + '</span>',
      '      <span class="mono">' + esc(product.id) + '</span>',
      '    </div>',
      '    <a class="product-card__title" href="' + esc(href) + '">' + esc(cleanName) + '</a>',
      '    <div class="product-card__price-row">',
      '      <span class="product-card__price">' + esc(global.JMD_UTILS.formatPrice(product.price)) + '</span>',
      '      <span class="product-card__stock ' + getStockClass(product) + '">' + esc(getStockText(product)) + '</span>',
      '    </div>',
      '    <div class="product-card__actions">',
      '      <button type="button" class="btn btn--whatsapp btn--sm" data-wa-product="' + esc(product.id) + '">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
      '        <span>WhatsApp</span>',
      '      </button>',
      '      <a class="btn btn--outline-dark btn--sm" href="' + esc(href) + '">Details</a>',
      '    </div>',
      '  </div>',
      '</article>'
    ].join('');
  }

  function renderCategoryTile(cat, count) {
    const esc = global.JMD_UTILS.escapeHtml;
    const href = global.JMD_UTILS.resolvePath('categories/?category=' + encodeURIComponent(cat.slug || cat.id));
    const imgSrc = global.JMD_UTILS.resolvePath(cat.image || 'assets/images/collection-unisex.jpg');
    return [
      '<a class="category-tile" href="' + esc(href) + '">',
      '  <div class="category-tile__media">',
      '    <img src="' + esc(imgSrc) + '" alt="' + esc(cat.name) + '" loading="lazy" width="500" height="500" />',
      '  </div>',
      '  <div class="category-tile__meta">',
      '    <span class="category-tile__name">' + esc(cat.name) + '</span>',
      '    <span class="category-tile__count">' + esc(String(count).padStart(2, '0')) + '</span>',
      '  </div>',
      '</a>'
    ].join('');
  }

  global.JMD_PRODUCTS = {
    loadCatalogue: loadCatalogue,
    filterProducts: filterProducts,
    renderProductCard: renderProductCard,
    renderCategoryTile: renderCategoryTile,
    getStockText: getStockText,
    getStockClass: getStockClass,
    getProductById: async function (id) {
      const { products } = await loadCatalogue();
      return products.find((p) => String(p.id) === String(id)) || null;
    }
  };
})(window);
