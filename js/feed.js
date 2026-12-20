import { auth, db } from './firebase.js';
import { onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  collection, addDoc, onSnapshot, query, orderBy, serverTimestamp,
  doc, updateDoc, setDoc, arrayUnion, arrayRemove, getDoc, getDocs, where, limit, increment, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentUserProfile = null;
let allIdeas = [];
let currentFilter = 'all';
let currentSort = 'new';
let searchTerm = '';
let currentCategory = 'all';
let solutionTargetId = null;
let previewTargetUid = null;
let editTargetIdea = null;
let unsubFeed = null;

// ---------- SVG иконки (inline) ----------
const ICONS = {
  heart: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  comment: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  check: `<svg class="icon icon-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`,
  rocket: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
  x: `<svg class="icon icon-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  link: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  send: `<svg class="icon icon-sm" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`
};

// ---------- Тема ----------
const savedTheme = localStorage.getItem('theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

$('themeToggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
});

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
  if (snap.exists()) currentUserProfile = snap.data();
  else {
    currentUserProfile = { displayName: currentUser.email.split('@')[0], email: currentUser.email };
    await setDoc(ref, currentUserProfile, { merge: true }).catch(() => {});
  }
  $('userEmail').textContent = currentUserProfile.displayName;
  $('userAvatar').textContent = (currentUserProfile.displayName || '?')[0].toUpperCase();
  if ($('composeAvatar')) $('composeAvatar').textContent = (currentUserProfile.displayName || '?')[0].toUpperCase();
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
  btn.textContent = '+ ' + tag;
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
  $('charCount').textContent = `${e.target.value.length} / 1200`;
});

$('publishBtn').addEventListener('click', async () => {
  const title = $('ideaTitle').value.trim();
  const desc = $('ideaDesc').value.trim();
  const rawTags = $('tagInput').value.trim();
  const tags = rawTags ? rawTags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 8) : [];
  const category = $('ideaCategory')?.value || 'other';
  const technologies = $('ideaTech')?.value.trim() || '';
  const desiredOutcome = $('ideaOutcome')?.value.trim() || '';
  if (!title || !desc) return alert('Заполни название и описание');

  $('publishBtn').disabled = true;
  try {
    await addDoc(collection(db, 'ideas'), {
      title, description: desc, tags, category, technologies, desiredOutcome,
      authorEmail: currentUser.email,
      authorName: currentUserProfile.displayName,
      authorUid: currentUser.uid,
      createdAt: serverTimestamp(),
      likes: [], takers: [], solution: null, implementationCount: 0,
      status: 'open', commentCount: 0
    });
    $('ideaTitle').value = '';
    $('ideaDesc').value = '';
    $('tagInput').value = '';
    if ($('ideaCategory')) $('ideaCategory').value = 'other';
    if ($('ideaTech')) $('ideaTech').value = '';
    if ($('ideaOutcome')) $('ideaOutcome').value = '';
    $('charCount').textContent = '0 / 1200';
    showToast('Идея опубликована');
  } catch (e) { alert('Ошибка: ' + e.message); }
  finally { $('publishBtn').disabled = false; }
});

// ---------- Filters ----------
document.querySelectorAll('[data-filter]').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    currentFilter = chip.dataset.filter;
    renderFeed();
  });
});

$('searchInput').addEventListener('input', (e) => {
  searchTerm = e.target.value.toLowerCase().trim();
  renderFeed();
});

$('categorySelect')?.addEventListener('change', (e) => {
  currentCategory = e.target.value;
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

  // Community overview is derived from the same live Firestore snapshot.
  const completed = allIdeas.filter(i => i.status === 'completed' || !!i.solution).length;
  const active = allIdeas.filter(i => !i.solution && i.status !== 'completed' && !(i.takers || []).length).length;
  if ($('totalIdeas')) $('totalIdeas').textContent = allIdeas.length.toLocaleString('ru-RU');
  if ($('activeIdeas')) $('activeIdeas').textContent = active.toLocaleString('ru-RU');
  if ($('doneIdeas')) $('doneIdeas').textContent = completed.toLocaleString('ru-RU');

  // Show the most frequently used tags and make them usable as search shortcuts.
  const tagCounts = new Map();
  allIdeas.forEach(i => (i.tags || []).forEach(t => {
    const tag = String(t).trim();
    if (tag) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }));
  const topics = [...tagCounts.entries()].sort((a,b) => b[1] - a[1]).slice(0, 8);
  const topicsEl = $('popularTopics');
  if (topicsEl) {
    topicsEl.innerHTML = topics.length ? '' : '<span class="side-muted">Теги появятся после публикации идей.</span>';
    topics.forEach(([tag]) => {
      const button = document.createElement('button');
      button.className = 'topic-pill';
      button.type = 'button';
      button.textContent = '#' + tag;
      button.addEventListener('click', () => {
        $('searchInput').value = tag;
        searchTerm = tag.toLowerCase();
        renderFeed();
        $('feed').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      topicsEl.appendChild(button);
    });
  }

  let list = [...allIdeas];
  if (currentFilter === 'open') list = list.filter(i => !i.solution && i.status !== 'completed' && !(i.takers?.length) && !(i.implementationCount));
  else if (currentFilter === 'progress') list = list.filter(i => !i.solution && i.status !== 'completed' && i.takers?.length > 0);
  else if (currentFilter === 'done') list = list.filter(i => i.solution || i.status === 'completed' || i.implementationCount > 0);

  if (searchTerm) {
    list = list.filter(i =>
      String(i.title || '').toLowerCase().includes(searchTerm) ||
      String(i.description || '').toLowerCase().includes(searchTerm) ||
      (i.tags || []).some(t => String(t).toLowerCase().includes(searchTerm)) ||
      String(i.category || '').toLowerCase().includes(searchTerm) ||
      String(i.technologies || '').toLowerCase().includes(searchTerm) ||
      (i.authorName || '').toLowerCase().includes(searchTerm)
    );
  }
  if (currentCategory !== 'all') list = list.filter(i => (i.category || 'other') === currentCategory);

  if (currentSort === 'likes') list.sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0));
  else if (currentSort === 'comments') list.sort((a, b) => (b.commentCount || 0) - (a.commentCount || 0));

  if (!list.length) {
    feed.innerHTML = '<p class="empty">Пока нет идей. Будь первым!</p>';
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
  const takers = data.takers || [];
  const takersCount = takers.length;
  const alreadyTaking = takers.includes(currentUser.uid);
  const isDone = data.status === 'completed' || !!data.solution;
  const isAuthor = data.authorUid === currentUser.uid;
  const implementationCount = Number(data.implementationCount || 0);
  const statusClass = isDone ? 'status-done' : (implementationCount ? 'status-done' : (takersCount ? 'status-progress' : 'status-open'));
  const statusText = isDone ? 'Завершена' : (implementationCount ? 'Есть реализации' : (takersCount ? 'В разработке' : 'Открыта'));
  const categoryLabels = { programming:'Программирование', web:'Веб-разработка', mobile:'Мобильные приложения', games:'Игры', '3d':'3D-моделирование', design:'UI/UX-дизайн', other:'Другие проекты' };
  const categoryHtml = `<span class="category-pill">${escapeHtml(categoryLabels[data.category || 'other'] || 'Другие проекты')}</span>`;
  const techHtml = data.technologies ? `<div class="idea-tech"><span>Технологии</span>${escapeHtml(data.technologies)}</div>` : '';
  const outcomeHtml = data.desiredOutcome ? `<div class="idea-outcome"><strong>Результат:</strong> ${escapeHtml(data.desiredOutcome)}</div>` : '';

  const tagsHtml = (data.tags || []).map(t => `<span class="tag-badge">${escapeHtml(t)}</span>`).join('');

  const legacySolutionBox = data.solution ? `
    <div class="solution-box">
      <div class="solution-title">${ICONS.check} Ранее опубликованная реализация</div>
      ${data.solution.url ? `<div><a href="${escapeHtml(data.solution.url)}" target="_blank" rel="noopener">${escapeHtml(data.solution.url)}</a></div>` : ''}
      ${data.solution.note ? `<div style="margin-top:6px;">${escapeHtml(data.solution.note)}</div>` : ''}
    </div>
  ` : '';

  // Кнопка "Я реализую" только если не автор и ещё не взял
  const takeBtnHtml = (!isDone && !isAuthor)
    ? (alreadyTaking
        ? `<button class="btn btn-danger btn-xs" data-action="leave">
             ${ICONS.x} Отказаться
           </button>`
        : `<button class="btn btn-soft btn-xs" data-action="take">
             ${ICONS.check} Я реализую
           </button>`)
    : '';

  const solutionBtnHtml = (!isDone && (alreadyTaking || isAuthor))
    ? `<button class="btn btn-success btn-xs" data-action="solution">
         ${ICONS.rocket} Добавить реализацию
       </button>`
    : '';

  const ownerActionsHtml = isAuthor ? `
    <button class="btn btn-fill btn-xs" data-action="edit-idea">Редактировать</button>
    <button class="btn btn-danger btn-xs" data-action="delete-idea">Удалить</button>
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
    <div class="idea-classification">${categoryHtml}${tagsHtml ? `<div class="idea-tags">${tagsHtml}</div>` : ''}</div>
    <div class="idea-body">${escapeHtml(data.description)}</div>
    ${techHtml}${outcomeHtml}
    ${legacySolutionBox}
    <section class="implementations-block" data-implementations>
      <div class="implementations-heading"><strong>Реализации</strong><span>${implementationCount}</span></div>
      <div class="implementations-list"><span class="side-muted">Загрузка реализаций…</span></div>
    </section>
    <div class="idea-actions">
      <button class="like-btn ${liked ? 'liked' : ''}" data-action="like">
        <span class="heart">${ICONS.heart}</span>
        <span>${likes.length}</span>
      </button>
      <button class="like-btn" data-action="comments">
        ${ICONS.comment} ${data.commentCount || 0}
      </button>
      ${takeBtnHtml}
      ${solutionBtnHtml}
      ${ownerActionsHtml}
    </div>
    <div class="comments-section" style="display:none;" data-comments>
      <div class="comment-list" data-comment-list></div>
      <div class="comment-form">
        <textarea class="comment-input" rows="1" placeholder="Написать комментарий… (Enter — отправить, Shift + Enter — новая строка)" maxlength="300"></textarea>
        <button class="comment-submit">${ICONS.send}</button>
      </div>
    </div>
  `;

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
      await updateDoc(doc(db, 'ideas', data.id), {
        likes: likedNow ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
      });
      if (!likedNow && !isAuthor) {
        await addNotification(data.authorUid, 'like', `${currentUserProfile.displayName} лайкнул(а) идею «${data.title}»`, data.id);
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
        await addNotification(data.authorUid, 'take', `${currentUserProfile.displayName} взял(а) идею «${data.title}» в работу`, data.id);
      } catch (err) { alert(err.message); takeBtn.disabled = false; }
    });
  }

  // Leave (отказаться)
  const leaveBtn = el.querySelector('[data-action="leave"]');
  if (leaveBtn) {
    leaveBtn.addEventListener('click', async () => {
      leaveBtn.disabled = true;
      try {
        await updateDoc(doc(db, 'ideas', data.id), { takers: arrayRemove(currentUser.uid) });
        showToast('Ты отказался от идеи');
      } catch (err) { alert(err.message); leaveBtn.disabled = false; }
    });
  }

  // Solution
  const solBtn = el.querySelector('[data-action="solution"]');
  if (solBtn) solBtn.addEventListener('click', () => openSolutionModal(data));

  const editIdeaBtn = el.querySelector('[data-action="edit-idea"]');
  if (editIdeaBtn) editIdeaBtn.addEventListener('click', () => openEditIdeaModal(data));
  const deleteIdeaBtn = el.querySelector('[data-action="delete-idea"]');
  if (deleteIdeaBtn) deleteIdeaBtn.addEventListener('click', async () => {
    if (!confirm('Удалить эту идею? Это действие нельзя отменить.')) return;
    deleteIdeaBtn.disabled = true;
    try {
      await deleteDoc(doc(db, 'ideas', data.id));
      showToast('Публикация удалена');
    } catch (err) { alert('Не удалось удалить идею: ' + err.message); deleteIdeaBtn.disabled = false; }
  });

  // Comments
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

  commentInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      commentSubmit.click();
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
      await updateDoc(doc(db, 'ideas', data.id), { commentCount: increment(1) });
      if (!isAuthor) {
        await addNotification(data.authorUid, 'comment', `${currentUserProfile.displayName} прокомментировал(а) «${data.title}»`, data.id);
      }
      commentInput.value = '';
      await loadComments(data.id, commentListEl);
    } catch (e) { alert(e.message); }
    finally { commentSubmit.disabled = false; }
  });

  loadImplementations(data.id, el.querySelector('.implementations-list'));

  return el;
}

async function loadImplementations(ideaId, container) {
  try {
    const q = query(collection(db, 'ideas', ideaId, 'implementations'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    container.innerHTML = '';
    if (snap.empty) {
      container.innerHTML = '<span class="side-muted">Пока нет опубликованных реализаций.</span>';
      return;
    }
    snap.forEach(docSnap => {
      const item = docSnap.data();
      const card = document.createElement('article');
      card.className = 'implementation-card';
      const link = safeHttpUrl(item.url);
      card.innerHTML = `<div class="implementation-author">${escapeHtml(item.byName || 'Участник')} <span>· ${item.createdAt?.toDate?.().toLocaleDateString('ru-RU') || 'недавно'}</span></div>
        ${item.note ? `<p>${escapeHtml(item.note)}</p>` : ''}
        ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">Открыть результат ↗</a>` : ''}`;
      container.appendChild(card);
    });
  } catch (err) {
    container.innerHTML = `<span class="side-muted">Не удалось загрузить реализации: ${escapeHtml(err.message)}</span>`;
  }
}

