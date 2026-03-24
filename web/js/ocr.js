/**
 * أداة OCR — استخراج بيانات بطاقة التعريف الوطنية وعقود الملكية
 * يدعم محركَين: Tesseract (محلي) و Gemini AI (سحابي)
 */

let _ocrImages = []; // { b64: string, name: string }[]

function ocrInit() {
    const dropzone = document.getElementById("ocrDropzone");
    if (!dropzone) return;

    dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith("image/"));
        files.forEach(f => _loadOcrFile(f));
    });

    archiveRefresh();
}

function ocrPickFiles() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.onchange = (e) => {
        Array.from(e.target.files).forEach(f => _loadOcrFile(f));
    };
    input.click();
}

function _loadOcrFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const entry = { b64: e.target.result, name: file.name };
        _ocrImages.push(entry);
        _renderAllPreviews();
    };
    reader.readAsDataURL(file);
}

function _renderAllPreviews() {
    const grid = document.getElementById("ocrPreviewGrid");
    if (!grid) return;
    grid.innerHTML = "";

    _ocrImages.forEach((img, idx) => {
        const item = document.createElement("div");
        item.className = "ocr-preview-item";
        item.innerHTML = `
            <button class="ocr-remove-btn" onclick="_removeOcrImage(${idx})" title="حذف">✕</button>
            <img src="${img.b64}" alt="${img.name}" class="ocr-thumb">
            <span class="ocr-fname">${img.name}</span>
        `;
        grid.appendChild(item);
    });

    const addCard = document.createElement("div");
    addCard.className = "ocr-add-card";
    addCard.onclick = ocrPickFiles;
    addCard.innerHTML = `
        <i class="fa-solid fa-plus"></i>
        <span>إضافة صورة</span>
    `;
    grid.appendChild(addCard);

    const countEl = document.getElementById("ocrImageCount");
    if (countEl) countEl.textContent = _ocrImages.length
        ? `${_ocrImages.length} صورة جاهزة`
        : "";
}

function _removeOcrImage(idx) {
    _ocrImages.splice(idx, 1);
    _renderAllPreviews();
}

function ocrClearAll() {
    _ocrImages = [];
    _renderAllPreviews();
    const out = document.getElementById("ocrOutput");
    if (out) out.value = "";
    const rawEl = document.getElementById("ocrRawOutput");
    if (rawEl) rawEl.value = "";
    const lbl = document.getElementById("ocrEngineLabel");
    if (lbl) lbl.textContent = "";
}

/* ── Tesseract (محلي) ── */
async function ocrProcess() {
    if (!_ocrImages.length) {
        appendLog("يرجى رفع صورة واحدة على الأقل.", "error");
        return;
    }

    const btn = document.getElementById("ocrProcessBtn");
    const gemBtn = document.getElementById("ocrGeminiBtn");
    _ocrSetBusy(btn, gemBtn, '<i class="fa-solid fa-spinner fa-spin"></i> جاري المعالجة...', true);

    const out = document.getElementById("ocrOutput");
    if (out) out.value = "⏳ جاري استخراج البيانات محلياً بـ Tesseract...";

    const docTypeSel = document.getElementById("ocrDocType");
    const docType = docTypeSel ? docTypeSel.value : "auto";
    const docTypeLabel = { "auto": "تلقائي", "id_card": "بطاقة وطنية", "receipt": "وصل يدوي" }[docType] || docType;
    appendLog(`Tesseract OCR — ${_ocrImages.length} صورة — نوع: ${docTypeLabel}`, "info");

    // إظهار قسم النص الخام (خاص بـ Tesseract)
    const rawSection = document.getElementById("ocrRawSection");
    if (rawSection) rawSection.style.display = "";

    try {
        const b64List = _ocrImages.map(img => img.b64);
        const result = await eel.run_ocr(b64List, docType)();
        if (result.ok) {
            if (out) out.value = result.text;
            const rawEl = document.getElementById("ocrRawOutput");
            if (rawEl) rawEl.value = result.raw_ocr || "";
            const lbl = document.getElementById("ocrEngineLabel");
            if (lbl) lbl.textContent = "— Tesseract";
            appendLog("✔ تم استخراج البيانات بنجاح (Tesseract).", "success");
        } else {
            if (out) out.value = "❌ " + (result.message || "فشل في استخراج البيانات.");
            appendLog("فشل Tesseract: " + result.message, "error");
        }
    } catch (e) {
        if (out) out.value = "❌ خطأ في الاتصال بالخادم.";
        appendLog("خطأ: " + e, "error");
    } finally {
        _ocrSetBusy(btn, gemBtn, '<i class="fa-solid fa-microchip"></i> Tesseract (محلي)', false);
    }
}

