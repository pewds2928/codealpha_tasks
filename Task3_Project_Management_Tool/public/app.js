/* TaskFlow — shared frontend logic (vanilla JavaScript) */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  user: null,
  projectId: null,
  project: null,
  members: [],
  tasks: [],
  draggingTaskId: null,
  currentTaskId: null,
};
let toastTimer = null;
let suppressCardClick = false;

const PROJECT_COLORS = {
  indigo: '#6366f1', emerald: '#10b981', rose: '#f43f5e',
  amber: '#f59e0b', sky: '#0ea5e9', violet: '#8b5cf6',
};
const STATUS_META = {
  todo: { label: 'To do', dot: '#94a3b8' },
  doing: { label: 'In progress', dot: '#f59e0b' },
  done: { label: 'Done', dot: '#10b981' },
};
const PRIORITY_LABEL = { low: 'Low', medium: 'Medium', high: 'High' };
const STATUSES = ['todo', 'doing', 'done'];

/* ------------------------------ helpers ------------------------------ */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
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
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3000);
}

function initialsOf(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

function avatarHtml(name, extraClass = '') {
  let hue = 0;
  for (const ch of String(name || '')) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  const bg = `linear-gradient(135deg, hsl(${hue} 62% 46%), hsl(${(hue + 42) % 360} 62% 38%))`;
  return `<span class="avatar ${extraClass}" style="background:${bg}" title="${esc(name)}" aria-hidden="true">${esc(initialsOf(name))}</span>`;
}

function parseDate(sqlDate) {
  return new Date(String(sqlDate).replace(' ', 'T') + 'Z');
}

function timeAgo(sqlDate) {
  const then = parseDate(sqlDate).getTime();
  if (Number.isNaN(then)) return '';
  const secs = Math.max(1, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return parseDate(sqlDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function dueInfo(dueDate, status) {
  if (!dueDate) return null;
  const parts = String(dueDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const due = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due - today) / 86400000);
  const label = due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (status === 'done') return { text: label, cls: '' };
  if (diffDays < 0) return { text: `Overdue · ${label}`, cls: 'overdue' };
  if (diffDays === 0) return { text: 'Due today', cls: 'today' };
  if (diffDays === 1) return { text: 'Due tomorrow', cls: 'soon' };
  return { text: `Due ${label}`, cls: '' };
}

function countByStatus(tasks) {
  const counts = { todo: 0, doing: 0, done: 0 };
  for (const t of tasks) counts[t.status] = (counts[t.status] || 0) + 1;
  return counts;
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}
function closeAllModals() {
  $$('.modal-backdrop').forEach((el) => el.classList.add('hidden'));
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-modal]')) {
    const backdrop = e.target.closest('.modal-backdrop');
    if (backdrop) backdrop.classList.add('hidden');
    return;
  }
  if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
    e.target.classList.add('hidden');
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAllModals();
});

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
          <span class="brand-mark">🗂️</span>
          <span>Task<span class="brand-accent">Flow</span></span>
        </a>
        <nav class="nav-links" aria-label="Main navigation">
          <a href="index.html" class="${page === 'dashboard' || page === 'board' ? 'active' : ''}">Projects</a>
          ${u
            ? `<span class="nav-user">${avatarHtml(u.name, 'xs')} ${esc(u.name.split(' ')[0])}</span>
               <button type="button" class="link-btn" id="logout-btn">Logout</button>`
            : `<a href="login.html" class="${page === 'login' ? 'active' : ''}">Login</a>
               <a class="btn btn-sm btn-primary" href="login.html?mode=register">Get started</a>`}
        </nav>
      </div>
    </header>`;

  const logoutBtn = $('#logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch (err) { /* ignore */ }
      state.user = null;
      location.href = 'index.html';
    });
  }
}

function loginWallHtml(title, text) {
  const next = encodeURIComponent(location.pathname.split('/').pop() + location.search);
  return `
    <div class="empty card login-wall">
      <div class="empty-emoji">🗂️</div>
      <h2>${esc(title)}</h2>
      <p class="muted">${esc(text)}</p>
      <div class="wall-actions">
        <a class="btn btn-primary" href="login.html?next=${next}">Login</a>
        <a class="btn btn-ghost" href="login.html?mode=register&next=${next}">Create account</a>
      </div>
    </div>`;
}

/* ------------------------------ dashboard ---------------------------- */
function projectCard(p) {
  const color = PROJECT_COLORS[p.color] || PROJECT_COLORS.indigo;
  const c = p.counts;
  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
  const shown = p.members.slice(0, 5);
  return `
    <a class="project-card card" href="board.html?id=${p.id}">
      <div class="project-strip" style="background:${color}"></div>
      <div class="project-body">
        <div class="project-top">
          <h3>${esc(p.name)}</h3>
          ${p.role === 'owner' ? '<span class="role-pill">Owner</span>' : ''}
        </div>
        <p class="muted clamp-2">${p.description ? esc(p.description) : 'No description yet.'}</p>
        <div class="count-pills">
          <span class="pill todo">${c.todo} To do</span>
          <span class="pill doing">${c.doing} In progress</span>
          <span class="pill done">${c.done} Done</span>
        </div>
        <div class="progress"><span style="width:${pct}%; background:${color}"></span></div>
        <div class="project-foot">
          <div class="avatar-stack">
            ${shown.map((m) => avatarHtml(m.name, 'sm')).join('')}
            ${p.members.length > shown.length ? `<span class="avatar sm more">+${p.members.length - shown.length}</span>` : ''}
          </div>
          <span class="muted small">${c.total} task${c.total === 1 ? '' : 's'} · ${p.members.length} member${p.members.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </a>`;
}

function initDashboard() {
  const grid = $('#projects-grid');
  const newBtn = $('#new-project-btn');

  if (!state.user) {
    grid.innerHTML = `
      <div class="empty card login-wall">
        <div class="empty-emoji">🗂️</div>
        <h2>Organise your team's work</h2>
        <p class="muted">Create group projects, assign tasks, comment inside tasks and track everything on a visual board.</p>
        <div class="wall-actions">
          <a class="btn btn-primary" href="login.html">Login</a>
          <a class="btn btn-ghost" href="login.html?mode=register">Create account</a>
        </div>
      </div>`;
    return;
  }

  newBtn.classList.remove('hidden');
  newBtn.addEventListener('click', () => openModal('project-modal'));

  grid.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-project-modal]')) openModal('project-modal');
  });

  $('#project-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const members = $('#project-members').value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
      const data = await api('/api/projects', {
        method: 'POST',
        body: {
          name: $('#project-name').value.trim(),
          description: $('#project-desc').value.trim(),
          members,
        },
      });
      if (data.skipped && data.skipped.length) {
        toast(`Project created. No TaskFlow account found for: ${data.skipped.join(', ')}`, 'warn');
        setTimeout(() => { location.href = `board.html?id=${data.project.id}`; }, 1400);
      } else {
        toast('Project created ✓');
        setTimeout(() => { location.href = `board.html?id=${data.project.id}`; }, 350);
      }
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  const loadProjects = async () => {
    grid.innerHTML = '<div class="loading">Loading your projects…</div>';
    try {
      const { projects } = await api('/api/projects');
      if (!projects.length) {
        grid.innerHTML = `
          <div class="empty card login-wall">
            <div class="empty-emoji">🚀</div>
            <h2>No projects yet</h2>
            <p class="muted">Create your first project to start adding tasks and inviting teammates.</p>
            <div class="wall-actions">
              <button type="button" class="btn btn-primary" data-open-project-modal>＋ New project</button>
            </div>
          </div>`;
        return;
      }
      grid.innerHTML = projects.map(projectCard).join('');
    } catch (err) {
      grid.innerHTML = `<div class="empty card">${esc(err.message)}</div>`;
    }
  };

  loadProjects();
}

/* ------------------------------- board ------------------------------- */
function taskCard(t) {
  const due = dueInfo(t.dueDate, t.status);
  return `
    <article class="task-card card" draggable="true" data-id="${t.id}" data-status="${t.status}" tabindex="0" aria-label="Task: ${esc(t.title)}">
      <div class="task-top">
        <span class="priority ${t.priority}">${PRIORITY_LABEL[t.priority]}</span>
        ${t.status === 'done' ? '<span class="done-check">✓ Done</span>' : ''}
      </div>
      <h3 class="task-title">${esc(t.title)}</h3>
      ${t.description ? `<p class="task-desc muted">${esc(t.description)}</p>` : ''}
      <footer class="task-foot">
        ${due ? `<span class="due ${due.cls}">📅 ${esc(due.text)}</span>` : '<span></span>'}
        <span class="task-people">
          ${t.commentCount ? `<span class="task-comments">💬 ${t.commentCount}</span>` : ''}
          ${t.assigneeName ? avatarHtml(t.assigneeName, 'xs') : ''}
        </span>
      </footer>
    </article>`;
}

function boardColumn(status, tasks) {
  const meta = STATUS_META[status];
  return `
    <section class="board-col" data-status="${status}" aria-label="${meta.label}">
      <header class="col-head">
        <span class="col-dot" style="background:${meta.dot}"></span>
        <h2>${meta.label}</h2>
        <span class="col-count">${tasks.length}</span>
      </header>
      <div class="col-body">
        ${tasks.length ? tasks.map(taskCard).join('') : '<div class="col-empty">Drop tasks here</div>'}
      </div>
    </section>`;
}

function renderBoard() {
  const root = $('#board-root');
  const p = state.project;
  if (!p) return;
  const color = PROJECT_COLORS[p.color] || PROJECT_COLORS.indigo;
  const counts = countByStatus(state.tasks);
  const total = state.tasks.length;
  const pct = total ? Math.round((counts.done / total) * 100) : 0;

  root.innerHTML = `
    <div class="board-top">
      <div>
        <a class="back-link" href="index.html">← All projects</a>
        <div class="board-title-row">
          <span class="proj-dot" style="background:${color}"></span>
          <h1>${esc(p.name)}</h1>
          ${p.role === 'owner' ? '<span class="role-pill">Owner</span>' : ''}
        </div>
        <p class="muted board-desc">${p.description ? esc(p.description) : 'No description yet.'}</p>
      </div>
      <div class="board-actions">
        <button type="button" class="btn btn-ghost" id="add-member-btn">＋ Add member</button>
        <button type="button" class="btn btn-primary" id="add-task-btn">＋ Add task</button>
      </div>
    </div>

    <div class="board-meta card">
      <div class="meta-members">
        <span class="muted small">Team</span>
        <div class="avatar-stack">
          ${state.members.map((m) => `<span title="${esc(m.name)} · ${esc(m.role)}">${avatarHtml(m.name, 'sm')}</span>`).join('')}
        </div>
        <span class="muted small">${state.members.length} member${state.members.length === 1 ? '' : 's'}</span>
      </div>
      <div class="meta-progress">
        <div class="progress wide"><span style="width:${pct}%; background:${color}"></span></div>
        <span class="muted small">${counts.done} of ${total} task${total === 1 ? '' : 's'} done</span>
      </div>
      ${p.role === 'owner' ? '<button type="button" class="btn btn-sm btn-danger-ghost" id="delete-project-btn">Delete project</button>' : ''}
    </div>

    <div class="board" id="board">
      ${STATUSES.map((status) => boardColumn(status, state.tasks.filter((t) => t.status === status))).join('')}
    </div>`;
}

function clearDragStyles() {
  $$('.board-col').forEach((c) => c.classList.remove('drag-over'));
  $$('.task-card').forEach((c) => c.classList.remove('dragging'));
}

function populateAssigneeSelect() {
  const select = $('#nt-assignee');
  if (!select) return;
  select.innerHTML = ['<option value="">Unassigned</option>']
    .concat(state.members.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`))
    .join('');
}

