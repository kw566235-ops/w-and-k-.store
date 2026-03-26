// ─── FIREBASE CONFIG ─────────────────────────────────────
// 🔧 ضع هنا إعدادات مشروعك على Firebase Console
const FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase (يعمل فقط إذا لم يُهيَّأ مسبقاً)
let firebaseDB = null;
try {
  if (!firebase.apps?.length) firebase.initializeApp(FIREBASE_CONFIG);
  firebaseDB = firebase.database();
} catch(e) {
  console.warn('Firebase غير متصل — سيعمل المتجر بـ localStorage فقط', e);
}

// إرسال الطلب إلى Firebase
async function sendOrderToFirebase(order) {
  if (!firebaseDB) return;
  try {
    await firebaseDB.ref('orders/' + order.id).set(order);
    console.log('✅ تم إرسال الطلب إلى Firebase:', order.orderId);
  } catch(e) {
    console.warn('⚠️ فشل إرسال الطلب إلى Firebase:', e);
  }
}

// ─── DATA LAYER ──────────────────────────────────────────
const DB = {
  get: k => JSON.parse(localStorage.getItem(k) || 'null'),
  set: (k,v) => localStorage.setItem(k, JSON.stringify(v)),
  getArr: k => JSON.parse(localStorage.getItem(k) || '[]'),
  push: (k,v) => { const a = DB.getArr(k); a.push(v); DB.set(k,a); },
  update: (k,id,data) => {
    const a = DB.getArr(k);
    const i = a.findIndex(x => x.id === id);
    if (i !== -1) { a[i] = {...a[i], ...data}; DB.set(k,a); }
  }
};

// ─── STATE ────────────────────────────────────────────────
let cart = DB.getArr('wk_cart');
let currentUser = DB.get('wk_currentUser');
let allProducts = [];
let activeCategory = 'all';
let currentProductModal = null;
let pmCurrentIdx = 0;

// ─── AUTH CHECK ───────────────────────────────────────────
if (!currentUser) { window.location.href = 'index.html'; }

// ─── TOAST ────────────────────────────────────────────────
function showToast(msg, type='info') {
  const w = document.getElementById('toastWrap');
  const icons = {ok:'✅', err:'❌', info:'💡'};
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${icons[type]||'💡'}</span><span>${msg}</span>`;
  w.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='opacity .3s'; setTimeout(()=>t.remove(),300); }, 3000);
}

// ─── ID GEN ───────────────────────────────────────────────
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

// ─── USER UI ──────────────────────────────────────────────
function initUserUI() {
  document.getElementById('userName').textContent = currentUser.name.split(' ')[0];
  document.getElementById('userAvatar').textContent = currentUser.name.charAt(0).toUpperCase();
  
  checkVerification();
  // Show admin btn if admin
  if (DB.get('wk_isAdmin')) document.getElementById('adminBtn').style.display = 'flex';
  // Apply logo setting
  const settings = DB.get('wk_settings') || {};
  const showLogo = settings.showLogo !== false;
  const logoImg   = document.getElementById('headerLogoImg');
  const logoEmoji = document.getElementById('headerLogoEmoji');
  const logoName  = document.getElementById('headerBrand');
  if (logoImg) {
    if (settings.logoUrl) logoImg.src = settings.logoUrl;
    logoImg.style.display = showLogo ? 'block' : 'none';
  }
  if (logoEmoji) logoEmoji.style.display  = showLogo ? 'none'  : 'block';
  if (logoName)  logoName.style.display   = showLogo ? 'none'  : 'block';
 
  // Apply Offer Banner
  const banner = document.getElementById('offerBanner');
  const msgEl  = document.getElementById('offerMessageText');
  const offerMsg = settings.offerMessage || '🚚 توصيل مجاني للطلبات أكثر من 10 ر.ع!';
  if (banner && msgEl) {
    msgEl.textContent = offerMsg;
    banner.style.display = 'block';
  }
}

function checkVerification() {
  const overlay = document.getElementById('verificationOverlay');
  if (!overlay) return;
  if (currentUser && currentUser.verified === false) {
    overlay.classList.add('show');
  } else {
    overlay.classList.remove('show');
  }
}

function verifyViaWhatsapp() {
  const settings = DB.get('wk_settings') || {};
  const adminPhone = settings.whatsapp || '96895528077';
  const msg = encodeURIComponent(`مرحباً، أود تفعيل حسابي في WK Store.
الاسم: ${currentUser.name}
الهاتف: ${currentUser.phone}
رقم التعريف: ${currentUser.id}`);
  window.open(`https://wa.me/${adminPhone}?text=${msg}`, '_blank');
}

