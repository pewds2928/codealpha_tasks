/**
 * TaskFlow - Project Management Tool
 * CodeAlpha Full Stack Development Internship - Task 3
 *
 * Features: group projects, project boards, task cards, assign tasks,
 *           comments inside tasks, auth.
 * Stack: Node.js + Express + SQLite (built-in node:sqlite) + vanilla HTML/CSS/JS
 * Run:   npm install && npm start   ->  http://localhost:3003
 */

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = process.env.PORT || 3003;
const db = new DatabaseSync(path.join(__dirname, 'projects.db'));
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

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'indigo',
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS project_members (
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
    due_date TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
        `SELECT u.id, u.name, u.email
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
const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const COLORS = ['indigo', 'emerald', 'rose', 'amber', 'sky', 'violet'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function datePlus(days) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

function membership(projectId, userId) {
  return db.prepare('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId) || null;
}

function requireMember(req, res, next) {
  const projectId = Number(req.params.id);
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  const mem = membership(projectId, req.user.id);
  if (!mem) return res.status(403).json({ error: 'You are not a member of this project.' });
  req.project = project;
  req.membership = mem;
  next();
}

/* ------------------------------------------------------------------ */
/* Seed demo content (only on first run)                               */
/* ------------------------------------------------------------------ */
if (db.prepare('SELECT COUNT(*) AS c FROM users').get().c === 0) {
  const demoHash = hashPassword('demo1234');
  const addUser = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
  const demo = Number(addUser.run('Demo Manager', 'demo@taskflow.app', demoHash).lastInsertRowid);
  const priya = Number(addUser.run('Priya Sharma', 'priya@taskflow.app', demoHash).lastInsertRowid);
  const rahul = Number(addUser.run('Rahul Nair', 'rahul@taskflow.app', demoHash).lastInsertRowid);
  const sneha = Number(addUser.run('Sneha Patel', 'sneha@taskflow.app', demoHash).lastInsertRowid);

  const addProject = db.prepare('INSERT INTO projects (name, description, color, owner_id) VALUES (?, ?, ?, ?)');
  const addMember = db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)');
  const addTask = db.prepare(
    `INSERT INTO tasks (project_id, title, description, status, priority, assigned_to, due_date, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const addComment = db.prepare('INSERT INTO task_comments (task_id, user_id, content) VALUES (?, ?, ?)');

  /* --- Project 1: Website Redesign --- */
  const p1 = Number(
    addProject.run('Website Redesign', 'Revamp the marketing website with a fresh look, faster pages and clearer messaging.', 'indigo', demo).lastInsertRowid
  );
  addMember.run(p1, demo, 'owner');
  addMember.run(p1, priya, 'member');
  addMember.run(p1, rahul, 'member');
  addMember.run(p1, sneha, 'member');

  const t1 = Number(addTask.run(p1, 'Design new landing page', 'Create desktop and mobile mockups for the hero, features and pricing sections.', 'doing', 'high', priya, datePlus(3), demo).lastInsertRowid);
  addTask.run(p1, 'Set up project repository', 'Initialise the repo, add README, linting and the base folder structure.', 'done', 'medium', rahul, datePlus(-2), demo);
  const t3 = Number(addTask.run(p1, 'Write product copy', 'Draft headlines and section copy for every block on the landing page.', 'todo', 'medium', sneha, datePlus(5), demo).lastInsertRowid);
  addTask.run(p1, 'Build responsive navigation', 'Mobile-first navbar with dropdown menu and scroll-aware header.', 'todo', 'high', rahul, datePlus(2), priya);
  addTask.run(p1, 'Plan usability testing', 'Prepare five user tasks and a short feedback form for the test session.', 'todo', 'low', null, datePlus(7), demo);

  addComment.run(t1, demo, 'Love the hero direction! Please share the mobile version too.');
  addComment.run(t1, priya, 'Thanks! I will upload the mobile frames by tomorrow evening.');

  /* --- Project 2: Mobile App Launch --- */
  const p2 = Number(
    addProject.run('Mobile App Launch', 'Coordinate the launch checklist for the Android and iOS release.', 'emerald', demo).lastInsertRowid
  );
  addMember.run(p2, demo, 'owner');
  addMember.run(p2, rahul, 'member');
  addMember.run(p2, sneha, 'member');

  const t6 = Number(addTask.run(p2, 'Finalise onboarding flow', 'Review the three-step onboarding screens and sign off on the final copy.', 'doing', 'high', sneha, datePlus(4), demo).lastInsertRowid);
  addTask.run(p2, 'Prepare launch checklist', 'Store listing, screenshots, release notes and rollout schedule.', 'todo', 'medium', rahul, datePlus(9), demo);
  addComment.run(t6, sneha, 'Copy is ready for review — tagging the last two screens as drafts.');
}

/* ------------------------------------------------------------------ */
/* Middleware                                                          */
/* ------------------------------------------------------------------ */
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------ */
/* Serialisation helpers                                               */
/* ------------------------------------------------------------------ */
function taskSelect() {
  return `
    SELECT t.id, t.project_id AS projectId, t.title, t.description, t.status, t.priority,
           t.assigned_to AS assignedTo, u.name AS assigneeName, u.email AS assigneeEmail,
           t.due_date AS dueDate, t.created_by AS createdBy, t.created_at AS createdAt, t.updated_at AS updatedAt,
           (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS commentCount
    FROM tasks t LEFT JOIN users u ON u.id = t.assigned_to`;
}

function getTask(id) {
  return db.prepare(taskSelect() + ' WHERE t.id = ?').get(id) || null;
}

function projectMembers(projectId) {
  return db
    .prepare(
      `SELECT u.id, u.name, u.email, pm.role
       FROM project_members pm JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ? ORDER BY pm.role = 'owner' DESC, u.name ASC`
    )
    .all(projectId);
}

function projectCounts(projectId) {
  const rows = db
    .prepare('SELECT status, COUNT(*) AS c FROM tasks WHERE project_id = ? GROUP BY status')
    .all(projectId);
  const counts = { todo: 0, doing: 0, done: 0, total: 0 };
  for (const row of rows) {
    counts[row.status] = row.c;
    counts.total += row.c;
  }
  return counts;
}

function commentRows(taskId) {
  return db
    .prepare(
      `SELECT c.id, c.content, c.created_at AS createdAt,
              u.id AS authorId, u.name AS authorName, u.email AS authorEmail
       FROM task_comments c JOIN users u ON u.id = c.user_id
       WHERE c.task_id = ? ORDER BY c.id ASC`
    )
    .all(taskId);
}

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
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const info = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, hashPassword(password));
  const userId = Number(info.lastInsertRowid);
  createSession(res, userId);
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
  res.json({ user });
});

