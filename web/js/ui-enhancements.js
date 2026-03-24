/**
 * تحسينات UI المتقدمة — v2.1
 * شريط التقدم، الإحصائيات، اختصارات لوحة المفاتيح، النسخ الاحتياطي للسجل
 */

/* ─── Session Stats ─── */
const _session = {
    runs: 0,
    ok: 0,
    errors: 0,
    startTime: Date.now(),
};

function _updateSessionStats() {
    const el = (id) => document.getElementById(id);
    if (el("ss-runs"))   el("ss-runs").textContent   = _session.runs;
    if (el("ss-ok"))     el("ss-ok").textContent     = _session.ok;
    if (el("ss-errors")) el("ss-errors").textContent = _session.errors;
    const mins = Math.floor((Date.now() - _session.startTime) / 60000);
    if (el("ss-time"))   el("ss-time").textContent   = mins + " د";
}

function recordToolRun(isOk) {
    _session.runs++;
    if (isOk) _session.ok++;
    else       _session.errors++;
    _updateSessionStats();
}

/* ─── Top Progress Bar ─── */
let _progressTimer = null;

function showTopProgress() {
    const bar = document.getElementById("topProgressBar");
    if (!bar) return;
    bar.classList.add("active", "indeterminate");
    clearTimeout(_progressTimer);
}

function hideTopProgress() {
    const bar = document.getElementById("topProgressBar");
    if (!bar) return;
    bar.classList.remove("indeterminate");
    const fill = bar.querySelector(".top-bar-fill");
    if (fill) {
        fill.style.width = "100%";
        fill.style.opacity = "1";
    }
    _progressTimer = setTimeout(() => {
        bar.classList.remove("active");
        if (fill) { fill.style.width = "0%"; fill.style.opacity = ""; }
    }, 500);
}

/* ─── Loading State for Run Buttons ─── */
function setButtonRunning(btn, running) {
    if (!btn) return;
    if (running) {
        btn.classList.add("running");
        btn._origHTML = btn.innerHTML;
    } else {
        btn.classList.remove("running");
        if (btn._origHTML) btn.innerHTML = btn._origHTML;
    }
}

/* ─── Tool Result Banner ─── */
function showToolResult(toolPageId, msg, isOk, ts) {
    const page = document.getElementById(toolPageId);
    if (!page) return;
    let banner = page.querySelector(".tool-result-banner");
    if (!banner) {
        banner = document.createElement("div");
        banner.className = "tool-result-banner";
        const card = page.querySelector(".workspace-card");
        if (card) card.appendChild(banner);
    }
    const icon = isOk
        ? `<i class="fa-solid fa-circle-check"></i>`
        : `<i class="fa-solid fa-circle-xmark"></i>`;
    banner.innerHTML = `
        ${icon}
        <div>
            <div class="result-text">${escapeHtml(String(msg || ""))}</div>
            ${ts ? `<div class="result-timestamp">${ts}</div>` : ""}
        </div>
    `;
    banner.className = `tool-result-banner visible ${isOk ? "ok" : "error"}`;
    setTimeout(() => banner.classList.remove("visible"), 12000);
}

/* ─── Animated Counter ─── */
function animateCounter(el, to, duration = 900, prefix = "", suffix = "") {
    if (!el) return;
    const isNumeric = !isNaN(to);
    if (!isNumeric) { el.textContent = prefix + to + suffix; return; }
    const from = 0;
    const start = performance.now();
    function step(now) {
        const p = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        const val = Math.round(from + (to - from) * ease);
        el.textContent = prefix + val + suffix;
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = prefix + to + suffix;
    }
    requestAnimationFrame(step);
}

function initHeroCounters() {
    const stats = [
        { id: "statTools",  val: 7, suffix: "",   animate: true },
        { id: "statBoards", val: 1, suffix: "",   animate: true },
        { id: "stat247",    val: 0, suffix: "24/7", animate: false },
    ];
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                stats.forEach(({ id, val, suffix, animate }) => {
                    const el = document.getElementById(id);
                    if (!el) return;
                    if (animate) {
                        animateCounter(el, val, 900, "", suffix);
                    } else {
                        el.textContent = suffix;
                    }
                });
                observer.disconnect();
            }
        });
    }, { threshold: 0.3 });
    const heroStats = document.querySelector(".hero-stats");
    if (heroStats) observer.observe(heroStats);
}

/* ─── Keyboard Shortcuts Modal ─── */
function openShortcutsModal() {
    const m = document.getElementById("shortcutsModal");
    if (m) m.classList.add("active");
}

function closeShortcutsModal() {
    const m = document.getElementById("shortcutsModal");
    if (m) m.classList.remove("active");
}

/* ─── Coming Soon Modal ─── */
function openComingSoonModal(toolName, toolDesc) {
    const m = document.getElementById("comingSoonModal");
    const nameEl = document.getElementById("csToolName");
    const descEl = document.getElementById("csToolDesc");
    if (nameEl) nameEl.textContent = toolName;
    if (descEl) descEl.textContent = toolDesc || "هذه الأداة ستكون متاحة في الإصدار القادم من ANCFCC PRO Suite.";
    if (m) m.classList.add("active");
}

