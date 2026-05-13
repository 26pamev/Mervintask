import * as THREE from 'three';
import confetti from 'canvas-confetti';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, deleteDoc, doc, updateDoc } from "firebase/firestore";

// --- FIREBASE CONFIG ---
const firebaseConfig = {
  apiKey: "AIzaSyCQDFwfIpxxIT0ZuyBhKJD1ddMevQi-84k",
  authDomain: "mervintask.firebaseapp.com",
  projectId: "mervintask",
  storageBucket: "mervintask.firebasestorage.app",
  messagingSenderId: "451862689400",
  appId: "1:451862689400:web:4e9a3122a8fcdc77271f8d",
  measurementId: "G-GDTB0WPJ33"
};

let db, tasksCol;
try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    tasksCol = collection(db, "tasks");
} catch (e) { console.error("Firebase Error:", e); }

// --- STATE ---
const CONFIG = { PASSWORD: "260895", INACTIVITY_LIMIT: 60000, WHATSAPP: "6282199844482" };
let isAuthenticated = sessionStorage.getItem('auth') === 'true';
let tasks = JSON.parse(localStorage.getItem('tasks')) || [];
let points, inactivityTimer;

const elements = {
  loginOverlay: document.getElementById('login-overlay'),
  loginForm: document.getElementById('login-form'),
  passwordInput: document.getElementById('password-input'),
  loginError: document.getElementById('login-error'),
  mainContent: document.getElementById('main-content'),
  logoutBtn: document.getElementById('logout-btn'),
  menuItems: document.querySelectorAll('.menu-item'),
  sections: document.querySelectorAll('.app-section'),
  taskForm: document.getElementById('task-form'),
  taskInput: document.getElementById('task-input'),
  taskDate: document.getElementById('task-date'),
  taskList: document.getElementById('task-list'),
  scheduleList: document.getElementById('schedule-list'),
  themeBtn: document.getElementById('theme-btn'),
  datetime: document.getElementById('datetime-display'),
  waReminder: document.getElementById('wa-reminder')
};

// --- AUTH & SECURITY ---
const checkAuth = () => {
  if (isAuthenticated) {
    elements.loginOverlay.style.display = 'none';
    elements.mainContent.style.display = 'flex';
    elements.waReminder.style.display = 'flex';
    initApp();
    startTracker();
  }
};

const login = (e) => {
  e.preventDefault();
  if (elements.passwordInput.value === CONFIG.PASSWORD) {
    isAuthenticated = true;
    sessionStorage.setItem('auth', 'true');
    elements.loginOverlay.style.display = 'none';
    elements.mainContent.style.display = 'flex';
    elements.waReminder.style.display = 'flex';
    initApp();
    startTracker();
  } else {
    elements.loginError.textContent = "Password salah!";
  }
};

const logout = () => {
  isAuthenticated = false;
  sessionStorage.removeItem('auth');
  location.reload();
};

const startTracker = () => {
  const reset = () => {
    clearTimeout(inactivityTimer);
    if (isAuthenticated) inactivityTimer = setTimeout(logout, CONFIG.INACTIVITY_LIMIT);
  };
  ['mousemove', 'mousedown', 'keypress', 'scroll', 'touchstart'].forEach(e => window.addEventListener(e, reset));
  reset();
};

// --- TASK LOGIC ---
const saveLocal = () => localStorage.setItem('tasks', JSON.stringify(tasks));

const syncTasks = () => {
  if (!tasksCol) return;
  const q = query(tasksCol, orderBy("date", "asc"));
  
  onSnapshot(q, (snapshot) => {
    // Ambil data dari Cloud
    const cloudTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    
    // Simpan ke State Utama
    tasks = cloudTasks;
    saveLocal();
    renderTasks();
    updateReports();
  }, (err) => {
    console.error("FIREBASE ERROR:", err.message);
    if (err.message.includes("permission-denied")) {
        alert("ERROR: Akses Database Ditolak! Harap ganti 'allow read, write: if false' menjadi 'if true' di Firebase Rules Anda.");
    }
    renderTasks();
  });
};