/* ------------------------------------------------------------------ */
/* Projects API                                                        */
/* ------------------------------------------------------------------ */
app.get('/api/projects', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.description, p.color, p.owner_id AS ownerId, p.created_at AS createdAt, pm.role
       FROM projects p JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
       ORDER BY p.id DESC`
    )
    .all(req.user.id);

  const projects = rows.map((p) => ({
    ...p,
    counts: projectCounts(p.id),
    members: projectMembers(p.id).map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role })),
  }));
  res.json({ projects });
});

app.post('/api/projects', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Project name must be at least 2 characters.' });
  if (name.length > 80) return res.status(400).json({ error: 'Project name must be 80 characters or fewer.' });
  if (description.length > 500) return res.status(400).json({ error: 'Description must be 500 characters or fewer.' });

  const color = COLORS.includes(req.body.color) ? req.body.color : COLORS[Math.floor(Math.random() * COLORS.length)];
  const emails = Array.isArray(req.body.members)
    ? req.body.members
    : String(req.body.members || '').split(/[\s,;]+/);

  const info = db
    .prepare('INSERT INTO projects (name, description, color, owner_id) VALUES (?, ?, ?, ?)')
    .run(name, description, color, req.user.id);
  const projectId = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(projectId, req.user.id, 'owner');

  const skipped = [];
  const added = [];
  for (const raw of emails) {
    const email = String(raw || '').trim().toLowerCase();
    if (!email || email === req.user.email.toLowerCase()) continue;
    const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email);
    if (!user) { skipped.push(email); continue; }
    const exists = membership(projectId, user.id);
    if (exists) continue;
    db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(projectId, user.id, 'member');
    added.push({ id: user.id, name: user.name, email: user.email });
  }

  res.status(201).json({
    project: { id: projectId, name, description, color, ownerId: req.user.id, role: 'owner' },
    added,
    skipped,
  });
});

app.get('/api/projects/:id', requireAuth, requireMember, (req, res) => {
  const p = req.project;
  const tasks = db.prepare(taskSelect() + ' WHERE t.project_id = ? ORDER BY t.id ASC').all(p.id);
  res.json({
    project: {
      id: p.id,
      name: p.name,
      description: p.description,
      color: p.color,
      ownerId: p.owner_id,
      createdAt: p.created_at,
      role: req.membership.role,
    },
    members: projectMembers(p.id),
    counts: projectCounts(p.id),
    tasks,
  });
});

app.post('/api/projects/:id/members', requireAuth, requireMember, (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'No TaskFlow account uses that email yet. Ask them to sign up first.' });
  if (membership(req.project.id, user.id)) {
    return res.status(409).json({ error: 'That person is already a member of this project.' });
  }
  db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(req.project.id, user.id, 'member');
  res.status(201).json({ member: { id: user.id, name: user.name, email: user.email, role: 'member' } });
});

app.delete('/api/projects/:id', requireAuth, requireMember, (req, res) => {
  if (req.membership.role !== 'owner') {
    return res.status(403).json({ error: 'Only the project owner can delete this project.' });
  }
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.project.id);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Tasks API                                                           */
/* ------------------------------------------------------------------ */
app.post('/api/projects/:id/tasks', requireAuth, requireMember, (req, res) => {
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  const status = STATUSES.includes(req.body.status) ? req.body.status : 'todo';
  const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'medium';
  const assignedTo = req.body.assignedTo ? Number(req.body.assignedTo) : null;
  const dueDate = req.body.dueDate ? String(req.body.dueDate).trim() : null;

  if (title.length < 1) return res.status(400).json({ error: 'Task title is required.' });
  if (title.length > 120) return res.status(400).json({ error: 'Task title must be 120 characters or fewer.' });
  if (description.length > 1000) return res.status(400).json({ error: 'Description must be 1000 characters or fewer.' });
  if (assignedTo !== null && !membership(req.project.id, assignedTo)) {
    return res.status(400).json({ error: 'You can only assign tasks to members of this project.' });
  }
  if (dueDate !== null && !isValidDate(dueDate)) {
    return res.status(400).json({ error: 'Due date must be a valid date (YYYY-MM-DD).' });
  }

  const info = db
    .prepare(
      `INSERT INTO tasks (project_id, title, description, status, priority, assigned_to, due_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(req.project.id, title, description, status, priority, assignedTo, dueDate, req.user.id);
  res.status(201).json({ task: getTask(Number(info.lastInsertRowid)) });
});

