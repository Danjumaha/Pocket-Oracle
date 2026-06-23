// auth.js - USER AUTHENTICATION LOGIC
// ✅ Works with firebase.js (NOT config.js)
// ✅ Proper login/signup flow
// ✅ Email verification handling
// ✅ Clean session management
// ✅ No auto-login issues

// ===== GLOBAL STATE =====
let currentUser = null;
let authReady = false;

// ===== INITIALIZE ON PAGE LOAD =====
document.addEventListener('DOMContentLoaded', async () => {
  try {
    // Initialize Firebase for users
    await initUserFirebase();
    
    // Wait a moment for auth state to settle
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Check current auth state
    await checkAuthState();
    
    authReady = true;
    console.log('✅ Auth system ready');
  } catch (error) {
    console.error('❌ Auth initialization failed:', error);
    authReady = false;
  }
});

// ===== CHECK AUTH STATE =====
async function checkAuthState() {
  try {
    const user = getCurrentUser();
    
    // Only consider user logged in if:
    // 1. User exists
    // 2. User is NOT anonymous
    // 3. User has verified email (optional - can be relaxed for trial)
    if (user && !user.isAnonymous) {
      currentUser = user;
      
      // Save to localStorage for persistence
      localStorage.setItem('pocket_user', JSON.stringify({
        email: user.email,
        uid: user.uid,
        loginAt: Date.now(),
        emailVerified: user.emailVerified
      }));      
      // Update UI
      updateAuthUI(true, user);
      
      console.log('✓ User authenticated:', user.email);
      return user;
    } else {
      // User is logged out or anonymous
      currentUser = null;
      localStorage.removeItem('pocket_user');
      updateAuthUI(false, null);
      
      console.log('○ No authenticated user');
      return null;
    }
  } catch (error) {
    console.error('Auth state check failed:', error);
    currentUser = null;
    updateAuthUI(false, null);
    return null;
  }
}

// ===== UPDATE UI BASED ON AUTH STATE =====
function updateAuthUI(isLoggedIn, user) {
  // Update navigation auth buttons
  const authButtons = document.getElementById('authButtons');
  const userMenu = document.getElementById('userMenu');
  const userName = document.getElementById('userName');
  const sidebarUser = document.getElementById('sidebarUser');
  
  if (isLoggedIn && user) {
    // Show logged-in state
    if (authButtons) authButtons.style.display = 'none';
    if (userMenu) {
      userMenu.style.display = 'flex';
      if (userName) userName.textContent = user.email?.split('@')[0] || 'User';
    }
    if (sidebarUser) {
      sidebarUser.textContent = `Welcome, ${user.email?.split('@')[0] || 'User'}`;
    }
    
    // Enable protected features
    document.querySelectorAll('.locked-feature').forEach(el => {
      el.classList.remove('locked');
      const badge = el.querySelector('.login-badge');
      if (badge) badge.style.display = 'none';
    });
  } else {
    // Show logged-out state    if (authButtons) authButtons.style.display = 'flex';
    if (userMenu) userMenu.style.display = 'none';
    if (sidebarUser) sidebarUser.textContent = 'Welcome, Guest';
    
    // Lock protected features
    document.querySelectorAll('.locked-feature').forEach(el => {
      el.classList.add('locked');
      const badge = el.querySelector('.login-badge');
      if (badge) badge.style.display = 'block';
    });
  }
}

