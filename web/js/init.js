/**
 * تهيئة نهائية: أخطاء عامة، Tilt، مستمعات النوافذ، اختصارات لوحة المفاتيح
 */
window.addEventListener("error", () => {
    setStatus("حدث خطأ JavaScript داخلي في الواجهة.", true);
});

/* ─── DOM Ready ─── */
document.addEventListener("DOMContentLoaded", () => {
    /* 3D Tilt */
    if (typeof VanillaTilt !== "undefined") {
        VanillaTilt.init(document.querySelectorAll(".card-3d"), {
            max: 15,
            speed: 400,
            glare: true,
            "max-glare": 0.4,
        });
    }

    /* Modal backdrop click to close */
    const seq = document.getElementById("sequentialModal");
    if (seq) seq.addEventListener("click", (e) => { if (e.target.id === "sequentialModal") closeSequentialModal(); });

    const stampM = document.getElementById("stampPreviewModal");
    if (stampM) stampM.addEventListener("click", (e) => { if (e.target.id === "stampPreviewModal") closeStampPreview(); });

    /* Initial state */
    setLogScope("dashboard", "لوحة القيادة");
    injectToolIntros();
    beautifyButtons();
    /* mountLogoFx is handled by auth.js */
    if (typeof refreshRunButtonsState === "function") refreshRunButtonsState();

    /* Extra features */
    initKeyboardShortcuts();
    initScrollToTop();
    initConnectionStatus();
    initRippleEffect();
    initHeaderScroll();
    injectCardNumbers();
    addSupportTooltips();
    showLogEmptyState();
    if (typeof ocrInit === "function") ocrInit();
});

/* ─── Keyboard Shortcuts ─── */
function initKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            /* Close stamp preview modal */
            const stampM = document.getElementById("stampPreviewModal");
            if (stampM && stampM.classList.contains("active")) { closeStampPreview(); return; }
            /* Close sequential modal */
            const seq = document.getElementById("sequentialModal");
            if (seq && seq.style.display !== "none" && getComputedStyle(seq).display !== "none") {
                if (typeof closeSequentialModal === "function") closeSequentialModal();
                return;
            }
            /* Go back to home if on a tool page */
            const activeTool = document.querySelector(".tool-page.active");
            if (activeTool) { backToHome(); return; }
        }

        /* Ctrl+L = clear log */
        if (e.ctrlKey && e.key === "l") {
            e.preventDefault();
            clearLog();
            showToast("تم مسح السجل", "info");
        }

        /* Ctrl+Home = back to dashboard */
        if (e.ctrlKey && e.key === "Home") {
            e.preventDefault();
            backToHome();
        }
    });
}

/* ─── Scroll To Top ─── */
function initScrollToTop() {
    const btn = document.getElementById("scrollTopBtn");
    if (!btn) return;
    window.addEventListener("scroll", () => {
        btn.classList.toggle("visible", window.scrollY > 300);
    }, { passive: true });
}

/* ─── Connection Status ─── */
function initConnectionStatus() {
    const dot   = document.getElementById("connDot");
    const label = document.getElementById("connLabel");
    const box   = document.getElementById("connStatus");

    function checkConn() {
        if (typeof eel === "undefined") {
            if (dot)   dot.classList.add("offline");
            if (label) label.textContent = "غير متصل";
            if (box)   { box.classList.remove("online"); box.classList.add("offline"); }
        } else {
            if (dot)   dot.classList.remove("offline");
            if (label) label.textContent = "متصل";
            if (box)   { box.classList.add("online"); box.classList.remove("offline"); }
        }
    }

    checkConn();
    setInterval(checkConn, 5000);
}

/* ─── Log Empty State ─── */
function showLogEmptyState() {
    const logEl = document.getElementById("liveLog");
    if (!logEl || logEl.children.length > 0) return;
    if (logEl.querySelector(".log-empty")) return;
    const empty = document.createElement("div");
    empty.className = "log-empty";
    empty.innerHTML = `
        <i class="fa-solid fa-terminal"></i>
        <p>لا توجد سجلات حتى الآن<br><small>ستظهر نتائج التشغيل هنا</small></p>
    `;
    logEl.appendChild(empty);
}

/* مراقبة السجل لإزالة الـ empty state عند وصول رسائل */
const _origAppendLog = typeof appendLog !== "undefined" ? appendLog : null;
document.addEventListener("DOMContentLoaded", () => {
    const logEl = document.getElementById("liveLog");
    if (!logEl) return;
    const observer = new MutationObserver(() => {
        const empty = logEl.querySelector(".log-empty");
        if (empty && logEl.children.length > 1) empty.remove();
    });
    observer.observe(logEl, { childList: true });
});

/* ─── Ripple Effect on Buttons ─── */
function initRippleEffect() {
    document.addEventListener("click", (e) => {
        const btn = e.target.closest(".tool-btn, .shimmer-btn, .path-btn");
        if (!btn) return;
        const rect = btn.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 1.8;
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top  - size / 2;
        const ripple = document.createElement("span");
        ripple.className = "ripple-fx";
        ripple.style.cssText = `width:${size}px;height:${size}px;top:${y}px;left:${x}px`;
        btn.appendChild(ripple);
        ripple.addEventListener("animationend", () => ripple.remove());
    });
}

/* ─── Header scroll shadow ─── */
function initHeaderScroll() {
    const header = document.querySelector("header");
    if (!header) return;
    window.addEventListener("scroll", () => {
        header.classList.toggle("scrolled", window.scrollY > 10);
    }, { passive: true });
}

