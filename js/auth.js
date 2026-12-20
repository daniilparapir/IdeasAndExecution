import { auth } from './firebase.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

let isLogin = true;
const $ = (id) => document.getElementById(id);

// если уже вошёл — на главную
onAuthStateChanged(auth, (user) => { if (user) location.href = 'index.html'; });

$('switchLink').addEventListener('click', (e) => {
  e.preventDefault();
  isLogin = !isLogin;
  $('title').textContent = isLogin ? 'Вход' : 'Регистрация';
  $('sub').textContent = isLogin ? 'Добро пожаловать в IdeaHub' : 'Создай аккаунт за 10 секунд';
  $('submitBtn').textContent = isLogin ? 'Войти' : 'Зарегистрироваться';
  $('switchText').textContent = isLogin ? 'Нет аккаунта?' : 'Уже есть аккаунт?';
  $('switchLink').textContent = isLogin ? 'Зарегистрироваться' : 'Войти';
  $('errorMsg').textContent = '';
});

$('submitBtn').addEventListener('click', async () => {
  const email = $('email').value.trim();
  const password = $('password').value;
  $('errorMsg').textContent = '';

  if (!email || password.length < 6) {
    $('errorMsg').textContent = 'Введи корректный email и пароль (мин. 6 символов)';
    return;
  }

  try {
    if (isLogin) {
      await signInWithEmailAndPassword(auth, email, password);
    } else {
      await createUserWithEmailAndPassword(auth, email, password);
    }
    location.href = 'index.html';
  } catch (e) {
    const map = {
      'auth/invalid-credential': 'Неверный email или пароль',
      'auth/email-already-in-use': 'Этот email уже зарегистрирован',
      'auth/invalid-email': 'Некорректный email',
      'auth/weak-password': 'Пароль слишком слабый'
    };
    $('errorMsg').textContent = map[e.code] || 'Ошибка: ' + e.message;
  }
});
