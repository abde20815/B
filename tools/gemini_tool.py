"""
أداة Gemini OCR — استخراج بيانات البطاقة الوطنية ووصولات عقود الملكية
باستخدام Google Gemini API (gemini-3.1-pro-preview) — تتطلب GEMINI_API_KEY
يستخدم SDK الجديد: google-genai
"""
import os
import base64
import io
from datetime import datetime

try:
    from google import genai
    from google.genai import types
    _GENAI_OK = True
except ImportError:
    _GENAI_OK = False

try:
    from PIL import Image
    _PIL_OK = True
except ImportError:
    _PIL_OK = False


_PROMPT = """أنت خبير في قراءة وثائق المملكة المغربية. حلّل الصورة أو الصور المرفقة (بطاقة التعريف الوطنية و/أو وصل عقد الملكية المكتوب بخط اليد) واستخرج الحقول التالية.

القواعد الإجبارية — طبّقها بدقة متناهية:

القاعدة 1 (الملكية الفردية): إذا كان هناك قطعة واحدة فقط ولا يوجد ذكر لعبارة "و من معه" في الوصل، استخدم رقم بطاقة التعريف الحقيقي في حقل CIN.

القاعدة 2 (الملكية المشتركة / et Consort): اقرأ الوصل اليدوي بعناية. إذا وجدت عبارة "و من معه" بالعربية وكان هناك أرقام قطع متعددة (مثلاً 266 و267):
- أضف " et Consort" في نهاية قيمة PRENOM (الاسم الشخصي بالفرنسية).
- أضف " و من معه" في نهاية قيمة PRENOM AR (الاسم الشخصي بالعربية).
- تجاهل تماماً رقم بطاقة التعريف الحقيقي. أنشئ حقل CIN بجمع أرقام القطع هكذا: "CIN[رقم القطعة1] .CIN[رقم القطعة2]" (مثال: CIN266 .CIN267).

تعليمات إضافية:
- الحقول العربية (NOM AR، PRENOM AR، إلخ) يجب أن تكون بالحروف العربية فقط.
- الحقول الفرنسية (NOM، PRENOM، إلخ) يجب أن تكون بالحروف اللاتينية فقط بأحرف كبيرة.
- دائماً اضبط NATIONALITE على القيمة: Marocaine.
- إذا كانت قيمة أي حقل غير موجودة في الصورة، اتركها فارغة (لا تكتب "غير معروف" أو "N/A").
- لا تضف أي نص أو شرح أو markdown قبل النتيجة أو بعدها.

أخرج النتيجة النهائية بهذا القالب النصي الدقيق مع الحفاظ على المسافات والمحاذاة تماماً:

NOM                    [القيمة]
NOM AR                 [القيمة]
PRENOM                 [القيمة]
PRENOM AR              [القيمة]
NOM PERE               [القيمة]
NOM PERE AR            [القيمة]
NOM MERE               [القيمة]
NOM MERE AR            [القيمة]
NOM CONJOINT

NOM CONJOINT AR

CIN                    [القيمة حسب القواعد أعلاه]

TELEPHONE              [القيمة]

ADRESSE                [القيمة]

ADRESSE AR             [القيمة]

DATE NAISSANCE         [القيمة]

SITUATION FAMILIALE

NATIONALITE            Marocaine"""


def _load_and_resize(b64: str, max_side: int = 1600) -> "Image.Image":
    if "," in b64:
        b64 = b64.split(",", 1)[1]
    raw = base64.b64decode(b64)
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = img.size
    if max(w, h) > max_side:
        ratio = max_side / max(w, h)
        img = img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
    return img


def _pil_to_bytes(pil_img: "Image.Image", fmt: str = "JPEG") -> bytes:
    buf = io.BytesIO()
    pil_img.save(buf, format=fmt)
    return buf.getvalue()


def run(b64_images: list) -> dict:
    """
    استخراج البيانات باستخدام Gemini Vision API (google-genai SDK الجديد).
    يقبل قائمة صور بتنسيق base64 data-URL.
    يُعيد {"ok": bool, "text": str, "timestamp": str}.
    """
    ts = datetime.now().strftime("%H:%M:%S")

    if not _GENAI_OK:
        return {"ok": False, "message": "مكتبة google-genai غير مثبّتة.", "timestamp": ts}
    if not _PIL_OK:
        return {"ok": False, "message": "Pillow غير مثبّت.", "timestamp": ts}
    if not b64_images:
        return {"ok": False, "message": "لم تُرفع أي صورة.", "timestamp": ts}

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return {
            "ok": False,
            "message": "GEMINI_API_KEY غير موجود. أضفه في إعدادات Secrets.",
            "timestamp": ts,
        }

    try:
        client = genai.Client(api_key=api_key)

        # بناء قائمة المحتويات: صورة (أو أكثر) + التعليمات النصية
        contents = []
        for b64 in b64_images:
            if not b64:
                continue
            pil_img = _load_and_resize(b64)
            img_bytes = _pil_to_bytes(pil_img)
            contents.append(
                types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg")
            )

        if not contents:
            return {"ok": False, "message": "لم تُحمَّل أي صورة صالحة.", "timestamp": ts}

        contents.append(types.Part.from_text(text=_PROMPT))

        # قائمة النماذج مرتبة من الأحدث إلى الأخف — يُجرَّب كل نموذج تلقائياً عند الفشل
        _MODELS = [
            "gemini-2.5-flash",
            "gemini-2.5-pro",
            "gemini-2.0-flash",
            "gemini-2.0-flash-lite",
            "gemini-flash-latest",
        ]

        last_error = ""
        for model_name in _MODELS:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                )
                text = response.text.strip() if response.text else ""
                if not text:
                    continue
                return {"ok": True, "text": text, "model": model_name, "timestamp": ts}
            except Exception as e:
                err = str(e)
                last_error = err
                # إذا كان الخطأ كوتا أو 404 — جرّب النموذج التالي
                if "429" in err or "404" in err or "QUOTA" in err.upper() or "RESOURCE_EXHAUSTED" in err:
                    continue
                # خطأ آخر (مفتاح خاطئ، شبكة...) — توقف فوراً
                return {"ok": False, "message": f"خطأ في Gemini API: {err}", "timestamp": ts}

        return {
            "ok": False,
            "message": f"تجاوزت الكوتا على جميع النماذج المتاحة. فعّل الفوترة على مفتاحك في Google AI Studio.\n{last_error[:300]}",
            "timestamp": ts,
        }

    except Exception as exc:
        return {"ok": False, "message": f"خطأ في Gemini API: {exc}", "timestamp": ts}
