/* ============================================================
   SecureID — Frontend State Machine
   ============================================================ */

const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://127.0.0.1:5000/api'
  : '/api';

/* ------ State ------ */
const state = {
  currentScreen: 'login',
  userId: null,
  email: '',
  mobile: '',
  fullName: '',
  emailChallengeId: null,
  emailExpiresAt: null,
  smsChallengeId: null,
  smsExpiresAt: null,
  mfaSecret: null,
  mfaMethod: null,
  otpauthUrl: null,
  loginUserId: null,
  loginChallengeId: null,
  loginMfaMethod: null,
  loginExpiresAt: null
};

let otpTimer = null;
let resendTimer = null;

/* ------ DOM refs ------ */
const screens = document.querySelectorAll('.screen');
const progressContainer = document.getElementById('progress-container');
const mobileNav = document.getElementById('mobile-nav');

/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  console.log("[FRONTEND] Register URL:", API_URL);
  setupEventListeners();
  setupAllOtpContainers();
  checkSession();
});

/* ============================================================
   EVENT LISTENERS
   ============================================================ */
function setupEventListeners() {
  // Navigation links
  document.getElementById('link-to-register').addEventListener('click', e => { e.preventDefault(); navigate('screen-register'); });
  document.getElementById('link-to-login').addEventListener('click', e => { e.preventDefault(); navigate('screen-login'); });
  document.getElementById('btn-back').addEventListener('click', () => navigate('screen-login'));

  // Password toggles
  document.querySelectorAll('.btn-toggle-password').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      const icon = btn.querySelector('svg');
      if (input.type === 'password') {
        input.type = 'text';
        icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
      } else {
        input.type = 'password';
        icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
      }
    });
  });

  // Password live validation
  const regPassword = document.getElementById('reg-password');
  regPassword.addEventListener('input', () => {
    const v = regPassword.value;
    const hasLength = v.length >= 8;
    const hasUpper = /[A-Z]/.test(v);
    const hasNumber = /[0-9]/.test(v);
    const hasSpecial = /[^A-Za-z0-9]/.test(v);

    document.getElementById('req-length').classList.toggle('met', hasLength);
    document.getElementById('req-upper').classList.toggle('met', hasUpper);
    document.getElementById('req-number').classList.toggle('met', hasNumber);
    document.getElementById('req-special').classList.toggle('met', hasSpecial)

    let score = 0;
    if (hasLength) score++;
    if (hasUpper) score++;
    if (hasNumber) score++;
    if (hasSpecial) score++;

    const strengthText = document.getElementById('password-strength-text');
    const strengthFill = document.getElementById('password-strength-fill');

    strengthText.classList.remove('weak', 'medium', 'strong');

    strengthFill.classList.remove('weak', 'medium', 'strong');
    if (score <= 1) {
      strengthText.textContent = 'weak';
      strengthText.classList.add('weak');
      strengthFill.classList.add('weak');

    }
    else if (score <= 3) {
      strengthText.textContent = 'Medium';

      strengthText.classList.add('medium');
    }
    else {
      strengthText.textContent = 'strong';
      strengthText.classList.add('strong');
      strengthFill.classList.add('strong');

    }
  })
  // Forms
  document.getElementById('form-register').addEventListener('submit', handleRegister);
  document.getElementById('form-login').addEventListener('submit', handleLogin);

  // Resend buttons
  document.getElementById('btn-resend-email').addEventListener('click', resendEmailOtp);
  document.getElementById('btn-resend-mobile').addEventListener('click', resendMobileOtp);
  document.getElementById('btn-resend-login').addEventListener('click', resendLoginOtp);

  // MFA setup method cards
  document.querySelectorAll('#screen-mfa-setup .method-card').forEach(card => {
    card.addEventListener('click', () => handleMfaSetupSelection(card.dataset.method));
  });

  // Authenticator continue
  document.getElementById('btn-continue-auth').addEventListener('click', () => navigate('screen-mfa-verify'));

  // MFA verify button
  document.getElementById('btn-verify-mfa').addEventListener('click', () => {
    const code = getOtpValue('mfa-verify-inputs');
    if (code.length === 6) verifyMfa(code);
  });

  // Registration success → login
  document.getElementById('btn-success-login').addEventListener('click', () => navigate('screen-login'));

  // Dashboard
  document.getElementById('btn-logout').addEventListener('click', handleLogout);
  document.getElementById('btn-test-jwt').addEventListener('click', testJwt);
}