// ===== LOGIN FUNCTION =====
async function handleLogin(event) {
  event.preventDefault();
  
  // Get form elements
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const rememberCheckbox = document.getElementById('remember');
  const loginBtn = document.getElementById('loginBtn');
  
  // Get values
  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const remember = rememberCheckbox?.checked || false;
  
  // ===== VALIDATION =====
  let hasError = false;
  
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailInput.classList.add('error');
    hasError = true;
  } else {
    emailInput.classList.remove('error');
  }
  
  if (!password || password.length < 6) {
    passwordInput.classList.add('error');
    hasError = true;
  } else {
    passwordInput.classList.remove('error');
  }
  
  if (hasError) {
    showToast('Please fix the highlighted fields', 'error');
    return;
  }
    // ===== SUBMIT LOGIN =====
  loginBtn.disabled = true;
  loginBtn.innerHTML = '<span class="loading"></span> Signing in...';
  
  try {
    // Ensure Firebase is ready
    if (!authReady) {
      await initUserFirebase();
      authReady = true;
    }
    
    // Import Firebase auth method
    const { signInWithEmailAndPassword } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js"
    );
    
    // Attempt sign in
    const userCredential = await signInWithEmailAndPassword(userAuth, email, password);
    const user = userCredential.user;
    
    // ===== SUCCESS =====
    currentUser = user;
    
    // Save session to localStorage
    if (remember) {
      localStorage.setItem('pocket_user', JSON.stringify({
        email: user.email,
        uid: user.uid,
        loginAt: Date.now(),
        emailVerified: user.emailVerified
      }));
    }
    
    // Show success message
    showToast('✓ Signed in successfully!', 'success');
    
    // Update UI immediately
    updateAuthUI(true, user);
    
    // Redirect after short delay
    setTimeout(() => {
      const redirect = localStorage.getItem('ph_redirect_after_login') || 'index.html';
      localStorage.removeItem('ph_redirect_after_login');
      window.location.href = redirect;
    }, 1200);
    
  } catch (error) {
    console.error('Login failed:', error);
    
    // User-friendly error messages    let msg = 'Sign in failed. Please try again.';
    switch (error.code) {
      case 'auth/user-not-found':
        msg = 'No account found with this email. Please sign up first.';
        break;
      case 'auth/wrong-password':
        msg = 'Incorrect password. Please try again or reset password.';
        break;
      case 'auth/invalid-email':
        msg = 'Invalid email address format.';
        break;
      case 'auth/too-many-requests':
        msg = 'Too many failed attempts. Please try again later.';
        break;
      case 'auth/network-request-failed':
        msg = 'Connection error. Please check your internet.';
        break;
      case 'auth/user-disabled':
        msg = 'This account has been disabled. Contact support.';
        break;
      default:
        msg = `Login error: ${error.message}`;
    }
    
    showToast(msg, 'error');
    
    // Reset button
    loginBtn.disabled = false;
    loginBtn.innerHTML = '<span>🔐 Sign In</span>';
  }
}