/* ─── Card watermark numbers ─── */
function injectCardNumbers() {
    document.querySelectorAll(".cards-grid .card-3d").forEach((card, i) => {
        if (card.querySelector(".card-num")) return;
        const num = document.createElement("span");
        num.className = "card-num";
        num.textContent = String(i + 1).padStart(2, "0");
        card.style.position = "relative";
        card.style.overflow = "hidden";
        card.appendChild(num);
    });
}

/* ─── Support strip tooltips ─── */
function addSupportTooltips() {
    const tipMap = [
        ["النسخ الاحتياطية",          "عرض وإدارة نسخ الحفظ"],
        ["تراجع",                     "التراجع عن آخر عملية"],
        ["إعادة",                     "إعادة تنفيذ آخر عملية"],
        ["نسخ أرقام الملفات الناقصة", "نسخ أرقام الملفات للحافظة"],
        ["استرداد من المخزن",         "استرداد ملفات من مخزن النسخ"],
    ];
    document.querySelectorAll(".support-strip .tool-btn").forEach((btn) => {
        const txt = (btn.textContent || "").trim();
        for (const [needle, tip] of tipMap) {
            if (txt.includes(needle)) {
                btn.setAttribute("data-tip", tip);
                break;
            }
        }
    });
}

/* ─── Toast System ─── */
function showToast(msg, type = "info", duration = 3500) {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const icons = { ok: "fa-circle-check", error: "fa-circle-xmark", info: "fa-circle-info" };
    const icon  = icons[type] || icons.info;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <i class="fa-solid ${icon} toast-icon"></i>
        <span class="toast-msg">${msg}</span>
        <div class="toast-progress"></div>
    `;
    container.appendChild(toast);

    const timer = setTimeout(() => dismissToast(toast), duration);
    toast.addEventListener("click", () => { clearTimeout(timer); dismissToast(toast); });
}

function dismissToast(toast) {
    toast.classList.add("toast-out");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
}

/* ─── injectToolIntros ─── */
function injectToolIntros() {
    const data = [
        { id: "tool-main",      icon: "fa-broom-ball",           text: "تنظيف المشروع وفحص النواقص والتدقيق الشامل." },
        { id: "tool-missing",   icon: "fa-triangle-exclamation", text: "عرض الملفات الناقصة وإصلاحها يدوياً أو بالختم الجماعي." },
        { id: "tool-stamper",   icon: "fa-stamp",                text: "معاينة PDF، سحب الختم، وتطبيق المصادقة بدقة." },
        { id: "tool-pv",        icon: "fa-file-signature",       text: "تحويل وفرز وتجميع محاضر PV تلقائياً." },
        { id: "tool-kgo",       icon: "fa-satellite-dish",       text: "تشغيل ToRinex4 وتحويل ملفات GNSS إلى RINEX 3.02." },
        { id: "tool-converter", icon: "fa-file-arrow-down",      text: "تحويل ملفات Office إلى PDF بالحجم المحدد." },
        { id: "tool-splitter",  icon: "fa-scissors",             text: "تقطيع الخرائط إلى شبكات جاهزة للطباعة." },
        { id: "tool-dxf",       icon: "fa-compass-drafting",     text: "إطلاق Acme CAD وعمليات DXF والتصدير." },
        { id: "tool-ocr",       icon: "fa-id-card",              text: "استخراج بيانات CIN وعقود الملكية محلياً بدون إنترنت." },
    ];
    data.forEach((t) => {
        const sec = document.getElementById(t.id);
        if (!sec || sec.querySelector(".tool-intro")) return;
        const card = sec.querySelector(".workspace-card");
        if (!card) return;
        const intro = document.createElement("div");
        intro.className = "tool-intro";
        intro.innerHTML = `<i class="fa-solid ${t.icon}"></i><span>${t.text}</span>`;
        card.insertBefore(intro, card.firstChild);
    });
}

/* ─── beautifyButtons ─── */
function beautifyButtons() {
    const map = [
        ["عزل وتطهير الملفات",       "fa-broom-ball"],
        ["فحص النواقص",               "fa-magnifying-glass-chart"],
        ["تدقيق شامل",                "fa-shield-heart"],
        ["استرداد من المخزن",         "fa-box-open"],
        ["ختم جماعي",                 "fa-stamp"],
        ["نسخ أرقام الملفات الناقصة", "fa-copy"],
        ["تحديد مجلد المشروع",        "fa-folder-tree"],
        ["تحديد مجلد الوثائق",        "fa-folder-open"],
        ["تحديد مستودع PV",           "fa-database"],
        ["تحديد مجلد التحويل",        "fa-folder-plus"],
        ["تحديد ملف PDF",             "fa-file-pdf"],
        ["تشغيل PV Processor",        "fa-rocket"],
        ["تشغيل KGO ToRinex",         "fa-satellite-dish"],
        ["تحديد مجلد KGO",            "fa-folder-tree"],
        ["تشغيل Converter",           "fa-repeat"],
        ["تشغيل Splitter",            "fa-scissors"],
        ["فتح Acme CAD",              "fa-compass-drafting"],
        ["تصدير الحزم ZIP",           "fa-file-zipper"],
        ["النسخ الاحتياطية",          "fa-hard-drive"],
        ["تراجع",                     "fa-rotate-left"],
        ["إعادة",                     "fa-rotate-right"],
    ];
    document.querySelectorAll("button.tool-btn,button.path-btn").forEach((btn) => {
        const txt = (btn.textContent || "").trim();
        for (const [needle, icon] of map) {
            if (txt.includes(needle) && !btn.querySelector("i.fa-solid")) {
                btn.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${txt}</span>`;
                btn.classList.add("btn-iconic");
                break;
            }
        }
    });
}

/* mountLogoFx is defined in auth.js */

/* futureToolNotice is defined in ui-enhancements.js with the modal implementation */
