/**
 * CircleUp - Social Media Platform
 * CodeAlpha Full Stack Development Internship - Task 2
 *
 * Features: user profiles, posts & comments, like / follow system, auth.
 * Stack: Node.js + Express + SQLite (built-in node:sqlite) + vanilla HTML/CSS/JS
 * Run:   npm install && npm start   ->  http://localhost:3002
 */

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3002;
const db = new DatabaseSync(path.join(__dirname, 'social.db'));
db.exec('PRAGMA foreign_keys = ON');

/* ------------------------------------------------------------------ */
/* Database schema                                                     */
/* ------------------------------------------------------------------ */
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS likes (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (post_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (follower_id, following_id),
    CHECK (follower_id <> following_id)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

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
  return (
    db
      .prepare(
        `SELECT u.id, u.name, u.username, u.email, u.bio
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`
      )
      .get(sid) || null
  );
}

function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please log in to continue.' });
  req.user = user;
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

/* ------------------------------------------------------------------ */
/* Seed demo content (only on first run)                               */
/* ------------------------------------------------------------------ */
const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (userCount === 0) {
  const demoHash = hashPassword('demo1234');
  const addUser = db.prepare('INSERT INTO users (name, username, email, password_hash, bio) VALUES (?, ?, ?, ?, ?)');
  const aarav = Number(addUser.run('Aarav Mehta', 'aarav_codes', 'aarav@example.com', demoHash, 'Frontend developer. Building things for the web, one side project at a time. #buildinpublic').lastInsertRowid);
  const meera = Number(addUser.run('Meera Kapoor', 'meera_design', 'meera@example.com', demoHash, 'UI/UX designer · CSS enthusiast · I love clean layouts and good coffee ☕').lastInsertRowid);
  const rohan = Number(addUser.run('Rohan Verma', 'rohanbuilds', 'rohan@example.com', demoHash, 'Backend learner. Node.js, APIs and databases. Weekend project addict.').lastInsertRowid);

  const addPost = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)');
  const p1 = Number(addPost.run(aarav, 'Just finished a mini e-commerce store with Express and SQLite. Products, cart, login and real order processing — all working! #buildinpublic').lastInsertRowid);
  const p2 = Number(addPost.run(meera, 'Design tip: consistent spacing makes even simple UIs feel polished. What is your favourite CSS trick? ✨').lastInsertRowid);
  const p3 = Number(addPost.run(rohan, 'Weekend project: a tiny social app with posts, comments, likes and follows. Feedback is welcome!').lastInsertRowid);

  const addLike = db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)');
  addLike.run(p1, meera);
  addLike.run(p1, rohan);
  addLike.run(p2, aarav);
  addLike.run(p3, aarav);

  const addComment = db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)');
  addComment.run(p1, rohan, 'Clean! Which database did you use?');
  addComment.run(p1, aarav, 'SQLite via node:sqlite — zero setup. 😎');
  addComment.run(p2, meera, 'Mine is clamp() for responsive text.');

  const addFollow = db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)');
  addFollow.run(aarav, meera);
  addFollow.run(meera, aarav);
  addFollow.run(rohan, aarav);
  addFollow.run(rohan, meera);
  addFollow.run(aarav, rohan);
}

/* ------------------------------------------------------------------ */
/* Middleware                                                          */
/* ------------------------------------------------------------------ */
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------ */
/* Helpers for post / user responses                                   */
/* ------------------------------------------------------------------ */
function postRows(viewerId, username) {
  let sql = `
    SELECT p.id, p.content, p.created_at AS createdAt,
           u.id AS authorId, u.name AS authorName, u.username AS authorUsername,
           (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likeCount,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS commentCount,
           EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS likedByMe
    FROM posts p JOIN users u ON u.id = p.user_id`;
  const params = [viewerId || 0];
  if (username) {
    sql += ' WHERE u.username = ?';
    params.push(username);
  }
  sql += ' ORDER BY p.id DESC LIMIT 100';
  return db.prepare(sql).all(...params).map((p) => ({ ...p, likedByMe: !!p.likedByMe }));
}

function getPost(id, viewerId) {
  const sql = `
    SELECT p.id, p.content, p.created_at AS createdAt,
           u.id AS authorId, u.name AS authorName, u.username AS authorUsername,
           (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likeCount,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS commentCount,
           EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) AS likedByMe
    FROM posts p JOIN users u ON u.id = p.user_id
    WHERE p.id = ?`;
  const row = db.prepare(sql).get(viewerId || 0, id);
  return row ? { ...row, likedByMe: !!row.likedByMe } : null;
}

function commentRows(postId) {
  return db
    .prepare(
      `SELECT c.id, c.content, c.created_at AS createdAt,
              u.id AS authorId, u.name AS authorName, u.username AS authorUsername
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? ORDER BY c.id ASC`
    )
    .all(postId);
}

function followerCount(userId) {
  return db.prepare('SELECT COUNT(*) AS c FROM follows WHERE following_id = ?').get(userId).c;
}

