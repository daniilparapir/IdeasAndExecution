import { auth, db } from './firebase.js';
import { onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  collection, addDoc, onSnapshot, query, orderBy, serverTimestamp,
  doc, updateDoc, arrayUnion, arrayRemove, getDoc, getDocs, where, limit
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentUserProfile = null;
let allIdeas = [];
let currentFilter = 'all';
let currentSort = 'new';
let searchTerm = '';
let solutionTargetId = null;
let previewTargetUid = null;
let unsubFeed = null;

// ---------- Тема ----------
const savedTheme = localStorage.getItem('theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);
updateThemeIcon(savedTheme);

$('themeToggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  updateThemeIcon(next);
});
function updateThemeIcon(t) { $('themeToggle').textContent = t === 'dark' ? '☀️' : '🌙'; }

// ---------- Auth ----------
onAuthStateChanged(auth, async (user) => {
  if (!user) { location.href = 'auth.html'; return; }
  currentUser = user;
  await loadCurrentUserProfile();
  loadFeed();
  loadNotifications();
});

async function loadCurrentUserProfile() {
  const ref = doc(db, 'users', currentUser.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    currentUserProfile = snap.data();
  } else {
    currentUserProfile = { displayName: currentUser.email.split('@')[0], email: currentUser.email };
    await updateDoc(ref, currentUserProfile).catch(() => {});
  }
  $('userEmail').textContent = currentUserProfile.displayName;
  $('userAvatar').textContent = (currentUserProfile.displayName || '?')[0].toUpperCase();
}

$('logoutBtn').addEventListener('click', () => signOut(auth));

$('logoHome').addEventListener('click', () => location.href = 'index.html');
$('userBtn').addEventListener('click', () => location.href = 'profile.html');

// ---------- Suggested tags ----------
const SUGGESTED = ['React', 'Vue', 'Node.js', 'Python', 'Telegram Bot', 'AI', 'Mobile', 'Game'];
const tagsEl = $('suggestedTags');
SUGGESTED.forEach(tag => {
  const btn = document.createElement('button');
  btn.className = 'suggested-tag';
  btn.textContent = '+' + tag;
  btn.addEventListener('click', () => {
    const cur = $('tagInput').value.trim();
    const list = cur ? cur.split(',').map(s => s.trim()).filter(Boolean) : [];
    if (!list.includes(tag)) list.push(tag);
    $('tagInput').value = list.join(', ');
  });
  tagsEl.appendChild(btn);
});

// ---------- Compose ----------
$('ideaDesc').addEventListener('input', (e) => {
  $('charCount').textContent = `${e.target.value.length} / 800`;
});

$('publishBtn').addEventListener('click', async () => {
  const title = $('ideaTitle').value.trim();
  const desc = $('ideaDesc').value.trim();
  const rawTags = $('tagInput').value.trim();
  const tags = rawTags ? rawTags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 5) : [];

  if (!title || !desc) return alert('Заполни название и описание');

  $('publishBtn').disabled = true;
  try {
    await addDoc(collection(db, 'ideas'), {
      title, description: desc, tags,
      authorEmail: currentUser.email,
      authorName: currentUserProfile.displayName,
      authorUid: currentUser.uid,
      createdAt: serverTimestamp(),
      likes: [],
      takers: [],
      solution: null,
      commentCount: 0
    });
    $('ideaTitle').value = '';
    $('ideaDesc').value = '';
    $('tagInput').value = '';
    $('charCount').textContent = '0 / 800';
    showToast('Идея опубликована ✨');
  } catch (e) {
    alert('Ошибка публикации: ' + e.message);
  } finally {
    $('publishBtn').disabled = false;
  }
});

// ---------- Filters / search / sort ----------
document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    currentFilter = chip.dataset.filter;
    renderFeed();
  });
});

$('searchInput').addEventListener('input', (e) => {
  searchTerm = e.target.value.toLowerCase().trim();
  renderFeed();
});

$('sortSelect').addEventListener('change', (e) => {
  currentSort = e.target.value;
  renderFeed();
});

// ---------- Feed ----------
function loadFeed() {
  if (unsubFeed) unsubFeed();
  const q = query(collection(db, 'ideas'), orderBy('createdAt', 'desc'));
  unsubFeed = onSnapshot(q, (snap) => {
    allIdeas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderFeed();
  }, (err) => {
    $('feed').innerHTML = `<p class="empty">Ошибка загрузки: ${err.message}</p>`;
  });
}

