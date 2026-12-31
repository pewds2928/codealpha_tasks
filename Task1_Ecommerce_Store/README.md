# Task 1 — ShopSphere: Simple E-commerce Store

CodeAlpha Full Stack Development Internship — **Task 1**.

A full stack e-commerce store built with **HTML, CSS, JavaScript** on the frontend and **Node.js, Express.js, SQLite** on the backend.

## Features

- Product listings with search, category filter and sorting
- Product details page for every product
- Shopping cart (add, update quantity, remove) with live totals
- User registration and login (passwords hashed with scrypt, HTTP-only session cookies)
- Order processing / checkout with stock check, order items and stock update
- Order history for each user
- SQLite database storing users, products, cart items, orders and order items
- Responsive, mobile-friendly UI

## Tech Stack

| Layer | Tools |
| --- | --- |
| Frontend | HTML5, CSS3, Vanilla JavaScript (`public/`) |
| Backend | Node.js, Express.js (`server.js`) |
| Database | SQLite via Node's built-in `node:sqlite` (`store.db`) |
| Auth | scrypt password hashing + server-side sessions in SQLite |

## Getting Started

Requires **Node.js 22.5 or newer** (uses the built-in `node:sqlite` module).

```bash
npm install
npm start
```

Open **http://localhost:3001** in your browser.

The database file `store.db` is created and seeded with 8 demo products on first run.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create a new account |
| POST | `/api/auth/login` | Log in and start a session |
| POST | `/api/auth/logout` | End the session |
| GET | `/api/auth/me` | Current user + cart count |
| GET | `/api/products` | List products (`search`, `category`, `sort`) |
| GET | `/api/products/:id` | Product details |
| GET | `/api/cart` | Logged-in user's cart |
| POST | `/api/cart` | Add a product to the cart |
| PATCH | `/api/cart/:productId` | Change item quantity |
| DELETE | `/api/cart/:productId` | Remove an item |
| POST | `/api/orders` | Place an order (checks stock, clears cart) |
| GET | `/api/orders` | Order history |
| GET | `/api/orders/:id` | Single order details |

## Project Structure

```
Task1_Ecommerce_Store/
├── server.js          # Express server + REST API + SQLite database
├── public/
│   ├── index.html     # Home: product listings
│   ├── product.html   # Product details page
│   ├── cart.html      # Shopping cart + checkout
│   ├── orders.html    # Order history
│   ├── login.html     # Login / Register
│   ├── style.css      # Styles
│   └── app.js         # Frontend logic (API calls + DOM rendering)
├── package.json
└── README.md
```
