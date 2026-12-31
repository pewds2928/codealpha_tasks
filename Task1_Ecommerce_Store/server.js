/**
 * ShopSphere - Simple E-commerce Store
 * CodeAlpha Full Stack Development Internship - Task 1
 *
 * Stack: Node.js + Express + SQLite (built-in node:sqlite) + vanilla HTML/CSS/JS
 * Run:   npm install && npm start   ->  http://localhost:3001
 */

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3001;
const db = new DatabaseSync(path.join(__dirname, 'store.db'));
db.exec('PRAGMA foreign_keys = ON');

/* ------------------------------------------------------------------ */
/* Database schema                                                     */
/* ------------------------------------------------------------------ */
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price REAL NOT NULL,
    category TEXT NOT NULL,
    emoji TEXT NOT NULL DEFAULT '📦',
    stock INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'Processing',
    shipping_name TEXT NOT NULL,
    address TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    product_name TEXT NOT NULL,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

/* ------------------------------------------------------------------ */
/* Seed products                                                       */
/* ------------------------------------------------------------------ */
const productCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
if (productCount === 0) {
  const insert = db.prepare(
    'INSERT INTO products (name, description, price, category, emoji, stock) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const seed = [
    ['Wireless Headphones', 'Over-ear Bluetooth headphones with active noise cancellation, 40-hour battery life and a built-in microphone for clear calls.', 2499, 'Audio', '🎧', 24],
    ['Smart Watch', 'Fitness smart watch with heart-rate tracking, SpO2 sensor, sleep insights and a bright AMOLED display. Water resistant up to 5 ATM.', 3999, 'Wearables', '⌚', 18],
    ['Mechanical Keyboard', 'Compact 75% mechanical keyboard with hot-swappable tactile switches, RGB backlight and detachable USB-C cable.', 3299, 'Accessories', '⌨️', 15],
    ['Gaming Mouse', 'Lightweight 12,000 DPI wireless gaming mouse with 6 programmable buttons and up to 70 hours of battery life.', 1299, 'Accessories', '🖱️', 30],
    ['Bluetooth Speaker', 'Portable 20W speaker with deep bass, IPX7 waterproof body and 14 hours of playtime on a single charge.', 1899, 'Audio', '🔊', 22],
    ['Laptop Stand', 'Ergonomic aluminium laptop stand with six adjustable heights and a ventilated design to keep your laptop cool.', 1499, 'Accessories', '💻', 26],
    ['Coffee Maker', '5-cup drip coffee maker with a reusable filter, keep-warm plate and a compact stainless steel finish.', 2799, 'Home', '☕', 10],
    ['Everyday Backpack', 'Water-resistant 25L backpack with a padded 15.6-inch laptop sleeve, USB charging port and anti-theft pocket.', 1199, 'Lifestyle', '🎒', 20],
  ];
  for (const row of seed) insert.run(...row);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const attempt = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return attempt.length === expected.length && crypto.timingSafeEqual(attempt, expected);
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`);
}

function currentUser(req) {
  const sid = parseCookies(req).sid;
  if (!sid) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(sid);
  return row || null;
}

function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please log in to continue.' });
  req.user = user;
  next();
}

function cartPayload(userId) {
  const items = db
    .prepare(
      `SELECT c.product_id AS productId, c.quantity, p.name, p.price, p.emoji, p.category, p.stock,
              ROUND(p.price * c.quantity, 2) AS lineTotal
       FROM cart_items c JOIN products p ON p.id = c.product_id
       WHERE c.user_id = ? ORDER BY c.id`
    )
    .all(userId);
  const total = Math.round(items.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  return { items, total, count };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ------------------------------------------------------------------ */
/* Middleware                                                          */
/* ------------------------------------------------------------------ */
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------ */
/* Auth API                                                            */
/* ------------------------------------------------------------------ */
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });

  const info = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, hashPassword(password));
  const userId = Number(info.lastInsertRowid);
  createSession(res, userId);

  // Move this browser's guest cart (if any) into the new account
  if (req.body.guestCart && Array.isArray(req.body.guestCart)) {
    for (const entry of req.body.guestCart.slice(0, 50)) {
      const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(Number(entry.productId));
      const qty = Math.min(Number(entry.quantity) || 1, product ? product.stock : 0);
      if (product && qty > 0) {
        db.prepare(
          `INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
           ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = MIN(quantity + excluded.quantity, ?)`
        ).run(userId, product.id, qty, product.stock);
      }
    }
  }

  res.status(201).json({ user: { id: userId, name, email } });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  createSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
});

app.post('/api/auth/logout', (req, res) => {
  const sid = parseCookies(req).sid;
  if (sid) db.prepare('DELETE FROM sessions WHERE token = ?').run(sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.json({ user: null, cartCount: 0 });
  const { count } = cartPayload(user.id);
  res.json({ user, cartCount: count });
});

/* ------------------------------------------------------------------ */
/* Products API                                                        */
/* ------------------------------------------------------------------ */
app.get('/api/products', (req, res) => {
  const search = String(req.query.search || '').trim();
  const category = String(req.query.category || '').trim();
  const sort = String(req.query.sort || 'featured');

  let sql = 'SELECT * FROM products WHERE 1 = 1';
  const params = [];
  if (search) {
    sql += ' AND (name LIKE ? OR description LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (sort === 'price-asc') sql += ' ORDER BY price ASC';
  else if (sort === 'price-desc') sql += ' ORDER BY price DESC';
  else if (sort === 'name') sql += ' ORDER BY name COLLATE NOCASE ASC';
  else sql += ' ORDER BY id ASC';

  const products = db.prepare(sql).all(...params);
  const categories = db
    .prepare('SELECT DISTINCT category FROM products ORDER BY category')
    .all()
    .map((r) => r.category);
  res.json({ products, categories });
});

app.get('/api/products/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json({ product });
});

/* ------------------------------------------------------------------ */
/* Cart API (login required)                                           */
/* ------------------------------------------------------------------ */
app.get('/api/cart', requireAuth, (req, res) => {
  res.json(cartPayload(req.user.id));
});

app.post('/api/cart', requireAuth, (req, res) => {
  const productId = Number(req.body.productId);
  const quantity = Math.max(1, Math.floor(Number(req.body.quantity)) || 1);
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  if (product.stock < 1) return res.status(400).json({ error: 'This product is out of stock.' });

  const existing = db
    .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
    .get(req.user.id, productId);
  const nextQty = Math.min(product.stock, (existing ? existing.quantity : 0) + quantity);

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(nextQty, existing.id);
  } else {
    db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
      req.user.id,
      productId,
      nextQty
    );
  }
  res.status(201).json(cartPayload(req.user.id));
});

app.patch('/api/cart/:productId', requireAuth, (req, res) => {
  const productId = Number(req.params.productId);
  const quantity = Math.floor(Number(req.body.quantity));
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  if (!Number.isFinite(quantity) || quantity <= 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, productId);
  } else {
    const capped = Math.min(quantity, product.stock);
    const existing = db
      .prepare('SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?')
      .get(req.user.id, productId);
    if (existing) db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(capped, existing.id);
    else db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(req.user.id, productId, capped);
  }
  res.json(cartPayload(req.user.id));
});

app.delete('/api/cart/:productId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(
    req.user.id,
    Number(req.params.productId)
  );
  res.json(cartPayload(req.user.id));
});

/* ------------------------------------------------------------------ */
/* Orders API (login required)                                         */
/* ------------------------------------------------------------------ */
app.post('/api/orders', requireAuth, (req, res) => {
  const shippingName = String(req.body.name || '').trim();
  const address = String(req.body.address || '').trim();
  if (shippingName.length < 2) return res.status(400).json({ error: 'Please enter the full recipient name.' });
  if (address.length < 5) return res.status(400).json({ error: 'Please enter a complete delivery address.' });

  const cart = db
    .prepare(
      `SELECT c.product_id AS productId, c.quantity, p.name, p.price, p.stock
       FROM cart_items c JOIN products p ON p.id = c.product_id
       WHERE c.user_id = ?`
    )
    .all(req.user.id);
  if (cart.length === 0) return res.status(400).json({ error: 'Your cart is empty.' });

  for (const item of cart) {
    if (item.quantity > item.stock) {
      return res.status(400).json({ error: `Only ${item.stock} unit(s) of ${item.name} are in stock.` });
    }
  }

  const total = Math.round(cart.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100;

  db.exec('BEGIN');
  try {
    const orderId = Number(
      db
        .prepare('INSERT INTO orders (user_id, total, status, shipping_name, address) VALUES (?, ?, ?, ?, ?)')
        .run(req.user.id, total, 'Processing', shippingName, address).lastInsertRowid
    );
    for (const item of cart) {
      db.prepare(
        'INSERT INTO order_items (order_id, product_id, product_name, price, quantity) VALUES (?, ?, ?, ?, ?)'
      ).run(orderId, item.productId, item.name, item.price, item.quantity);
      db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(item.quantity, item.productId);
    }
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
    db.exec('COMMIT');
    res.status(201).json({ orderId, total, status: 'Processing' });
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Order failed:', err);
    res.status(500).json({ error: 'Could not place the order. Please try again.' });
  }
});

app.get('/api/orders', requireAuth, (req, res) => {
  const orders = db
    .prepare('SELECT id, total, status, shipping_name AS shippingName, address, created_at AS createdAt FROM orders WHERE user_id = ? ORDER BY id DESC')
    .all(req.user.id);
  const itemStmt = db.prepare('SELECT product_id AS productId, product_name AS productName, price, quantity FROM order_items WHERE order_id = ?');
  for (const order of orders) order.items = itemStmt.all(order.id);
  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  const order = db
    .prepare('SELECT id, total, status, shipping_name AS shippingName, address, created_at AS createdAt FROM orders WHERE id = ? AND user_id = ?')
    .get(Number(req.params.id), req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  order.items = db
    .prepare('SELECT product_id AS productId, product_name AS productName, price, quantity FROM order_items WHERE order_id = ?')
    .all(order.id);
  res.json({ order });
});

/* ------------------------------------------------------------------ */
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

app.listen(PORT, () => {
  console.log(`ShopSphere e-commerce store running at http://localhost:${PORT}`);
});