/* ============================================================
   OTP INPUT SETUP
   ============================================================ */
function setupAllOtpContainers() {
  document.querySelectorAll('.otp-container').forEach(container => {
    const inputs = container.querySelectorAll('input');
    inputs.forEach((input, i) => {
      input.setAttribute('inputmode', 'numeric');
      input.setAttribute('autocomplete', 'one-time-code');

      input.addEventListener('input', () => {
        input.value = input.value.replace(/[^0-9]/g, '');
        if (input.value && i < inputs.length - 1) inputs[i + 1].focus();
        checkAutoVerify(container.id);
      });

      input.addEventListener('keydown', e => {
        if (e.key === 'Backspace' && !input.value && i > 0) {
          inputs[i - 1].focus();
        }
      });

      input.addEventListener('paste', e => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/[^0-9]/g, '').slice(0, 6);
        pasted.split('').forEach((char, idx) => {
          if (inputs[idx]) inputs[idx].value = char;
        });
        if (inputs[Math.min(pasted.length, inputs.length - 1)]) inputs[Math.min(pasted.length, inputs.length - 1)].focus();
        checkAutoVerify(container.id);
      });
    });
  });
}

function getOtpValue(containerId) {
  return Array.from(document.querySelectorAll(`#${containerId} input`)).map(i => i.value).join('');
}

function clearOtpInputs(containerId) {
  const inputs = document.querySelectorAll(`#${containerId} input`);
  inputs.forEach(i => { i.value = ''; i.disabled = false; });
  if (inputs[0]) inputs[0].focus();
}

function disableOtpInputs(containerId) {
  document.querySelectorAll(`#${containerId} input`).forEach(i => { i.disabled = true; });
}

function checkAutoVerify(containerId) {
  const code = getOtpValue(containerId);
  if (code.length !== 6) return;
  if (containerId === 'email-otp-inputs') verifyEmailOtp(code);
  else if (containerId === 'mobile-otp-inputs') verifyMobileOtp(code);
  else if (containerId === 'mfa-verify-inputs') verifyMfa(code);
  else if (containerId === 'login-otp-inputs') verifyLoginOtp(code);
}

/* ============================================================
   NAVIGATION
   ============================================================ */
function navigate(screenId) {
  state.currentScreen = screenId;

  // Toggle screens
  screens.forEach(s => s.classList.add('hidden'));
  const target = document.getElementById(screenId);
  if (target) target.classList.remove('hidden');

  // Hide all error banners
  document.querySelectorAll('.error-banner').forEach(el => el.classList.add('hidden'));

  // Header / progress logic
  const brand = document.querySelector('.brand');
  const regScreens = ['screen-register', 'screen-email-otp', 'screen-mobile-otp', 'screen-mfa-setup', 'screen-authenticator-setup', 'screen-mfa-verify', 'screen-register-success'];

  if (regScreens.includes(screenId)) {
    updateProgress();
    if (screenId === 'screen-register') {
      mobileNav.classList.add('hidden');
      brand.classList.remove('hidden');
    } else {
      mobileNav.classList.remove('hidden');
      if (window.innerWidth <= 600) brand.classList.add('hidden');
      else brand.classList.remove('hidden');
    }
  } else {
    progressContainer.classList.add('hidden');
    mobileNav.classList.add('hidden');
    brand.classList.remove('hidden');
  }
}

