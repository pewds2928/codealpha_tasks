/* CircleUp — shared frontend logic (vanilla JavaScript) */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = { user: null };
let toastTimer = null;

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
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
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

function joinedDate(sqlDate) {
  const d = parseDate(sqlDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function initialsOf(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

function avatarHtml(name, extraClass = '') {
  let hue = 0;
  for (const ch of String(name || '')) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  const bg = `linear-gradient(135deg, hsl(${hue} 68% 46%), hsl(${(hue + 42) % 360} 68% 38%))`;
  return `<span class="avatar ${extraClass}" style="background:${bg}" aria-hidden="true">${esc(initialsOf(name))}</span>`;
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
          <span class="brand-mark">🌐</span>
          <span>Circle<span class="brand-accent">Up</span></span>
        </a>
        <nav class="nav-links" aria-label="Main navigation">
          <a href="index.html" class="${page === 'feed' ? 'active' : ''}">Feed</a>
          ${u
            ? `<a href="profile.html?u=${encodeURIComponent(u.username)}" class="${page === 'profile' ? 'active' : ''}">My profile</a>
               <span class="nav-user">${avatarHtml(u.name, 'xs')} ${esc(u.name.split(' ')[0])}</span>
               <button type="button" class="link-btn" id="logout-btn">Logout</button>`
            : `<a href="login.html" class="${page === 'login' ? 'active' : ''}">Login</a>
               <a class="btn btn-sm btn-primary" href="login.html?mode=register">Join CircleUp</a>`}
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

/* --------------------------- post components ------------------------- */
function postCard(post) {
  const mine = state.user && state.user.id === post.authorId;
  return `
    <article class="post card" data-post-id="${post.id}">
      <header class="post-head">
        <a class="post-author" href="profile.html?u=${encodeURIComponent(post.authorUsername)}">
          ${avatarHtml(post.authorName, 'sm')}
          <span class="post-author-text">
            <strong>${esc(post.authorName)}</strong>
            <span class="muted small">@${esc(post.authorUsername)} · ${esc(timeAgo(post.createdAt))}</span>
          </span>
        </a>
        ${mine ? '<button type="button" class="icon-btn delete-post" title="Delete post" aria-label="Delete post">🗑️</button>' : ''}
      </header>
      <p class="post-content">${esc(post.content)}</p>
      <footer class="post-actions">
        <button type="button" class="action-btn like-btn ${post.likedByMe ? 'liked' : ''}" aria-pressed="${post.likedByMe}">
          <span class="like-icon">${post.likedByMe ? '❤️' : '🤍'}</span>
          <span class="like-count">${post.likeCount}</span>
          <span class="action-label">Like</span>
        </button>
        <button type="button" class="action-btn comment-toggle">
          💬 <span class="comment-count">${post.commentCount}</span>
          <span class="action-label">Comments</span>
        </button>
      </footer>
      <section class="comments hidden">
        <div class="comment-list"></div>
        ${state.user
          ? `<form class="comment-form">
               <input type="text" class="comment-input" placeholder="Write a comment…" maxlength="300" autocomplete="off" required />
               <button class="btn btn-sm btn-primary" type="submit">Post</button>
             </form>`
          : `<p class="muted small comment-login"><a href="login.html">Log in</a> to join the conversation.</p>`}
      </section>
    </article>`;
}

function commentHtml(c) {
  return `
    <div class="comment">
      <a href="profile.html?u=${encodeURIComponent(c.authorUsername)}" aria-label="${esc(c.authorName)}">${avatarHtml(c.authorName, 'xs')}</a>
      <div class="comment-body">
        <div class="comment-meta">
          <a href="profile.html?u=${encodeURIComponent(c.authorUsername)}"><strong>${esc(c.authorName)}</strong></a>
          <span class="muted small">@${esc(c.authorUsername)} · ${esc(timeAgo(c.createdAt))}</span>
        </div>
        <p>${esc(c.content)}</p>
      </div>
    </div>`;
}

/**
 * Attach delegated like / comment / delete handlers to a posts container.
 * `reload` is called after a post is deleted so the page can refresh counts.
 */
function bindPostEvents(container, reload) {
  container.addEventListener('click', async (e) => {
    const card = e.target.closest('.post');
    if (!card) return;
    const postId = Number(card.dataset.postId);

    const likeBtn = e.target.closest('.like-btn');
    if (likeBtn) {
      if (!state.user) { toast('Log in to like posts.', 'warn'); return; }
      if (likeBtn.disabled) return;
      likeBtn.disabled = true;
      try {
        const data = await api(`/api/posts/${postId}/like`, { method: 'POST' });
        likeBtn.classList.toggle('liked', data.liked);
        likeBtn.setAttribute('aria-pressed', String(data.liked));
        likeBtn.querySelector('.like-icon').textContent = data.liked ? '❤️' : '🤍';
        likeBtn.querySelector('.like-count').textContent = data.likeCount;
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        likeBtn.disabled = false;
      }
      return;
    }

    const toggle = e.target.closest('.comment-toggle');
    if (toggle) {
      const section = card.querySelector('.comments');
      const willOpen = section.classList.contains('hidden');
      section.classList.toggle('hidden', !willOpen);
      if (willOpen && section.dataset.loaded !== '1') {
        const list = section.querySelector('.comment-list');
        list.innerHTML = '<div class="comment muted small">Loading comments…</div>';
        try {
          const { comments } = await api(`/api/posts/${postId}/comments`);
          section.dataset.loaded = '1';
          list.innerHTML = comments.length
            ? comments.map(commentHtml).join('')
            : '<div class="comment muted small empty-comments">No comments yet. Start the conversation!</div>';
        } catch (err) {
          list.innerHTML = `<div class="comment muted small">${esc(err.message)}</div>`;
        }
      }
      return;
    }

    const del = e.target.closest('.delete-post');
    if (del) {
      if (!confirm('Delete this post? This cannot be undone.')) return;
      del.disabled = true;
      try {
        await api(`/api/posts/${postId}`, { method: 'DELETE' });
        card.remove();
        toast('Post deleted.');
        if (typeof reload === 'function') reload();
      } catch (err) {
        toast(err.message, 'error');
        del.disabled = false;
      }
    }
  });

  container.addEventListener('submit', async (e) => {
    const form = e.target.closest('.comment-form');
    if (!form) return;
    e.preventDefault();
    const card = form.closest('.post');
    const postId = Number(card.dataset.postId);
    const input = form.querySelector('.comment-input');
    const content = input.value.trim();
    if (!content) return;
    const btn = form.querySelector('button');
    btn.disabled = true;
    try {
      const { comment } = await api(`/api/posts/${postId}/comments`, { method: 'POST', body: { content } });
      const list = card.querySelector('.comment-list');
      const empty = list.querySelector('.empty-comments');
      if (empty) empty.remove();
      list.insertAdjacentHTML('beforeend', commentHtml(comment));
      input.value = '';
      const counter = card.querySelector('.comment-count');
      counter.textContent = Number(counter.textContent) + 1;
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      input.focus();
    }
  });
}

/* ------------------------------ feed page ---------------------------- */
async function renderSideProfile() {
  const host = $('#side-profile');
  if (!host) return;
  if (!state.user) {
    host.innerHTML = `
      <h3>Welcome to CircleUp 👋</h3>
      <p class="muted">Join the community to post, like, comment and follow people.</p>
      <div class="side-actions">
        <a class="btn btn-primary btn-block" href="login.html?mode=register">Create account</a>
        <a class="btn btn-ghost btn-block" href="login.html">Login</a>
      </div>`;
    return;
  }
  const u = state.user;
  host.innerHTML = `
    <div class="side-profile-top">
      ${avatarHtml(u.name, 'lg')}
      <div>
        <h3>${esc(u.name)}</h3>
        <p class="muted small">@${esc(u.username)}</p>
      </div>
    </div>
    <p class="muted side-bio">${u.bio ? esc(u.bio) : 'No bio yet — add one from your profile.'}</p>
    <div id="side-stats" class="side-stats"></div>
    <a class="btn btn-ghost btn-block btn-sm" href="profile.html?u=${encodeURIComponent(u.username)}">View my profile</a>`;
  try {
    const { profile } = await api('/api/users/' + encodeURIComponent(u.username));
    const stats = $('#side-stats');
    if (stats) {
      stats.innerHTML = `
        <div><strong>${profile.postCount}</strong><span>Posts</span></div>
        <div><strong>${profile.followerCount}</strong><span>Followers</span></div>
        <div><strong>${profile.followingCount}</strong><span>Following</span></div>`;
    }
  } catch (err) { /* stats are optional */ }
}

function renderComposer(onPosted) {
  const host = $('#composer');
  if (!host) return;
  if (!state.user) {
    host.innerHTML = '<p class="muted composer-guest">Have something to share? <a href="login.html">Log in</a> or <a href="login.html?mode=register">create an account</a> to post.</p>';
    return;
  }
  host.innerHTML = `
    <form id="composer-form">
      <div class="composer-row">
        ${avatarHtml(state.user.name)}
        <textarea id="post-content" rows="2" maxlength="500" placeholder="What's on your mind, ${esc(state.user.name.split(' ')[0])}?"></textarea>
      </div>
      <div class="composer-foot">
        <span class="muted small" id="char-count">0 / 500</span>
        <button class="btn btn-primary btn-sm" type="submit">Post</button>
      </div>
    </form>`;

  const textarea = $('#post-content');
  const counter = $('#char-count');
  textarea.addEventListener('input', () => { counter.textContent = `${textarea.value.length} / 500`; });

  $('#composer-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = textarea.value.trim();
    if (!content) { toast('Write something before posting.', 'warn'); textarea.focus(); return; }
    const btn = e.submitter || e.currentTarget.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api('/api/posts', { method: 'POST', body: { content } });
      textarea.value = '';
      counter.textContent = '0 / 500';
      toast('Post published ✓');
      if (typeof onPosted === 'function') await onPosted();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

async function initFeed() {
  renderSideProfile();
  const feed = $('#feed');

  const loadFeed = async () => {
    try {
      const { posts } = await api('/api/posts');
      if (!posts.length) {
        feed.innerHTML = `
          <div class="empty card">
            <div class="empty-emoji">📝</div>
            <h2>No posts yet</h2>
            <p class="muted">Be the first to share something with the community.</p>
          </div>`;
        return;
      }
      feed.innerHTML = posts.map(postCard).join('');
    } catch (err) {
      feed.innerHTML = `<div class="empty card">${esc(err.message)}</div>`;
    }
  };

  renderComposer(loadFeed);
  bindPostEvents(feed, loadFeed);
  loadSuggestions();
  await loadFeed();
}

async function loadSuggestions() {
  const host = $('#suggestions');
  if (!host) return;
  try {
    const { users } = await api('/api/users/suggestions');
    if (!users.length) {
      host.innerHTML = '<p class="muted small">No suggestions right now.</p>';
      return;
    }
    host.innerHTML = users.map((u) => `
      <div class="suggest-row">
        <a class="suggest-user" href="profile.html?u=${encodeURIComponent(u.username)}">
          ${avatarHtml(u.name, 'sm')}
          <span>
            <strong>${esc(u.name)}</strong>
            <span class="muted small">@${esc(u.username)}</span>
          </span>
        </a>
        <button type="button" class="btn btn-sm btn-ghost follow-btn" data-username="${esc(u.username)}">Follow</button>
      </div>`).join('');
  } catch (err) {
    host.innerHTML = '';
  }

  if (host.dataset.bound === '1') return;
  host.dataset.bound = '1';
  host.addEventListener('click', async (e) => {
    const btn = e.target.closest('.follow-btn');
    if (!btn || btn.disabled) return;
    if (!state.user) {
      toast('Log in to follow people.', 'warn');
      return;
    }
    btn.disabled = true;
    try {
      const data = await api(`/api/users/${encodeURIComponent(btn.dataset.username)}/follow`, { method: 'POST' });
      btn.textContent = data.following ? 'Following' : 'Follow';
      btn.classList.toggle('btn-primary', data.following);
      btn.classList.toggle('btn-ghost', !data.following);
      toast(data.following ? 'User followed ✓' : 'User unfollowed.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

/* ----------------------------- profile page -------------------------- */
function initProfile() {
  const root = $('#profile-root');
  const postsHost = $('#profile-posts');
  const params = new URLSearchParams(location.search);
  const username = params.get('u') || (state.user ? state.user.username : '');

  if (!username) {
    root.innerHTML = `
      <div class="empty card">
        <div class="empty-emoji">👤</div>
        <h2>No profile selected</h2>
        <p class="muted">Log in or open a profile from the feed.</p>
        <a class="btn btn-primary" href="index.html">Back to feed</a>
      </div>`;
    postsHost.innerHTML = '';
    return;
  }

  const renderProfilePosts = (posts) => {
    if (!posts.length) {
      postsHost.innerHTML = `
        <div class="empty card">
          <div class="empty-emoji">🗒️</div>
          <h3>No posts yet</h3>
          <p class="muted">Posts by @${esc(username)} will appear here.</p>
        </div>`;
      return;
    }
    postsHost.innerHTML = posts.map(postCard).join('');
  };

  const renderProfile = (p, reload) => {
    const action = p.isMe
      ? '<button type="button" class="btn btn-ghost" id="edit-profile-btn">✏️ Edit profile</button>'
      : `<button type="button" class="btn follow-btn ${p.isFollowing ? 'btn-ghost' : 'btn-primary'}" data-username="${esc(p.username)}">${p.isFollowing ? 'Following' : '+ Follow'}</button>`;

    root.innerHTML = `
      <section class="card profile-header">
        <div class="profile-cover"></div>
        <div class="profile-main">
          ${avatarHtml(p.name, 'xl')}
          <div class="profile-info">
            <h1>${esc(p.name)}</h1>
            <p class="muted small">@${esc(p.username)} · Joined ${esc(joinedDate(p.createdAt))}</p>
            <p class="profile-bio">${p.bio ? esc(p.bio) : '<span class="muted">No bio yet.</span>'}</p>
            <div class="profile-stats">
              <div><strong>${p.postCount}</strong><span>Posts</span></div>
              <div><strong id="follower-count">${p.followerCount}</strong><span>Followers</span></div>
              <div><strong>${p.followingCount}</strong><span>Following</span></div>
            </div>
          </div>
          <div class="profile-action">${action}</div>
        </div>
        ${p.isMe
          ? `<div id="edit-profile-wrap" class="edit-profile hidden">
               <form id="edit-profile-form">
                 <label>Display name
                   <input type="text" id="edit-name" value="${esc(p.name)}" required minlength="2" maxlength="60" />
                 </label>
                 <label>Bio <span class="muted small">(max 160 characters)</span>
                   <textarea id="edit-bio" rows="2" maxlength="160" placeholder="Tell people a little about yourself…">${esc(p.bio)}</textarea>
                 </label>
                 <div class="edit-actions">
                   <button type="submit" class="btn btn-primary btn-sm">Save changes</button>
                   <button type="button" class="btn btn-ghost btn-sm" id="edit-cancel">Cancel</button>
                 </div>
               </form>
             </div>`
          : ''}
      </section>`;

    const followBtn = root.querySelector('.follow-btn');
    if (followBtn) {
      followBtn.addEventListener('click', async () => {
        if (!state.user) { toast('Log in to follow people.', 'warn'); return; }
        followBtn.disabled = true;
        try {
          const data = await api(`/api/users/${encodeURIComponent(p.username)}/follow`, { method: 'POST' });
          p.isFollowing = data.following;
          p.followerCount = data.followerCount;
          followBtn.textContent = data.following ? 'Following' : '+ Follow';
          followBtn.classList.toggle('btn-primary', !data.following);
          followBtn.classList.toggle('btn-ghost', data.following);
          const fc = $('#follower-count');
          if (fc) fc.textContent = data.followerCount;
          toast(data.following ? `You are now following @${p.username} ✓` : `Unfollowed @${p.username}.`);
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          followBtn.disabled = false;
        }
      });
    }

    const editBtn = $('#edit-profile-btn');
    const editWrap = $('#edit-profile-wrap');
    if (editBtn && editWrap) {
      editBtn.addEventListener('click', () => {
        editWrap.classList.toggle('hidden');
        if (!editWrap.classList.contains('hidden')) $('#edit-name').focus();
      });
      $('#edit-cancel').addEventListener('click', () => editWrap.classList.add('hidden'));
      $('#edit-profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.currentTarget.querySelector('button[type="submit"]');
        btn.disabled = true;
        try {
          const data = await api('/api/profile', {
            method: 'PATCH',
            body: { name: $('#edit-name').value.trim(), bio: $('#edit-bio').value.trim() },
          });
          state.user = data.user;
          renderHeader();
          toast('Profile updated ✓');
          await reload();
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
        }
      });
    }
  };

  const loadProfile = async () => {
    try {
      const data = await api('/api/users/' + encodeURIComponent(username));
      renderProfile(data.profile, loadProfile);
      renderProfilePosts(data.posts);
    } catch (err) {
      root.innerHTML = `
        <div class="empty card">
          <div class="empty-emoji">🔍</div>
          <h2>Profile not found</h2>
          <p class="muted">${esc(err.message)}</p>
          <a class="btn btn-primary" href="index.html">Back to feed</a>
        </div>`;
      postsHost.innerHTML = '';
    }
  };

  bindPostEvents(postsHost, loadProfile);
  loadProfile();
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
          username: $('#register-username').value.trim(),
          email: $('#register-email').value.trim(),
          password: $('#register-password').value,
        },
      });
      state.user = data.user;
      toast('Welcome to CircleUp ✓');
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
  if (page === 'feed') initFeed();
  else if (page === 'profile') initProfile();
  else if (page === 'login') initLogin();
}

document.addEventListener('DOMContentLoaded', boot);
