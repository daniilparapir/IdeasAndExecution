import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBvSTVBdQNC7viif2f3z1ILzJqNuqnbRr4",
  authDomain: "com-example-myapplicatio-8c75e.firebaseapp.com",
  projectId: "com-example-myapplicatio-8c75e",
  storageBucket: "com-example-myapplicatio-8c75e.firebasestorage.app",
  messagingSenderId: "203556269668",
  appId: "1:203556269668:web:0091ab7d123edeb39d7971"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
