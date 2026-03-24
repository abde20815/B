/**
 * auth.js — نظام تسجيل الدخول + شاشة الترحيب
 * IFE DAHBY — ANCFCC PRO Suite
 */

/* ─── بيانات الدخول ─── */
const AUTH_USERS = [
    { username: "DAHBY",  password: "ABDE20815", displayName: "DAHBY" },
    { username: "ADMIN",  password: "admin123",  displayName: "Admin" },
];

const SESSION_KEY       = "ancfcc_auth_session";
const SPLASH_ANIM_DELAY = 1800; /* ms — ظهور زر ابدأ بعد animation اللوغو */

/* ─── التحقق من الجلسة ─── */
function isLoggedIn() {
    try {
        const s = sessionStorage.getItem(SESSION_KEY);
        if (!s) return false;
        const data = JSON.parse(s);
        return !!(data && data.loggedIn && data.displayName);
    } catch { return false; }
}

function getCurrentUser() {
    try {
        const s = sessionStorage.getItem(SESSION_KEY);
        return s ? JSON.parse(s) : null;
    } catch { return null; }
}

function doLogin(username, password) {
    const u = AUTH_USERS.find(
        x => x.username.toLowerCase() === username.trim().toLowerCase()
          && x.password === password
    );
    if (u) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({
            loggedIn: true,
            displayName: u.displayName,
            username: u.username,
            ts: Date.now()
        }));
        return { ok: true, displayName: u.displayName };
    }
    return { ok: false };
}

function doLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    location.reload();
}

/* ─── عرض شاشة اللوغو مع animation + ظهور زر ابدأ ─── */
function showSplash() {
    const splash = document.getElementById("splashScreen");
    if (!splash) return;

    splash.style.display = "flex";
    splash.style.opacity = "1";
    splash.style.transform = "none";
    splash.classList.remove("hiding");

    /* بعد انتهاء animation اللوغو، أظهر زر ابدأ بـ animation ناعمة */
    const btn = document.getElementById("splashStartBtn");
    if (btn) {
        btn.style.opacity = "0";
        btn.style.transform = "translateY(22px) scale(0.95)";
        setTimeout(() => {
            btn.style.transition = "opacity 0.8s cubic-bezier(0.22,0.61,0.36,1), transform 0.8s cubic-bezier(0.22,0.61,0.36,1)";
            btn.style.opacity = "1";
            btn.style.transform = "translateY(0) scale(1)";
        }, SPLASH_ANIM_DELAY);
    }
}

/* ─── عند ضغط زر ابدأ في شاشة اللوغو ─── */
function splashGoToLogin() {
    const splash = document.getElementById("splashScreen");
    const btn    = document.getElementById("splashStartBtn");
    if (btn) {
        btn.disabled = true;
        btn.style.transform = "scale(0.94)";
    }
    setTimeout(() => {
        if (!splash) { showLoginScreen(); return; }
        splash.classList.add("hiding");
        splash.addEventListener("transitionend", () => {
            splash.style.display = "none";
            showLoginScreen();
        }, { once: true });
    }, 150);
}

/* ─── إظهار صفحة تسجيل الدخول مع animation ─── */
function showLoginScreen() {
    const screen = document.getElementById("loginScreen");
    if (!screen) return;
    screen.style.display = "flex";
    screen.style.opacity = "0";
    screen.style.transform = "translateY(22px)";
    screen.classList.remove("hiding");
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            screen.style.transition = "opacity 0.6s ease, transform 0.6s ease";
            screen.style.opacity = "1";
            screen.style.transform = "translateY(0)";
        });
    });
}

function hideLoginScreen(onDone) {
    const screen = document.getElementById("loginScreen");
    if (!screen) { onDone && onDone(); return; }
    screen.style.transition = "opacity 0.5s ease, transform 0.5s ease";
    screen.style.opacity = "0";
    screen.style.transform = "translateY(-16px)";
    setTimeout(() => {
        screen.style.display = "none";
        onDone && onDone();
    }, 520);
}