// ===== SIGNUP FUNCTION =====
async function handleSignup(event) {
  event.preventDefault();
  
  // Get form elements
  const firstNameInput = document.getElementById('firstName');
  const lastNameInput = document.getElementById('lastName');
  const emailInput = document.getElementById('email');
  const phoneInput = document.getElementById('phone');
  const dobInput = document.getElementById('dob');
  const genderInput = document.getElementById('gender');
  const passwordInput = document.getElementById('password');
  const confirmInput = document.getElementById('confirmPassword');
  const termsInput = document.getElementById('terms');
  const signupBtn = document.getElementById('signupBtn');
  
  // Get values
  const formData = {    firstName: firstNameInput?.value.trim() || '',
    lastName: lastNameInput?.value.trim() || '',
    email: emailInput.value.trim().toLowerCase(),
    phone: phoneInput?.value.trim() || '',
    dob: dobInput?.value || '',
    gender: genderInput?.value || '',
    password: passwordInput.value,
    confirm: confirmInput?.value || '',
    terms: termsInput?.checked || false
  };
  
  // ===== VALIDATION =====
  const errors = [];
  
  if (!formData.firstName) {
    firstNameInput?.classList.add('error');
    errors.push('First name is required');
  } else {
    firstNameInput?.classList.remove('error');
  }
  
  if (!formData.lastName) {
    lastNameInput?.classList.add('error');
    errors.push('Last name is required');
  } else {
    lastNameInput?.classList.remove('error');
  }
  
  if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
    emailInput.classList.add('error');
    errors.push('Valid email is required');
  } else {
    emailInput.classList.remove('error');
  }
  
  if (formData.phone && !/^[\+]?[0-9\s\-\.\(\)]{7,}$/.test(formData.phone)) {
    phoneInput?.classList.add('error');
    errors.push('Valid phone number required');
  } else {
    phoneInput?.classList.remove('error');
  }
  
  // Age validation (must be 18+)
  if (formData.dob) {
    const birthDate = new Date(formData.dob);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;    }
    if (age < 18) {
      dobInput?.classList.add('error');
      errors.push('You must be 18 years or older');
    } else {
      dobInput?.classList.remove('error');
      formData.age = age;
    }
  }
  
  if (!formData.gender) {
    genderInput?.classList.add('error');
    errors.push('Please select your gender');
  } else {
    genderInput?.classList.remove('error');
  }
  
  if (formData.password.length < 6) {
    passwordInput.classList.add('error');
    errors.push('Password must be at least 6 characters');
  } else {
    passwordInput.classList.remove('error');
  }
  
  if (formData.password !== formData.confirm) {
    confirmInput?.classList.add('error');
    errors.push('Passwords do not match');
  } else {
    confirmInput?.classList.remove('error');
  }
  
  if (!formData.terms) {
    errors.push('You must agree to the Terms and Privacy Policy');
  }
  
  if (errors.length > 0) {
    showToast(errors[0], 'error');
    return;
  }
  
  // ===== SUBMIT SIGNUP =====
  signupBtn.disabled = true;
  signupBtn.innerHTML = '<span class="loading"></span> Creating Account...';
  
  try {
    // Ensure Firebase is ready
    if (!authReady) {
      await initUserFirebase();
      authReady = true;
    }    
    // Import Firebase auth method
    const { createUserWithEmailAndPassword } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js"
    );
    
    // Create account
    const userCredential = await createUserWithEmailAndPassword(
      userAuth, formData.email, formData.password
    );
    const user = userCredential.user;
    
    currentUser = user;
    
    // Save user profile to Firestore
    await saveUserProfile(user.uid, {
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      phone: formData.phone,
      dob: formData.dob,
      age: formData.age,
      gender: formData.gender,
      trialStart: new Date().toISOString(),
      trialEnd: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(), // 48 hours trial
      subscriptionStatus: 'trial',
      subscriptionPlan: null,
      emailVerified: false,
      createdAt: new Date().toISOString()
    });
    
    // Send email verification
    try {
      await user.sendEmailVerification();
      console.log('✓ Verification email sent to', user.email);
    } catch (emailErr) {
      console.warn('⚠️ Could not send verification email:', emailErr);
      // Don't block signup - user can request verification later
    }
    
    // Save session
    localStorage.setItem('pocket_user', JSON.stringify({
      email: user.email,
      uid: user.uid,
      loginAt: Date.now(),
      emailVerified: false,
      needsVerification: true
    }));
    
    // Show success    showToast('✓ Account created! Please check your email to verify.', 'success');
    
    // Update UI
    updateAuthUI(true, user);
    
    // Redirect to verification page
    setTimeout(() => {
      window.location.href = `verify.html?email=${encodeURIComponent(formData.email)}`;
    }, 1500);
    
  } catch (error) {
    console.error('Signup failed:', error);
    
    // User-friendly error messages
    let msg = 'Signup failed. Please try again.';
    switch (error.code) {
      case 'auth/email-already-in-use':
        msg = 'This email is already registered. Please login instead.';
        break;
      case 'auth/invalid-email':
        msg = 'Invalid email address format.';
        break;
      case 'auth/weak-password':
        msg = 'Password is too weak. Use at least 6 characters.';
        break;
      case 'auth/operation-not-allowed':
        msg = 'Email/password accounts are not enabled. Contact support.';
        break;
      case 'auth/network-request-failed':
        msg = 'Connection error. Please check your internet.';
        break;
      default:
        msg = `Signup error: ${error.message}`;
    }
    
    showToast(msg, 'error');
    
    // Reset button
    signupBtn.disabled = false;
    signupBtn.innerHTML = '<span>🎉 Create Account</span>';
  }
}