function updateProgress() {
  progressContainer.classList.remove('hidden');
  const steps = ['Register', 'Email', 'Mobile', 'MFA', 'Complete'];
  const map = {
    'screen-register': 0,
    'screen-email-otp': 1,
    'screen-mobile-otp': 2,
    'screen-mfa-setup': 3,
    'screen-authenticator-setup': 3,
    'screen-mfa-verify': 3,
    'screen-register-success': 4
  };
  const cur = map[state.currentScreen] ?? 0;

  progressContainer.innerHTML = steps.map((s, i) => `
    <div class="progress-step ${i === cur ? 'active' : ''} ${i < cur ? 'completed' : ''}">
      <div class="step-circle">${i < cur ? '✓' : i + 1}</div>
      <span class="step-label">${s}</span>
    </div>
    ${i < steps.length - 1 ? '<div class="progress-line ' + (i < cur ? 'completed' : '') + '"></div>' : ''}
  `).join('');
}

/* ============================================================
   ERROR / TOAST
   ============================================================ */
function showError(bannerId, msg) {
  const el = document.getElementById(bannerId);
  if (!el) return;
  el.innerHTML = msg;
  el.classList.remove('hidden');
}

function hideError(bannerId) {
  const el = document.getElementById(bannerId);
  if (el) el.classList.add('hidden');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3000);
}

/* ============================================================
   TIMERS
   ============================================================ */
function startExpiryTimer(expiresAt, timerElId, resendBtnId, otpContainerId) {
  if (otpTimer) {
    clearInterval(otpTimer);
    otpTimer = null;
  }
  if (resendTimer) {
    clearInterval(resendTimer);
    resendTimer = null;
  }

  const timerEl = document.getElementById(timerElId);
  const resendBtn = document.getElementById(resendBtnId);

  if (resendBtn) {
    resendBtn.classList.remove('btn-primary');
    resendBtn.classList.add('btn-link');
    resendBtn.style.marginTop = '0';
    resendBtn.disabled = true;
  }

  const tick = () => {
    const remaining = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));

    if (remaining <= 0) {
      if (otpTimer) {
        clearInterval(otpTimer);
        otpTimer = null;
      }
      timerEl.innerHTML = '<span style="color:var(--error); font-weight:600;">This code has expired.</span>';
      disableOtpInputs(otpContainerId);
      if (resendBtn) {
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend New Code';
        resendBtn.classList.remove('btn-link');
        resendBtn.classList.add('btn-primary');
        resendBtn.style.marginTop = '12px';
      }
      return;
    }

    const m = String(Math.floor(remaining / 60)).padStart(2, '0');
    const s = String(remaining % 60).padStart(2, '0');
    timerEl.textContent = `Code expires in ${m}:${s}`;
  };

  tick();
  otpTimer = setInterval(tick, 1000);

  // 25-second resend cooldown timer
  if (resendBtn) {
    let cooldown = 25;
    resendBtn.textContent = `Resend code (00:${String(cooldown).padStart(2, '0')})`;

    resendTimer = setInterval(() => {
      cooldown--;
      if (cooldown <= 0) {
        if (resendTimer) {
          clearInterval(resendTimer);
          resendTimer = null;
        }
        if (resendBtn.textContent !== 'Resend New Code') {
          resendBtn.disabled = false;
          resendBtn.textContent = 'Resend code';
        }
      } else {
        if (resendBtn.textContent !== 'Resend New Code') {
          const cs = String(cooldown).padStart(2, '0');
          resendBtn.textContent = `Resend code (00:${cs})`;
        }
      }
    }, 1000);
  }
}

/* ============================================================
   API HELPER
   ============================================================ */