/* ─── معالج ضغطة زر تسجيل الدخول ─── */
function handleLoginSubmit() {
    const userInput = document.getElementById("loginUsername");
    const passInput = document.getElementById("loginPassword");
    const errDiv    = document.getElementById("loginError");
    const btn       = document.getElementById("loginSubmitBtn");

    const username = (userInput?.value || "").trim();
    const password = (passInput?.value || "").trim();

    if (errDiv) errDiv.classList.remove("visible");

    if (!username || !password) {
        showLoginError("يرجى إدخال اسم المستخدم وكلمة المرور.");
        return;
    }

    if (btn) btn.classList.add("loading");
    setTimeout(() => {
        const result = doLogin(username, password);
        if (btn) btn.classList.remove("loading");
        if (result.ok) {
            /* دخول ناجح — أخفِ الدخول واعرض الأدوات مباشرة */
            hideLoginScreen(() => {
                updateUserBadge(result.displayName);
            });
        } else {
            if (passInput) { passInput.value = ""; passInput.focus(); }
            showLoginError("اسم المستخدم أو كلمة المرور غير صحيحة.");
        }
    }, 700);
}

function showLoginError(msg) {
    const errDiv = document.getElementById("loginError");
    if (!errDiv) return;
    errDiv.querySelector("span").textContent = msg;
    errDiv.classList.add("visible");
    errDiv.animate([
        { transform: "translateX(6px)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(4px)" },
        { transform: "translateX(-4px)" },
        { transform: "translateX(0)" }
    ], { duration: 350 });
}

/* ─── تحديث اسم المستخدم في الهيدر ─── */
function updateUserBadge(displayName) {
    const badge  = document.getElementById("userBadge");
    const nameEl = document.getElementById("userBadgeName");
    if (badge)  badge.style.display = "flex";
    if (nameEl) nameEl.textContent  = displayName;
}

/* ─── تبديل إظهار/إخفاء كلمة المرور ─── */
function togglePasswordVisibility() {
    const input = document.getElementById("loginPassword");
    const icon  = document.getElementById("pwdToggleIcon");
    if (!input) return;
    if (input.type === "password") {
        input.type = "text";
        if (icon) { icon.classList.remove("fa-eye"); icon.classList.add("fa-eye-slash"); }
    } else {
        input.type = "password";
        if (icon) { icon.classList.remove("fa-eye-slash"); icon.classList.add("fa-eye"); }
    }
}

/* ─── دخول سريع بضغطة واحدة ─── */
function quickLogin() {
    const btn = document.querySelector(".quick-login-btn");
    if (btn) {
        btn.classList.add("loading");
        btn.disabled = true;
    }
    setTimeout(() => {
        const result = doLogin("DAHBY", "ABDE20815");
        if (btn) { btn.classList.remove("loading"); btn.disabled = false; }
        if (result.ok) {
            hideLoginScreen(() => {
                updateUserBadge(result.displayName);
            });
        }
    }, 600);
}

/* ─── Enter key in login form ─── */
function initLoginKeyboard() {
    const inputs = document.querySelectorAll("#loginUsername, #loginPassword");
    inputs.forEach(inp => {
        inp.addEventListener("keydown", e => {
            if (e.key === "Enter") handleLoginSubmit();
        });
    });
}

