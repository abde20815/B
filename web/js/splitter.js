/* global eel */

let _splitterPdfs = [];
let _splitPreviewRects = [];
let _splitPreviewDims = { w: 595, h: 842 };

function _layoutRectDefs(layout, w, h) {
    if (layout === "2x2") {
        return [
            { x: 0, y: 0, w: w / 2, h: h / 2 },
            { x: w / 2, y: 0, w: w / 2, h: h / 2 },
            { x: 0, y: h / 2, w: w / 2, h: h / 2 },
            { x: w / 2, y: h / 2, w: w / 2, h: h / 2 },
        ];
    }
    if (layout === "4x1") {
        return Array.from({ length: 4 }, (_, i) => ({ x: 0, y: i * (h / 4), w, h: h / 4 }));
    }
    return Array.from({ length: 4 }, (_, i) => ({ x: i * (w / 4), y: 0, w: w / 4, h }));
}

async function loadSplitterPdfList() {
    if (!isBackendReady()) return;
    const sel = document.getElementById("splitPdfSelect");
    if (!sel) return;
    const res = await eel.get_project_folder_pdfs()();
    sel.innerHTML = '<option value="">-- اختر ملف PDF من المجلد --</option>';
    _splitterPdfs = res.pdfs || [];
    _splitterPdfs.forEach((p, i) => {
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = p.name;
        sel.appendChild(opt);
    });
    if (!res.ok) {
        setStatus(res.message || "حدد مجلد المشروع أولاً لإظهار ملفات PDF.", true);
        return;
    }
    if (_splitterPdfs.length) {
        sel.value = "0";
        appendLog(`تم العثور على ${_splitterPdfs.length} ملف PDF للمقص.`, "success");
    } else {
        setStatus("لا توجد ملفات PDF داخل مجلد المشروع.", true);
    }
}

async function selectSplitterPdfFromList() {
    const sel = document.getElementById("splitPdfSelect");
    const idx = parseInt(sel?.value || "", 10);
    if (isNaN(idx) || !_splitterPdfs[idx]) {
        setStatus("اختر ملف PDF من القائمة أولاً.", true);
        return;
    }
    const chosen = _splitterPdfs[idx].path;
    const res = await eel.set_split_pdf_path(chosen)();
    if (!res.ok) {
        setStatus(res.message || "تعذر اعتماد الملف المختار.", true);
        return;
    }
    const splitPath = document.getElementById("splitPath");
    if (splitPath) splitPath.textContent = res.path;
    setStatus("تم اعتماد PDF من قائمة المجلد بنجاح.");
    if (typeof refreshRunButtonsState === "function") refreshRunButtonsState();
}

async function openSplitPreviewModal() {
    if (!isBackendReady()) return;
    const splitPath = (document.getElementById("splitPath")?.textContent || "").trim();
    if (!splitPath || splitPath === "غير محدد") {
        setStatus("حدد ملف PDF أولاً للمقص.", true);
        return;
    }
    const res = await eel.get_pdf_preview(splitPath, 0)();
    if (!res.ok) {
        setStatus(res.message || "تعذر تحميل المعاينة.", true);
        return;
    }
    _splitPreviewDims = { w: res.pdf_w, h: res.pdf_h };
    const layout = document.getElementById("splitLayout")?.value || "2x2";
    _splitPreviewRects = _layoutRectDefs(layout, _splitPreviewDims.w, _splitPreviewDims.h);

    const img = document.getElementById("splitPreviewImg");
    img.src = "data:image/png;base64," + res.b64;
    img.onload = () => {
        renderSplitRectangles();
        document.getElementById("splitPreviewModal").classList.add("active");
    };
    if (img.complete) img.onload();
}

function renderSplitRectangles() {
    const host = document.getElementById("splitOverlayHost");
    if (!host) return;
    host.innerHTML = "";
    _splitPreviewRects.forEach((r, idx) => {
        const el = document.createElement("div");
        el.className = "split-rect";
        el.dataset.idx = String(idx);
        el.innerHTML = `<span>${idx + 1}</span>`;
        applySplitRectStyle(el, r);
        makeSplitRectDraggable(el, idx);
        host.appendChild(el);
    });
}

function applySplitRectStyle(el, r) {
    el.style.left = `${(r.x / _splitPreviewDims.w) * 100}%`;
    el.style.top = `${(r.y / _splitPreviewDims.h) * 100}%`;
    el.style.width = `${(r.w / _splitPreviewDims.w) * 100}%`;
    el.style.height = `${(r.h / _splitPreviewDims.h) * 100}%`;
}

function makeSplitRectDraggable(el, idx) {
    const img = document.getElementById("splitPreviewImg");
    let down = false;
    let sx = 0;
    let sy = 0;
    let rx = 0;
    let ry = 0;
    el.onmousedown = (e) => {
        e.preventDefault();
        down = true;
        sx = e.clientX;
        sy = e.clientY;
        rx = _splitPreviewRects[idx].x;
        ry = _splitPreviewRects[idx].y;
    };
    document.onmousemove = (e) => {
        if (!down) return;
        const ir = img.getBoundingClientRect();
        const dxPdf = ((e.clientX - sx) / ir.width) * _splitPreviewDims.w;
        const dyPdf = ((e.clientY - sy) / ir.height) * _splitPreviewDims.h;
        const rect = _splitPreviewRects[idx];
        rect.x = Math.max(0, Math.min(_splitPreviewDims.w - rect.w, rx + dxPdf));
        rect.y = Math.max(0, Math.min(_splitPreviewDims.h - rect.h, ry + dyPdf));
        applySplitRectStyle(el, rect);
    };
    document.onmouseup = () => {
        down = false;
        document.onmousemove = null;
        document.onmouseup = null;
    };
}

function closeSplitPreviewModal() {
    document.getElementById("splitPreviewModal").classList.remove("active");
}

function applySplitPreviewAndRun() {
    window.__splitCustomRects = _splitPreviewRects.map((r) => ({
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.w),
        h: Math.round(r.h),
    }));
    closeSplitPreviewModal();
    runAdvanced("splitter");
}
