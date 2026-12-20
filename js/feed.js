import { auth, db } from './firebase.js';
import { onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let currentUser = null;

onAuthStateChanged(auth, (user) => {
  if (!user) { location.href = 'auth.html'; return; }
  currentUser = user;
  $('userEmail').textContent = user.email.split('@')[0];
  loadFeed();
});

$('logoutBtn').addEventListener('click', () => signOut(auth));

$('ideaDesc').addEventListener('input', (e) => {
  $('charCount').textContent = `${e.target.value.length} / 800`;
});

$('publishBtn').addEventListener('click', async () => {
  const title = $('ideaTitle').value.trim();
  const desc = $('ideaDesc').value.trim();
  if (!title || !desc) return alert('Заполни название и описание');

  $('publishBtn').disabled = true;
  try {
    await addDoc(collection(db, 'ideas'), {
      title, description: desc,
      authorEmail: currentUser.email,
      authorUid: currentUser.uid,
      createdAt: serverTimestamp(),
      takers: []
    });
    $('ideaTitle').value = '';
    $('ideaDesc').value = '';
    $('charCount').textContent = '0 / 800';
  } catch (e) {
    alert('Ошибка публикации: ' + e.message);
  } finally {
    $('publishBtn').disabled = false;
  }
});

function loadFeed() {
  const q = query(collection(db, 'ideas'), orderBy('createdAt', 'desc'));
  onSnapshot(q, (snap) => {
    const feed = $('feed');
    feed.innerHTML = '';
    if (snap.empty) {
      feed.innerHTML = '<p class="empty">Пока нет идей. Будь первым! 🚀</p>';
      return;
    }
    snap.forEach((d) => feed.appendChild(renderIdea(d.id, d.data())));
  }, (err) => {
    $('feed').innerHTML = `<p class="empty">Ошибка загрузки: ${err.message}</p>`;
  });
}

function renderIdea(id, data) {
  const el = document.createElement('article');
  el.className = 'idea-card';

  const date = data.createdAt?.toDate?.();
  const timeStr = date ? date.toLocaleDateString('ru-RU', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '…';
  const takersCount = data.takers?.length || 0;
  const already = data.takers?.includes(currentUser.uid);

  el.innerHTML = `
    <div class="idea-header">
      <div>
        <div class="idea-title">${escapeHtml(data.title)}</div>
        <div class="idea-meta">${escapeHtml(data.authorEmail?.split('@')[0] || 'аноним')} · ${timeStr}</div>
      </div>
      ${takersCount ? `<span class="tag">👨‍💻 ${takersCount}</span>` : ''}
    </div>
    <div class="idea-body">${escapeHtml(data.description)}</div>
    <div class="idea-actions">
      <button class="btn btn-ghost takeBtn" ${already ? 'disabled' : ''}>
        ${already ? '✓ Ты уже берёшь' : 'Я реализую'}
      </button>
    </div>
  `;

  el.querySelector('.takeBtn').addEventListener('click', async () => {
    const btn = el.querySelector('.takeBtn');
    btn.disabled = true;
    try {
      await updateDoc(doc(db, 'ideas', id), { takers: arrayUnion(currentUser.uid) });
    } catch (e) {
      alert(e.message);
      btn.disabled = false;
    }
  });

  return el;
}

function escapeHtml(s = '') {
  return s.replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}
