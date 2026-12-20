import { auth, db } from './firebase.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  doc, setDoc, getDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const savedTheme = localStorage.getItem('theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);

let isLogin = true;
const $ = (id) => document.getElementById(id);

onAuthStateChanged(auth, (user) => { if (user) location.href = 'index.html'; });

$('switchLink').addEventListener('click', (e) => {
  e.preventDefault();
  isLogin = !isLogin;
  $('title').textContent = isLogin ? 'Вход в аккаунт' : 'Создать аккаунт';
  $('sub').textContent = isLogin ? 'Продолжи, чтобы делиться идеями' : 'Регистрация занимает 10 секунд';
  $('submitBtn').textContent = isLogin ? 'Войти' : 'Зарегистрироваться';
  $('switchText').textContent = isLogin ? 'Нет аккаунта?' : 'Уже есть аккаунт?';
  $('switchLink').textContent = isLogin ? 'Зарегистрироваться' : 'Войти';
  $('errorMsg').textContent = '';
});

const submitAuth = async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  $('errorMsg').textContent = '';

  if (!email || password.length < 6) {
    $('errorMsg').textContent = 'Введи корректный email и пароль (мин. 6 символов)';
    return;
  }

  $('submitBtn').disabled = true;
  try {
    if (isLogin) {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      // создать документ пользователя
      const userRef = doc(db, 'users', cred.user.uid);
      const existing = await getDoc(userRef);
      if (!existing.exists()) {
        await setDoc(userRef, {
          displayName: email.split('@')[0],
          email,
          bio: '',
          createdAt: serverTimestamp()
        });
      }
    }
    location.href = 'index.html';
  } catch (e) {
    const map = {
      'auth/invalid-credential': 'Неверный email или пароль',
      'auth/email-already-in-use': 'Этот email уже зарегистрирован',
      'auth/invalid-email': 'Некорректный email',
      'auth/weak-password': 'Пароль слишком слабый',
      'auth/operation-not-allowed': 'Включи Email/Password в Firebase Console → Authentication → Sign-in method'
    };
    $('errorMsg').textContent = map[e.code] || 'Ошибка: ' + e.message;
  } finally {
    $('submitBtn').disabled = false;
  }
};
$('submitBtn').addEventListener('click', submitAuth);
$('password').addEventListener('keydown', (event) => { if (event.key === 'Enter') submitAuth(); });
$('email').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('password').focus(); });
