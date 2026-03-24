"""
archive_tool.py
أداة حفظ الصور كـ PDF في مجلد الأرشيف المحلي
"""

import os
import re
import base64
import io
from datetime import datetime

try:
    from PIL import Image
    _PIL_OK = True
except ImportError:
    _PIL_OK = False

ARCHIVE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "archive")


def _ensure_dir():
    os.makedirs(ARCHIVE_DIR, exist_ok=True)


def _parse_parcel_from_ocr(ocr_text: str) -> str:
    """
    يستخرج رقم القطعة من نص OCR.
    يبحث في سطر CIN عن نمط CIN266 .CIN267 أو CIN266 أو F367315 ...
    """
    if not ocr_text:
        return ""

    for line in ocr_text.splitlines():
        if line.strip().upper().startswith("CIN"):
            # نمط مشترك:  CIN266 .CIN267
            parcels = re.findall(r"CIN(\d+)", line, re.IGNORECASE)
            if parcels:
                return "_".join(parcels)
            # CIN عادي (رقم وطني)  F367315
            parts = line.split()
            if len(parts) >= 2:
                val = parts[-1].strip()
                if val and val.upper() not in ("", "CIN"):
                    # فلتر: نريد فقط رقم القطعة (أرقام)
                    if re.fullmatch(r"\d+", val):
                        return val
    return ""


def save(b64_images: list, parcel_hint: str, ocr_text: str) -> dict:
    """
    يحوّل قائمة صور base64 إلى PDF متعدد الصفحات ويحفظه في مجلد archive.
    الاسم:
      1. parcel_hint  إذا كتب المستخدم رقم القطعة يدوياً
      2. رقم مستخرج من ocr_text (سطر CIN)
      3. طابع زمني كاحتياط
    يعيد dict: {ok, filename, path, message}
    """
    if not _PIL_OK:
        return {"ok": False, "message": "مكتبة Pillow غير مثبّتة"}

    _ensure_dir()

    # تحديد الاسم
    name = (parcel_hint or "").strip()
    if not name:
        name = _parse_parcel_from_ocr(ocr_text)
    if not name:
        name = datetime.now().strftime("%Y%m%d_%H%M%S")

    # تنظيف الاسم من أحرف غير مسموحة
    name = re.sub(r'[\\/*?:"<>|]', "_", name)
    filename = f"{name}.pdf"
    filepath = os.path.join(ARCHIVE_DIR, filename)

    # تحويل الصور
    pil_images = []
    for b64 in b64_images:
        try:
            if "," in b64:
                b64 = b64.split(",", 1)[1]
            raw = base64.b64decode(b64)
            img = Image.open(io.BytesIO(raw)).convert("RGB")
            pil_images.append(img)
        except Exception as e:
            return {"ok": False, "message": f"خطأ في معالجة الصورة: {e}"}

    if not pil_images:
        return {"ok": False, "message": "لا توجد صور لتحويلها"}

    try:
        first = pil_images[0]
        rest = pil_images[1:] if len(pil_images) > 1 else []
        first.save(filepath, "PDF", save_all=True, append_images=rest, resolution=150)
    except Exception as e:
        return {"ok": False, "message": f"خطأ في حفظ PDF: {e}"}

    return {
        "ok": True,
        "filename": filename,
        "path": filepath,
        "message": f"تم الحفظ: {filename}"
    }


def list_files() -> list:
    """يعيد قائمة ملفات PDF في مجلد archive مع البيانات الوصفية."""
    _ensure_dir()
    files = []
    for fname in sorted(os.listdir(ARCHIVE_DIR)):
        if fname.lower().endswith(".pdf"):
            fpath = os.path.join(ARCHIVE_DIR, fname)
            stat = os.stat(fpath)
            files.append({
                "name": fname,
                "size_kb": round(stat.st_size / 1024, 1),
                "date": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M"),
            })
    return files


def get_file_b64(filename: str) -> dict:
    """يعيد محتوى ملف PDF كـ base64 لتحميله من المتصفح."""
    _ensure_dir()
    # فلتر أمان: لا نسمح بمسارات نسبية
    filename = os.path.basename(filename)
    filepath = os.path.join(ARCHIVE_DIR, filename)
    if not os.path.isfile(filepath):
        return {"ok": False, "message": "الملف غير موجود"}
    try:
        with open(filepath, "rb") as f:
            data = base64.b64encode(f.read()).decode()
        return {"ok": True, "filename": filename, "b64": data}
    except Exception as e:
        return {"ok": False, "message": str(e)}


def delete_file(filename: str) -> dict:
    """يحذف ملفاً من الأرشيف."""
    _ensure_dir()
    filename = os.path.basename(filename)
    filepath = os.path.join(ARCHIVE_DIR, filename)
    if not os.path.isfile(filepath):
        return {"ok": False, "message": "الملف غير موجود"}
    try:
        os.remove(filepath)
        return {"ok": True, "message": f"تم حذف {filename}"}
    except Exception as e:
        return {"ok": False, "message": str(e)}