/* ── Gemini AI (سحابي) ── */
async function ocrProcessGemini() {
    if (!_ocrImages.length) {
        appendLog("يرجى رفع صورة واحدة على الأقل.", "error");
        return;
    }

    const btn = document.getElementById("ocrProcessBtn");
    const gemBtn = document.getElementById("ocrGeminiBtn");
    _ocrSetBusy(btn, gemBtn, '<i class="fa-solid fa-spinner fa-spin"></i> Gemini يحلّل...', false, true);

    const out = document.getElementById("ocrOutput");
    if (out) out.value = "✨ جاري إرسال الصور إلى Gemini AI...";

    // إخفاء قسم النص الخام (لا ينطبق على Gemini)
    const rawSection = document.getElementById("ocrRawSection");
    if (rawSection) rawSection.style.display = "none";

    appendLog(`Gemini AI — ${_ocrImages.length} صورة`, "info");

    try {
        const b64List = _ocrImages.map(img => img.b64);
        const result = await eel.run_ocr_gemini(b64List)();
        if (result.ok) {
            if (out) out.value = result.text;
            const modelUsed = result.model || "Gemini AI";
            const lbl = document.getElementById("ocrEngineLabel");
            if (lbl) lbl.textContent = `— ${modelUsed}`;
            appendLog(`✔ تم استخراج البيانات بنجاح (${modelUsed}).`, "success");
        } else {
            if (out) out.value = "❌ " + (result.message || "فشل Gemini في استخراج البيانات.");
            appendLog("فشل Gemini: " + result.message, "error");
        }
    } catch (e) {
        if (out) out.value = "❌ خطأ في الاتصال بـ Gemini API.";
        appendLog("خطأ Gemini: " + e, "error");
    } finally {
        _ocrSetBusy(btn, gemBtn, '<i class="fa-solid fa-wand-magic-sparkles"></i> Gemini AI (أدق)', false, false);
    }
}

/* مساعد: تعطيل/تفعيل الأزرار أثناء المعالجة */
function _ocrSetBusy(tessBtn, gemBtn, gemLabel, tessBusy, gemBusy) {
    if (tessBtn) {
        tessBtn.disabled = tessBusy || gemBusy;
        if (!tessBusy) tessBtn.innerHTML = '<i class="fa-solid fa-microchip"></i> Tesseract (محلي)';
    }
    if (gemBtn) {
        gemBtn.disabled = tessBusy || gemBusy;
        if (gemBusy) gemBtn.innerHTML = gemLabel;
        else gemBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Gemini AI (أدق)';
    }
}

function ocrCopyResult() {
    const out = document.getElementById("ocrOutput");
    if (!out || !out.value.trim()) {
        appendLog("لا يوجد نص للنسخ.", "error");
        return;
    }
    navigator.clipboard.writeText(out.value).then(() => {
        const btn = document.getElementById("ocrCopyBtn");
        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> تم النسخ';
            setTimeout(() => { btn.innerHTML = orig; }, 2000);
        }
        appendLog("✔ تم نسخ النتيجة.", "success");
    }).catch(() => {
        out.select();
        document.execCommand("copy");
    });
}

/* تهيئة الشبكة عند فتح الأداة لأول مرة */
function _ocrEnsureGrid() {
    const grid = document.getElementById("ocrPreviewGrid");
    if (grid && grid.children.length === 0) _renderAllPreviews();
}

/* تبديل عرض النص الخام (Tesseract فقط) */
function ocrToggleRaw() {
    const wrap = document.getElementById("ocrRawWrap");
    const btn  = document.getElementById("ocrRawToggle");
    if (!wrap) return;
    const visible = wrap.style.display !== "none";
    wrap.style.display = visible ? "none" : "block";
    if (btn) btn.innerHTML = visible
        ? '<i class="fa-solid fa-eye-slash"></i> النص الخام من Tesseract'
        : '<i class="fa-solid fa-eye"></i> إخفاء النص الخام';
}

/* ══════════════════════════════════════════════════
   وظائف مخزن الأرشيف
   ══════════════════════════════════════════════════ */

