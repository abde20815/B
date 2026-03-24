/**
 * التنقل بين لوحة القيادة وصفحات الأدوات
 */
const _toolNavMap = {
    "tool-main":      { label: "نظام التدقيق",    navId: null },
    "tool-missing":   { label: "تقرير النواقص",   navId: null },
    "tool-stamper":   { label: "وحدة الختم ZN",   navId: null },
    "tool-pv":        { label: "المعالج PV",        navId: null },
    "tool-kgo":       { label: "أداة KGO ToRinex", navId: "nav-kgo" },
    "tool-converter": { label: "المحول",            navId: null },
    "tool-splitter":  { label: "مقص الخرائط",      navId: null },
    "tool-dxf":       { label: "DXF / Acme",       navId: null },
    "tool-ocr":       { label: "قارئ CIN / العقود", navId: null },
};

function _setNavActive(navId) {
    document.querySelectorAll("nav a").forEach((a) => a.classList.remove("active"));
    if (navId) {
        const el = document.getElementById(navId);
        if (el) el.classList.add("active");
    } else {
        const homeNav = document.getElementById("nav-home");
        if (homeNav) homeNav.classList.remove("active");
    }
}

function _setBreadcrumb(label) {
    const bc    = document.getElementById("toolBreadcrumb");
    const bcLbl = document.getElementById("breadcrumbLabel");
    if (!bc) return;
    if (label) {
        if (bcLbl) bcLbl.textContent = label;
        bc.classList.add("visible");
    } else {
        bc.classList.remove("visible");
    }
}

function openToolPage(pageId) {
    const hero = document.getElementById("dashboardHome");
    const home = document.getElementById("homeSection");
    if (hero) hero.style.display = "none";
    if (home) home.style.display = "none";

    document.querySelectorAll(".tool-page").forEach((page) => page.classList.remove("active"));
    const page = document.getElementById(pageId);
    if (page) page.classList.add("active");

    const info = _toolNavMap[pageId] || { label: "أداة", navId: null };
    setLogScope(pageId, info.label);
    _setNavActive(info.navId);
    _setBreadcrumb(info.label);

    if (pageId === "tool-stamper" && typeof loadStamperPdfList === "function") {
        loadStamperPdfList();
    }
    if (pageId === "tool-splitter" && typeof loadSplitterPdfList === "function") {
        loadSplitterPdfList();
    }
    if (pageId === "tool-ocr" && typeof _ocrEnsureGrid === "function") {
        _ocrEnsureGrid();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function backToHome() {
    document.querySelectorAll(".tool-page").forEach((p) => p.classList.remove("active"));
    const hero = document.getElementById("dashboardHome");
    const home = document.getElementById("homeSection");
    if (hero) hero.style.display = "flex";
    if (home) home.style.display = "block";

    setLogScope("dashboard", "لوحة القيادة");
    _setNavActive("nav-home");
    _setBreadcrumb(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function backToMissingReport() {
    openToolPage("tool-main");
}