const renderTasks = (targetId = 'task-list') => {
  const container = document.getElementById(targetId);
  if (!container) return;
  container.innerHTML = '';
  
  // Sortir secara lokal agar tampilan konsisten
  tasks.sort((a, b) => new Date(a.date) - new Date(b.date));

  tasks.forEach((task, index) => {
    const card = document.createElement('div');
    card.className = `task-card ${task.completed ? 'completed' : ''}`;
    const d = new Date(task.date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    card.innerHTML = `
      <div class="checkbox"><i class="fas fa-check" style="color:white; display:${task.completed ? 'block' : 'none'}"></i></div>
      <div class="task-info">
        <span class="task-text">${task.text}</span>
        <span class="task-date"><i class="far fa-calendar-check"></i> ${d}</span>
      </div>
      <button class="delete-btn"><i class="fas fa-trash-alt"></i></button>
    `;

    card.onclick = async (e) => {
      if (e.target.closest('.delete-btn')) return;
      const originalStatus = task.completed;
      task.completed = !task.completed;
      renderTasks(targetId);
      
      try {
          if (task.id) await updateDoc(doc(db, "tasks", task.id), { completed: task.completed });
          if (task.completed) confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
          saveLocal();
      } catch (e) {
          task.completed = originalStatus; // Rollback if error
          renderTasks(targetId);
          alert("Gagal memperbarui status. Cek Firebase Rules Anda.");
      }
    };

    card.querySelector('.delete-btn').onclick = async (e) => {
      e.stopPropagation();
      if (!confirm("Hapus data ini secara permanen dari Cloud?")) return;
      const tid = task.id;
      
      try {
          if (tid) await deleteDoc(doc(db, "tasks", tid));
          tasks.splice(index, 1);
          saveLocal();
          renderTasks(targetId);
          updateReports();
      } catch (e) {
          alert("Gagal menghapus. Pastikan Firebase Rules diatur ke 'if true'.");
      }
    };

    container.appendChild(card);
  });
};

const updateReports = () => {
  document.getElementById('stat-total').textContent = tasks.length;
  document.getElementById('stat-completed').textContent = tasks.filter(t => t.completed).length;
  document.getElementById('stat-pending').textContent = tasks.filter(t => !t.completed).length;
};

// --- SYSTEM ---
const initThree = () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('canvas-container').appendChild(renderer.domElement);
  const geo = new THREE.BufferGeometry();
  const pos = [];
  for(let i=0; i<2000; i++) pos.push(Math.random()*2000-1000, Math.random()*2000-1000, Math.random()*2000-1000);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0x00f2ff, size: 2, transparent: true, opacity: 0.4 });
  points = new THREE.Points(geo, mat);
  scene.add(points);
  camera.position.z = 500;
  const anim = () => { requestAnimationFrame(anim); points.rotation.x += 0.0002; points.rotation.y += 0.0002; renderer.render(scene, camera); };
  anim();
};

const initApp = () => {
  elements.taskDate.value = new Date().toISOString().split('T')[0];
  elements.taskForm.onsubmit = async (e) => {
    e.preventDefault();
    const text = elements.taskInput.value.trim();
    if (text) {
      const nt = { text, date: elements.taskDate.value, completed: false };
      try {
          await addDoc(tasksCol, nt);
          elements.taskInput.value = '';
      } catch (err) {
          alert("Gagal menyimpan ke Cloud! Penyebab: Aturan Firebase Anda masih 'if false'. Harap ubah menjadi 'if true'.");
      }
    }
  };

  elements.menuItems.forEach(item => item.onclick = () => {
    const target = item.dataset.section;
    elements.menuItems.forEach(m => m.classList.toggle('active', m === item));
    elements.sections.forEach(s => s.classList.toggle('active', s.id === `section-${target}`));
    if (target === 'reports') updateReports();
    if (target === 'schedule') renderTasks('schedule-list');
  });

  elements.themeBtn.onclick = () => {
    const t = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.body.setAttribute('data-theme', t);
  };

  elements.logoutBtn.onclick = logout;
  syncTasks();
  renderTasks();
  updateReports();
  setInterval(() => {
    elements.datetime.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, 1000);
};

initThree();
elements.loginForm.onsubmit = login;
checkAuth();