/** حفظ الصور الحالية كـ PDF في الأرشيف */
async function archiveSave() {
    const btn    = document.getElementById("archiveSaveBtn");
    const status = document.getElementById("archiveSaveStatus");
    const out    = document.getElementById("ocrOutput");

    if (!_ocrImages || _ocrImages.length === 0) {
        if (status) { status.textContent = "⚠ لا توجد صور محملة."; status.style.color = "#e67e22"; }
        return;
    }

    const parcelHint = (document.getElementById("ocrParcelInput")?.value || "").trim();
    const ocrText    = out ? out.value : "";

    if (btn) btn.disabled = true;
    if (status) { status.textContent = "⏳ جاري الحفظ..."; status.style.color = "var(--text-secondary)"; }

    try {
        const b64List = _ocrImages.map(img => img.b64);
        const result  = await eel.archive_save(b64List, parcelHint, ocrText)();
        if (result.ok) {
            if (status) { status.textContent = `✔ ${result.message}`; status.style.color = "#22a863"; }
            appendLog(`تم حفظ الملف: ${result.filename}`, "success");
            await archiveRefresh();
        } else {
            if (status) { status.textContent = `❌ ${result.message}`; status.style.color = "#e74c3c"; }
            appendLog("فشل الحفظ: " + result.message, "error");
        }
    } catch (e) {
        if (status) { status.textContent = "❌ خطأ في الاتصال بالخادم."; status.style.color = "#e74c3c"; }
        appendLog("خطأ في archiveSave: " + e, "error");
    } finally {
        if (btn) btn.disabled = false;
    }
}

/** تحديث قائمة الملفات في قسم الأرشيف */
async function archiveRefresh() {
    const wrap = document.getElementById("archiveListWrap");
    if (!wrap) return;

    wrap.innerHTML = '<p style="color:var(--text-secondary);font-size:0.88rem;text-align:center;padding:16px 0"><i class="fa-solid fa-spinner fa-spin"></i> جاري التحميل...</p>';

    try {
        const files = await eel.archive_list()();
        if (!files || files.length === 0) {
            wrap.innerHTML = '<p class="archive-empty"><i class="fa-solid fa-folder-open" style="margin-left:6px;opacity:0.4"></i>المخزن فارغ — لا توجد ملفات PDF بعد.</p>';
            return;
        }

        let rows = files.map(f => `
            <tr>
                <td class="archive-name">${_escHtml(f.name)}</td>
                <td style="color:var(--text-secondary)">${f.size_kb} KB</td>
                <td style="color:var(--text-secondary)">${f.date}</td>
                <td style="white-space:nowrap">
                    <button class="archive-dl-btn" onclick="archiveDownload('${_escHtml(f.name)}')">
                        <i class="fa-solid fa-download"></i> تحميل
                    </button>
                    <button class="archive-del-btn" onclick="archiveDelete('${_escHtml(f.name)}')">
                        <i class="fa-solid fa-trash"></i> حذف
                    </button>
                </td>
            </tr>`).join("");

        wrap.innerHTML = `
            <table class="archive-table">
                <thead>
                    <tr>
                        <th>اسم الملف</th>
                        <th>الحجم</th>
                        <th>التاريخ</th>
                        <th>إجراءات</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>`;
    } catch (e) {
        wrap.innerHTML = '<p class="archive-empty" style="color:#e74c3c">خطأ في تحميل القائمة.</p>';
        appendLog("خطأ في archiveRefresh: " + e, "error");
    }
}

/** تحميل ملف PDF من الأرشيف */
async function archiveDownload(filename) {
    appendLog(`⬇ جاري تحضير ${filename} للتحميل...`, "info");
    try {
        const result = await eel.archive_download(filename)();
        if (!result.ok) { appendLog("فشل التحميل: " + result.message, "error"); return; }
        const link = document.createElement("a");
        link.href = `data:application/pdf;base64,${result.b64}`;
        link.download = result.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        appendLog(`✔ تم تحميل ${result.filename}`, "success");
    } catch (e) {
        appendLog("خطأ في التحميل: " + e, "error");
    }
}

/** حذف ملف من الأرشيف بعد تأكيد */
async function archiveDelete(filename) {
    if (!confirm(`هل تريد حذف الملف "${filename}" نهائياً؟`)) return;
    try {
        const result = await eel.archive_delete(filename)();
        if (result.ok) {
            appendLog(`✔ تم حذف ${filename}`, "success");
            await archiveRefresh();
        } else {
            appendLog("فشل الحذف: " + result.message, "error");
        }
    } catch (e) {
        appendLog("خطأ في الحذف: " + e, "error");
    }
}

/** دالة مساعدة لتهريب HTML */
function _escHtml(str) {
    return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