async function apiCall(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include'
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${API_URL}${path}`, opts);
  const data = await res.json();

  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ============================================================
   SESSION CHECK (on page load)
   ============================================================ */
async function checkSession() {
  try {
    const data = await apiCall('/me');
    if (data.success && data.user) {
      state.fullName = data.user.fullName;
      state.email = data.user.email;
      showDashboard(data.user);
      return;
    }
  } catch (_) { /* no session */ }
  navigate('screen-login');
}

function showDashboard(user) {
  document.getElementById('dash-title').textContent = `Welcome, ${user.fullName}`;
  document.getElementById('dash-email').textContent = user.email;
  navigate('screen-dashboard');
}

/* ============================================================
   REGISTER
   ============================================================ */
async function handleRegister(e) {
  e.preventDefault();
  hideError('register-error');

  const fullName = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const countryCode = document.getElementById('reg-country-code').value;
  const mobile = countryCode + document.getElementById('reg-mobile').value.replace(/\s/g, '');
  const password = document.getElementById('reg-password').value;
  const terms = document.getElementById('reg-terms').checked;

  if (!fullName) return showError('register-error', 'Full name is required');
  if (!email) return showError('register-error', 'Email is required');
  if (!document.getElementById('reg-mobile').value.trim()) return showError('register-error', 'Mobile number is required');
  if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return showError('register-error', 'Please satisfy all password requirements');
  }
  if (!terms) return showError('register-error', 'Please accept the Terms & Conditions');

  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Creating account...';

  try {
    const data = await apiCall('/register', 'POST', { fullName, email, mobile, password });

    state.userId = data.userId;
    state.email = email;
    state.mobile = mobile;
    state.fullName = fullName;
    state.emailChallengeId = data.challengeId;
    state.emailExpiresAt = data.expiresAt;

    console.log("Registration userId:", state.userId);
    console.log("Email challengeId:", state.emailChallengeId);

    navigate('screen-email-otp');
    document.getElementById('display-email').textContent = email;
    clearOtpInputs('email-otp-inputs');
    startExpiryTimer(data.expiresAt, 'email-otp-timer', 'btn-resend-email', 'email-otp-inputs');
  } catch (err) {
    showError('register-error', err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
}

/* ============================================================
   EMAIL OTP VERIFY & RESEND
   ============================================================ */
async function verifyEmailOtp(code) {
  hideError('email-otp-error');
  try {
    const data = await apiCall('/verify-email-otp', 'POST', {
      challengeId: state.emailChallengeId,
      otp: code
    });

    if (data.userId) state.userId = data.userId;

    const smsData = await apiCall('/send-sms-otp', 'POST', { userId: state.userId });
    state.smsChallengeId = smsData.challengeId;
    state.smsExpiresAt = smsData.expiresAt;

    navigate('screen-mobile-otp');
    document.getElementById('display-mobile').textContent = state.mobile;
    clearOtpInputs('mobile-otp-inputs');
    startExpiryTimer(smsData.expiresAt, 'mobile-otp-timer', 'btn-resend-mobile', 'mobile-otp-inputs');
  } catch (err) {
    handleOtpError(err, 'email-otp-error', 'email-otp-inputs');
  }
}

async function resendEmailOtp() {
  hideError('email-otp-error');
  try {
    console.log("Registration userId:", state.userId);
    console.log("Email challengeId:", state.emailChallengeId);

    const data = await apiCall('/send-email-otp', 'POST', { userId: state.userId });
    console.log("Email resend response:", data);

    state.emailChallengeId = data.challengeId;
    state.emailExpiresAt = data.expiresAt;

    clearOtpInputs('email-otp-inputs');
    startExpiryTimer(data.expiresAt, 'email-otp-timer', 'btn-resend-email', 'email-otp-inputs');
    showToast('New email code sent');
  } catch (err) {
    showError('email-otp-error', err.message);
  }
}

/* ============================================================
   MOBILE OTP VERIFY & RESEND
   ============================================================ */
async function verifyMobileOtp(code) {
  hideError('mobile-otp-error');
  try {
    const data = await apiCall('/verify-sms-otp', 'POST', {
      challengeId: state.smsChallengeId,
      otp: code
    });

    if (data.userId) state.userId = data.userId;
    if (otpTimer) { clearInterval(otpTimer); otpTimer = null; }
    if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }

    navigate('screen-mfa-setup');
  } catch (err) {
    handleOtpError(err, 'mobile-otp-error', 'mobile-otp-inputs');
  }
}

async function resendMobileOtp() {
  hideError('mobile-otp-error');
  try {
    console.log("Resend Mobile OTP requested for userId:", state.userId);
    const data = await apiCall('/send-sms-otp', 'POST', { userId: state.userId });
    console.log("SMS resend response:", data);

    state.smsChallengeId = data.challengeId;
    state.smsExpiresAt = data.expiresAt;

    clearOtpInputs('mobile-otp-inputs');
    startExpiryTimer(data.expiresAt, 'mobile-otp-timer', 'btn-resend-mobile', 'mobile-otp-inputs');
    showToast('New SMS code sent');
  } catch (err) {
    showError('mobile-otp-error', err.message);
  }
}

/* ============================================================
   MFA SETUP & VERIFY (UNTOUCHED QR LOGIC)
   ============================================================ */
async function handleMfaSetupSelection(method) {
  if (method === 'sms' || method === 'email') {
    navigate('screen-register-success');
    return;
  }

  if (method === 'authenticator') {
    try {
      const data = await apiCall('/setup-mfa', 'POST', { userId: state.userId });
      state.mfaSecret = data.secret;
      state.otpauthUrl = data.otpauthUrl;

      document.getElementById('display-mfa-secret').textContent = state.mfaSecret;

      // Render QR Code Image
      const qrImg = document.getElementById('qr-image');
      if (qrImg && (data.qrDataUrl || data.qrCode)) {
        qrImg.src = data.qrDataUrl || data.qrCode;
        qrImg.style.display = 'block';
      }

      navigate('screen-authenticator-setup');
    } catch (err) {
      showToast(err.message || 'Failed to set up authenticator');
    }
  }
}

async function verifyMfa(code) {
  hideError('mfa-verify-error');
  try {
    await apiCall('/verify-mfa', 'POST', { userId: state.userId, code });
    navigate('screen-register-success');
  } catch (err) {
    showError('mfa-verify-error', err.message || 'Invalid code. Please try again.');
    clearOtpInputs('mfa-verify-inputs');
  }
}

/* ============================================================
   LOGIN
   ============================================================ */
async function handleLogin(e) {
  e.preventDefault();
  hideError('login-error');

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  if (!email || !password) return showError('login-error', 'Email and password are required');

  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Signing in...';

  try {
    const data = await apiCall('/login', 'POST', { email, password });

    if (data.mfaRequired) {
      state.loginUserId = data.userId;
      state.loginMfaMethod = data.method;
      state.loginChallengeId = data.challengeId || null;
      state.loginExpiresAt = data.expiresAt || null;

      renderLoginMfaMethods(data.method);
      navigate('screen-mfa-method');
    } else if (data.user) {
      showDashboard(data.user);
    }
  } catch (err) {
    showError('login-error', err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Login';
  }
}

function renderLoginMfaMethods(defaultMethod) {
  const methods = [
    { method: 'email', label: 'Email Code', desc: 'Receive a code via email', iconSvg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>' },
    { method: 'sms', label: 'SMS Code', desc: 'Receive a code via SMS', iconSvg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>' },
    { method: 'authenticator', label: 'Authenticator App', desc: 'Use your authenticator app', iconSvg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' }
  ];

  const container = document.getElementById('login-mfa-methods');
  container.innerHTML = methods.map(m => `
    <div class="method-card" data-login-method="${m.method}">
      <div class="method-icon">${m.iconSvg}</div>
      <div class="method-details">
        <h3>${m.label}</h3>
        <p>${m.desc}</p>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.method-card').forEach(card => {
    card.addEventListener('click', () => selectLoginMfa(card.dataset.loginMethod));
  });
}

