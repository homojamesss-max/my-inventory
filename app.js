// --- CONFIGURATION ---
const firebaseConfig = {
  apiKey: "AIzaSyAw9j1xBAOBPKA22nxvJwdL1G5eqUAClQA",
  authDomain: "quickstock-7bd92.firebaseapp.com",
  projectId: "quickstock-7bd92",
  storageBucket: "quickstock-7bd92.firebasestorage.app",
  messagingSenderId: "259922847395",
  appId: "1:259922847395:web:b7878b6b750c4a8a9d0116"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

let currentMode = "sell";
let html5QrCode = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 250 });

// --- AUTH LOGIC ---
function login() {
    auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
}

function logout() {
    auth.signOut().then(() => location.reload());
}

auth.onAuthStateChanged(user => {
    if (user) {
        document.getElementById('login-page').classList.add('hidden');
        document.getElementById('app-page').classList.remove('hidden');
        document.getElementById('user-email').innerText = user.email;
        html5QrCode.render(onScanSuccess);
        loadInventory(); // Load list on login
    }
});

// --- UI LOGIC ---
function setMode(mode) {
    currentMode = mode;
    const el = document.getElementById('mode-indicator');
    el.innerText = `MODE: ${mode.toUpperCase()}`;
    el.className = (mode === "sell") ? "h4 mb-3 text-success fw-bold" : "h4 mb-3 text-primary fw-bold";
}

function showStatus(text, type = "info") {
    const msg = document.getElementById('status-msg');
    msg.className = `alert alert-${type}`;
    msg.innerText = text;
    msg.classList.remove('hidden');
}

// --- CORE FUNCTIONALITY ---
async function onScanSuccess(decodedText) {
    showStatus("Scanning: " + decodedText, "info");
    
    const docRef = db.collection("products").doc(decodedText);
    const doc = await docRef.get();

    if (doc.exists) {
        const data = doc.data();
        if (data.ownerEmail !== auth.currentUser.email) {
            showStatus("Unauthorized access!", "danger");
            return;
        }

        // Update Stock
        const change = (currentMode === "sell") ? -1 : 1;
        const newStock = (data.currentStock || 0) + change;
        
        await docRef.update({ currentStock: newStock });
        
        // Log it
        await db.collection("logs").add({
            barcode: decodedText,
            name: data.name,
            action: currentMode,
            owner: auth.currentUser.email,
            time: firebase.firestore.FieldValue.serverTimestamp()
        });

        showStatus(`Updated: ${data.name} (Stock: ${newStock})`, "success");
        loadInventory();
    } else {
        // If item doesn't exist, show "Add New" form
        showStatus("New item detected! Please register it.", "warning");
        document.getElementById('add-item-form').classList.remove('hidden');
        document.getElementById('new-barcode').value = decodedText;
    }
}

async function saveNewItem() {
    const barcode = document.getElementById('new-barcode').value;
    const name = document.getElementById('new-name').value;
    const stock = parseInt(document.getElementById('new-stock').value);

    if (!name) return alert("Enter a name!");

    await db.collection("products").doc(barcode).set({
        name: name,
        currentStock: stock,
        ownerEmail: auth.currentUser.email
    });

    document.getElementById('add-item-form').classList.add('hidden');
    showStatus("Product registered!", "success");
    loadInventory();
}

async function loadInventory() {
    const list = document.getElementById('inventory-list');
    list.innerHTML = `<li class="list-group-item text-center">Loading...</li>`;
    
    const snapshot = await db.collection("products")
        .where("ownerEmail", "==", auth.currentUser.email)
        .get();

    list.innerHTML = "";
    snapshot.forEach(doc => {
        const item = doc.data();
        list.innerHTML += `
            <li class="list-group-item d-flex justify-content-between align-items-center">
                <div>
                    <strong>${item.name}</strong><br>
                    <small class="text-muted">${doc.id}</small>
                </div>
                <span class="badge bg-dark rounded-pill">${item.currentStock}</span>
            </li>`;
    });
}