/* ------------------------------------------------------------------ */
/* Auth API                                                            */
/* ------------------------------------------------------------------ */
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (name.length < 2) return res.status(400).json({ error: 'Please enter your full name.' });
  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'Username must be 3–20 characters (letters, numbers or underscore).' });
  }
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const info = db
    .prepare('INSERT INTO users (name, username, email, password_hash) VALUES (?, ?, ?, ?)')
    .run(name, username, email, hashPassword(password));
  const userId = Number(info.lastInsertRowid);
  createSession(res, userId);
  res.status(201).json({ user: { id: userId, name, username, email, bio: '' } });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  createSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, username: user.username, email: user.email, bio: user.bio } });
});

app.post('/api/auth/logout', (req, res) => {
  const sid = parseCookies(req).sid;
  if (sid) db.prepare('DELETE FROM sessions WHERE token = ?').run(sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.json({ user: null });
  res.json({ user });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const bio = String(req.body.bio || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  if (bio.length > 160) return res.status(400).json({ error: 'Bio must be 160 characters or fewer.' });
  db.prepare('UPDATE users SET name = ?, bio = ? WHERE id = ?').run(name, bio, req.user.id);
  res.json({ user: { ...req.user, name, bio } });
});

/* ------------------------------------------------------------------ */
/* Posts API                                                           */
/* ------------------------------------------------------------------ */
app.get('/api/posts', (req, res) => {
  const viewer = currentUser(req);
  const username = req.query.username ? String(req.query.username).trim() : null;
  res.json({ posts: postRows(viewer ? viewer.id : 0, username) });
});

app.post('/api/posts', requireAuth, (req, res) => {
  const content = String(req.body.content || '').trim();
  if (content.length < 1) return res.status(400).json({ error: 'Write something before posting.' });
  if (content.length > 500) return res.status(400).json({ error: 'A post can be at most 500 characters.' });
  const info = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)').run(req.user.id, content);
  res.status(201).json({ post: getPost(Number(info.lastInsertRowid), req.user.id) });
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(req.params.id));
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.user_id !== req.user.id) return res.status(403).json({ error: 'You can only delete your own posts.' });
  db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
  res.json({ ok: true });
});

app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const existing = db.prepare('SELECT 1 FROM likes WHERE post_id = ? AND user_id = ?').get(postId, req.user.id);
  if (existing) {
    db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(postId, req.user.id);
  } else {
    db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)').run(postId, req.user.id);
  }
  const likeCount = db.prepare('SELECT COUNT(*) AS c FROM likes WHERE post_id = ?').get(postId).c;
  res.json({ liked: !existing, likeCount });
});

app.get('/api/posts/:id/comments', (req, res) => {
  const postId = Number(req.params.id);
  if (!db.prepare('SELECT id FROM posts WHERE id = ?').get(postId)) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  res.json({ comments: commentRows(postId) });
});

app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  if (!db.prepare('SELECT id FROM posts WHERE id = ?').get(postId)) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  const content = String(req.body.content || '').trim();
  if (content.length < 1) return res.status(400).json({ error: 'Write a comment first.' });
  if (content.length > 300) return res.status(400).json({ error: 'A comment can be at most 300 characters.' });

  const info = db
    .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
    .run(postId, req.user.id, content);
  const comment = db
    .prepare(
      `SELECT c.id, c.content, c.created_at AS createdAt,
              u.id AS authorId, u.name AS authorName, u.username AS authorUsername
       FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`
    )
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ comment });
});

/* ------------------------------------------------------------------ */
/* Users API                                                           */
/* ------------------------------------------------------------------ */
app.get('/api/users/suggestions', (req, res) => {
  const viewer = currentUser(req);
  const viewerId = viewer ? viewer.id : 0;
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.username, u.bio,
              (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followerCount
       FROM users u
       WHERE u.id <> ?
         AND u.id NOT IN (SELECT following_id FROM follows WHERE follower_id = ?)
       ORDER BY followerCount DESC, u.id ASC
       LIMIT 3`
    )
    .all(viewerId, viewerId);
  res.json({ users: rows });
});

app.get('/api/users/:username', (req, res) => {
  const viewer = currentUser(req);
  const user = db
    .prepare('SELECT id, name, username, bio, created_at AS createdAt FROM users WHERE username = ?')
    .get(String(req.params.username).toLowerCase());
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const viewerId = viewer ? viewer.id : 0;
  const postCount = db.prepare('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?').get(user.id).c;
  const followerCountValue = followerCount(user.id);
  const followingCount = db.prepare('SELECT COUNT(*) AS c FROM follows WHERE follower_id = ?').get(user.id).c;
  const isFollowing = viewer
    ? !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(viewer.id, user.id)
    : false;

  res.json({
    profile: {
      ...user,
      postCount,
      followerCount: followerCountValue,
      followingCount,
      isFollowing,
      isMe: !!viewer && viewer.id === user.id,
    },
    posts: postRows(viewerId, user.username),
  });
});

app.post('/api/users/:username/follow', requireAuth, (req, res) => {
  const target = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(String(req.params.username).toLowerCase());
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot follow yourself.' });

  const existing = db
    .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
    .get(req.user.id, target.id);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user.id, target.id);
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(req.user.id, target.id);
  }
  res.json({ following: !existing, followerCount: followerCount(target.id) });
});

/* ------------------------------------------------------------------ */
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

app.listen(PORT, () => {
  console.log(`CircleUp social media platform running at http://localhost:${PORT}`);
});
