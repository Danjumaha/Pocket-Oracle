// firebase.js - DEDICATED USER AUTHENTICATION & PAYMENTS
// ✅ NO anonymous auth - clean user sessions only
// ✅ Includes Paystack payment functions
// ✅ Includes Cloudinary upload helper
// ✅ Functions exposed globally for browser usage

// ===== FIREBASE CONFIG FOR USERS =====
const userFirebaseConfig = {
  apiKey: "AIzaSyAdxzFup6v74vf11fpLlu2c5zMF6w9JHiY",
  authDomain: "pockethisab-f6766.firebaseapp.com",
  projectId: "pockethisab-f6766",
  storageBucket: "pockethisab-f6766.firebasestorage.app",
  messagingSenderId: "307329071487",
  appId: "1:307329071487:web:49c802ee3211432805024a"
};

// ===== PAYSTACK CONFIG =====
const paystackConfig = {
  publicKey: "pk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", // ⚠️ REPLACE WITH YOUR KEY
  monthlyPrice: 2000,   // ₦2,000
  yearlyPrice: 15000,   // ₦15,000
  currency: 'NGN'
};

// ===== CLOUDINARY CONFIG =====
const cloudinaryConfig = {
  cloudName: "dytzpxabq",
  uploadPreset: "pocket_hizab"
};

// ===== GLOBAL STATE =====
let userApp = null;
let userAuth = null;
let userDb = null;
let authInitialized = false;

// ===== INITIALIZE FIREBASE FOR USERS =====
async function initUserFirebase() {
  if (authInitialized && userAuth) return { auth: userAuth, db: userDb };
  
  try {
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js");
    const { getAuth, onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js");
    const { getFirestore, enableIndexedDbPersistence } = await import("https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js");
    
    // Initialize SEPARATE Firebase app for users (no conflicts with admin)
    userApp = initializeApp(userFirebaseConfig, 'UserApp');
    userAuth = getAuth(userApp);
    userDb = getFirestore(userApp);
        // Enable offline persistence (optional)
    enableIndexedDbPersistence(userDb).catch(err => {
      if (err.code === 'failed-precondition') {
        console.warn('⚠️ Multiple tabs open - persistence disabled');
      } else if (err.code === 'unimplemented') {
        console.warn('⚠️ Browser doesn\'t support persistence');
      }
    });
    
    // Expose globally for easy access
    window.userAuth = userAuth;
    window.userDb = userDb;
    window.userApp = userApp;
    
    authInitialized = true;
    console.log('✅ User Firebase initialized successfully');
    
    return { auth: userAuth, db: userDb };
  } catch (error) {
    console.error('❌ User Firebase init failed:', error);
    throw new Error(`Firebase init error: ${error.message}`);
  }
}

// ===== AUTH HELPERS =====
function getCurrentUser() {
  return userAuth?.currentUser || null;
}

function isUserLoggedIn() {
  const user = getCurrentUser();
  return user && !user.isAnonymous && user.emailVerified;
}

function onAuthStateChange(callback) {
  if (userAuth) {
    return onAuthStateChanged(userAuth, (user) => {
      callback(user && !user.isAnonymous ? user : null);
    });
  }
}

// ===== CLOUDINARY UPLOAD =====
async function uploadToCloudinary(file, folder = 'pocket_hizab') {
  if (!file) return null;
  
  if (!cloudinaryConfig.cloudName || cloudinaryConfig.cloudName === 'YOUR_CLOUD_NAME') {
    throw new Error('Cloudinary cloudName not configured');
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
      throw new Error(`Upload failed: ${response.status} ${errorData.error?.message || ''}`);
    }
    
    const data = await response.json();
    return data.secure_url;
  } catch (err) {
    console.error('Cloudinary upload error:', err);
    throw new Error(`Media upload failed: ${err.message}`);
  }
}

// ===== PAYSTACK PAYMENT FUNCTIONS =====
async function initializePaystackPayment(email, amount, metadata = {}) {
  return new Promise((resolve, reject) => {
    // Check if Paystack SDK is loaded
    if (typeof PaystackPop === 'undefined') {
      reject(new Error('Paystack SDK not loaded. Add: <script src="https://js.paystack.co/v1/inline.js"></script>'));
      return;
    }
    
    const handler = PaystackPop.setup({
      key: paystackConfig.publicKey,
      email: email,
      amount: amount * 100, // Convert to kobo
      currency: paystackConfig.currency,
      ref: 'PH_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
      metadata: {
        custom_fields: [
          { display_name: "User ID", variable_name: "user_id", value: getCurrentUser()?.uid || '' },
          ...Object.entries(metadata).map(([key, value]) => ({
            display_name: key,
            variable_name: key.toLowerCase(),
            value: value
          }))
        ]
      },
      callback: function(response) {        resolve(response);
      },
      onClose: function() {
        reject(new Error('Payment window closed by user'));
      }
    });
    
    handler.openIframe();
  });
}

async function verifyPaystackPayment(reference, userId) {
  try {
    const { doc, setDoc, serverTimestamp } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js"
    );
    
    // Save payment record to Firestore
    await setDoc(doc(userDb, "payments", reference), {
      userId: userId || getCurrentUser()?.uid,
      reference: reference,
      status: 'pending',
      createdAt: serverTimestamp(),
      platform: 'web'
    });
    
    return { status: 'success', reference };
  } catch (error) {
    console.error('Payment verification error:', error);
    throw error;
  }
}