app.get('/api/tasks/:id', requireAuth, (req, res) => {
  const task = getTask(Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!membership(task.projectId, req.user.id)) return res.status(403).json({ error: 'You are not a member of this project.' });
  res.json({ task, comments: commentRows(task.id), projectId: task.projectId });
});

app.patch('/api/tasks/:id', requireAuth, (req, res) => {
  const task = getTask(Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!membership(task.projectId, req.user.id)) return res.status(403).json({ error: 'You are not a member of this project.' });

  const body = req.body || {};
  const next = {
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assignedTo: task.assignedTo,
    dueDate: task.dueDate,
  };

  if (body.title !== undefined) {
    next.title = String(body.title).trim();
    if (!next.title) return res.status(400).json({ error: 'Task title is required.' });
    if (next.title.length > 120) return res.status(400).json({ error: 'Task title must be 120 characters or fewer.' });
  }
  if (body.description !== undefined) {
    next.description = String(body.description).trim();
    if (next.description.length > 1000) return res.status(400).json({ error: 'Description must be 1000 characters or fewer.' });
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return res.status(400).json({ error: 'Invalid task status.' });
    next.status = body.status;
  }
  if (body.priority !== undefined) {
    if (!PRIORITIES.includes(body.priority)) return res.status(400).json({ error: 'Invalid task priority.' });
    next.priority = body.priority;
  }
  if (body.assignedTo !== undefined) {
    if (body.assignedTo === null || body.assignedTo === '') {
      next.assignedTo = null;
    } else {
      const assignee = Number(body.assignedTo);
      if (!membership(task.projectId, assignee)) {
        return res.status(400).json({ error: 'You can only assign tasks to members of this project.' });
      }
      next.assignedTo = assignee;
    }
  }
  if (body.dueDate !== undefined) {
    if (body.dueDate === null || body.dueDate === '') {
      next.dueDate = null;
    } else {
      const dueDate = String(body.dueDate).trim();
      if (!isValidDate(dueDate)) return res.status(400).json({ error: 'Due date must be a valid date (YYYY-MM-DD).' });
      next.dueDate = dueDate;
    }
  }

  db.prepare(
    `UPDATE tasks
     SET title = ?, description = ?, status = ?, priority = ?, assigned_to = ?, due_date = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(next.title, next.description, next.status, next.priority, next.assignedTo, next.dueDate, task.id);

  res.json({ task: getTask(task.id) });
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!membership(task.project_id, req.user.id)) return res.status(403).json({ error: 'You are not a member of this project.' });
  db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Task comments API                                                   */
/* ------------------------------------------------------------------ */
app.post('/api/tasks/:id/comments', requireAuth, (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!membership(task.project_id, req.user.id)) return res.status(403).json({ error: 'You are not a member of this project.' });

  const content = String(req.body.content || '').trim();
  if (content.length < 1) return res.status(400).json({ error: 'Write a comment first.' });
  if (content.length > 500) return res.status(400).json({ error: 'A comment can be at most 500 characters.' });

  const info = db
    .prepare('INSERT INTO task_comments (task_id, user_id, content) VALUES (?, ?, ?)')
    .run(task.id, req.user.id, content);
  const comment = db
    .prepare(
      `SELECT c.id, c.content, c.created_at AS createdAt,
              u.id AS authorId, u.name AS authorName, u.email AS authorEmail
       FROM task_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`
    )
    .get(Number(info.lastInsertRowid));
  res.status(201).json({ comment });
});

/* ------------------------------------------------------------------ */
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));

app.listen(PORT, () => {
  console.log(`TaskFlow project management tool running at http://localhost:${PORT}`);
});