async function selectLoginMfa(method) {
  state.loginMfaMethod = method;

  const titleEl = document.getElementById('login-otp-title');
  const subtitleEl = document.getElementById('login-otp-subtitle');
  const iconEl = document.getElementById('login-otp-icon');
  const resendContainer = document.getElementById('login-otp-resend-container');
  const timerEl = document.getElementById('login-otp-timer');

  if (method === 'authenticator') {
    titleEl.textContent = 'Enter authenticator code';
    subtitleEl.textContent = 'Enter the 6-digit code from your authenticator app';
    iconEl.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
    resendContainer.classList.add('hidden');
    timerEl.classList.add('hidden');
    state.loginChallengeId = null;
    navigate('screen-login-otp');
  } else {
    titleEl.textContent = method === 'sms' ? 'Enter SMS code' : 'Enter email code';
    subtitleEl.textContent = `Please enter the 6-digit code sent to your ${method === 'sms' ? 'phone' : 'email'}`;
    iconEl.innerHTML = method === 'sms'
      ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>'
      : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>';
    resendContainer.classList.remove('hidden');
    timerEl.classList.remove('hidden');

    if (!state.loginChallengeId) {
      try {
        const endpoint = method === 'sms' ? '/send-sms-otp' : '/send-email-otp';
        const data = await apiCall(endpoint, 'POST', { userId: state.loginUserId });
        state.loginChallengeId = data.challengeId;
        state.loginExpiresAt = data.expiresAt;
      } catch (err) {
        showToast(err.message || 'Failed to send code');
        return;
      }
    }

    navigate('screen-login-otp');
    if (state.loginExpiresAt) {
      startExpiryTimer(state.loginExpiresAt, 'login-otp-timer', 'btn-resend-login', 'login-otp-inputs');
    }
  }

  clearOtpInputs('login-otp-inputs');
}

