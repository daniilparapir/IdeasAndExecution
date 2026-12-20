import { auth, db } from './firebase.js';
import { onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  doc, getDoc, updateDoc, collection, query, where, getDocs, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let currentUser = null;
let targetUid = null;
let isOwnProfile = false;

// theme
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

$('logoHome').addEventListener('click', () => location.href = 'index.html');
$('logoutBtn').addEventListener('click', () => signOut(auth));

onAuthStateChanged(auth, async (user) => {
  if (!user) { location.href = 'auth.html'; return; }
  currentUser = user;

  const params = new URLSearchParams(location.search);
  targetUid = params.get('uid') || user.uid;
  isOwnProfile = targetUid === user.uid;

  await renderProfile();
});

async function renderProfile() {
  const userSnap = await getDoc(doc(db, 'users', targetUid));
  const u = userSnap.exists() ? userSnap.data() : { displayName: 'Пользователь', email: '' };

  // ideas authored
  const ideasQ = query(collection(db, 'ideas'), where('authorUid', '==', targetUid));
  const ideasSnap = await getDocs(ideasQ);
  const ideas = ideasSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  ideas.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

  // solutions by user
  const solQ = query(collection(db, 'ideas'), where('solution.byUid', '==', targetUid));
  const solSnap = await getDocs(solQ);
  const solutions = solSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  const likesReceived = ideas.reduce((s, i) => s + (i.likes?.length || 0), 0);

  $('profileHeader').innerHTML = `
    <div class="profile-avatar lg">${(u.displayName || '?')[0].toUpperCase()}</div>
    <h2>${escapeHtml(u.displayName || 'Пользователь')}</h2>
    <div class="handle">${escapeHtml(u.email || '')}</div>
    ${u.bio ? `<div class="bio">${escapeHtml(u.bio)}</div>` : ''}
    <div class="profile-stats" style="margin-top:18px;">
      <div class="stat"><div class="num">${ideas.length}</div><div class="label">Идей</div></div>
      <div class="stat"><div class="num">${solutions.length}</div><div class="label">Решений</div></div>
      <div class="stat"><div class="num">${likesReceived}</div><div class="label">Лайков</div></div>
    </div>
    ${isOwnProfile ? `<button class="btn btn-soft btn-sm" id="editBtn" style="margin-top:16px;">Редактировать</button>` : ''}
  `;

  if (isOwnProfile) {
    $('editBtn').addEventListener('click', () => {
      $('editName').value = u.displayName || '';
      $('editBio').value = u.bio || '';
      $('editModal').style.display = 'flex';
    });
  }

  // render ideas
  const ideasEl = $('userIdeas');
  ideasEl.innerHTML = '';
  if (!ideas.length) ideasEl.innerHTML = '<p class="empty">Идей пока нет</p>';
  ideas.forEach(i => ideasEl.appendChild(renderMiniIdea(i, false)));

  // render solutions
  const solEl = $('userSolutions');
  solEl.innerHTML = '';
  if (!solutions.length) solEl.innerHTML = '<p class="empty">Решений пока нет</p>';
  solutions.forEach(i => solEl.appendChild(renderMiniIdea(i, true)));
}

function renderMiniIdea(data, isSolution) {
  const el = document.createElement('article');
  el.className = 'idea-card';
  const date = data.createdAt?.toDate?.();
  const t = date ? date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '…';
  const isDone = !!data.solution;
  const statusClass = isDone ? 'status-done' : (data.takers?.length ? 'status-progress' : 'status-open');
  const statusText = isDone ? '✓ Реализовано' : (data.takers?.length ? '⚙ В работе' : '● Свободна');

  el.innerHTML = `
    <div class="idea-header">
      <div>
        <div class="idea-title">${escapeHtml(data.title)}</div>
        <div class="idea-meta">${t} · ❤️ ${data.likes?.length || 0} · 💬 ${data.commentCount || 0}</div>
      </div>
      <span class="status-badge ${statusClass}">${statusText}</span>
    </div>
    <div class="idea-body">${escapeHtml(data.description)}</div>
    ${isSolution && data.solution ? `
      <div class="solution-box">
        <div class="solution-title">🚀 Решение</div>
        ${data.solution.url ? `<div><a href="${escapeHtml(data.solution.url)}" target="_blank" rel="noopener">${escapeHtml(data.solution.url)}</a></div>` : ''}
        ${data.solution.note ? `<div style="margin-top:6px;">${escapeHtml(data.solution.note)}</div>` : ''}
      </div>
    ` : ''}
  `;
  return el;
}

$('cancelEdit').addEventListener('click', () => $('editModal').style.display = 'none');
$('editModal').addEventListener('click', (e) => {
  if (e.target === $('editModal')) $('editModal').style.display = 'none';
});
$('saveEdit').addEventListener('click', async () => {
  const name = $('editName').value.trim();
  const bio = $('editBio').value.trim();
  if (!name) return alert('Введи имя');
  $('saveEdit').disabled = true;
  try {
    await updateDoc(doc(db, 'users', targetUid), { displayName: name, bio });
    $('editModal').style.display = 'none';
    await renderProfile();
  } catch (e) { alert(e.message); }
  finally { $('saveEdit').disabled = false; }
});

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