function safeHttpUrl(value) {
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; }
  catch { return ''; }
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
        <div class="comment-avatar">${escapeHtml((c.authorName || '?')[0].toUpperCase())}</div>
        <div class="comment-content">
          <button class="comment-author" data-uid="${escapeHtml(c.authorUid || '')}">${escapeHtml(c.authorName || 'аноним')}</button>
          <div class="comment-text">${escapeHtml(c.text || '')}</div>
        </div>
        ${c.authorUid === currentUser.uid ? '<button class="comment-delete" type="button" title="Удалить комментарий">Удалить</button>' : ''}
      `;
      div.querySelector('.comment-author').addEventListener('click', (e) => {
        openProfilePreview(e.currentTarget.dataset.uid);
      });
      const deleteBtn = div.querySelector('.comment-delete');
      if (deleteBtn) deleteBtn.addEventListener('click', async () => {
        deleteBtn.disabled = true;
        try {
          await deleteDoc(doc(db, 'ideas', ideaId, 'comments', d.id));
          await updateDoc(doc(db, 'ideas', ideaId), { commentCount: increment(-1) });
          await loadComments(ideaId, container);
        } catch (err) { alert('Не удалось удалить комментарий: ' + err.message); deleteBtn.disabled = false; }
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
  }, (err) => console.warn('notif error', err));
}

$('notifBtn').addEventListener('click', async () => {
  const panel = $('notifPanel');
  const isHidden = panel.style.display === 'none';
  panel.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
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
  body.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);">Загрузка…</div>';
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

// ---------- Idea editing ----------
function openEditIdeaModal(idea) {
  editTargetIdea = idea.id;
  $('editIdeaTitle').value = idea.title || '';
  $('editIdeaDesc').value = idea.description || '';
  $('editIdeaTags').value = (idea.tags || []).join(', ');
  $('editIdeaModal').style.display = 'flex';
}
$('cancelEditIdea').addEventListener('click', () => {
  $('editIdeaModal').style.display = 'none';
  editTargetIdea = null;
});
$('editIdeaModal').addEventListener('click', (event) => {
  if (event.target === $('editIdeaModal')) {
    $('editIdeaModal').style.display = 'none';
    editTargetIdea = null;
  }
});
$('saveEditIdea').addEventListener('click', async () => {
  const title = $('editIdeaTitle').value.trim();
  const description = $('editIdeaDesc').value.trim();
  const tags = $('editIdeaTags').value.split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 5);
  if (!title || !description) return alert('Заполни название и описание идеи.');
  if (!editTargetIdea) return;
  $('saveEditIdea').disabled = true;
  try {
    await updateDoc(doc(db, 'ideas', editTargetIdea), { title, description, tags });
    $('editIdeaModal').style.display = 'none';
    editTargetIdea = null;
    showToast('Изменения сохранены');
  } catch (err) { alert('Не удалось сохранить изменения: ' + err.message); }
  finally { $('saveEditIdea').disabled = false; }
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
    if (!url || !safeHttpUrl(url)) throw new Error('Укажи корректную ссылку, начинающуюся с http:// или https://');
    await addDoc(collection(db, 'ideas', solutionTargetId, 'implementations'), {
      url: safeHttpUrl(url), note,
      byUid: currentUser.uid,
      byName: currentUserProfile.displayName,
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, 'ideas', solutionTargetId), {
      implementationCount: increment(1),
      status: 'has-implementations'
    });
    if (idea && idea.authorUid !== currentUser.uid) {
      await addNotification(idea.authorUid, 'solution', `${currentUserProfile.displayName} реализовал(а) «${idea.title}»`, idea.id);
    }
    $('solutionModal').style.display = 'none';
    solutionTargetId = null;
    showToast('Решение отправлено');
  } catch (e) { alert('Ошибка: ' + e.message); }
  finally { $('submitSolution').disabled = false; }
});

// ---------- Helpers ----------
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