// ─── CATEGORIES ───────────────────────────────────────────
const BANNER_EMOJIS = {all:'🚀',electronics:'📱',accessories:'⌚',audio:'🎧',gaming:'🎮','smart-home':'🏠'};

function renderCategories() {
  const catsFromDB = DB.getArr('wk_categories');
  const prods = DB.getArr('wk_products');
  const list = document.getElementById('catList');
  const pills = document.getElementById('mobileCats');
 
  // Ensure "All" is always first if not present
  let cats = [...catsFromDB];
  if (!cats.find(c => c.id === 'all')) {
    cats.unshift({ id: 'all', name: 'الكل', icon: '🚀' });
  }

  const html = cats.map(c => {
    const cnt = c.id === 'all' ? prods.length : prods.filter(p => p.category === c.id).length;
    return `
    <button class="cat-item${activeCategory===c.id?' active':''}" onclick="setCategory('${c.id}','${c.name}')">
      <span class="cat-icon">${c.icon}</span>
      <span>${c.name}</span>
      <span class="cat-count">${cnt}</span>
    </button>`;
  }).join('');
 
  if (list) list.innerHTML = html;
  if (pills) pills.innerHTML = cats.map(c =>
    `<button class="mcat-pill${activeCategory===c.id?' active':''}" onclick="setCategory('${c.id}','${c.name}')">${c.icon} ${c.name}</button>`
  ).join('');
}