// ===== LOGOUT FUNCTION =====
async function handleLogout() {
  if (!confirm('Are you sure you want to logout?')) return;
  
  try {
    const { signOut } = await import(
      "https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js"    );
    
    await signOut(userAuth);
    
    // Clear local storage
    localStorage.removeItem('pocket_user');
    localStorage.removeItem('ph_redirect_after_login');
    
    // Clear current user
    currentUser = null;
    
    // Update UI
    updateAuthUI(false, null);
    
    showToast('✓ Logged out successfully', 'success');
    
    // Redirect to home
    setTimeout(() => {
      window.location.href = 'index.html';
    }, 1000);
    
  } catch (error) {
    console.error('Logout failed:', error);
    showToast('Error logging out. Please try again.', 'error');
  }
}

// ===== EMAIL VERIFICATION CHECK =====
async function checkEmailVerification() {
  const user = getCurrentUser();
  
  if (!user) {
    return { verified: false, reason: 'not_logged_in' };
  }
  
  // Reload user to get latest verification status
  await user.reload();
  
  if (user.emailVerified) {
    // Update Firestore
    await saveUserProfile(user.uid, { emailVerified: true });
    
    return { verified: true, reason: 'verified' };
  } else {
    return { verified: false, reason: 'not_verified' };
  }
}

// ===== RESEND VERIFICATION EMAIL =====
async function resendVerificationEmail() {  const user = getCurrentUser();
  
  if (!user) {
    showToast('Please login first', 'error');
    return false;
  }
  
  if (user.emailVerified) {
    showToast('Email already verified!', 'success');
    return true;
  }
  
  try {
    // Check if enough time has passed (Firebase limits to once per 5 minutes)
    const lastSent = localStorage.getItem('verification_email_sent');
    if (lastSent) {
      const minutesPassed = (Date.now() - parseInt(lastSent)) / (1000 * 60);
      if (minutesPassed < 5) {
        const waitTime = Math.ceil(5 - minutesPassed);
        showToast(`Please wait ${waitTime} minutes before requesting again`, 'error');
        return false;
      }
    }
    
    await user.sendEmailVerification();
    localStorage.setItem('verification_email_sent', Date.now().toString());
    
    showToast('✓ Verification email sent! Check your inbox.', 'success');
    return true;
    
  } catch (error) {
    console.error('Resend verification failed:', error);
    showToast('Could not send verification email. Try again later.', 'error');
    return false;
  }
}

// ===== PROTECT ROUTES =====
function requireAuth(redirectUrl = 'login.html') {
  return async function() {
    await checkAuthState();
    
    if (!currentUser || currentUser.isAnonymous) {
      // Save intended destination
      localStorage.setItem('ph_redirect_after_login', window.location.pathname);
      
      showToast('Please login to access this page', 'error');
      
      setTimeout(() => {
        window.location.href = redirectUrl;      }, 1000);
      
      return false;
    }
    
    return true;
  };
}

// ===== TOAST NOTIFICATION =====
function showToast(message, type = 'info') {
  // Get or create toast element
  let toast = document.getElementById('toast');
  
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      padding: 12px 20px;
      border-radius: 10px;
      box-shadow: 0 5px 18px rgba(0,0,0,0.25);
      z-index: 3000;
      transform: translateX(150%);
      transition: transform 0.25s ease;
      font-size: 0.95rem;
      font-weight: 500;
      color: white;
    `;
    document.body.appendChild(toast);
  }
  
  // Set colors based on type
  const colors = {
    success: '#48bb78',
    error: '#f56565',
    warning: '#ed8936',
    info: '#1a202c'
  };
  
  toast.style.background = colors[type] || colors.info;
  toast.textContent = message;
  
  // Show toast
  requestAnimationFrame(() => {
    toast.style.transform = 'translateX(0)';
  });
    // Hide after 3 seconds
  setTimeout(() => {
    toast.style.transform = 'translateX(150%)';
  }, 3000);
}

// ===== CLEAR FORM ERRORS =====
function clearFormErrors(formId) {
  const form = document.getElementById(formId);
  if (form) {
    form.querySelectorAll('.error').forEach(el => el.classList.remove('error'));
  }
}

// ===== EXPORTS =====
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    checkAuthState,
    updateAuthUI,
    handleLogin,
    handleSignup,
    handleLogout,
    checkEmailVerification,
    resendVerificationEmail,
    requireAuth,
    showToast,
    clearFormErrors,
    getCurrentUser: () => currentUser,
    isAuthReady: () => authReady
  };
}