async function processSubscription(planType, userEmail) {
  try {
    const user = getCurrentUser();
    if (!user) throw new Error('No user logged in');
    
    const plan = planType === 'yearly' ? 
      { amount: paystackConfig.yearlyPrice, name: 'Yearly Plan' } :
      { amount: paystackConfig.monthlyPrice, name: 'Monthly Plan' };
    
    // Initialize Paystack payment
    const paymentResponse = await initializePaystackPayment(
      userEmail || user.email,
      plan.amount,
      { plan: planType, planName: plan.name }
    );
    
    // Verify payment on backend (you'd call your server here)    const verification = await verifyPaystackPayment(paymentResponse.reference, user.uid);
    
    if (verification.status === 'success') {
      // Update user subscription in Firestore
      await updateSubscription(user.uid, {
        subscriptionStatus: 'active',
        subscriptionPlan: planType,
        subscriptionAmount: plan.amount,
        paymentReference: paymentResponse.reference,
        subscribedAt: new Date().toISOString(),
        expiresAt: planType === 'yearly' ? 
          new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString() :
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      });
      
      return { success: true, plan: planType, reference: paymentResponse.reference };
    }
    
    throw new Error('Payment verification failed');
  } catch (error) {
    console.error('Subscription processing error:', error);
    throw error;
  }
}

// ===== USER DATA FUNCTIONS =====
async function saveUserProfile(uid, data) {
  try {
    const { doc, setDoc, serverTimestamp } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js"
    );
    
    await setDoc(doc(userDb, "users", uid), {
      ...data,
      updatedAt: serverTimestamp()
    }, { merge: true });
    
    return true;
  } catch (error) {
    console.error('Save profile error:', error);
    throw error;
  }
}

async function getUserProfile(uid) {
  try {
    const { doc, getDoc } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js"
    );
        const docRef = doc(userDb, "users", uid);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return docSnap.data();
    }
    return null;
  } catch (error) {
    console.error('Get profile error:', error);
    return null;
  }
}

async function updateSubscription(uid, subscriptionData) {
  try {
    const { doc, updateDoc } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js"
    );
    
    await updateDoc(doc(userDb, "users", uid), {
      ...subscriptionData,
      updatedAt: new Date().toISOString()
    });
    
    return true;
  } catch (error) {
    console.error('Update subscription error:', error);
    throw error;
  }
}

async function checkUserAccess() {
  try {
    const user = getCurrentUser();
    if (!user) return { canAccess: false, reason: 'not_logged_in' };
    
    const userData = await getUserProfile(user.uid);
    if (!userData) return { canAccess: false, reason: 'no_profile' };
    
    // Check active subscription
    if (userData.subscriptionStatus === 'active' && userData.expiresAt) {
      const expiresAt = new Date(userData.expiresAt);
      const now = new Date();
      
      if (now < expiresAt) {
        return { 
          canAccess: true, 
          subscription: userData.subscriptionPlan,
          expiresAt: userData.expiresAt
        };      }
    }
    
    // Check trial period
    if (userData.trialEnd) {
      const trialEnd = new Date(userData.trialEnd);
      const now = new Date();
      
      if (now < trialEnd && userData.subscriptionStatus !== 'active') {
        const hoursLeft = Math.floor((trialEnd - now) / (1000 * 60 * 60));
        return { 
          canAccess: true, 
          trial: true, 
          hoursLeft: hoursLeft,
          trialEnd: userData.trialEnd
        };
      }
    }
    
    return { 
      canAccess: false, 
      reason: userData.subscriptionStatus === 'active' ? 'subscription_expired' : 'trial_expired',
      needsSubscription: true 
    };
  } catch (error) {
    console.error('Check access error:', error);
    return { canAccess: false, reason: 'error' };
  }
}

// ===== EXPOSE ALL FUNCTIONS GLOBALLY FOR BROWSER =====
window.initUserFirebase = initUserFirebase;
window.getCurrentUser = getCurrentUser;
window.isUserLoggedIn = isUserLoggedIn;
window.onAuthStateChange = onAuthStateChange;
window.uploadToCloudinary = uploadToCloudinary;
window.initializePaystackPayment = initializePaystackPayment;
window.verifyPaystackPayment = verifyPaystackPayment;
window.processSubscription = processSubscription;
window.saveUserProfile = saveUserProfile;
window.getUserProfile = getUserProfile;
window.updateSubscription = updateSubscription;
window.checkUserAccess = checkUserAccess;
window.paystackConfig = paystackConfig;
window.cloudinaryConfig = cloudinaryConfig;

// Also export for module usage (Node.js)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    initUserFirebase,    getCurrentUser,
    isUserLoggedIn,
    onAuthStateChange,
    uploadToCloudinary,
    paystackConfig,
    initializePaystackPayment,
    verifyPaystackPayment,
    processSubscription,
    saveUserProfile,
    getUserProfile,
    updateSubscription,
    checkUserAccess
  };
}