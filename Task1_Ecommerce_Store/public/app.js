/* ShopSphere — shared frontend logic (vanilla JavaScript) */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = { user: null, cartCount: 0 };
let toastTimer = null;

/* ------------------------------ helpers ------------------------------ */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function money(value) {
  return '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function formatDate(sqlDate) {
  const date = new Date(String(sqlDate).replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return String(sqlDate || '');
  return date.toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

async function api(url, options = {}) {
  const opts = { credentials: 'same-origin', ...options, headers: { ...(options.headers || {}) } };
  if (opts.body !== undefined && typeof opts.body !== 'string') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  let data = {};
  try { data = await res.json(); } catch (err) { /* ignore */ }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function toast(message, type = 'ok') {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}

function updateBadge(count) {
  state.cartCount = Number(count) || 0;
  const badge = $('#cart-count');
  if (badge) badge.textContent = state.cartCount;
}

/* ------------------------------ header ------------------------------- */
function renderHeader() {
  const host = $('#site-header');
  if (!host) return;
  const page = document.body.dataset.page;
  const u = state.user;

  host.innerHTML = `
    <header class="topbar">
      <div class="container nav">
        <a class="brand" href="index.html">
          <span class="brand-mark">🛍️</span>
          <span>Shop<span class="brand-accent">Sphere</span></span>
        </a>
        <nav class="nav-links" aria-label="Main navigation">
          <a href="index.html" class="${page === 'shop' ? 'active' : ''}">Shop</a>
          <a href="cart.html" class="${page === 'cart' ? 'active' : ''}">Cart <span class="cart-badge" id="cart-count">${state.cartCount}</span></a>
          <a href="orders.html" class="${page === 'orders' ? 'active' : ''}">Orders</a>
          ${u
            ? `<span class="nav-user">Hi, ${esc(u.name.split(' ')[0])}</span>
               <button type="button" class="link-btn" id="logout-btn">Logout</button>`
            : `<a href="login.html" class="${page === 'login' ? 'active' : ''}">Login</a>
               <a class="btn btn-sm btn-primary" href="login.html?mode=register">Sign up</a>`}
        </nav>
      </div>
    </header>`;

  const logoutBtn = $('#logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch (err) { /* ignore */ }
      state.user = null;
      state.cartCount = 0;
      location.href = 'index.html';
    });
  }
}

function loginPrompt(title) {
  const back = encodeURIComponent(location.pathname.split('/').pop() + location.search);
  return `
    <div class="empty card">
      <div class="empty-emoji">🔐</div>
      <h2>${esc(title)}</h2>
      <p class="muted">Please log in to continue.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="login.html?next=${back}">Login</a>
        <a class="btn btn-ghost" href="login.html?mode=register&next=${back}">Create account</a>
      </div>
    </div>`;
}

/* ------------------------------ shop page ---------------------------- */
function productCard(p) {
  return `
    <article class="product-card">
      <a class="product-media" href="product.html?id=${p.id}" aria-label="${esc(p.name)}">
        <span>${esc(p.emoji)}</span>
      </a>
      <div class="product-body">
        <span class="tag">${esc(p.category)}</span>
        <h3><a href="product.html?id=${p.id}">${esc(p.name)}</a></h3>
        <p class="muted clamp">${esc(p.description)}</p>
        <div class="product-foot">
          <span class="price">${money(p.price)}</span>
          <button type="button" class="btn btn-sm btn-primary add-btn" data-id="${p.id}" data-name="${esc(p.name)}" ${p.stock < 1 ? 'disabled' : ''}>
            ${p.stock < 1 ? 'Out of stock' : 'Add to cart'}
          </button>
        </div>
      </div>
    </article>`;
}

function initShop() {
  const grid = $('#product-grid');
  const chips = $('#category-chips');
  const emptyEl = $('#empty-state');
  const searchInput = $('#search');
  const sortSelect = $('#sort');
  const filters = { search: '', category: '', sort: 'featured' };
  let debounceTimer = null;

  const renderChips = (categories) => {
    chips.innerHTML = ['', ...categories]
      .map((c) => `<button type="button" class="chip ${filters.category === c ? 'active' : ''}" data-cat="${esc(c)}">${c ? esc(c) : 'All products'}</button>`)
      .join('');
  };

  const load = async () => {
    emptyEl.classList.add('hidden');
    grid.innerHTML = '<div class="loading">Loading products…</div>';
    try {
      const q = new URLSearchParams();
      if (filters.search) q.set('search', filters.search);
      if (filters.category) q.set('category', filters.category);
      if (filters.sort) q.set('sort', filters.sort);
      const data = await api('/api/products?' + q.toString());
      renderChips(data.categories);
      if (!data.products.length) {
        grid.innerHTML = '';
        emptyEl.classList.remove('hidden');
        return;
      }
      grid.innerHTML = data.products.map(productCard).join('');
    } catch (err) {
      grid.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
  };

  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => { filters.search = searchInput.value.trim(); load(); }, 250);
  });
  sortSelect.addEventListener('change', () => { filters.sort = sortSelect.value; load(); });
  chips.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    filters.category = btn.dataset.cat;
    load();
  });
  grid.addEventListener('click', async (e) => {
    const btn = e.target.closest('.add-btn');
    if (!btn || btn.disabled) return;
    if (!state.user) {
      toast('Please log in first to add items to your cart.', 'warn');
      setTimeout(() => { location.href = 'login.html?next=index.html'; }, 900);
      return;
    }
    btn.disabled = true;
    try {
      const data = await api('/api/cart', { method: 'POST', body: { productId: Number(btn.dataset.id), quantity: 1 } });
      updateBadge(data.count);
      toast(`${btn.dataset.name} added to cart ✓`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  load();
}

/* ---------------------------- product page --------------------------- */
async function initProduct() {
  const wrap = $('#product-detail');
  const id = new URLSearchParams(location.search).get('id');
  if (!id) {
    wrap.innerHTML = '<div class="empty card"><h2>No product selected</h2><p class="muted">Open a product from the shop.</p><a class="btn btn-primary" href="index.html">Back to shop</a></div>';
    return;
  }
  wrap.innerHTML = '<div class="loading">Loading product…</div>';
  try {
    const { product } = await api('/api/products/' + encodeURIComponent(id));
    wrap.innerHTML = `
      <div class="detail-card card">
        <div class="detail-media"><span>${esc(product.emoji)}</span></div>
        <div class="detail-info">
          <span class="tag">${esc(product.category)}</span>
          <h1>${esc(product.name)}</h1>
          <p class="detail-desc">${esc(product.description)}</p>
          <div class="detail-price">${money(product.price)}</div>
          <p class="stock ${product.stock > 0 ? 'in' : 'out'}">${product.stock > 0 ? `In stock · ${product.stock} available` : 'Currently out of stock'}</p>
          <div class="buy-row">
            <div class="qty-picker">
              <button type="button" id="qty-minus" aria-label="Decrease quantity">−</button>
              <input id="qty-input" type="number" min="1" max="${Math.max(product.stock, 1)}" value="1" ${product.stock < 1 ? 'disabled' : ''} />
              <button type="button" id="qty-plus" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn btn-primary" id="detail-add" ${product.stock < 1 ? 'disabled' : ''}>
              ${product.stock < 1 ? 'Out of stock' : 'Add to cart'}
            </button>
          </div>
          <ul class="perks">
            <li>Free delivery on every order</li>
            <li>30-day easy replacement</li>
            <li>Secure checkout & order tracking</li>
          </ul>
        </div>
      </div>`;

    const qtyInput = $('#qty-input');
    const clampQty = () => {
      const max = Math.max(1, product.stock);
      let value = Math.floor(Number(qtyInput.value)) || 1;
      value = Math.min(Math.max(value, 1), max);
      qtyInput.value = value;
      return value;
    };
    $('#qty-minus').addEventListener('click', () => { qtyInput.value = clampQty() - 1; clampQty(); });
    $('#qty-plus').addEventListener('click', () => { qtyInput.value = clampQty() + 1; clampQty(); });
    qtyInput.addEventListener('change', clampQty);

    $('#detail-add').addEventListener('click', async (e) => {
      if (!state.user) {
        toast('Please log in first to add items to your cart.', 'warn');
        setTimeout(() => { location.href = `login.html?next=${encodeURIComponent('product.html?id=' + product.id)}`; }, 900);
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const data = await api('/api/cart', { method: 'POST', body: { productId: product.id, quantity: clampQty() } });
        updateBadge(data.count);
        toast(`${product.name} added to cart ✓`);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  } catch (err) {
    wrap.innerHTML = `<div class="empty card"><h2>Product not found</h2><p class="muted">${esc(err.message)}</p><a class="btn btn-primary" href="index.html">Back to shop</a></div>`;
  }
}

/* ------------------------------ cart page ---------------------------- */
function cartRow(item) {
  return `
    <div class="cart-row" data-id="${item.productId}">
      <div class="cart-item-info">
        <span class="mini-media">${esc(item.emoji)}</span>
        <div>
          <a class="cart-name" href="product.html?id=${item.productId}">${esc(item.name)}</a>
          <div class="muted small">${money(item.price)} each</div>
        </div>
      </div>
      <div class="qty-picker small">
        <button type="button" data-action="dec" aria-label="Decrease quantity">−</button>
        <span class="qty-value">${item.quantity}</span>
        <button type="button" data-action="inc" aria-label="Increase quantity">+</button>
      </div>
      <div class="cart-line-total">${money(item.lineTotal)}</div>
      <button type="button" class="remove-btn" data-action="remove" title="Remove item" aria-label="Remove ${esc(item.name)}">✕</button>
    </div>`;
}

function initCart() {
  const root = $('#cart-root');
  if (!state.user) {
    root.innerHTML = loginPrompt('Your cart is waiting');
    return;
  }

  let cart = null;

  const renderCart = (data) => {
    cart = data;
    if (!data.items.length) {
      root.innerHTML = `
        <div class="empty card">
          <div class="empty-emoji">🛒</div>
          <h2>Your cart is empty</h2>
          <p class="muted">Add a few products and they will show up here.</p>
          <a class="btn btn-primary" href="index.html">Browse products</a>
        </div>`;
      return;
    }
    root.innerHTML = `
      <div class="cart-layout">
        <section class="cart-items card" aria-label="Cart items">
          ${data.items.map(cartRow).join('')}
        </section>
        <aside class="summary card">
          <h2>Order summary</h2>
          <div class="sum-row"><span>Items (${data.count})</span><span>${money(data.total)}</span></div>
          <div class="sum-row"><span>Delivery</span><span class="free">Free</span></div>
          <div class="sum-row total"><span>Total</span><span>${money(data.total)}</span></div>
          <form id="checkout-form" class="checkout-form">
            <h3>Delivery details</h3>
            <label>Full name
              <input id="ship-name" type="text" value="${esc(state.user.name)}" required />
            </label>
            <label>Delivery address
              <textarea id="ship-address" rows="3" placeholder="House no., street, city, state, PIN code" required></textarea>
            </label>
            <button class="btn btn-primary btn-block" type="submit" id="place-order-btn">Place order · ${money(data.total)}</button>
          </form>
        </aside>
      </div>`;
  };

  const loadCart = async () => {
    root.innerHTML = '<div class="loading">Loading your cart…</div>';
    try {
      const data = await api('/api/cart');
      updateBadge(data.count);
      renderCart(data);
    } catch (err) {
      root.innerHTML = `<div class="empty card">${esc(err.message)}</div>`;
    }
  };

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !cart) return;
    const row = btn.closest('.cart-row');
    if (!row) return;
    const productId = Number(row.dataset.id);
    const item = cart.items.find((i) => i.productId === productId);
    if (!item) return;
    const action = btn.dataset.action;
    btn.disabled = true;
    try {
      let data;
      if (action === 'remove') {
        data = await api('/api/cart/' + productId, { method: 'DELETE' });
      } else {
        const quantity = item.quantity + (action === 'inc' ? 1 : -1);
        data = await api('/api/cart/' + productId, { method: 'PATCH', body: { quantity } });
      }
      updateBadge(data.count);
      renderCart(data);
      if (action === 'remove') toast(`${item.name} removed from cart.`);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  root.addEventListener('submit', async (e) => {
    if (e.target.id !== 'checkout-form') return;
    e.preventDefault();
    const name = $('#ship-name').value.trim();
    const address = $('#ship-address').value.trim();
    const btn = $('#place-order-btn');
    btn.disabled = true;
    btn.textContent = 'Placing order…';
    try {
      const order = await api('/api/orders', { method: 'POST', body: { name, address } });
      updateBadge(0);
      root.innerHTML = `
        <div class="empty card">
          <div class="empty-emoji">🎉</div>
          <h2>Order placed successfully!</h2>
          <p class="muted">Order #${order.orderId} is ${esc(order.status)}. Total: <strong>${money(order.total)}</strong>.</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="orders.html">View my orders</a>
            <a class="btn btn-ghost" href="index.html">Continue shopping</a>
          </div>
        </div>`;
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = `Place order · ${money(cart ? cart.total : 0)}`;
    }
  });

  loadCart();
}

/* ----------------------------- orders page --------------------------- */
function orderCard(order) {
  return `
    <article class="order-card card">
      <div class="order-head">
        <div>
          <h3>Order #${order.id}</h3>
          <p class="muted small">${esc(formatDate(order.createdAt))}</p>
        </div>
        <span class="status-badge">${esc(order.status)}</span>
      </div>
      <div class="order-items">
        ${order.items.map((item) => `
          <div class="order-item">
            <span>${esc(item.productName)} <span class="muted">× ${item.quantity}</span></span>
            <span>${money(item.price * item.quantity)}</span>
          </div>`).join('')}
      </div>
      <div class="order-foot">
        <div class="muted small"><strong>Deliver to:</strong> ${esc(order.shippingName)} — ${esc(order.address)}</div>
        <div class="order-total">Total: ${money(order.total)}</div>
      </div>
    </article>`;
}

async function initOrders() {
  const root = $('#orders-root');
  if (!state.user) {
    root.innerHTML = loginPrompt('Log in to see your orders');
    return;
  }
  root.innerHTML = '<div class="loading">Loading your orders…</div>';
  try {
    const { orders } = await api('/api/orders');
    if (!orders.length) {
      root.innerHTML = `
        <div class="empty card">
          <div class="empty-emoji">📦</div>
          <h2>No orders yet</h2>
          <p class="muted">When you place an order it will appear here.</p>
          <a class="btn btn-primary" href="index.html">Start shopping</a>
        </div>`;
      return;
    }
    root.innerHTML = `<div class="orders-list">${orders.map(orderCard).join('')}</div>`;
  } catch (err) {
    root.innerHTML = `<div class="empty card">${esc(err.message)}</div>`;
  }
}

/* ------------------------------ login page --------------------------- */
function initLogin() {
  const params = new URLSearchParams(location.search);
  const loginForm = $('#login-form');
  const registerForm = $('#register-form');
  const tabLogin = $('#tab-login');
  const tabRegister = $('#tab-register');

  const setMode = (mode) => {
    const register = mode === 'register';
    loginForm.classList.toggle('hidden', register);
    registerForm.classList.toggle('hidden', !register);
    tabLogin.classList.toggle('active', !register);
    tabRegister.classList.toggle('active', register);
  };
  tabLogin.addEventListener('click', () => setMode('login'));
  tabRegister.addEventListener('click', () => setMode('register'));
  setMode(params.get('mode') === 'register' ? 'register' : 'login');

  const redirectAfterAuth = () => {
    const next = params.get('next');
    if (next && !next.includes('://') && !next.startsWith('//')) location.href = next;
    else location.href = 'index.html';
  };

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email: $('#login-email').value.trim(), password: $('#login-password').value },
      });
      state.user = data.user;
      toast('Logged in successfully ✓');
      setTimeout(redirectAfterAuth, 400);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: {
          name: $('#register-name').value.trim(),
          email: $('#register-email').value.trim(),
          password: $('#register-password').value,
        },
      });
      state.user = data.user;
      toast('Account created ✓');
      setTimeout(redirectAfterAuth, 400);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

/* -------------------------------- boot ------------------------------- */
async function boot() {
  try {
    const me = await api('/api/auth/me');
    state.user = me.user;
    state.cartCount = me.cartCount || 0;
  } catch (err) {
    state.user = null;
  }
  renderHeader();

  const page = document.body.dataset.page;
  if (page === 'shop') initShop();
  else if (page === 'product') initProduct();
  else if (page === 'cart') initCart();
  else if (page === 'orders') initOrders();
  else if (page === 'login') initLogin();
}

document.addEventListener('DOMContentLoaded', boot);