function renderFeed() {
  const feed = $('feed');
  feed.innerHTML = '';

  let list = [...allIdeas];

  if (currentFilter === 'open') list = list.filter(i => !i.solution && !(i.takers?.length));
  else if (currentFilter === 'progress') list = list.filter(i => !i.solution && i.takers?.length > 0);
  else if (currentFilter === 'done') list = list.filter(i => i.solution);

  if (searchTerm) {
    list = list.filter(i =>
      i.title.toLowerCase().includes(searchTerm) ||
      i.description.toLowerCase().includes(searchTerm) ||
      (i.tags || []).some(t => t.toLowerCase().includes(searchTerm)) ||
      (i.authorName || '').toLowerCase().includes(searchTerm)
    );
  }

  if (currentSort === 'likes') {
    list.sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0));
  } else if (currentSort === 'comments') {
    list.sort((a, b) => (b.commentCount || 0) - (a.commentCount || 0));
  }

  if (!list.length) {
    feed.innerHTML = '<p class="empty">Пока нет идей. Будь первым! 🚀</p>';
    return;
  }
  list.forEach(data => feed.appendChild(renderIdea(data)));
}

function renderIdea(data) {
  const el = document.createElement('article');
  el.className = 'idea-card';

  const date = data.createdAt?.toDate?.();
  const timeStr = date ? date.toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  }) : '…';

  const likes = data.likes || [];
  const liked = likes.includes(currentUser.uid);
  const likesCount = likes.length;
  const takersCount = data.takers?.length || 0;
  const alreadyTaking = data.takers?.includes(currentUser.uid);
  const isDone = !!data.solution;
  const isAuthor = data.authorUid === currentUser.uid;

  const statusClass = isDone ? 'status-done' : (takersCount ? 'status-progress' : 'status-open');
  const statusText = isDone ? '✓ Реализовано' : (takersCount ? '⚙ В работе' : '● Свободна');

  const tagsHtml = (data.tags || []).map(t => `<span class="tag-badge">${escapeHtml(t)}</span>`).join('');

  const solutionBox = isDone ? `
    <div class="solution-box">
      <div class="solution-title">🚀 Решение от исполнителя</div>
      ${data.solution.url ? `<div><a href="${escapeHtml(data.solution.url)}" target="_blank" rel="noopener">${escapeHtml(data.solution.url)}</a></div>` : ''}
      ${data.solution.note ? `<div style="margin-top:6px;">${escapeHtml(data.solution.note)}</div>` : ''}
    </div>
  ` : '';

  el.innerHTML = `
    <div class="idea-header">
      <div>
        <div class="idea-title">${escapeHtml(data.title)}</div>
        <div class="idea-meta">
          <button class="author-link" data-uid="${escapeHtml(data.authorUid)}">${escapeHtml(data.authorName || data.authorEmail?.split('@')[0] || 'аноним')}</button>
          · ${timeStr}
        </div>
      </div>
      <span class="status-badge ${statusClass}">${statusText}</span>
    </div>
    ${tagsHtml ? `<div class="idea-tags">${tagsHtml}</div>` : ''}
    <div class="idea-body">${escapeHtml(data.description)}</div>
    ${solutionBox}
    <div class="idea-actions">
      <button class="like-btn ${liked ? 'liked' : ''}" data-action="like">
        <span class="heart">${liked ? '❤️' : '🤍'}</span>
        <span>${likesCount}</span>
      </button>
      <button class="btn btn-ghost btn-sm" data-action="comments">
        💬 ${data.commentCount || 0}
      </button>
      ${!isDone ? `
        <button class="btn btn-soft btn-sm" data-action="take" ${alreadyTaking && !isAuthor ? 'disabled' : ''}>
          ${alreadyTaking ? '✓ Ты в деле' : 'Я реализую'}
        </button>
      ` : ''}
      ${!isDone && (alreadyTaking || isAuthor) ? `
        <button class="btn btn-success btn-sm" data-action="solution">🚀 Поделиться решением</button>
      ` : ''}
    </div>
    <div class="comments-section" style="display:none;" data-comments>
      <div class="comment-list" data-comment-list></div>
      <div class="comment-form">
        <input type="text" class="comment-input" placeholder="Написать комментарий…" maxlength="300" />
        <button class="comment-submit">→</button>
      </div>
    </div>
  `;

  // Автор -> быстрый просмотр профиля
  el.querySelector('.author-link').addEventListener('click', (e) => {
    const uid = e.currentTarget.dataset.uid;
    if (uid) openProfilePreview(uid);
  });

  // Like
  el.querySelector('[data-action="like"]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const likedNow = btn.classList.contains('liked');
    btn.disabled = true;
    try {
      const ideaRef = doc(db, 'ideas', data.id);
      await updateDoc(ideaRef, {
        likes: likedNow ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
      });
      if (!likedNow && !isAuthor) {
        await addNotification(data.authorUid, 'like', `${currentUserProfile.displayName} лайкнул(а) твою идею «${data.title}»`, data.id);
      }
    } catch (err) { alert(err.message); }
    finally { btn.disabled = false; }
  });

  // Take
  const takeBtn = el.querySelector('[data-action="take"]');
  if (takeBtn) {
    takeBtn.addEventListener('click', async () => {
      takeBtn.disabled = true;
      try {
        await updateDoc(doc(db, 'ideas', data.id), { takers: arrayUnion(currentUser.uid) });
        await addNotification(data.authorUid, 'take', `${currentUserProfile.displayName} взял(а) твою идею «${data.title}» в работу`, data.id);
      } catch (err) { alert(err.message); takeBtn.disabled = false; }
    });
  }

  // Solution
  const solBtn = el.querySelector('[data-action="solution"]');
  if (solBtn) solBtn.addEventListener('click', () => openSolutionModal(data));

  // Comments toggle
  const commentsBtn = el.querySelector('[data-action="comments"]');
  const commentsSection = el.querySelector('[data-comments]');
  const commentListEl = el.querySelector('[data-comment-list]');
  const commentInput = el.querySelector('.comment-input');
  const commentSubmit = el.querySelector('.comment-submit');
  let commentsLoaded = false;

  commentsBtn.addEventListener('click', async () => {
    const isHidden = commentsSection.style.display === 'none';
    commentsSection.style.display = isHidden ? 'block' : 'none';
    if (isHidden && !commentsLoaded) {
      await loadComments(data.id, commentListEl);
      commentsLoaded = true;
    }
  });

  commentSubmit.addEventListener('click', async () => {
    const text = commentInput.value.trim();
    if (!text) return;
    commentSubmit.disabled = true;
    try {
      await addDoc(collection(db, 'ideas', data.id, 'comments'), {
        text,
        authorUid: currentUser.uid,
        authorName: currentUserProfile.displayName,
        createdAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'ideas', data.id), {
        commentCount: (data.commentCount || 0) + 1
      });
      if (!isAuthor) {
        await addNotification(data.authorUid, 'comment', `${currentUserProfile.displayName} прокомментировал(а) идею «${data.title}»`, data.id);
      }
      commentInput.value = '';
      await loadComments(data.id, commentListEl);
    } catch (e) { alert(e.message); }
    finally { commentSubmit.disabled = false; }
  });

  return el;
}