async function verifyLoginOtp(code) {
  hideError('login-otp-error');
  try {
    const data = await apiCall('/verify-login-otp', 'POST', {
      userId: state.loginUserId,
      challengeId: state.loginChallengeId,
      otp: code,
      method: state.loginMfaMethod
    });
    if (data.user) showDashboard(data.user);
    else checkSession();
  } catch (err) {
    handleOtpError(err, 'login-otp-error', 'login-otp-inputs');
  }
}

async function resendLoginOtp() {
  hideError('login-otp-error');
  try {
    const endpoint = state.loginMfaMethod === 'sms' ? '/send-sms-otp' : '/send-email-otp';
    const data = await apiCall(endpoint, 'POST', { userId: state.loginUserId });
    state.loginChallengeId = data.challengeId;
    clearOtpInputs('login-otp-inputs');
    startExpiryTimer(data.expiresAt, 'login-otp-timer', 'btn-resend-login', 'login-otp-inputs');
    showToast('New code sent');
  } catch (err) {
    showError('login-otp-error', err.message);
  }
}

/* ============================================================
   LOGOUT
   ============================================================ */
async function handleLogout() {
  try {
    await apiCall('/logout', 'POST');
  } catch (_) { /* ignore */ }
  navigate('screen-login');
}

/* ============================================================
   JWT TEST
   ============================================================ */
async function testJwt() {
  const resultEl = document.getElementById('dash-test-result');
  resultEl.classList.remove('hidden');
  resultEl.textContent = 'Requesting token...';

  try {
    const tokenData = await apiCall('/token', 'POST');
    const token = tokenData.token;

    const protRes = await fetch(`${API_URL}/protected`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      credentials: 'include'
    });
    const protData = await protRes.json();

    resultEl.textContent = JSON.stringify({
      token: token.substring(0, 20) + '...',
      protectedResponse: protData
    }, null, 2);
  } catch (err) {
    resultEl.textContent = 'Error: ' + err.message;
  }
}

/* ============================================================
   OTP ERROR HANDLER (shared)
   ============================================================ */
function handleOtpError(err, errorBannerId, otpContainerId) {
  const data = err.data || {};
  let msg = err.message || 'Invalid OTP';

  if (data.attemptsRemaining !== undefined) {
    if (data.attemptsRemaining <= 0) {
      msg = 'Maximum attempts reached.<br>Please request a new code.';
      disableOtpInputs(otpContainerId);
    } else {
      msg = `Incorrect code. Please try again.<br>You have ${data.attemptsRemaining} attempt${data.attemptsRemaining !== 1 ? 's' : ''} left.`;
      clearOtpInputs(otpContainerId);
    }
  } else if (err.status === 429) {
    msg = 'Maximum attempts reached.<br>Please request a new code.';
    disableOtpInputs(otpContainerId);
  } else if (msg.toLowerCase().includes('expired')) {
    msg = 'This code has expired.<br>Please request a new code.';
    disableOtpInputs(otpContainerId);
  } else {
    clearOtpInputs(otpContainerId);
  }

  showError(errorBannerId, msg);
}