function closeComingSoonModal() {
    const m = document.getElementById("comingSoonModal");
    if (m) m.classList.remove("active");
}

/* Override futureToolNotice to use modal */
function futureToolNotice(name) {
    const descs = {
        "TBC":     "أداة TBC (Trimble Business Center) لمعالجة بيانات المساحة وتحليل مشاريع GNSS بدقة عالية.",
        "AUTOCAD": "تكامل مباشر مع AutoCAD لفتح وتحرير وتصدير ملفات DWG/DXF من واجهة ANCFCC PRO.",
    };
    openComingSoonModal(name, descs[name] || "");
    appendLog(`FUTURE TOOL: ${name} — placeholder ready`, "info");
}

/* ─── Log Copy to Clipboard ─── */
function copyLogToClipboard() {
    const logEl  = document.getElementById("liveLog");
    const copyBtn = document.querySelector(".log-copy-btn");
    if (!logEl) return;
    const lines = Array.from(logEl.querySelectorAll(".log-line")).map((l) => {
        const time = (l.querySelector(".log-time") || {}).textContent || "";
        const msg  = l.textContent.replace(time, "").trim();
        return `[${time}] ${msg}`;
    });
    if (lines.length === 0) { showToast("السجل فارغ", "info"); return; }
    navigator.clipboard.writeText(lines.join("\n"))
        .then(() => {
            showToast("تم نسخ السجل إلى الحافظة", "ok");
            if (copyBtn) {
                const orig = copyBtn.innerHTML;
                copyBtn.innerHTML = `<i class="fa-solid fa-check"></i> تم`;
                copyBtn.classList.add("copied");
                setTimeout(() => { copyBtn.innerHTML = orig; copyBtn.classList.remove("copied"); }, 2200);
            }
        })
        .catch(() => showToast("تعذر النسخ", "error"));
}

/* ─── Track last tool result via setStatus ─── */
let _lastToolIsError = false;
(function patchSetStatus() {
    const origSetStatus = window.setStatus;
    window.setStatus = function(msg, isError = false) {
        _lastToolIsError = !!isError;
        if (origSetStatus) origSetStatus.call(this, msg, isError);
    };
})();

/* ─── Intercept runCoreTool/runAdvanced for progress ─── */
(function patchEngineForProgress() {
    function patchFn(origFn) {
        return async function(...args) {
            const btn = document.activeElement;
            showTopProgress();
            setButtonRunning(btn, true);
            _session.runs++;
            _updateSessionStats();
            try {
                return await origFn.apply(this, args);
            } finally {
                hideTopProgress();
                setButtonRunning(btn, false);
                if (_lastToolIsError) _session.errors++;
                else                  _session.ok++;
                _updateSessionStats();
            }
        };
    }

    document.addEventListener("DOMContentLoaded", () => {
        if (typeof window.runCoreTool === "function") {
            window.runCoreTool = patchFn(window.runCoreTool);
        }
        if (typeof window.runAdvanced === "function") {
            window.runAdvanced = patchFn(window.runAdvanced);
        }
    });
})();

/* ─── Keyboard Shortcuts Extension ─── */
document.addEventListener("keydown", (e) => {
    if (e.key === "?" || (e.ctrlKey && e.key === "/")) {
        e.preventDefault();
        openShortcutsModal();
    }
    if (e.key === "Escape") {
        closeShortcutsModal();
        closeComingSoonModal();
    }
});

/* ─── Add quick chips to hero ─── */
function injectHeroQuickBar() {
    const heroText = document.querySelector(".hero-text");
    if (!heroText || heroText.querySelector(".hero-quick-bar")) return;

    const chips = [
        { icon: "fa-broom",         label: "التدقيق الذكي",   action: "openToolPage('tool-main')" },
        { icon: "fa-stamp",         label: "الختم ZN",        action: "openToolPage('tool-stamper')" },
        { icon: "fa-file-lines",    label: "معالج PV",        action: "openToolPage('tool-pv')" },
        { icon: "fa-scissors",      label: "مقص الخرائط",    action: "openToolPage('tool-splitter')" },
    ];

    const bar = document.createElement("div");
    bar.className = "hero-quick-bar";
    chips.forEach(({ icon, label, action }) => {
        const chip = document.createElement("button");
        chip.className = "quick-chip";
        chip.innerHTML = `<i class="fa-solid ${icon}"></i>${label}`;
        chip.setAttribute("onclick", action);
        bar.appendChild(chip);
    });

    const heroButtons = heroText.querySelector(".hero-buttons");
    if (heroButtons) heroText.insertBefore(bar, heroButtons);
    else heroText.appendChild(bar);
}

/* ─── Init ─── */
document.addEventListener("DOMContentLoaded", () => {
    _updateSessionStats();
    initHeroCounters();
    injectHeroQuickBar();
    setInterval(_updateSessionStats, 60000);
});