function openNewTaskModal() {
  const form = $('#new-task-form');
  form.reset();
  populateAssigneeSelect();
  $('#nt-status').value = 'todo';
  $('#nt-priority').value = 'medium';
  openModal('new-task-modal');
  setTimeout(() => { const input = $('#nt-title'); if (input) input.focus(); }, 30);
}

function commentHtml(c) {
  return `
    <div class="comment">
      ${avatarHtml(c.authorName, 'xs')}
      <div class="comment-body">
        <div class="comment-meta">
          <strong>${esc(c.authorName)}</strong>
          <span class="muted small">${esc(timeAgo(c.createdAt))}</span>
        </div>
        <p>${esc(c.content)}</p>
      </div>
    </div>`;
}

async function openTaskModal(taskId) {
  let data;
  try {
    data = await api('/api/tasks/' + taskId);
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  const t = data.task;
  const comments = data.comments;
  state.currentTaskId = taskId;

  const statusOptions = STATUSES.map((s) => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${STATUS_META[s].label}</option>`).join('');
  const priorityOptions = ['low', 'medium', 'high']
    .map((pr) => `<option value="${pr}" ${t.priority === pr ? 'selected' : ''}>${PRIORITY_LABEL[pr]}</option>`)
    .join('');
  const assigneeOptions = ['<option value="">Unassigned</option>']
    .concat(state.members.map((m) => `<option value="${m.id}" ${m.id === t.assignedTo ? 'selected' : ''}>${esc(m.name)}</option>`))
    .join('');

  $('#task-modal-title').textContent = t.title;
  $('#task-modal-body').innerHTML = `
    <div class="task-modal-grid">
      <div class="task-modal-main">
        <label class="field-label">Description
          <textarea id="tm-desc" rows="3" maxlength="1000" placeholder="Add more details…">${esc(t.description)}</textarea>
        </label>
        <button type="button" class="btn btn-sm btn-ghost" id="tm-save-desc">Save description</button>

        <div class="comments-block">
          <h3>Comments <span class="muted" id="tm-comment-count">(${comments.length})</span></h3>
          <div id="tm-comments" class="comment-list">
            ${comments.length ? comments.map(commentHtml).join('') : '<p class="muted small" id="tm-no-comments">No comments yet. Start the discussion!</p>'}
          </div>
          <form id="tm-comment-form" class="comment-form">
            <input type="text" id="tm-comment-input" class="comment-input" placeholder="Write a comment…" maxlength="500" autocomplete="off" required />
            <button class="btn btn-sm btn-primary" type="submit">Post</button>
          </form>
        </div>
      </div>
      <aside class="task-modal-side">
        <label class="field-label">Status
          <select id="tm-status">${statusOptions}</select>
        </label>
        <label class="field-label">Priority
          <select id="tm-priority">${priorityOptions}</select>
        </label>
        <label class="field-label">Assignee
          <select id="tm-assignee">${assigneeOptions}</select>
        </label>
        <label class="field-label">Due date
          <input type="date" id="tm-due" value="${t.dueDate || ''}" />
        </label>
        <div class="tm-actions">
          <button type="button" class="btn btn-sm btn-primary" id="tm-save">Save changes</button>
          <button type="button" class="btn btn-sm btn-danger-ghost" id="tm-delete">Delete task</button>
        </div>
      </aside>
    </div>`;

  openModal('task-modal');

  $('#tm-save-desc').addEventListener('click', async () => {
    try {
      await api('/api/tasks/' + taskId, { method: 'PATCH', body: { description: $('#tm-desc').value.trim() } });
      toast('Description saved ✓');
      await loadProject();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  $('#tm-save').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const assignee = $('#tm-assignee').value;
      await api('/api/tasks/' + taskId, {
        method: 'PATCH',
        body: {
          description: $('#tm-desc').value.trim(),
          status: $('#tm-status').value,
          priority: $('#tm-priority').value,
          assignedTo: assignee ? Number(assignee) : null,
          dueDate: $('#tm-due').value || null,
        },
      });
      toast('Task updated ✓');
      closeModal('task-modal');
      await loadProject();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });

  $('#tm-delete').addEventListener('click', async () => {
    if (!confirm('Delete this task? This cannot be undone.')) return;
    try {
      await api('/api/tasks/' + taskId, { method: 'DELETE' });
      toast('Task deleted.');
      closeModal('task-modal');
      await loadProject();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  $('#tm-comment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#tm-comment-input');
    const content = input.value.trim();
    if (!content) return;
    const btn = e.currentTarget.querySelector('button');
    btn.disabled = true;
    try {
      const { comment } = await api(`/api/tasks/${taskId}/comments`, { method: 'POST', body: { content } });
      const list = $('#tm-comments');
      const empty = $('#tm-no-comments');
      if (empty) empty.remove();
      list.insertAdjacentHTML('beforeend', commentHtml(comment));
      const counter = $('#tm-comment-count');
      counter.textContent = `(${Number(counter.textContent.replace(/[()]/g, '')) + 1})`;
      input.value = '';
      const task = state.tasks.find((x) => x.id === taskId);
      if (task) task.commentCount = Number(task.commentCount) + 1;
      renderBoard();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });
}

async function loadProject() {
  const root = $('#board-root');
  try {
    const data = await api('/api/projects/' + state.projectId);
    state.project = data.project;
    state.members = data.members;
    state.tasks = data.tasks;
    renderBoard();
  } catch (err) {
    root.innerHTML = `
      <div class="empty card login-wall">
        <div class="empty-emoji">🔍</div>
        <h2>Could not open this project</h2>
        <p class="muted">${esc(err.message)}</p>
        <div class="wall-actions"><a class="btn btn-primary" href="index.html">Back to projects</a></div>
      </div>`;
  }
}

function initBoard() {
  const root = $('#board-root');
  const params = new URLSearchParams(location.search);
  const id = Number(params.get('id'));

  if (!state.user) {
    root.innerHTML = loginWallHtml('Log in to open this board', 'Project boards are private to their team members.');
    return;
  }
  if (!id) {
    location.href = 'index.html';
    return;
  }
  state.projectId = id;

  /* ----- click delegation ----- */
  root.addEventListener('click', (e) => {
    if (e.target.closest('#add-task-btn')) { openNewTaskModal(); return; }
    if (e.target.closest('#add-member-btn')) {
      const form = $('#member-form');
      if (form) form.reset();
      openModal('member-modal');
      setTimeout(() => { const input = $('#member-email'); if (input) input.focus(); }, 30);
      return;
    }
    if (e.target.closest('#delete-project-btn')) {
      deleteProject();
      return;
    }
    const card = e.target.closest('.task-card');
    if (card) {
      if (suppressCardClick) return;
      openTaskModal(Number(card.dataset.id));
    }
  });

  /* ----- drag & drop between columns ----- */
  root.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.task-card');
    if (!card) return;
    state.draggingTaskId = Number(card.dataset.id);
    card.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(state.draggingTaskId));
    }
  });

  root.addEventListener('dragend', () => {
    clearDragStyles();
    state.draggingTaskId = null;
    suppressCardClick = true;
    setTimeout(() => { suppressCardClick = false; }, 150);
  });

  root.addEventListener('dragover', (e) => {
    const col = e.target.closest('.board-col');
    if (!col || !state.draggingTaskId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    $$('.board-col').forEach((c) => c.classList.toggle('drag-over', c === col));
  });

  root.addEventListener('drop', async (e) => {
    const col = e.target.closest('.board-col');
    if (!col) return;
    e.preventDefault();
    const taskId = state.draggingTaskId || Number(e.dataTransfer ? e.dataTransfer.getData('text/plain') : 0);
    clearDragStyles();
    state.draggingTaskId = null;
    if (!taskId) return;
    const task = state.tasks.find((t) => t.id === taskId);
    const status = col.dataset.status;
    if (!task || task.status === status || !STATUS_META[status]) return;

    task.status = status;
    renderBoard();
    try {
      await api('/api/tasks/' + taskId, { method: 'PATCH', body: { status } });
      toast(`Moved to "${STATUS_META[status].label}" ✓`);
    } catch (err) {
      toast(err.message, 'error');
    }
    await loadProject();
  });

  /* ----- add task ----- */
  $('#new-task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const assignee = $('#nt-assignee').value;
      await api(`/api/projects/${state.projectId}/tasks`, {
        method: 'POST',
        body: {
          title: $('#nt-title').value.trim(),
          description: $('#nt-desc').value.trim(),
          status: $('#nt-status').value,
          priority: $('#nt-priority').value,
          assignedTo: assignee ? Number(assignee) : null,
          dueDate: $('#nt-due').value || null,
        },
      });
      closeModal('new-task-modal');
      toast('Task created ✓');
      await loadProject();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  /* ----- add member ----- */
  $('#member-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api(`/api/projects/${state.projectId}/members`, {
        method: 'POST',
        body: { email: $('#member-email').value.trim() },
      });
      closeModal('member-modal');
      toast('Member added ✓');
      await loadProject();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  loadProject();
}

async function deleteProject() {
  if (!state.project) return;
  if (!confirm(`Delete project "${state.project.name}" and all of its tasks? This cannot be undone.`)) return;
  try {
    await api('/api/projects/' + state.projectId, { method: 'DELETE' });
    toast('Project deleted.');
    setTimeout(() => { location.href = 'index.html'; }, 350);
  } catch (err) {
    toast(err.message, 'error');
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
  } catch (err) {
    state.user = null;
  }
  renderHeader();

  const page = document.body.dataset.page;
  if (page === 'dashboard') initDashboard();
  else if (page === 'board') initBoard();
  else if (page === 'login') initLogin();
}

document.addEventListener('DOMContentLoaded', boot);