async function loadComments(ideaId, container) {
  container.innerHTML = '<div style="color:var(--muted);font-size:13px;">Загрузка…</div>';
  try {
    const q = query(collection(db, 'ideas', ideaId, 'comments'), orderBy('createdAt', 'asc'));
    const snap = await getDocs(q);
    container.innerHTML = '';
    if (snap.empty) {
      container.innerHTML = '<div style="color:var(--muted);font-size:13px;">Комментариев пока нет</div>';
      return;
    }
    snap.forEach(d => {
      const c = d.data();
      const div = document.createElement('div');
      div.className = 'comment';
      div.innerHTML = `
        <div class="comment-avatar">${(c.authorName || '?')[0].toUpperCase()}</div>
        <div class="comment-content">
          <button class="comment-author" data-uid="${escapeHtml(c.authorUid)}">${escapeHtml(c.authorName || 'аноним')}</button>
          <div class="comment-text">${escapeHtml(c.text)}</div>
        </div>
      `;
      div.querySelector('.comment-author').addEventListener('click', (e) => {
        openProfilePreview(e.currentTarget.dataset.uid);
      });
      container.appendChild(div);
    });
  } catch (e) {
    container.innerHTML = `<div style="color:var(--danger);font-size:13px;">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

// ---------- Notifications ----------
async function addNotification(toUid, type, text, ideaId) {
  if (!toUid || toUid === currentUser.uid) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      toUid, type, text, ideaId,
      fromUid: currentUser.uid,
      fromName: currentUserProfile.displayName,
      read: false,
      createdAt: serverTimestamp()
    });
  } catch (e) { console.warn('notif fail', e); }
}

let unsubNotif = null;
function loadNotifications() {
  if (unsubNotif) unsubNotif();
  const q = query(
    collection(db, 'notifications'),
    where('toUid', '==', currentUser.uid),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  unsubNotif = onSnapshot(q, (snap) => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const unread = list.filter(n => !n.read).length;
    const badge = $('notifBadge');
    badge.style.display = unread ? 'flex' : 'none';
    badge.textContent = unread > 9 ? '9+' : unread;

    const listEl = $('notifList');
    listEl.innerHTML = '';
    if (!list.length) {
      listEl.innerHTML = '<div class="notif-empty">Пока нет уведомлений</div>';
      return;
    }
    list.forEach(n => {
      const div = document.createElement('div');
      div.className = 'notif-item' + (n.read ? ' read' : '');
      const date = n.createdAt?.toDate?.();
      const t = date ? date.toLocaleDateString('ru-RU', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '';
      div.innerHTML = `<div class="dot"></div><div style="flex:1;">${escapeHtml(n.text)}<div style="font-size:11px;color:var(--muted);margin-top:3px;">${t}</div></div>`;
      listEl.appendChild(div);
    });
  }, (err) => {
    console.warn('notif error', err);
  });
}

$('notifBtn').addEventListener('click', async () => {
  const panel = $('notifPanel');
  const isHidden = panel.style.display === 'none';
  panel.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    // пометить как прочитанные
    try {
      const q = query(collection(db, 'notifications'), where('toUid', '==', currentUser.uid), where('read', '==', false));
      const snap = await getDocs(q);
      snap.forEach(d => updateDoc(d.ref, { read: true }));
    } catch (e) { console.warn(e); }
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.notif-wrap')) $('notifPanel').style.display = 'none';
});

// ---------- Profile preview ----------
async function openProfilePreview(uid) {
  previewTargetUid = uid;
  const body = $('profilePreviewBody');
  body.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);">Загрузка профиля…</div>';
  $('profileModal').style.display = 'flex';

  try {
    const [userSnap, ideasSnap, solSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(query(collection(db, 'ideas'), where('authorUid', '==', uid))),
      getDocs(query(collection(db, 'ideas'), where('solution.byUid', '==', uid)))
    ]);

    const u = userSnap.exists() ? userSnap.data() : { displayName: 'Пользователь', email: '' };
    const ideasCount = ideasSnap.size;
    const solsCount = solSnap.size;
    const likesReceived = ideasSnap.docs.reduce((s, d) => s + (d.data().likes?.length || 0), 0);

    body.innerHTML = `
      <div class="profile-preview-header">
        <div class="profile-avatar">${(u.displayName || '?')[0].toUpperCase()}</div>
        <div class="profile-info">
          <h3>${escapeHtml(u.displayName || 'Пользователь')}</h3>
          <div class="handle">${escapeHtml(u.email || '')}</div>
          ${u.bio ? `<div style="font-size:13px;color:var(--text-2);margin-top:6px;">${escapeHtml(u.bio)}</div>` : ''}
        </div>
      </div>
      <div class="profile-stats">
        <div class="stat"><div class="num">${ideasCount}</div><div class="label">Идей</div></div>
        <div class="stat"><div class="num">${solsCount}</div><div class="label">Решений</div></div>
        <div class="stat"><div class="num">${likesReceived}</div><div class="label">Лайков</div></div>
      </div>
    `;
  } catch (e) {
    body.innerHTML = `<div style="color:var(--danger);padding:20px;">Ошибка: ${escapeHtml(e.message)}</div>`;
  }
}

$('closeProfileModal').addEventListener('click', () => $('profileModal').style.display = 'none');
$('profileModal').addEventListener('click', (e) => {
  if (e.target === $('profileModal')) $('profileModal').style.display = 'none';
});
$('openFullProfile').addEventListener('click', () => {
  if (previewTargetUid) location.href = `profile.html?uid=${previewTargetUid}`;
});

// ---------- Solution modal ----------
function openSolutionModal(idea) {
  solutionTargetId = idea.id;
  $('modalIdeaTitle').textContent = `«${idea.title}»`;
  $('solutionUrl').value = '';
  $('solutionNote').value = '';
  $('solutionModal').style.display = 'flex';
}
$('cancelSolution').addEventListener('click', () => {
  $('solutionModal').style.display = 'none';
  solutionTargetId = null;
});
$('solutionModal').addEventListener('click', (e) => {
  if (e.target === $('solutionModal')) {
    $('solutionModal').style.display = 'none';
    solutionTargetId = null;
  }
});

$('submitSolution').addEventListener('click', async () => {
  const url = $('solutionUrl').value.trim();
  const note = $('solutionNote').value.trim();
  if (!url) return alert('Добавь ссылку на репозиторий или демо');

  $('submitSolution').disabled = true;
  try {
    const idea = allIdeas.find(i => i.id === solutionTargetId);
    await updateDoc(doc(db, 'ideas', solutionTargetId), {
      solution: {
        url, note,
        byUid: currentUser.uid,
        byName: currentUserProfile.displayName,
        byEmail: currentUser.email,
        at: serverTimestamp()
      }
    });
    if (idea && idea.authorUid !== currentUser.uid) {
      await addNotification(idea.authorUid, 'solution',
        `${currentUserProfile.displayName} реализовал(а) твою идею «${idea.title}»`, idea.id);
    }
    $('solutionModal').style.display = 'none';
    solutionTargetId = null;
    showToast('Решение отправлено 🚀');
  } catch (e) { alert('Ошибка: ' + e.message); }
  finally { $('submitSolution').disabled = false; }
});

// ---------- Toast & Helpers ----------
function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 0.3s'; }, 2200);
  setTimeout(() => t.remove(), 2600);
}

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