/* ─── popup اللوغو عند النقر عليه في الهيدر ─── */
function mountLogoFx() {
    const logo = document.querySelector(".logo");
    if (!logo) return;

    const old = document.getElementById("logoFx");
    if (old) old.remove();

    const fx = document.createElement("div");
    fx.id = "logoFx";
    fx.className = "logo-fx";
    fx.innerHTML = `
      <div class="logo-fx-card">

        <!-- Premium circular emblem -->
        <div class="logo-fx-emblem-wrap">
          <svg class="logo-fx-emblem-svg" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="fxG1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#38bdf8"/>
                <stop offset="55%" stop-color="#818cf8"/>
                <stop offset="100%" stop-color="#a78bfa"/>
              </linearGradient>
              <linearGradient id="fxG2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#f0f9ff"/>
                <stop offset="100%" stop-color="#c4b5fd"/>
              </linearGradient>
              <radialGradient id="fxG3" cx="50%" cy="35%" r="65%">
                <stop offset="0%" stop-color="rgba(56,189,248,0.16)"/>
                <stop offset="100%" stop-color="rgba(139,92,246,0.04)"/>
              </radialGradient>
              <filter id="fxGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="7" result="b"/>
                <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
              <filter id="fxSoft" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation="2.5" result="b"/>
                <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>
            <!-- Outer dashed orbit -->
            <circle cx="100" cy="100" r="95" fill="none"
                    stroke="url(#fxG1)" stroke-width="0.7"
                    stroke-dasharray="2 7" opacity="0.35"/>
            <!-- Main ring -->
            <circle cx="100" cy="100" r="86" fill="url(#fxG3)"
                    stroke="url(#fxG1)" stroke-width="1.8"
                    filter="url(#fxGlow)" opacity="0.9"/>
            <!-- Inner thin ring -->
            <circle cx="100" cy="100" r="70" fill="none"
                    stroke="rgba(56,189,248,0.2)" stroke-width="1"/>
            <!-- Compass ticks -->
            <g stroke="url(#fxG1)" stroke-width="1.5" opacity="0.55" stroke-linecap="round">
              <line x1="100" y1="14" x2="100" y2="28"/>
              <line x1="100" y1="172" x2="100" y2="186"/>
              <line x1="26" y1="57"  x2="38"  y2="64"/>
              <line x1="162" y1="57" x2="174" y2="64"/>
              <line x1="26" y1="143" x2="38"  y2="136"/>
              <line x1="162" y1="143" x2="174" y2="136"/>
            </g>
            <!-- Dot accents -->
            <circle cx="100" cy="14"  r="2.5" fill="url(#fxG1)" filter="url(#fxGlow)"/>
            <circle cx="100" cy="186" r="2.5" fill="url(#fxG1)" filter="url(#fxGlow)"/>
            <!-- The D — vertically centered inside the ring -->
            <text x="100" y="143" text-anchor="middle"
                  font-family="'SF Pro Display','Helvetica Neue','Segoe UI',system-ui,sans-serif"
                  font-size="118" font-weight="900"
                  fill="url(#fxG2)" filter="url(#fxSoft)"
                  direction="ltr">D</text>
          </svg>
          <div class="logo-fx-orbit"></div>
        </div>

        <!-- Wordmark -->
        <div class="logo-fx-wordmark">
          <div class="logo-fx-wm-row">
            <span class="logo-fx-ife">IFE</span>
            <span class="logo-fx-sep"></span>
            <span class="logo-fx-dahby">DAHBY</span>
          </div>
          <div class="logo-fx-title">ANCFCC PRO Suite</div>
          <div class="logo-fx-sub">منصة الإنهاء الطبوغرافي الاحترافية</div>
        </div>

        <!-- Close hint -->
        <div class="logo-fx-close-hint">ESC أو انقر خارجاً للإغلاق</div>
      </div>
    `;
    document.body.appendChild(fx);

    logo.style.cursor = "pointer";
    logo.addEventListener("click", () => fx.classList.add("active"));
    fx.addEventListener("click", e => { if (e.target === fx) fx.classList.remove("active"); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") fx.classList.remove("active"); });
}

/* ─── التشغيل الرئيسي ─── */
document.addEventListener("DOMContentLoaded", () => {
    initLoginKeyboard();
    mountLogoFx();

    /* أخفِ شاشة الدخول في البداية */
    const loginScr = document.getElementById("loginScreen");
    if (loginScr) loginScr.style.display = "none";

    if (isLoggedIn()) {
        /* جلسة نشطة: تخطى اللوغو وتخطى الدخول مباشرة للأدوات */
        const loginScr2 = document.getElementById("loginScreen");
        if (loginScr2) loginScr2.style.display = "none";
        const splash = document.getElementById("splashScreen");
        if (splash) splash.style.display = "none";
        const user = getCurrentUser();
        if (user) updateUserBadge(user.displayName);
    } else {
        /* لا جلسة: أظهر شاشة اللوغو مع زر ابدأ */
        showSplash();
    }
});
