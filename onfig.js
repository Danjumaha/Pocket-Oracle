// config.js - Firebase + Cloudinary Central Config
const firebaseConfig = {
  apiKey: "AIzaSyAdxzFup6v74vf11fpLlu2c5zMF6w9JHiY",
  authDomain: "pockethisab-f6766.firebaseapp.com",
  projectId: "pockethisab-f6766",
  storageBucket: "pockethisab-f6766.firebasestorage.app",
  messagingSenderId: "307329071487",
  appId: "1:307329071487:web:49c802ee3211432805024a"
};

const cloudinaryConfig = {
  cloudName: "dytzpxabq",
  uploadPreset: "pocket_hizab"
};

const appConfig = {
  enableOffline: true,
  anonymousAuth: true,
  debug: false
};

let firebaseInitialized = false;
let initPromise = null;

async function initFirebase() {
  if (firebaseInitialized) return window.db;
  if (initPromise) return initPromise;
  
  initPromise = (async () => {
    try {
      const { initializeApp } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js");
      const { getFirestore, enableIndexedDbPersistence } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
      const { getAuth, signInAnonymously, onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js");
      
      const app = initializeApp(firebaseConfig);
      const db = getFirestore(app);
      const auth = getAuth(app);
      
      if (appConfig.enableOffline) {
        enableIndexedDbPersistence(db).catch(err => {
          if (appConfig.debug) console.warn('Persistence error:', err.code);
        });
      }
      
      if (appConfig.anonymousAuth) {
        try {
          await signInAnonymously(auth);
          if (appConfig.debug) console.log('✅ Anonymous auth successful');
        } catch (authErr) {
          if (appConfig.debug) console.warn('⚠️ Anonymous auth failed:', authErr.code);        }
      }
      
      if (appConfig.debug) {
        onAuthStateChanged(auth, (user) => {
          console.log('👤 Auth state:', user ? `UID: ${user.uid}` : 'No user');
        });
      }
      
      window.db = db;
      window.auth = auth;
      window.app = app;
      firebaseInitialized = true;
      
      if (appConfig.debug) console.log('✅ Firebase initialized successfully');
      return db;
      
    } catch (err) {
      console.error('❌ Firebase init failed:', err);
      throw new Error(`Firebase init error: ${err.message}`);
    }
  })();
  
  return initPromise;
}

async function uploadToCloudinary(file, folder = 'pocket_hizab') {
  if (!file) return null;
  
  if (!cloudinaryConfig.cloudName || cloudinaryConfig.cloudName === 'YOUR_CLOUD_NAME') {
    throw new Error('Cloudinary cloudName not configured in config.js');
  }
  if (!cloudinaryConfig.uploadPreset) {
    throw new Error('Cloudinary uploadPreset not configured in config.js');
  }
  
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cloudinaryConfig.uploadPreset);
  formData.append('folder', `${folder}/${new Date().toISOString().split('T')[0]}`);
  
  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudinaryConfig.cloudName}/auto/upload`,
      { method: 'POST', body: formData }
    );
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Cloudinary upload failed: ${response.status} ${errorData.error?.message || ''}`);    }
    
    const data = await response.json();
    return data.secure_url;
  } catch (err) {
    console.error('Cloudinary upload error:', err);
    throw new Error(`Media upload failed: ${err.message}`);
  }
}

async function saveStarContent(data, id = null) {
  await initFirebase();
  const { collection, doc, setDoc, updateDoc, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
  
  const contentData = {
    ...data,
    updated_at: serverTimestamp()
  };
  
  try {
    if (id) {
      await updateDoc(doc(window.db, "star_content", id), contentData);
      if (appConfig.debug) console.log('✅ Content updated:', id);
      return id;
    } else {
      contentData.created_at = serverTimestamp();
      const docRef = doc(collection(window.db, "star_content"));
      await setDoc(docRef, contentData);
      if (appConfig.debug) console.log('✅ Content created:', docRef.id);
      return docRef.id;
    }
  } catch (err) {
    console.error('❌ Firestore save error:', err);
    if (err.code === 'permission-denied') {
      throw new Error('Permission denied. Check Firestore security rules and ensure Anonymous Auth is enabled.');
    } else if (err.code === 'failed-precondition') {
      throw new Error('Firestore index required.');
    }
    throw err;
  }
}

async function deleteStarContent(id) {
  await initFirebase();
  const { doc, deleteDoc } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
  
  try {
    await deleteDoc(doc(window.db, "star_content", id));
    if (appConfig.debug) console.log('✅ Content deleted:', id);
    return true;  } catch (err) {
    console.error('❌ Delete error:', err);
    if (err.code === 'permission-denied') {
      throw new Error('Permission denied. Check Firestore security rules.');
    }
    throw err;
  }
}

// ✅ UPDATED FUNCTION - NO INDEX REQUIRED
async function loadStarContent(starId, gender) {
  await initFirebase();
  const { collection, query, where, getDocs } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
  
  try {
    // Query WITHOUT orderBy - no index needed!
    const q = query(
      collection(window.db, "star_content"),
      where("star_id", "==", parseInt(starId)),
      where("gender", "==", gender)
    );
    
    const snapshot = await getDocs(q);
    const results = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    
    // Sort client-side by section_order
    return results.sort((a, b) => (a.section_order || 0) - (b.section_order || 0));
    
  } catch (err) {
    console.error('❌ Load error:', err);
    if (err.code === 'permission-denied') {
      throw new Error('Cannot read content. Check Firestore rules allow public read.');
    }
    throw err;
  }
}

async function saveHistoryToFirestore(input, output, tab, mediaUrl = null, metadata = {}) {
  try {
    await initFirebase();
    const { collection, addDoc, serverTimestamp } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
    
    await addDoc(collection(window.db, "calculations"), {
      userId: window.auth?.currentUser?.uid || 'anonymous',
      input,
      output,
      tab,
      mediaUrl,
      metadata,
      timestamp: serverTimestamp(),      device: navigator.userAgent
    });
    
    return true;
  } catch (err) {
    console.warn('⚠️ History save failed (offline or permission):', err.message);
    saveHistoryToLocal(input, output, tab, mediaUrl);
    return false;
  }
}

async function loadHistoryFromFirestore(limit = 50) {
  try {
    await initFirebase();
    const { collection, query, orderBy, limit: limitFn, getDocs } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
    
    const q = query(
      collection(window.db, "calculations"),
      orderBy("timestamp", "desc"),
      limitFn(limit)
    );
    
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (err) {
    console.warn('⚠️ History load failed, using local:', err.message);
    return getHistoryFromLocal();
  }
}

function saveHistoryToLocal(input, output, tab, mediaUrl = null) {
  const item = { 
    id: Date.now(), 
    input, 
    output, 
    tab, 
    mediaUrl, 
    time: new Date().toLocaleTimeString(),
    local: true 
  };
  
  let history = JSON.parse(localStorage.getItem('pocket_hizab_history') || '[]');
  history.unshift(item);
  if (history.length > 50) history = history.slice(0, 50);
  localStorage.setItem('pocket_hizab_history', JSON.stringify(history));
}

function getHistoryFromLocal() {
  return JSON.parse(localStorage.getItem('pocket_hizab_history') || '[]');
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    initFirebase,
    uploadToCloudinary,
    saveStarContent,
    deleteStarContent,
    loadStarContent,
    saveHistoryToFirestore,
    loadHistoryFromFirestore
  };
}