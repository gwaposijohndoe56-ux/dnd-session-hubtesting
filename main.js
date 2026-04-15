import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged } from "firebase/auth";
import { getFirestore, collection, doc, setDoc, onSnapshot, updateDoc, deleteDoc, addDoc, query, orderBy } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCporJwHtTMePYQRBqLA37SZ8q5cUyaOUQ",
  authDomain: "dndproject-b49cc.firebaseapp.com",
  projectId: "dndproject-b49cc",
  storageBucket: "dndproject-b49cc.firebasestorage.app",
  messagingSenderId: "105012558734",
  appId: "1:105012558734:web:c50431dd47df71e5a602df"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Global State
let currentUser = null;
let userRole = 'player'; // or 'dm'
let localStream = null;
const peerConnections = {};

const servers = { iceServers: [{ urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] }] };

// --- AUTHENTICATION ---
async function handleLogin(email, pass, role) {
    try {
        const userCred = await signInWithEmailAndPassword(auth, email, pass);
        userRole = role;
        setupUI(userCred.user);
    } catch (err) {
        alert("The Tavern Guard denies you: " + err.message);
    }
}

// --- LOBBY SYSTEM ---
function joinQueue(user) {
    setDoc(doc(db, "lobby", user.uid), {
        name: user.email.split('@')[0],
        status: "waiting",
        ready: false,
        role: userRole,
        muted: false,
        isAllowedToSpeak: true,
        joinedAt: Date.now()
    });
}

function toggleReady() {
    const userRef = doc(db, "lobby", auth.currentUser.uid);
    updateDoc(userRef, { ready: true, status: "ready" });
}

// --- DM CONTROLS ---
function setupDMListeners() {
    if (userRole !== 'dm') return;

    onSnapshot(collection(db, "lobby"), (snapshot) => {
        const list = document.getElementById('player-list');
        list.innerHTML = "";
        snapshot.forEach(pDoc => {
            const p = pDoc.data();
            const el = document.createElement('div');
            el.className = "player-card";
            el.innerHTML = `
                <span>${p.name} [${p.status}]</span>
                <div>
                    <button onclick="mutePlayer('${pDoc.id}', ${!p.muted})">${p.muted ? 'Unmute' : 'Mute'}</button>
                    <button onclick="kickPlayer('${pDoc.id}')" style="background:var(--blood)">Kick</button>
                </div>
            `;
            list.appendChild(el);
        });
    });
}

// --- SESSION MANAGEMENT ---
async function startSession() {
    const sessionId = "session_" + Date.now();
    const lobbySnapshot = await query(collection(db, "lobby"));
    // Signal all ready players to join
    updateDoc(doc(db, "config", "currentSession"), {
        active: true,
        id: sessionId,
        startTime: Date.now()
    });
}

// --- WEBRTC CORE (The "Summoning") ---
async function initCall() {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    document.getElementById('localVideo').srcObject = localStream;
    document.getElementById('video-grid').style.display = 'grid';
    document.getElementById('lobby-view').style.display = 'none';

    // Listen for DM mute commands
    onSnapshot(doc(db, "lobby", auth.currentUser.uid), (doc) => {
        const data = doc.data();
        if (data.muted) {
            localStream.getAudioTracks()[0].enabled = false;
        } else {
            localStream.getAudioTracks()[0].enabled = true;
        }
    });
}

// --- UI ROUTING ---
onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        document.getElementById('auth-section').style.display = 'none';
        document.getElementById('tavern-main').style.display = 'block';
        joinQueue(user);
        
        if (userRole === 'dm') {
            document.getElementById('dm-panel').style.display = 'block';
            setupDMListeners();
        } else {
            document.getElementById('player-panel').style.display = 'block';
        }

        // Listen for session start
        onSnapshot(doc(db, "config", "currentSession"), (snapshot) => {
            if (snapshot.data()?.active) {
                initCall();
            }
        });
    }
});

window.handleLogin = handleLogin;
window.toggleReady = toggleReady;
window.startSession = startSession;