function setCategory(id, name) {
  activeCategory = id;
  document.getElementById('sectionTitle').textContent = name;
  // Switch body color theme
  document.body.dataset.cat = (id === 'all') ? '' : id;
  // Update banner emoji
  const emojiEl = document.querySelector('.banner-emoji');
  if (emojiEl) emojiEl.textContent = BANNER_EMOJIS[id] || '🚀';
  
  renderCategories();
  renderProducts();
  
  // Smooth scroll to products on mobile
  if (window.innerWidth < 900) {
    document.getElementById('productsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ─── PRODUCTS ─────────────────────────────────────────────
function renderProducts() {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;
  const prods = DB.getArr('wk_products');
  const search = document.getElementById('searchInput')?.value.toLowerCase() || '';
  let filtered = prods;
  if (activeCategory !== 'all') filtered = filtered.filter(p => p.category === activeCategory);
  if (search) filtered = filtered.filter(p => p.name.toLowerCase().includes(search) || p.desc?.toLowerCase().includes(search));
  allProducts = filtered;
  document.getElementById('productCount').textContent = `${filtered.length} منتج`;

  if (!filtered.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text3)">
      <div style="font-size:64px;margin-bottom:16px">🔍</div>
      <p style="font-size:18px;font-weight:700">لا توجد منتجات</p>
    </div>`;
    return;
  }

  grid.innerHTML = filtered.map((p, idx) => {
    const img = p.images?.[0] || '';
    const isOut = p.stock <= 0;
    const isLow = p.stock > 0 && p.stock <= 3;
    return `
    <div class="product-card" style="animation-delay:${idx*0.05}s" onclick="openProductModal('${p.id}')">
      <div class="p-carousel">
        <div class="c-slides">${(p.images||[img||'']).map(src =>
          `<div class="c-slide">${src
            ? `<img src="${src}" alt="${p.name}" loading="lazy">`
            : `<div class="no-img">📦</div>`
          }</div>`).join('')}</div>
        ${(p.images||[]).length > 1 ? `
        <div class="c-dots">${(p.images||[]).map((_,i) =>`<span class="cdot${i===0?' active':''}" onclick="event.stopPropagation();carouselGo(this,${i})"></span>`).join('')}</div>
        <button class="cbtn prev" onclick="event.stopPropagation();carouselNav(this,-1)"><i class="fa-solid fa-chevron-right"></i></button>
        <button class="cbtn next" onclick="event.stopPropagation();carouselNav(this,1)"><i class="fa-solid fa-chevron-left"></i></button>
        ` : ''}
        ${p.featured ? '<span class="p-badge hot">🔥 مميز</span>' : ''}
      </div>
      <div class="p-info">
        <span class="p-cat-tag">${getCatName(p.category)}</span>
        <div class="p-name">${p.name}</div>
        <div class="p-desc">${(p.desc||'').slice(0,70)}${p.desc?.length>70?'...':''}</div>
        <div class="p-footer">
          <div class="p-price">
            ${formatPrice(p.price)} <small>ر.ع</small>
            ${p.oldPrice > p.price ? `<del style="font-size:12px;color:var(--text3);margin-right:6px">${formatPrice(p.oldPrice)}</del>` : ''}
          </div>
          ${!isOut
            ? `<button class="atc-btn" onclick="event.stopPropagation();addToCart('${p.id}')" title="أضف للسلة"><i class="fa-solid fa-cart-plus"></i></button>`
            : `<span style="font-size:12px;color:var(--danger);font-weight:700">نفد المخزون</span>`
          }
        </div>
        <div class="p-stock ${isOut?'out':isLow?'low':''}">${isOut?'❌ غير متوفر':isLow?`⚠️ ${p.stock} قطع فقط`:`✅ متوفر (${p.stock})`}</div>
      </div>
    </div>`;
  }).join('');
}

function getCatName(id) {
  const cat = DB.getArr('wk_categories').find(c => c.id === id);
  return cat ? `${cat.icon} ${cat.name}` : '';
}

function formatPrice(p) {
  return Number(p).toFixed(3);
}

// ─── CAROUSEL ─────────────────────────────────────────────
function carouselNav(btn, dir) {
  const card = btn.closest('.p-carousel');
  const slides = card.querySelector('.c-slides');
  const dots   = card.querySelectorAll('.cdot');
  const total  = slides.children.length;
  let cur = parseInt(slides.dataset.cur || 0);
  cur = (cur + dir + total) % total;
  slides.style.transform = `translateX(${cur * 100}%)`;
  slides.dataset.cur = cur;
  dots.forEach((d,i) => d.classList.toggle('active', i===cur));
}

function carouselGo(dot, idx) {
  const card = dot.closest('.p-carousel');
  const slides = card.querySelector('.c-slides');
  slides.style.transform = `translateX(${idx * 100}%)`;
  slides.dataset.cur = idx;
  card.querySelectorAll('.cdot').forEach((d,i) => d.classList.toggle('active', i===idx));
}

// ─── PRODUCT MODAL ────────────────────────────────────────
function openProductModal(id) {
  const p = DB.getArr('wk_products').find(x => x.id === id);
  if (!p) return;
  currentProductModal = p;
  pmCurrentIdx = 0;

  const slides = document.getElementById('pmSlides');
  const dots   = document.getElementById('pmDots');
  const thumbs = document.getElementById('pmThumbs');
  const imgs   = p.images || [''];

  slides.style.transform = 'translateX(0)';
  slides.innerHTML = imgs.map(src => `
    <div class="c-slide">${src
      ? `<img src="${src}" alt="${p.name}">`
      : '<div class="no-img" style="font-size:80px">📦</div>'
    }</div>`).join('');

  dots.innerHTML = imgs.map((_,i) => `<span class="cdot${i===0?' active':''}" onclick="pmGo(${i})"></span>`).join('');
  thumbs.innerHTML = imgs.map((src,i) => `
    <div class="pm-thumb${i===0?' active':''}" onclick="pmGo(${i})">
      ${src ? `<img src="${src}" alt="">` : '<div style="background:var(--bg2);width:100%;height:100%;display:flex;align-items:center;justify-content:center">📦</div>'}
    </div>`).join('');

  document.getElementById('pmCat').textContent = getCatName(p.category);
  document.getElementById('pmName').textContent = p.name;
  document.getElementById('pmDesc').textContent = p.desc || '';
  document.getElementById('pmPrice').innerHTML = `
    ${formatPrice(p.price)} <small style="font-size:14px;color:var(--text3)">ر.ع</small>
    ${p.oldPrice > p.price ? `<del style="font-size:16px;color:var(--text3);margin-right:10px">${formatPrice(p.oldPrice)} ر.ع</del>` : ''}
  `;
  const stockEl = document.getElementById('pmStock');
  stockEl.textContent = p.stock <= 0 ? '❌ غير متوفر' : p.stock <= 3 ? `⚠️ ${p.stock} قطع فقط` : `✅ متوفر`;
  stockEl.className = `p-stock ${p.stock<=0?'out':p.stock<=3?'low':''}`;
  const addBtn = document.getElementById('pmAddBtn');
  addBtn.disabled = p.stock <= 0;
  addBtn.style.opacity = p.stock <= 0 ? '0.5' : '1';

  // Render Attributes
  const attrEl = document.getElementById('pmAttributes');
  attrEl.innerHTML = '';
  if (p.attributes) {
    const groups = p.attributes.split(';').filter(Boolean);
    groups.forEach(g => {
      const parts = g.split(':');
      if (parts.length < 2) return;
      const name = parts[0];
      const valsStr = parts.slice(1).join(':');
      const vals = valsStr.split(',').filter(Boolean);
      const groupDiv = document.createElement('div');
      groupDiv.className = 'pm-attr';
      groupDiv.innerHTML = `<div class="pm-attr-title">${name}</div>`;
      const optDiv = document.createElement('div');
      optDiv.className = 'pm-attr-options';
      optDiv.dataset.attr = name;
      vals.forEach((v, i) => {
        const btn = document.createElement('button');
        btn.className = `pm-attr-btn${i===0?' active':''}`;
        btn.textContent = v;
        btn.onclick = () => {
          optDiv.querySelectorAll('.pm-attr-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
        };
        optDiv.appendChild(btn);
      });
      groupDiv.appendChild(optDiv);
      attrEl.appendChild(groupDiv);
    });
  }

  document.getElementById('productModal').classList.add('open');
}

function closeProductModal() { document.getElementById('productModal').classList.remove('open'); }

function pmNav(dir) {
  const imgs = currentProductModal?.images || [];
  pmCurrentIdx = (pmCurrentIdx + dir + imgs.length) % imgs.length;
  pmGo(pmCurrentIdx);
}

function pmGo(idx) {
  pmCurrentIdx = idx;
  const slides = document.getElementById('pmSlides');
  slides.style.transform = `translateX(${idx * 100}%)`;
  document.querySelectorAll('#pmDots .cdot').forEach((d,i) => d.classList.toggle('active', i===idx));
  document.querySelectorAll('.pm-thumb').forEach((t,i) => t.classList.toggle('active', i===idx));
}

function addFromModal() {
  if (!currentProductModal) return;
  const selectedAttrs = {};
  document.querySelectorAll('#pmAttributes .pm-attr-options').forEach(group => {
    const name = group.dataset.attr;
    const active = group.querySelector('.pm-attr-btn.active')?.textContent;
    if (name && active) selectedAttrs[name] = active;
  });
  addToCart(currentProductModal.id, selectedAttrs);
  closeProductModal();
}

// ─── CART ─────────────────────────────────────────────────
function addToCart(id, attrs = {}) {
  const p = DB.getArr('wk_products').find(x => x.id === id);
  if (!p || p.stock <= 0) { showToast('المنتج غير متوفر', 'err'); return; }
  
  // If product has attributes but none provided, open modal instead
  if (p.attributes && (!attrs || Object.keys(attrs).length === 0)) {
    openProductModal(id);
    return;
  }
  
  // Create a unique key for the item based on ID and attributes
  const attrStr = Object.entries(attrs).map(([k,v]) => `${k}:${v}`).sort().join('|');
  const cartId = attrStr ? `${id}-${attrStr}` : id;
  
  const existing = cart.find(c => (c.cartId || c.id) === cartId);
  if (existing) {
    if (existing.qty >= p.stock) { showToast('وصلت للحد الأقصى المتاح', 'err'); return; }
    existing.qty++;
  } else {
    cart.push({ 
      id: p.id, 
      cartId,
      name: p.name, 
      price: p.price, 
      qty: 1, 
      image: p.images?.[0] || '',
      attrs: attrs
    });
  }
  DB.set('wk_cart', cart);
  updateCartUI();
  showToast(`أُضيف "${p.name}" لسلة المشتريات 🛒`, 'ok');
  
  // Animate cart btn
  const btn = document.querySelector('.hbtn[onclick="openCart()"]');
  btn?.classList.add('bounce-anim');
  setTimeout(() => btn?.classList.remove('bounce-anim'), 500);
}

function removeFromCart(cartId) {
  cart = cart.filter(c => (c.cartId || c.id) !== cartId);
  DB.set('wk_cart', cart);
  updateCartUI();
  renderCartItems();
}

function updateQty(cartId, delta) {
  const item = cart.find(c => (c.cartId || c.id) === cartId);
  if (!item) return;
  const p = DB.getArr('wk_products').find(x => x.id === item.id);
  if (delta > 0 && item.qty >= (p?.stock || 99)) { showToast('الحد الأقصى المتاح', 'err'); return; }
  item.qty = Math.max(1, item.qty + delta);
  DB.set('wk_cart', cart);
  updateCartUI();
  renderCartItems();
}

function updateCartUI() {
  const total = cart.reduce((s,c) => s+c.qty, 0);
  const badge = document.getElementById('cartBadge');
  if (badge) { badge.textContent = total; badge.style.display = total > 0 ? 'inline-flex' : 'none'; }
}

function renderCartItems() {
  const el = document.getElementById('cartItems');
  const foot = document.getElementById('cartFoot');
  if (!el) return;
  if (!cart.length) {
    el.innerHTML = `<div class="cart-empty"><div class="ei">🛒</div><p>السلة فارغة</p><button class="btn btn-ghost" onclick="closeCart()">تسوّق الآن</button></div>`;
    foot.style.display = 'none';
    return;
  }
  foot.style.display = 'block';
  el.innerHTML = cart.map(item => {
    const attrArr = Object.entries(item.attrs || {}).map(([k,v]) => `${k}: ${v}`);
    const attrHtml = attrArr.length ? `<div style="font-size:11px;color:var(--text3);margin-top:2px">${attrArr.join(' | ')}</div>` : '';
    const cartId = item.cartId || item.id;
    return `
    <div class="cart-item">
      <div class="ci-img">${item.image ? `<img src="${item.image}" alt="">` : '📦'}</div>
      <div class="ci-info">
        <h4>${item.name}</h4>
        ${attrHtml}
        <div class="ci-qty-wrap">
          <p>${formatPrice(item.price * item.qty)} ر.ع</p>
          <div class="ci-qty">
            <button class="qbtn" onclick="updateQty('${cartId}',-1)">−</button>
            <span class="qval">${item.qty}</span>
            <button class="qbtn" onclick="updateQty('${cartId}',1)">+</button>
          </div>
          <i class="fa-solid fa-trash-can ci-del" onclick="removeFromCart('${cartId}')" title="حذف"></i>
        </div>
      </div>
    </div>`}).join('');
  const total = cart.reduce((s,c) => s + c.price * c.qty, 0);
  document.getElementById('cartTotal').textContent = `${formatPrice(total)} ر.ع`;
}

function openCart() {
  renderCartItems();
  document.getElementById('cartOverlay').classList.add('open');
  document.getElementById('cartDrawer').classList.add('open');
}

function closeCart() {
  document.getElementById('cartOverlay').classList.remove('open');
  document.getElementById('cartDrawer').classList.remove('open');
}

// ─── ORDER ────────────────────────────────────────────────
function openOrderModal() {
  if (currentUser && currentUser.verified === false) {
    showToast('يرجى تفعيل حسابك أولاً!', 'err');
    document.getElementById('verificationOverlay')?.classList.add('show');
    return;
  }
  if (!cart.length) { showToast('السلة فارغة!', 'err'); return; }
  const total = cart.reduce((s,c) => s + c.price * c.qty, 0);
  const settings = DB.get('wk_settings') || {};
  const threshold = parseFloat(settings.offerThreshold || 0);
  const isFree = threshold > 0 && total >= threshold;
  const deliveryFee = isFree ? 0 : 2.000; // Default delivery fee 2.000 if not free
 
  const summary = document.getElementById('orderSummary');
  summary.innerHTML = `
    ${cart.map(item => {
      const attrStr = Object.entries(item.attrs || {}).map(([k,v]) => `${k}: ${v}`).join(', ');
      return `
      <div class="orow">
        <span>
          ${item.name} × ${item.qty}
          ${attrStr ? `<br><small style="color:var(--text3)">${attrStr}</small>` : ''}
        </span>
        <span>${formatPrice(item.price * item.qty)} ر.ع</span>
      </div>`}).join('')}
    <div class="orow">
      <span>🚚 التوصيل</span>
      <span style="color:${isFree?'var(--success)':'var(--text)'}">${isFree ? 'مجاني' : formatPrice(deliveryFee) + ' ر.ع'}</span>
    </div>
    <div class="orow tot">
      <span style="font-weight:800">الإجمالي</span>
      <span>${formatPrice(total + deliveryFee)} ر.ع</span>
    </div>
    <div class="orow">
      <span>📍 المنطقة</span>
      <span>${currentUser.shippingArea}</span>
    </div>`;
  document.getElementById('orderModal').classList.add('open');
  closeCart();
}

function closeOrderModal() { document.getElementById('orderModal').classList.remove('open'); }

function confirmOrder() {
  const subtotal = cart.reduce((s,c) => s + c.price * c.qty, 0);
  const settings = DB.get('wk_settings') || {};
  const threshold = parseFloat(settings.offerThreshold || 0);
  const isFree = threshold > 0 && subtotal >= threshold;
  const deliveryFee = isFree ? 0 : 2.000;
  const total = subtotal + deliveryFee;
  const notes = document.getElementById('orderNotes')?.value || '';
  const orderId = 'ORD-' + Date.now().toString().slice(-6);

  const order = {
    id: genId(),
    orderId,
    userId: currentUser.id,
    customerName: currentUser.name,
    customerPhone: currentUser.phone,
    customerEmail: currentUser.email,
    shippingArea: currentUser.shippingArea,
    mapLink: currentUser.mapLink || '',
    items: [...cart],
    total,
    notes,
    status: 'pending',
    statusAr: 'قيد الانتظار',
    estimatedDelivery: '',
    deliveryTime: '',
    createdAt: new Date().toISOString()
  };

  DB.push('wk_orders', order);

  // ──── إرسال إلى Firebase ──────────────────────────────
  sendOrderToFirebase(order);

  // Deduct stock
  const products = DB.getArr('wk_products');
  cart.forEach(ci => {
    const pi = products.findIndex(p => p.id === ci.id);
    if (pi !== -1) products[pi].stock = Math.max(0, products[pi].stock - ci.qty);
  });
  DB.set('wk_products', products);

  // WhatsApp message to admin
  const adminPhone = settings.whatsapp || '96895528077';
  const itemsText = cart.map(i => {
    const attrStr = Object.entries(i.attrs || {}).map(([k,v]) => `(${k}: ${v})`).join(' ');
    return `• ${i.name} × ${i.qty} ${attrStr} = ${formatPrice(i.price * i.qty)} ر.ع`;
  }).join('\n');
  const msg = encodeURIComponent(
`🛍️ *طلب جديد - ${orderId}*

👤 الاسم: ${currentUser.name}
📱 الهاتف: ${currentUser.phone}
📧 البريد: ${currentUser.email}
📍 المنطقة: ${currentUser.shippingArea}
${currentUser.mapLink ? '🗺️ الموقع: ' + currentUser.mapLink : ''}

📦 *المنتجات:*
${itemsText}

💰 *الإجمالي: ${formatPrice(total)} ر.ع*
${notes ? '\n📝 ملاحظات: ' + notes : ''}

⏰ ${new Date().toLocaleString('ar-KW')}`);

  // Clear cart
  cart = [];
  DB.set('wk_cart', cart);
  updateCartUI();

  closeOrderModal();

  // Open WhatsApp
  window.open(`https://wa.me/${adminPhone}?text=${msg}`, '_blank');

  // Redirect to order success page
  setTimeout(() => {
    window.location.href = `order-success.html?orderId=${order.id}`;
  }, 1000);
  
  showToast('تم إرسال طلبك بنجاح! 🎉', 'ok');
}

// ─── USER MENU ────────────────────────────────────────────
function showUserMenu() {
  document.getElementById('umName').textContent = currentUser.name;
  document.getElementById('umEmail').textContent = currentUser.email;
  document.getElementById('umPhone').textContent = currentUser.phone;
  document.getElementById('umArea').textContent  = currentUser.shippingArea;
  document.getElementById('userModal').classList.add('open');
}
function closeUserModal() { document.getElementById('userModal').classList.remove('open'); }

function logout() {
  DB.set('wk_currentUser', null);
  localStorage.removeItem('wk_currentUser');
  window.location.href = 'index.html';
}

// ─── SEARCH ───────────────────────────────────────────────
function filterProducts() { renderProducts(); }

// ─── HELPERS ──────────────────────────────────────────────
function scrollToProducts() {
  document.getElementById('productsSection')?.scrollIntoView({behavior:'smooth'});
}
function scrollToTop() { window.scrollTo({top:0,behavior:'smooth'}); }

function showCatMobile() {
  const pills = document.getElementById('mobileCats');
  if (!pills) return;
  pills.classList.toggle('expanded');
  pills.scrollIntoView({behavior:'smooth', block:'nearest'});
}

// ─── INIT ─────────────────────────────────────────────────
function init() {
  initUserUI();
  renderCategories();
  renderProducts();
  updateCartUI();
  updateNotifBadge();
}

// Poll for product/category updates
function updateNotifBadge() {
  if (!currentUser) return;
  const unread = DB.getArr('wk_notifications')
    .filter(n => n.userId === currentUser.id && !n.read).length;
  const prev = updateNotifBadge._prev || 0;
  ['notifBadge','notifBadgeMobile','notifBadgeModal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.textContent = unread; el.style.display = unread > 0 ? 'inline-flex' : 'none'; }
  });
  if (unread > prev) showToast(`🔔 لديك ${unread} إشعار جديد!`, 'info');
  updateNotifBadge._prev = unread;
}

setInterval(() => {
  renderCategories();
  renderProducts();
  updateNotifBadge();
}, 5000);

init();
