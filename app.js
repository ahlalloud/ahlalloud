(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const config = window.AHL_CONFIG || {};
  const PROMO_DISCOUNT_RATE = 0.5;
  const state = {
    db: null,
    products: [],
    cart: [],
    filter: 'all',
    search: '',
    promoPhase: '',
    lastFocusedElement: null
  };

  const money = value => new Intl.NumberFormat('ar-JO', {
    style: 'currency',
    currency: 'JOD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(value) || 0);

  const text = value => String(value ?? '');
  const cleanSize = value => text(value)
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+مل/g, ' مل')
    .trim();

  // Christmas offer: active across the storefront until changed by the store owner.
  const promoPhase = () => 'active';
  const discountedPrice = price => Math.round(Number(price) * (1 - PROMO_DISCOUNT_RATE) * 100) / 100;

  const unitPrice = product => {
    if (product?.price_jod === null || product?.price_jod === undefined || product?.price_jod === '') return null;
    const base = Number(product.price_jod);
    if (!Number.isFinite(base) || base < 0) return null;
    return promoPhase() === 'active' ? discountedPrice(base) : base;
  };

  function categoryFor(product) {
    const category = text(product.category).trim();
    if (category) return category;
    if (/بوكس|هدية|هدايا/i.test(text(product.name_ar))) return 'بوكسات وهدايا';
    return 'منتجات مميزة';
  }

  function shortDescription(product) {
    const raw = text(product.description_short || product.description);
    const parts = raw.split(/\r?\n/).map(part => cleanSize(part)).filter(Boolean);
    const name = text(product.name_ar).trim().toLocaleLowerCase('ar');
    const useful = parts.find(part => {
      const normalized = part.toLocaleLowerCase('ar');
      return normalized !== name && !/^\d+\s*(مل|غرام|جم|كغ)/.test(normalized);
    });
    return useful || '';
  }

  function createElement(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined && content !== null) element.textContent = content;
    return element;
  }

  function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
  }

  function updatePromotion() {
    const phase = promoPhase();
    const changed = state.promoPhase !== phase;
    state.promoPhase = phase;

    const headline = '🎄 موسم الكريسماس من أهل العود — خصم 50% على جميع الأصناف';
    const subline = 'خصم موسم الأعياد مطبّق تلقائيًا على كل المنتجات المنشورة';

    setText('#countdownKicker', 'CHRISTMAS EDITION · 2026');
    setText('#countdownTitle', 'خصم الكريسماس متاح الآن');
    setText('#countdownFoot', '50% خصم على جميع المنتجات المنشورة.');
    $$('.announcement-message').forEach(element => { element.textContent = headline; });
    $$('.announcement-submessage').forEach(element => { element.textContent = subline; });

    const promoFeature = $('#saleFeature');
    if (promoFeature) promoFeature.hidden = false;
    setText('#promoFeatureKicker', 'CHRISTMAS EDITION · 2026');
    setText('#promoFeatureTitle', 'هدايا الموسم بخصم 50%');
    setText('#promoFeatureNote', 'خصم الكريسماس ساري على جميع المنتجات المنشورة.');
    setText('#promoFeatureStatus', 'الخصم متاح الآن');

    const grid = $('.countdown-grid');
    if (grid) grid.hidden = true;

    if (changed) {
      if (state.products.length || $('#products')?.getAttribute('aria-busy') !== 'true') renderProducts();
      renderCart();
    }
  }
  function renderCategoryFilters() {
    const root = $('#categoryFilters');
    if (!root) return;
    root.replaceChildren();

    root.hidden = false;
    const order = ['رجالي', 'نسائي', 'للجنسين', 'مسك', 'بخور', 'مباخر', 'بوكسات وهدايا', 'منتجات مميزة'];
    const found = new Set(state.products.map(categoryFor));
    const categories = order.filter(category => found.has(category));
    [...found].filter(category => !order.includes(category)).sort().forEach(category => categories.push(category));

    const filters = [
      { value: 'all', label: 'كل المنتجات' },
      { value: '__offers', label: 'عروض خاصة' },
      { value: '__new', label: 'وصل حديثاً' },
      ...categories.map(value => ({ value, label: value }))
    ];
    filters.forEach(filter => {
      const button = createElement('button', 'filter-chip', filter.label);
      button.type = 'button';
      button.dataset.filter = filter.value;
      button.setAttribute('aria-pressed', String(state.filter === filter.value));
      if (state.filter === filter.value) button.classList.add('active');
      button.addEventListener('click', () => {
        state.filter = filter.value;
        renderCategoryFilters();
        renderProducts();
      });
      root.append(button);
    });
  }

  function appendPrice(container, product, compact = false) {
    const price = product.price_jod === null || product.price_jod === undefined || product.price_jod === '' ? NaN : Number(product.price_jod);
    if (!Number.isFinite(price)) {
      container.append(createElement('span', 'price-unavailable', 'السعر عند الطلب'));
      return;
    }

    if (promoPhase() === 'active' || promoPhase() === 'upcoming') {
      const old = createElement('s', 'old-price', money(price));
      const futurePrice = discountedPrice(price);
      const current = createElement('strong', 'sale-price', money(futurePrice));
      const badge = createElement('span', 'sale-badge', 'خصم 50%');
      container.classList.add(compact ? 'price-line-compact' : 'price-line-sale');
      container.append(old, current, badge);
    } else {
      container.append(createElement('strong', 'regular-price', money(price)));
    }
  }

  function imageFallback(container, name) {
    const fallback = createElement('div', 'image-fallback');
    fallback.setAttribute('aria-label', 'صورة ' + name);
    fallback.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 14h16l3 7v14H13V21l3-7Z"/><path d="M19 14V9h10v5M18 26h12"/></svg>';
    container.append(fallback);
  }

  function optimizedImageSources(originalUrl, width, height) {
    const sources = [];
    try {
      const imageUrl = new URL(originalUrl);
      const supabaseOrigin = config.supabaseUrl ? new URL(config.supabaseUrl).origin : '';
      const isPublicSupabaseImage =
        imageUrl.protocol === 'https:' &&
        imageUrl.origin === supabaseOrigin &&
        imageUrl.pathname.includes('/storage/v1/object/public/');

      if (isPublicSupabaseImage) {
        const transformed = new URL(imageUrl.href);
        transformed.pathname = transformed.pathname.replace(
          '/storage/v1/object/public/',
          '/storage/v1/render/image/public/'
        );
        transformed.searchParams.set('width', String(width));
        transformed.searchParams.set('height', String(height));
        transformed.searchParams.set('resize', 'contain');
        transformed.searchParams.set('quality', '78');
        sources.push(transformed.href);

        const proxyParams = new URLSearchParams({
          url: imageUrl.href,
          w: String(width),
          h: String(height),
          fit: 'contain',
          output: 'webp',
          q: '78',
          maxage: '1y'
        });
        sources.push('https://wsrv.nl/?' + proxyParams.toString());
      }
    } catch (error) {
      console.warn('AHL image URL could not be optimized:', error);
    }

    sources.push(originalUrl);
    return [...new Set(sources)];
  }

  function productImage(product, className, eager = false) {
    const frame = createElement('div', className);
    const originalUrl = text(product.image_url).trim();
    if (!originalUrl) {
      imageFallback(frame, text(product.name_ar));
      return frame;
    }

    const isCart = className === 'cart-photo';
    const isDetail = className === 'dialog-photo';
    const imageWidth = isCart ? 180 : isDetail ? 720 : 480;
    const imageHeight = isCart ? 220 : isDetail ? 900 : 600;
    const image = createElement('img');
    image.alt = text(product.name_ar) || 'منتج أهل العود';
    image.loading = eager || isDetail ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.fetchPriority = eager || isDetail ? 'high' : 'auto';
    image.width = imageWidth;
    image.height = imageHeight;
    image.sizes = isCart ? '88px' : isDetail ? '(max-width: 760px) 92vw, 48vw' : '(max-width: 760px) 46vw, (max-width: 1100px) 30vw, 240px';

    const imageSources = optimizedImageSources(originalUrl, imageWidth, imageHeight);
    let sourceIndex = 0;
    let fallbackTimer = 0;
    const shouldTimeout = eager || isDetail;

    const clearFallbackTimer = () => {
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      fallbackTimer = 0;
    };

    const advanceImageSource = () => {
      clearFallbackTimer();
      if (sourceIndex < imageSources.length - 1) {
        sourceIndex += 1;
        image.classList.add('image-pending');
        image.src = imageSources[sourceIndex];
        if (shouldTimeout && sourceIndex < imageSources.length - 1) {
          fallbackTimer = window.setTimeout(advanceImageSource, 6500);
        }
        return;
      }

      image.classList.remove('image-pending');
      image.remove();
      imageFallback(frame, text(product.name_ar));
    };

    image.addEventListener('load', () => {
      clearFallbackTimer();
      image.classList.remove('image-pending');
    }, { once: true });
    image.addEventListener('error', advanceImageSource);
    image.classList.add('image-pending');
    image.src = imageSources[sourceIndex];
    if (shouldTimeout && sourceIndex < imageSources.length - 1) {
      fallbackTimer = window.setTimeout(advanceImageSource, 6500);
    }

    frame.append(image);
    if (image.complete && image.naturalWidth > 0) {
      clearFallbackTimer();
      image.classList.remove('image-pending');
    }
    return frame;
  }
  function initHeroImage() {
    const image = $('.hero-image-frame img[data-original-src]');
    if (!image) return;
    let originalFallbackUsed = false;
    image.addEventListener('error', () => {
      if (originalFallbackUsed) return;
      originalFallbackUsed = true;
      image.src = image.dataset.originalSrc;
    });
  }

  function renderProductCard(product, eager = false) {
    const card = createElement('article', 'product-card');
    card.dataset.productId = String(product.id);
    const category = createElement('span', 'product-category', categoryFor(product));
    const photo = productImage(product, 'product-photo', eager);
    photo.setAttribute('role', 'button');
    photo.setAttribute('tabindex', '0');
    photo.setAttribute('aria-label', 'عرض تفاصيل ' + text(product.name_ar));
    photo.addEventListener('click', event => {
      if (event.target.closest('.favorite-toggle')) return;
      openProductDialog(product.id);
    });
    photo.addEventListener('keydown', event => {
      if (event.target.closest('.favorite-toggle')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openProductDialog(product.id);
      }
    });
    const name = createElement('h3', 'product-name', text(product.name_ar) || 'منتج أهل العود');
    const description = createElement('p', 'product-description', shortDescription(product));
    const size = cleanSize(product.size);
    const sizeNode = size && size !== 'اختياري' ? createElement('span', 'product-size', size) : null;
    const price = createElement('div', 'product-price');
    appendPrice(price, product);

    const actions = createElement('div', 'product-actions');
    const detailButton = createElement('button', 'product-detail-button', 'التفاصيل');
    detailButton.type = 'button';
    detailButton.addEventListener('click', () => openProductDialog(product.id));
    const addButton = createElement('button', 'product-add-button', 'أضف للسلة');
    addButton.type = 'button';
    addButton.innerHTML = 'أضف للسلة <span aria-hidden="true">＋</span>';
    addButton.addEventListener('click', () => addToCart(product.id));
    actions.append(detailButton, addButton);

    card.append(category, photo, name);
    if (description) card.append(description);
    if (sizeNode) card.append(sizeNode);
    card.append(price, actions);
    return card;
  }

  function renderProducts() {
    const root = $('#products');
    if (!root) return;
    const query = state.search.trim().toLocaleLowerCase('ar');
    const newestIds = state.filter === '__new'
      ? new Set([...state.products]
          .sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))
          .slice(0, 6)
          .map(product => String(product.id)))
      : null;
    const visible = state.products.filter(product => {
      const matchesCategory = state.filter === 'all' || state.filter === '__offers' ||
        (state.filter === '__new' ? newestIds.has(String(product.id)) : categoryFor(product) === state.filter);
      const matchesOffer = state.filter !== '__offers' || promoPhase() === 'active';
      const searchable = [
        product.name_ar, product.description_short, product.description, product.category, product.size
      ].map(value => text(value).replace(/[_]+/g, ' ').toLocaleLowerCase('ar')).join(' ');
      return matchesCategory && matchesOffer && (!query || searchable.includes(query));
    });

    const fragment = document.createDocumentFragment();
    setText('#resultCount', visible.length + ' من ' + state.products.length + ' منتج');
    if (!visible.length) {
      const empty = createElement('div', 'empty-state');
      empty.append(createElement('strong', '', 'ما لقينا منتجات مطابقة'));
      empty.append(createElement('p', '', 'جرّب كلمة بحث ثانية أو اختر تصنيفًا مختلفًا.'));
      const reset = createElement('button', 'button button-outline', 'عرض كل المنتجات');
      reset.type = 'button';
      reset.addEventListener('click', () => {
        state.filter = 'all';
        state.search = '';
        setSearchValue('');
        renderCategoryFilters();
        renderProducts();
      });
      empty.append(reset);
      fragment.append(empty);
    } else {
      visible.forEach((product, index) => {
        try {
          fragment.append(renderProductCard(product, index < 2));
        } catch (error) {
          console.error('AHL product card failed; using safe card:', product?.id, error);
          try { fragment.append(renderFallbackProductCard(product, index < 2)); }
          catch (fallbackError) { console.error('AHL safe card failed:', product?.id, fallbackError); }
        }
      });
    }
    root.replaceChildren(fragment);
    root.hidden = false;
    root.setAttribute('aria-busy', 'false');
  }
  function setSearchValue(value) {
    const input = $('#searchInput');
    if (input) input.value = value;
  }

  function getCartProducts() {
    return state.cart.map(item => {
      const product = state.products.find(candidate => String(candidate.id) === String(item.id));
      return product ? { ...item, product } : null;
    }).filter(Boolean);
  }

  function persistCart() {
    try {
      localStorage.setItem('ahl-oud-cart-v2', JSON.stringify(state.cart));
    } catch (error) {
      console.warn('AHL cart storage unavailable:', error);
    }
  }

  function loadCart() {
    try {
      const raw = JSON.parse(localStorage.getItem('ahl-oud-cart-v2') || '[]');
      if (Array.isArray(raw)) {
        state.cart = raw.filter(item =>
          item && typeof item.id === 'string' && Number.isInteger(item.qty) && item.qty > 0
        );
      }
    } catch {
      state.cart = [];
    }
  }

  function updateCartCount() {
    const count = state.cart.reduce((total, item) => total + item.qty, 0);
    setText('#cartCount', String(count));
    $('#cartOpen')?.setAttribute('aria-label', 'سلة التسوق، ' + count + ' منتجات');
    setText('#cartItemsCount', count + ' منتجات');
  }

  function openCart() {
    $('#cartDrawer')?.classList.add('open');
    $('#cartDrawer')?.setAttribute('aria-hidden', 'false');
    $('#pageOverlay').hidden = false;
    document.body.classList.add('drawer-open');
    $('#cartClose')?.focus();
  }

  function closeCart() {
    $('#cartDrawer')?.classList.remove('open');
    $('#cartDrawer')?.setAttribute('aria-hidden', 'true');
    $('#pageOverlay').hidden = true;
    document.body.classList.remove('drawer-open');
  }

  function renderCart() {
    const root = $('#cartItems');
    if (!root) return;
    const items = getCartProducts();
    root.replaceChildren();
    updateCartCount();

    if (!items.length) {
      root.append(createElement('p', 'cart-empty', 'سلتك فارغة حاليًا. أضف عطرًا من المجموعة لتبدأ.'));
    }

    items.forEach(item => {
      const row = createElement('div', 'cart-row');
      const photo = productImage(item.product, 'cart-photo');
      const info = createElement('div', 'cart-item-info');
      const name = createElement('strong', 'cart-item-name', text(item.product.name_ar));
      const price = createElement('div', 'cart-item-price');
      const current = unitPrice(item.product);
      if (current === null) {
        price.textContent = 'السعر عند الطلب';
      } else if (promoPhase() === 'active') {
        price.append(
          createElement('s', 'old-price', money(item.product.price_jod)),
          createElement('strong', 'sale-price', money(current))
        );
      } else {
        price.textContent = money(current);
        if (promoPhase() === 'upcoming') price.append(createElement('span', 'cart-upcoming-note', ' · الخصم يبدأ الجمعة'));
      }

      const controls = createElement('div', 'quantity-controls');
      const decrease = createElement('button', 'quantity-button', '−');
      decrease.type = 'button';
      decrease.setAttribute('aria-label', 'تقليل كمية ' + text(item.product.name_ar));
      decrease.addEventListener('click', () => changeQuantity(item.id, -1));
      const quantity = createElement('span', 'quantity-value', String(item.qty));
      const increase = createElement('button', 'quantity-button', '+');
      increase.type = 'button';
      increase.setAttribute('aria-label', 'زيادة كمية ' + text(item.product.name_ar));
      increase.addEventListener('click', () => changeQuantity(item.id, 1));
      controls.append(decrease, quantity, increase);
      info.append(name, price, controls);

      const remove = createElement('button', 'remove-item', 'حذف');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'حذف ' + text(item.product.name_ar) + ' من السلة');
      remove.addEventListener('click', () => removeFromCart(item.id));
      row.append(photo, info, remove);
      root.append(row);
    });

    const before = items.reduce((sum, item) => sum + (Number(item.product.price_jod) || 0) * item.qty, 0);
    const total = items.reduce((sum, item) => sum + (unitPrice(item.product) || 0) * item.qty, 0);
    const savings = Math.max(0, before - total);
    setText('#cartBeforeDiscount', money(before));
    const originalRow = $('#cartOriginalRow');
    if (originalRow) originalRow.hidden = !items.length;
    setText('#cartSubtotal', money(total));
    const discountRow = $('#cartDiscountRow');
    if (discountRow) {
      discountRow.hidden = promoPhase() !== 'active' || !items.length;
      setText('#cartSavings', '−' + money(savings));
    }
    setText('#cartDeliveryNote', 'خصم الكريسماس 50% مطبّق تلقائيًا على المنتجات. رسوم التوصيل تُحدد من المتجر.');
  }

  function addToCart(id) {
    const product = state.products.find(item => String(item.id) === String(id));
    if (!product) return;
    if (product.price_jod === null || product.price_jod === undefined || product.price_jod === '' || !Number.isFinite(Number(product.price_jod))) {
      alert('سعر هذا المنتج غير محدد حاليًا. تواصل معنا لتأكيد السعر.');
      return;
    }
    const existing = state.cart.find(item => String(item.id) === String(id));
    if (existing) existing.qty += 1;
    else state.cart.push({ id: String(id), qty: 1 });
    persistCart();
    renderCart();
    openCart();
  }

  function changeQuantity(id, delta) {
    const item = state.cart.find(candidate => String(candidate.id) === String(id));
    if (!item) return;
    item.qty = Math.max(0, item.qty + delta);
    state.cart = state.cart.filter(candidate => candidate.qty > 0);
    persistCart();
    renderCart();
  }

  function removeFromCart(id) {
    state.cart = state.cart.filter(item => String(item.id) !== String(id));
    persistCart();
    renderCart();
  }

  function openProductDialog(id) {
    const product = state.products.find(item => String(item.id) === String(id));
    if (!product) return;
    state.lastFocusedElement = document.activeElement;

    const root = $('#dialogContent');
    root.replaceChildren();
    const layout = createElement('div', 'dialog-layout');
    const photo = productImage(product, 'dialog-photo', true);
    const details = createElement('div', 'dialog-details');
    const dialogHeading = createElement('h2', '', text(product.name_ar));
    dialogHeading.id = 'dialogProductName';
    details.append(createElement('span', 'product-category', categoryFor(product)), dialogHeading);

    const price = createElement('div', 'product-price dialog-price');
    appendPrice(price, product);
    details.append(price);

    const size = cleanSize(product.size);
    if (size && size !== 'اختياري') details.append(createElement('p', 'dialog-size', 'الحجم: ' + size));

    const summary = shortDescription(product);
    if (summary) details.append(createElement('p', 'dialog-summary', summary));
    if (text(product.description)) {
      details.append(createElement('p', 'dialog-description', text(product.description).replace(/[_]+/g, ' ')));
    }

    const button = createElement('button', 'button button-primary dialog-add', 'أضف للسلة');
    button.type = 'button';
    button.addEventListener('click', () => {
      closeProductDialog();
      addToCart(product.id);
    });
    details.append(button);
    layout.append(photo, details);
    root.append(layout);

    const dialog = $('#productDialog');
    dialog.hidden = false;
    $('#pageOverlay').hidden = false;
    document.body.classList.add('dialog-open');
    $('#dialogClose')?.focus();
  }

  function closeProductDialog() {
    const dialog = $('#productDialog');
    if (!dialog || dialog.hidden) return;
    dialog.hidden = true;
    $('#pageOverlay').hidden = Boolean($('#cartDrawer')?.classList.contains('open'));
    document.body.classList.remove('dialog-open');
    if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === 'function') {
      state.lastFocusedElement.focus();
    }
  }

  function submitOrder(event) {
    event.preventDefault();
    const items = getCartProducts();
    if (!items.length) {
      alert('السلة فارغة. أضف منتجًا أولًا.');
      return;
    }

    const name = $('#customerName').value.trim();
    const phone = $('#customerPhone').value.trim();
    const method = $('#deliveryMethod').value;
    const address = $('#customerAddress').value.trim();

    if (!name || !phone || (method === 'delivery' && !address)) {
      alert('يرجى تعبئة بيانات الطلب كاملة.');
      return;
    }

    const invalidItem = items.some(item => item.product.price_jod === null || item.product.price_jod === undefined || item.product.price_jod === '' || !Number.isFinite(Number(item.product.price_jod)));
    if (invalidItem) {
      alert('يوجد منتج بلا سعر محدد. تواصل معنا لتأكيد السعر قبل إرسال الطلب.');
      return;
    }

    const before = items.reduce((sum, item) => sum + Number(item.product.price_jod) * item.qty, 0);
    const total = items.reduce((sum, item) => sum + (unitPrice(item.product) || 0) * item.qty, 0);
    const discount = Math.max(0, before - total);
    const active = promoPhase() === 'active';
    const lines = [
      'السلام عليكم، أريد تأكيد طلبي من أهل العود.',
      '🎄 عرض الكريسماس — خصم 50% شامل جميع المنتجات.',
      '',
      'الاسم: ' + name,
      'رقم الهاتف: ' + phone,
      'طريقة الاستلام: ' + (method === 'pickup' ? 'استلام من الفرع' : 'توصيل'),
      ...(method === 'delivery' ? ['العنوان: ' + address] : []),
      '',
      'تفاصيل الطلب:',
      ...items.map(item => {
        const current = (unitPrice(item.product) || 0) * item.qty;
        const original = Number(item.product.price_jod) * item.qty;
        return '• ' + text(item.product.name_ar) + ' × ' + item.qty + ' — ' + money(current) +
          (active ? ' (قبل الخصم: ' + money(original) + ')' : '');
      }),
      '',
      ...(active ? ['المجموع قبل الخصم: ' + money(before), 'خصم 50%: −' + money(discount)] : []),
      'المجموع النهائي للمنتجات: ' + money(total),
      ...(method === 'delivery' ? ['رسوم التوصيل: تُحدد من المتجر'] : ['الاستلام من الفرع']),
      '',
      'يرجى تأكيد الطلب والتفاصيل. شكرًا لكم.'
    ];

    const wa = text(config.whatsappNumber).replace(/\D/g, '');
    if (!wa) {
      alert('رقم واتساب المتجر غير مضبوط. لم يتم فتح رابط غير مؤكد.');
      return;
    }
    const url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(lines.join('\n'));
    window.location.assign(url);
  }

  function renderFallbackProductCard(product, eager = false) {
    const card = createElement('article', 'product-card');
    card.dataset.productId = String(product.id ?? '');
    const photo = createElement('div', 'product-photo');
    const image = createElement('img');
    image.alt = text(product.name_ar) || 'منتج أهل العود';
    image.loading = eager ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.width = 480;
    image.height = 600;
    image.addEventListener('error', () => {
      image.remove();
      imageFallback(photo, text(product.name_ar));
    }, { once: true });
    photo.append(image);
    const imageUrl = text(product.image_url).trim();
    if (imageUrl) image.src = imageUrl;
    else imageFallback(photo, text(product.name_ar));
    photo.setAttribute('role', 'button');
    photo.setAttribute('tabindex', '0');
    photo.addEventListener('click', () => openProductDialog(product.id));
    const name = createElement('h3', 'product-name', text(product.name_ar) || 'منتج أهل العود');
    const price = createElement('div', 'product-price');
    try { appendPrice(price, product); } catch { price.textContent = 'السعر عند الطلب'; }
    const actions = createElement('div', 'product-actions');
    const details = createElement('button', 'product-detail-button', 'التفاصيل');
    details.type = 'button';
    details.addEventListener('click', () => openProductDialog(product.id));
    const add = createElement('button', 'product-add-button', 'أضف للسلة');
    add.type = 'button';
    add.textContent = 'أضف للسلة';
    add.addEventListener('click', () => addToCart(product.id));
    actions.append(details, add);
    card.append(photo, name, price, actions);
    return card;
  }

  function applyCatalog(products) {
    const root = $('#products');
    if (!root) return;
    state.products = Array.isArray(products)
      ? products.filter(product => product && typeof product === 'object' && product.id !== undefined && product.id !== null)
      : [];
    state.cart = state.cart.filter(item =>
      item && state.products.some(product => String(product.id) === String(item.id))
    );
    persistCart();
    try { renderCategoryFilters(); }
    catch (error) { console.error('AHL category rendering failed:', error); }
    try { renderProducts(); }
    catch (error) {
      console.error('AHL product grid rendering failed:', error);
      const fragment = document.createDocumentFragment();
      state.products.forEach((product, index) => {
        try { fragment.append(renderFallbackProductCard(product, index < 2)); }
        catch (cardError) { console.error('AHL fallback card failed:', product.id, cardError); }
      });
      root.replaceChildren(fragment);
    }
    try { renderCart(); }
    catch (error) { console.error('AHL cart rendering failed:', error); }
    if (!state.products.length) root.append(createElement('div', 'empty-state', 'لا توجد منتجات منشورة حاليًا.'));
    root.setAttribute('aria-busy', 'false');
    const errorBox = $('#productsError');
    if (errorBox) errorBox.hidden = true;
  }

  async function loadProducts() {
    const root = $('#products');
    const errorBox = $('#productsError');
    if (!root) return;
    if (errorBox) errorBox.hidden = true;

    const cacheKey = 'ahl-oud-products-cache-v3';
    let cachedProducts = [];
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
      if (Array.isArray(cached)) cachedProducts = cached;
    } catch (error) {
      console.warn('AHL product cache could not be read:', error);
    }

    if (cachedProducts.length) {
      try { applyCatalog(cachedProducts); }
      catch (error) { console.warn('AHL cached catalog could not render:', error); }
    } else {
      root.setAttribute('aria-busy', 'true');
    }

    let staticCatalog = [];
    let freshCatalogLoaded = false;
    let staticCatalogPromise = Promise.resolve([]);

    if (!cachedProducts.length) {
      staticCatalogPromise = (async () => {
        const fallbackResponse = await fetch('./products.json?v=20261216-fast-image-load', {
          cache: 'force-cache'
        });
        if (!fallbackResponse.ok) {
          throw new Error('Local catalog fallback failed: HTTP ' + fallbackResponse.status);
        }

        const fallbackData = await fallbackResponse.json();
        if (!Array.isArray(fallbackData)) {
          throw new Error('Local catalog fallback is invalid.');
        }

        staticCatalog = fallbackData.filter(product =>
          product && typeof product === 'object' && product.id !== undefined && product.id !== null
        );
        if (!staticCatalog.length) throw new Error('Local catalog fallback is empty.');

        if (!freshCatalogLoaded) {
          try { localStorage.setItem(cacheKey, JSON.stringify(staticCatalog)); }
          catch (error) { console.warn('AHL static catalog cache could not be saved:', error); }
          applyCatalog(staticCatalog);
        }
        return staticCatalog;
      })().catch(error => {
        console.warn('AHL static catalog could not load:', error);
        return [];
      });
    }

    try {
      if (!config.supabaseUrl || !config.supabaseAnonKey) {
        throw new Error('Store configuration is incomplete.');
      }

      const endpoint = config.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/products';
      const params = new URLSearchParams();
      params.set('select', 'id,name_ar,description_short,description,price_jod,size,category,image_url,status,sort_order,created_at');
      params.set('status', 'eq.published');
      params.set('order', 'sort_order.asc,created_at.desc');

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(endpoint + '?' + params.toString(), {
          method: 'GET',
          headers: { apikey: config.supabaseAnonKey, Accept: 'application/json' },
          signal: controller.signal,
          cache: 'no-store'
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      if (!response.ok) throw new Error('Product request failed: HTTP ' + response.status);
      const responseData = await response.json();
      if (!Array.isArray(responseData)) throw new Error('Invalid product catalog response.');

      const products = responseData.filter(product =>
        product && product.id !== undefined && product.id !== null
      );
      if (!products.length) throw new Error('The published product catalog is empty.');

      freshCatalogLoaded = true;
      try { localStorage.setItem(cacheKey, JSON.stringify(products)); }
      catch (error) { console.warn('AHL product cache could not be saved:', error); }
      applyCatalog(products);
      return;
    } catch (error) {
      console.error('AHL storefront refresh failed:', error);
    }

    if (cachedProducts.length) return;

    if (!staticCatalog.length) await staticCatalogPromise;
    if (staticCatalog.length) return;

    root.setAttribute('aria-busy', 'false');
    root.replaceChildren();
    if (errorBox) {
      const paragraph = errorBox.querySelector('p');
      if (paragraph) paragraph.textContent = 'تعذر الاتصال بالكتالوج الآن. حاول مرة ثانية بعد لحظات.';
      errorBox.hidden = false;
    }
  }
  function initSearch() {
    const panel = $('#searchPanel');
    const input = $('#searchInput');
    $('#searchToggle')?.addEventListener('click', () => {
      if (!panel) return;
      panel.hidden = !panel.hidden;
      if (!panel.hidden) input?.focus();
      else {
        state.search = '';
        setSearchValue('');
        renderProducts();
      }
    });
    $('#searchClear')?.addEventListener('click', () => {
      if (panel) panel.hidden = true;
      state.search = '';
      setSearchValue('');
      renderProducts();
    });
    input?.addEventListener('input', event => {
      state.search = event.target.value.trim().toLocaleLowerCase('ar');
      renderProducts();
    });
  }

  function initNavigation() {
    const nav = $('#mainNav');
    const menu = $('#menuToggle');
    if (!nav || !menu) return;
    const closeMenu = () => {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
    };
    menu.addEventListener('click', () => {
      const expanded = menu.getAttribute('aria-expanded') === 'true';
      menu.setAttribute('aria-expanded', String(!expanded));
      nav.classList.toggle('open', !expanded);
    });
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
    document.addEventListener('click', event => {
      if (!nav.classList.contains('open')) return;
      if (nav.contains(event.target) || menu.contains(event.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeMenu();
    });
  }

  function initCart() {
    $('#cartOpen')?.addEventListener('click', openCart);
    $('#cartClose')?.addEventListener('click', closeCart);
    $('#pageOverlay')?.addEventListener('click', closeCart);
    $('#checkoutForm')?.addEventListener('submit', submitOrder);
    $('#deliveryMethod')?.addEventListener('change', event => {
      const isDelivery = event.target.value === 'delivery';
      $('#addressWrap').hidden = !isDelivery;
      $('#customerAddress').required = isDelivery;
    });
  }

  function initDialog() {
    $('#dialogClose')?.addEventListener('click', closeProductDialog);
    $('#pageOverlay')?.addEventListener('click', closeProductDialog);
    $('#productDialog')?.addEventListener('click', event => {
      if (event.target === $('#productDialog')) closeProductDialog();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        closeCart();
        closeProductDialog();
        const search = $('#searchPanel');
        if (search && !search.hidden) search.hidden = true;
      }
    });
  }

  function init() {
    setText('#year', String(new Date().getFullYear()));
    loadCart();
    initSearch();
    initHeroImage();
    initNavigation();
    initCart();
    initDialog();
    $('#retryProducts')?.addEventListener('click', loadProducts);
    updatePromotion();
    renderCart();
    loadProducts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();