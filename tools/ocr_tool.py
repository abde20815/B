"""
أداة OCR لاستخراج بيانات بطاقة التعريف الوطنية المغربية وعقود الملكية
تعمل محلياً بدون أي API خارجي — Tesseract + OpenCV + MRZ parser
"""
import base64
import re
import io
import os
import subprocess
import difflib
from datetime import datetime

# تحديد مسار Tesseract تلقائياً في بيئة Nix
try:
    _tess_path = subprocess.check_output(["which", "tesseract"], text=True).strip()
except Exception:
    _tess_path = "tesseract"

try:
    import pytesseract
    pytesseract.pytesseract.tesseract_cmd = _tess_path
    _TESS_OK = True
except ImportError:
    _TESS_OK = False

try:
    from PIL import Image, ImageFilter, ImageEnhance, ImageOps
    _PIL_OK = True
except ImportError:
    _PIL_OK = False

try:
    import cv2
    import numpy as np
    _CV2_OK = True
except ImportError:
    _CV2_OK = False


# ══════════════════════════════════════════════════════════
#  معالجة الصورة
# ══════════════════════════════════════════════════════════

def _to_pil(data) -> "Image.Image":
    """تحويل bytes أو PIL Image إلى PIL Image"""
    if isinstance(data, bytes):
        return Image.open(io.BytesIO(data))
    return data


def _preprocess(pil_img: "Image.Image", handwritten: bool = False) -> "Image.Image":
    """
    تحسين جودة الصورة لـ OCR.
    handwritten=True: معالجة متخصصة للكتابة اليدوية (وصولات عقود الملكية).
    handwritten=False: معالجة مطبوعة (البطاقة الوطنية).
    """
    if _CV2_OK:
        arr = np.array(pil_img.convert("RGB"))
        gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)

        if handwritten:
            # ── معالجة الكتابة اليدوية ──
            # 1. طمس طفيف للحد من الضوضاء دون إزالة الحبر الرفيع
            blurred = cv2.GaussianBlur(gray, (3, 3), 0)
            # 2. Adaptive Threshold: يتعامل مع الظلال والإضاءة غير المتساوية
            thresh = cv2.adaptiveThreshold(
                blurred, 255,
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY,
                blockSize=25, C=10
            )
            # 3. Morphological Dilation: يُسمّك الأرقام والحروف الرفيعة
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
            thresh = cv2.dilate(thresh, kernel, iterations=1)
            # 4. إزالة الجسيمات الصغيرة (نقاط ضوضاء)
            kernel_close = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 1))
            thresh = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel_close)
            return Image.fromarray(thresh)
        else:
            # ── معالجة النص المطبوع (بطاقة CIN) ──
            gray = cv2.convertScaleAbs(gray, alpha=1.4, beta=10)
            gray = cv2.GaussianBlur(gray, (3, 3), 0)
            # Adaptive threshold أدق من Otsu للبطاقات ذات التدرجات
            thresh = cv2.adaptiveThreshold(
                gray, 255,
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY,
                blockSize=31, C=8
            )
            return Image.fromarray(thresh)
    else:
        img = pil_img.convert("L")
        img = ImageEnhance.Contrast(img).enhance(2.0)
        img = ImageEnhance.Sharpness(img).enhance(1.5)
        return img


def _preprocess_for_type(pil_img: "Image.Image", is_handwritten: bool) -> "Image.Image":
    """اختصار للاستدعاء بنوع الوثيقة"""
    return _preprocess(pil_img, handwritten=is_handwritten)


def _resize_for_ocr(pil_img: "Image.Image", max_side: int = 1200) -> "Image.Image":
    """تصغير الصورة الكبيرة للسرعة مع الحفاظ على الدقة الكافية"""
    w, h = pil_img.size
    if max(w, h) <= max_side:
        return pil_img
    ratio = max_side / max(w, h)
    return pil_img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)


def _image_variants(pil_img: "Image.Image"):
    """
    أهم الاتجاهات للبطاقة الوطنية المغربية:
    - Original: الوجه الأمامي الصحيح
    - hflip: مصوّرة عكسياً (من الخلف أو من خلف زجاج)
    - rot180: مقلوبة رأساً على عقب
    - hflip+rot180: مقلوبة وعكسية
    """
    return [
        ("original",     pil_img),
        ("hflip",        ImageOps.mirror(pil_img)),
        ("rot180",       pil_img.rotate(180)),
        ("hflip+rot180", ImageOps.mirror(pil_img).rotate(180)),
    ]


def _ocr_image(pil_img: "Image.Image", lang="ara+fra", handwritten: bool = False) -> str:
    """تشغيل Tesseract على صورة واحدة"""
    if not _TESS_OK:
        return ""
    # psm=6 (block uniform) أدق للكتابة اليدوية؛ psm=3 (auto) للمطبوع
    psm = "6" if handwritten else "3"
    processed = _preprocess(pil_img, handwritten=handwritten)
    try:
        return pytesseract.image_to_string(processed, lang=lang, config=f"--oem 3 --psm {psm}")
    except Exception:
        try:
            return pytesseract.image_to_string(processed, lang="fra", config=f"--oem 3 --psm {psm}")
        except Exception:
            return ""


def _score_text(text: str) -> int:
    """تقييم جودة النص المستخرج: كلما وجدنا أنماطاً أكثر كان الاتجاه أصح"""
    score = 0
    # CIN مغربي
    if re.search(r'\b[A-Z]{1,2}\d{5,7}\b', text):
        score += 20
    # تاريخ ميلاد
    if re.search(r'\b\d{2}[./\-]\d{2}[./\-]\d{4}\b', text):
        score += 15
    # هاتف مغربي
    if re.search(r'\b0[567]\d{8}\b', text):
        score += 15
    # أسماء بالأحرف الكبيرة (≥ 4 أحرف متصلة)
    score += len(re.findall(r'\b[A-Z]{4,}\b', text)) * 3
    # MRZ pattern حقيقي (يحتوي << بين الاسمين)
    if re.search(r'[A-Z0-9<]{10,}<<[A-Z<]{3,}', text):
        score += 25
    # IDMAR أو المغرب
    if re.search(r'IDMAR|MAR<<|MAROC|ROYAUME', text, re.I):
        score += 20
    # أحرف عربية
    ar_count = len(re.findall(r'[\u0600-\u06FF]', text))
    score += min(ar_count, 30)
    return score


def _best_ocr(pil_img: "Image.Image") -> str:
    """
    يُصغّر الصورة ثم يُجرّب الاتجاهات الأربعة كلها.
    يُعيد النص الأعلى تقييماً بدون توقف مبكر.
    لكل اتجاه يُجرّب lang=fra (للمرز) و lang=ara+fra (للعربية).
    """
    pil_img = _resize_for_ocr(pil_img)
    best_score = -1
    best_text = ""
    for _name, variant in _image_variants(pil_img):
        # تمريران: فرنسي (أدق للمرز) + عربي-فرنسي (للأسماء العربية)
        t_fr  = _ocr_image(variant, lang="fra")
        t_ar  = _ocr_image(variant, lang="ara+fra")
        # استخدم الأعلى تقييماً من التمريرين
        score_fr = _score_text(t_fr)
        score_ar = _score_text(t_ar)
        text  = t_fr if score_fr >= score_ar else t_ar
        score = max(score_fr, score_ar)
        if score > best_score:
            best_score = score
            best_text = text
    return best_text


# ══════════════════════════════════════════════════════════
#  تحليل سطر MRZ الخاص بالبطاقة الوطنية المغربية
# ══════════════════════════════════════════════════════════

def _clean_mrz_line(line: str) -> str:
    """تنظيف سطر MRZ: إزالة المسافات وتصحيح أخطاء OCR الشائعة"""
    line = line.upper().strip()
    # تصحيح أخطاء OCR الشائعة في MRZ
    replacements = {
        ' ': '', '\t': '', '0': 'O', 'l': 'I', '1': 'I',
        '|': 'I', '!': 'I'
    }
    # في MRZ: 0 هو الصفر لا O — نعكس المنطق
    line = re.sub(r'\s+', '', line)
    return line


def _parse_mrz(text: str) -> dict:
    """
    تحليل سطور MRZ من بطاقة التعريف الوطنية المغربية
    تنسيق TD1: 3 سطور × 30 حرف
    """
    result = {}
    lines = [l.strip() for l in text.splitlines() if l.strip()]

    # البحث عن سطور MRZ: تحتوي على < وطولها 28+ حرف بعد إزالة المسافات
    mrz_lines = []
    for line in lines:
        clean = re.sub(r'\s+', '', line).upper()
        # استبدال أخطاء OCR الشائعة في MRZ
        clean = clean.replace('O', '0') if re.search(r'\d{6}[MF<]', clean.replace('O', '0')) else clean
        if len(clean) >= 25 and (clean.count('<') >= 2 or re.search(r'[A-Z0-9<]{20,}', clean)):
            mrz_lines.append(clean)

    if len(mrz_lines) < 2:
        return result

    # الترتيب: سطر الاسم عادة آخر سطر (يحتوي << للفصل بين الاسم العائلي والشخصي)
    name_line = None
    data_line = None
    doc_line = None

    for line in mrz_lines:
        if '<<' in line and re.search(r'[A-Z]{3,}<<[A-Z]{2,}', line):
            name_line = line
        elif re.search(r'\d{6}[MF<]', line):
            data_line = line
        elif re.search(r'^ID[A-Z]{3}', line) or re.search(r'[A-Z0-9<]{8,}', line):
            if doc_line is None:
                doc_line = line

    # استخراج الاسم من سطر الاسم
    if name_line:
        parts = name_line.split('<<')
        if len(parts) >= 2:
            surname = parts[0].replace('<', ' ').strip()
            given   = parts[1].replace('<', ' ').strip()
            # تقليم أخطاء OCR الشائعة (< تُقرأ كـ S أو C في الطرف)
            surname = re.sub(r'[SC]+$', '', surname).strip()
            given   = re.sub(r'[SC]+$', '', given).strip()
            if surname:
                result['nom'] = surname
            if given:
                result['prenom'] = given

    # استخراج البيانات من سطر البيانات
    if data_line:
        # تاريخ الميلاد: YYMMDD — نُجرّب كل المواضع ونختار التاريخ المنطقي
        best_dob = None
        for start in range(min(5, max(0, len(data_line) - 7))):
            seg = data_line[start:start+6]
            if not re.match(r'^\d{6}$', seg):
                continue
            yy, mm, dd = int(seg[:2]), int(seg[2:4]), int(seg[4:6])
            if not (1 <= mm <= 12 and 1 <= dd <= 31):
                continue
            # التحقق أن الحرف التالي هو M أو F (علامة الجنس)
            next_ch = data_line[start+6] if start+6 < len(data_line) else ''
            is_sex_char = next_ch in 'MF<'
            year_full = (1900 + yy) if yy >= 25 else (2000 + yy)
            if best_dob is None or (is_sex_char and best_dob[3] == ''):
                best_dob = (dd, mm, year_full, next_ch)
            if is_sex_char:
                break  # وجدنا تاريخاً صحيحاً متبوعاً بحرف الجنس
        if best_dob:
            dd, mm, year_full, _ = best_dob
            result['date_naissance'] = f"{dd:02d}/{mm:02d}/{year_full}"

        # الجنس
        sex_match = re.search(r'\d{6}([MF])', data_line)
        if sex_match:
            result['sexe'] = 'ذكر' if sex_match.group(1) == 'M' else 'أنثى'

    # استخراج رقم الوثيقة (CIN) من سطر الوثيقة
    if doc_line:
        # CIN المغربي: قد يسبقه 0 أو O في المرز (مبشّر أو خطأ OCR)
        cin_match = re.search(r'(?:0|O)?([A-Z]{1,2}\d{5,7})', doc_line)
        if cin_match:
            result['cin'] = cin_match.group(1)

    # إذا لم يُعثر على CIN في سطر الوثيقة، ابحث في كل النص
    if 'cin' not in result:
        cin_match = re.search(r'(?:0|O)?([A-Z]{1,2}\d{5,7})', text)
        if cin_match:
            result['cin'] = cin_match.group(1)

    return result


# ══════════════════════════════════════════════════════════
#  كلمات ضوضاء — تُتجاهل في استخراج الأسماء
# ══════════════════════════════════════════════════════════
_NOISE_CAPS = {
    # هيكل البطاقة
    'MAROC', 'ROYAUME', 'NATIONALE', 'CARTE', 'IDENTITE', 'VALID',
    'IDMAR', 'IDMAROP', 'MAR', 'LOT', 'RUE', 'NR', 'SIDI',
    'CIN', 'FILS', 'FILLE', 'BEN', 'BENT', 'BINT',
    'CIVIL', 'SEXE', 'NAT', 'VALABLE', 'JUSQU', 'ADRESSE', 'NUMERO',
    'NEE', 'NOM', 'PRENOM', 'DATE', 'LIEU', 'NAISSANCE',
    'SITUATION', 'FAMILIALE', 'NATIONALITE', 'MAROCAINE',
    # مؤسسات ومصطلحات وثائقية
    'ANCFCC', 'MESTFERKI', 'MSTFR', 'SORTITOPO', 'SORITOPO', 'ANNEXE',
    # أخطاء OCR شائعة في نص البطاقة
    'OWDENTIIE', 'IDENTITIE', 'OMDENTIIE', 'ONDENTIIE', 'MANOMALEE',
}

# كلمات ضوضاء عربية من الوثائق الرسمية (لا تكون أسماء أشخاص)
_NOISE_AR = {
    'صفقة', 'رقم', 'وزارة', 'المالية', 'المغربية', 'الملكية', 'الوطنية',
    'التحفيظ', 'الجماعي', 'منطقة', 'مستفركي', 'عدد', 'تاريخ', 'نسخة',
    'بطاقة', 'المملكة', 'الهوية', 'نوع', 'جنس', 'سكن', 'الجنسية',
    'البطاقة', 'الوثيقة', 'إدارة', 'مديرية', 'وكالة',
}


# ══════════════════════════════════════════════════════════
#  استخراج الحقول — مُخصَّص للبطاقة الوطنية المغربية
# ══════════════════════════════════════════════════════════

def _extract_fields(text: str) -> dict:
    """
    استخراج حقول البطاقة الوطنية المغربية من النص الخام.
    يتبع البنية الفعلية للبطاقة: N°، Né le، Fils de، El de، Adresse
    """
    fields = {
        "nom": "", "nom_ar": "",
        "prenom": "", "prenom_ar": "",
        "nom_pere": "", "nom_pere_ar": "",
        "nom_mere": "", "nom_mere_ar": "",
        "cin": "", "telephone": "",
        "adresse": "", "adresse_ar": "",
        "date_naissance": "",
        "parcel_numbers": [],
    }

    # ── 1. MRZ أولاً (أدق مصدر للبيانات) ──
    mrz = _parse_mrz(text)
    if mrz.get('nom'):
        fields['nom'] = mrz['nom']
    if mrz.get('prenom'):
        fields['prenom'] = mrz['prenom']
    if mrz.get('cin'):
        fields['cin'] = mrz['cin']
    if mrz.get('date_naissance'):
        fields['date_naissance'] = mrz['date_naissance']

    # ── 2. CIN — نمط البطاقة المغربية الحقيقي ──
    # البطاقة تكتب: N° F367315  أو  N. F367315
    if not fields['cin']:
        cin_match = re.search(
            r'[Nn][°o\.]\s*([A-Z]{1,2}\d{5,7})',
            text
        )
        if cin_match:
            fields['cin'] = cin_match.group(1)

    # Fallback — أي نمط CIN نظيف
    if not fields['cin']:
        # نتجنب "OF367315" بالتأكد أن الحرف الأول هو A-Z فقط (ليس O ثم F)
        for m in re.finditer(r'\b([A-Z]{1,2}\d{5,7})\b', text):
            candidate = m.group(1)
            # تجاهل إذا بدأ بـ O متبوعاً بحرف آخر (خطأ OCR شائع)
            if len(candidate) >= 7 and candidate[0] == 'O' and candidate[1].isalpha():
                candidate = candidate[1:]  # إزالة الـ O الزائف
            fields['cin'] = candidate
            break

    # ── 3. تاريخ الميلاد — "Né le DD.MM.YYYY" ──
    if not fields['date_naissance']:
        dob = re.search(
            r'(?:n[eé]\s+le|né\s+le|date\s+naissance)[^\d]*'
            r'(\d{1,2}[./\-]\d{1,2}[./\-]\d{4})',
            text, re.I
        )
        if dob:
            fields['date_naissance'] = dob.group(1).replace('-', '.').replace('/', '.')

    # Fallback تاريخ
    if not fields['date_naissance']:
        dates = re.findall(r'\b(\d{1,2}[./]\d{1,2}[./]\d{4})\b', text)
        for d in dates:
            parts = re.split(r'[./]', d)
            if len(parts) == 3:
                # تجاهل التواريخ المستقبلية (تواريخ الانتهاء)
                try:
                    year = int(parts[2])
                    if 1940 <= year <= 2010:
                        fields['date_naissance'] = d.replace('/', '.')
                        break
                except ValueError:
                    pass

    # ── 4. اسم الأب — "Fils de X" أو "fils D X" ──
    pere = re.search(
        r'(?:fils\s+d[e\']|fil[sc]\s+d[e\']|fls\s+d[e\'])\s*[:\s]*'
        r'([A-Za-z][A-Za-z\s\-]{3,40})',
        text, re.I
    )
    if pere:
        fields['nom_pere'] = _clean(pere.group(1))

    # أسلوب عربي: "ابن" أو "بن"
    ar_pere = re.search(
        r'(?:ابن\s+|بن\s+)([\u0600-\u06FF][\u0600-\u06FF\s]{2,25})',
        text
    )
    if ar_pere:
        fields['nom_pere_ar'] = _clean(ar_pere.group(1))

    # ── 5. اسم الأم — "El de X" أو "Fille de X" ──
    mere = re.search(
        r'(?:el\s+de|fille\s+de|[eé]l\s+d[e\']|el\s+d[e\'])\s*[:\s]*'
        r'([A-Za-z][A-Za-z\s\-]{3,40})',
        text, re.I
    )
    if mere:
        fields['nom_mere'] = _clean(mere.group(1))

    ar_mere = re.search(
        r'(?:بنت\s+|أم\s+)([\u0600-\u06FF][\u0600-\u06FF\s]{2,25})',
        text
    )
    if ar_mere:
        fields['nom_mere_ar'] = _clean(ar_mere.group(1))

    # ── 6. العنوان الفرنسي — "Adresse: ..." أو "LOT/RUE..." ──
    addr_fr = re.search(
        r'(?:adresse|address)[^\n:]{0,5}[:\s]+([^\n]{10,100})',
        text, re.I
    )
    if addr_fr:
        fields['adresse'] = _clean(addr_fr.group(1))
    else:
        lot = re.search(r'(LOT\s+\w+\s+RUE\s+\d+[^\n]{0,40})', text, re.I)
        if lot:
            fields['adresse'] = _clean(lot.group(1))

    # ── 7. العنوان العربي ──
    ar_addr = re.search(
        r'(?:تجزئة|حي|شارع|زنقة)\s+([\u0600-\u06FF\d\s]{5,80})',
        text
    )
    if ar_addr:
        fields['adresse_ar'] = _clean(ar_addr.group(0))

    # ── 8. الهاتف ──
    phone = re.search(r'\b(0[5-7]\d{2}\s?\d{2}\s?\d{2}\s?\d{2})\b', text)
    if phone:
        fields['telephone'] = re.sub(r'\s', '', phone.group(1))

    # ── 9. الاسم العائلي والشخصي إذا لم يُستخرجا من MRZ ──
    if not fields['nom'] or not fields['prenom']:
        _extract_names_fallback(text, fields)

    # ── 10. الأسماء العربية ──
    if not fields['nom_ar'] or not fields['prenom_ar']:
        _extract_arabic_names(text, fields)

    # ── 11. أرقام القطع الأرضية ──
    tel_str = fields['telephone']
    cin_str = fields['cin']
    skip_digits = set(re.findall(r'\d+', tel_str + cin_str))

    priority_parcels: list[str] = []
    # البحث ذو الأولوية: أرقام قريبة من كلمات مؤشرية (قطعة، N°، Numéro، رقم)
    for m in re.finditer(
        r'(?:قطعة|[Nn][°o\.]\s*|[Nn]um[eé]ro\s*|رقم\s*|parcelle\s*)'
        r'(\d{2,5})',
        text, re.I
    ):
        p = m.group(1)
        if p not in skip_digits:
            priority_parcels.append(p)

    # Fallback: أي رقم 3-4 أرقام في النص
    fallback = [
        p for p in re.findall(r'\b(\d{3,4})\b', text)
        if p not in skip_digits
    ]

    # دمج مع إزالة التكرار مع الحفاظ على الترتيب (الأولويات أولاً)
    seen: set[str] = set()
    merged: list[str] = []
    for p in priority_parcels + fallback:
        if p not in seen:
            seen.add(p)
            merged.append(p)

    fields['parcel_numbers'] = merged[:6]

    return fields


def _extract_names_fallback(text: str, fields: dict):
    """استخراج الاسم العائلي والشخصي من النص عندما لا يوجد MRZ"""
    # قائمة الكلمات الكبيرة المحتملة (نظيفة من الضوضاء)
    caps = [
        w for w in re.findall(r'\b([A-Z]{3,})\b', text)
        if w not in _NOISE_CAPS
        and not re.match(r'^(IDMAR|MAR\d|[A-Z]{3}\d)', w)
        and len(w) <= 20
    ]

    # الأسماء العائلية المغربية الشائعة — أولوية عالية
    common_surnames = re.search(
        r'\b(MANSOURI|ALAOUI|BENALI|BENOMAR|EL\s+AMRANI|CHERKAOUI|'
        r'IDRISSI|FILALI|HASSANI|BENSOUDA|BOUAZZA|LAHCEN|LAHLOU)\b',
        text, re.I
    )
    if common_surnames and not fields['nom']:
        fields['nom'] = common_surnames.group(1).upper()

    if not fields['nom'] and caps:
        fields['nom'] = caps[0]
    if not fields['prenom'] and len(caps) >= 2:
        fields['prenom'] = caps[1]


def _extract_arabic_names(text: str, fields: dict):
    """استخراج الأسماء العربية مع تصفية الكلمات الضوضائية"""
    # فصل الكلمات العربية فقط
    ar_words = [
        w for w in re.findall(r'[\u0600-\u06FF]{3,}', text)
        if w not in _NOISE_AR and len(w) <= 15
    ]

    # تجاهل المصطلحات الوثائقية الشائعة
    ar_words = [
        w for w in ar_words
        if not re.search(r'(تحفيظ|مستفر|مديري|وزار|ملكي|وطني|مغرب)', w)
    ]

    if not fields['nom_ar'] and ar_words:
        fields['nom_ar'] = ar_words[0]
    if not fields['prenom_ar'] and len(ar_words) >= 2:
        fields['prenom_ar'] = ar_words[1]


def _fuzzy_contains(text: str, phrase: str, threshold: float = 0.80) -> bool:
    """
    يتحقق إذا كان النص يحتوي على عبارة مشابهة لـ phrase بنسبة ≥ threshold.
    يستخدم difflib (مكتبة قياسية) — لا يحتاج fuzzywuzzy.
    يُقسّم النص إلى نوافذ بحجم العبارة ويقارن كل منها.
    """
    phrase_len = len(phrase)
    if phrase_len == 0:
        return False
    # إزالة المسافات الزائدة للمقارنة
    norm_phrase = re.sub(r'\s+', ' ', phrase).strip()
    norm_text   = re.sub(r'\s+', ' ', text).strip()
    # تجربة نوافذ متداخلة بعرض العبارة ± 2 أحرف
    for window in range(max(1, phrase_len - 2), phrase_len + 3):
        for start in range(0, max(1, len(norm_text) - window + 1)):
            chunk = norm_text[start:start + window]
            ratio = difflib.SequenceMatcher(None, norm_phrase, chunk).ratio()
            if ratio >= threshold:
                return True
    return False


def _apply_consort_rule(fields: dict, text: str) -> dict:
    """
    قاعدة 'et Consort' — و من معه.
    يستخدم التطابق الضبابي (Fuzzy Matching) عبر difflib بدلاً من regex حرفي،
    لأن OCR على الكتابة اليدوية لا يُعطي دائماً النص الدقيق.
    النسبة المطلوبة: 80% تشابه.
    """
    target_phrase = 'و من معه'
    # أولاً: طابق دقيق (regex) أسرع
    exact_match = bool(re.search(r'و\s*من\s*معه', text))
    # ثانياً: إن لم يُوجد، جرّب التطابق الضبابي
    fuzzy_match = exact_match or _fuzzy_contains(text, target_phrase, threshold=0.80)

    if not fuzzy_match:
        return fields

    parcels = fields.get("parcel_numbers", [])
    if not parcels:
        return fields

    # تجاهل رقم CIN الحقيقي — يُبنى من أرقام القطع فقط
    fields['prenom']    = (fields['prenom']    + ' et Consort').strip()
    fields['prenom_ar'] = (fields['prenom_ar'] + ' و من معه').strip()
    fields['cin']       = ' .'.join(f'CIN{p}' for p in parcels)
    return fields


def _clean(val: str) -> str:
    return ' '.join(val.split()) if val else ''


def _format_output(fields: dict) -> str:
    """تنسيق النتيجة بالشكل المطلوب بالضبط"""
    def row(key, val=''):
        return f"{key:<22}{val}"

    lines = [
        row('NOM', fields['nom']),
        row('NOM AR', fields['nom_ar']),
        row('PRENOM', fields['prenom']),
        row('PRENOM AR', fields['prenom_ar']),
        row('NOM PERE', fields['nom_pere']),
        row('NOM PERE AR', fields['nom_pere_ar']),
        row('NOM MERE', fields['nom_mere']),
        row('NOM MERE AR', fields['nom_mere_ar']),
        'NOM CONJOINT',
        '',
        'NOM CONJOINT AR',
        '',
        row('CIN', fields['cin']),
        '',
        row('TELEPHONE', fields['telephone']),
        '',
        row('ADRESSE', fields['adresse']),
        '',
        row('ADRESSE AR', fields['adresse_ar']),
        '',
        row('DATE NAISSANCE', fields['date_naissance']),
        '',
        'SITUATION FAMILIALE',
        '',
        row('NATIONALITE', 'Marocaine'),
    ]
    return '\n'.join(lines)


# ══════════════════════════════════════════════════════════
#  نقطة الدخول الرئيسية
# ══════════════════════════════════════════════════════════

def _merge_fields(base: dict, extra: dict) -> dict:
    """
    دمج حقلين — نأخذ القيمة غير الفارغة.
    للحقول المتعددة (أرقام القطع) نجمع.
    """
    for key in base:
        if key == "parcel_numbers":
            base[key] = list(set(base[key] + extra.get(key, [])))
        elif not base[key] and extra.get(key):
            base[key] = extra[key]
    return base


def _load_image(b64: str) -> "Image.Image":
    if "," in b64:
        b64 = b64.split(",", 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


def _best_ocr_full(pil_img: "Image.Image", handwritten: bool = False) -> tuple:
    """
    يُجرّب الاتجاهين الأهم (original + rot180) بلغة فرنسية (MRZ).
    ثم يُجرّب تمريراً واحداً عربياً على الاتجاه الأفضل.
    يُعيد (best_text, raw_combined).
    handwritten=True: يستخدم Adaptive Threshold + Morphological ops للكتابة اليدوية.
    """
    pil_img = _resize_for_ocr(pil_img)
    key_variants = [
        ("original", pil_img),
        ("rot180",   pil_img.rotate(180)),
    ]

    best_score = -1
    best_text = ""
    best_variant = pil_img
    all_parts = []

    # psm للمطبوع: 6 (block)؛ للكتابة اليدوية: 6 أيضاً (فقرة موحدة أفضل)
    psm_fr = "6"

    for _name, variant in key_variants:
        try:
            t = pytesseract.image_to_string(
                _preprocess(variant, handwritten=handwritten),
                lang="fra",
                config=f"--oem 3 --psm {psm_fr}"
            )
        except Exception:
            t = ""
        if t.strip():
            all_parts.append(t)
        s = _score_text(t)
        if s > best_score:
            best_score = s
            best_text = t
            best_variant = variant

    # تمرير عربي واحد على الاتجاه الأفضل
    psm_ar = "6" if handwritten else "3"
    try:
        t_ar = pytesseract.image_to_string(
            _preprocess(best_variant, handwritten=handwritten),
            lang="ara+fra",
            config=f"--oem 3 --psm {psm_ar}"
        )
    except Exception:
        t_ar = ""
    if t_ar.strip():
        all_parts.append(t_ar)

    combined = best_text + "\n" + t_ar
    return combined, "\n".join(all_parts)


def run(b64_images: list, doc_type: str = "auto") -> dict:
    """
    قبول قائمة صور بتنسيق base64.
    doc_type: "auto" | "id_card" | "receipt"
      - "id_card"  → معالجة البطاقة الوطنية (Otsu → Adaptive مطبوع)
      - "receipt"  → معالجة وصل عقد الملكية اليدوي (Adaptive + Morphological)
      - "auto"     → يُجرّب الاثنين ويختار الأفضل نتيجةً
    """
    ts = datetime.now().strftime("%H:%M:%S")

    if not _TESS_OK:
        return {"ok": False, "message": "pytesseract غير مثبّت.", "timestamp": ts}
    if not _PIL_OK:
        return {"ok": False, "message": "Pillow غير مثبّت.", "timestamp": ts}
    if not b64_images:
        return {"ok": False, "message": "لم تُرفع أي صورة.", "timestamp": ts}

    merged_fields = {
        "nom": "", "nom_ar": "",
        "prenom": "", "prenom_ar": "",
        "nom_pere": "", "nom_pere_ar": "",
        "nom_mere": "", "nom_mere_ar": "",
        "cin": "", "telephone": "",
        "adresse": "", "adresse_ar": "",
        "date_naissance": "",
        "parcel_numbers": [],
    }
    all_raw = []
    combined_text = ""
    errors = []

    for idx, b64 in enumerate(b64_images):
        if not b64:
            continue
        try:
            pil_img = _load_image(b64)

            if doc_type == "receipt":
                # وصل عقد الملكية — كتابة يدوية دائماً
                best_text, img_raw = _best_ocr_full(pil_img, handwritten=True)
            elif doc_type == "id_card":
                # بطاقة وطنية — نص مطبوع
                best_text, img_raw = _best_ocr_full(pil_img, handwritten=False)
            else:
                # auto: جرّب كلا الوضعين واختر النص الأعلى تقييماً
                t_printed, raw_p = _best_ocr_full(pil_img, handwritten=False)
                t_hw,      raw_h = _best_ocr_full(pil_img, handwritten=True)
                if _score_text(t_hw) > _score_text(t_printed):
                    best_text, img_raw = t_hw, raw_h
                else:
                    best_text, img_raw = t_printed, raw_p

            all_raw.append(f"── صورة {idx+1} ──\n{best_text}")
            combined_text += "\n" + best_text

            img_fields = _extract_fields(best_text)
            merged_fields = _merge_fields(merged_fields, img_fields)
        except Exception as e:
            errors.append(f"صورة {idx+1}: {e}")

    if not combined_text.strip() and errors:
        return {"ok": False, "message": " | ".join(errors), "timestamp": ts}

    # تطبيق قاعدة "et Consort"
    merged_fields = _apply_consort_rule(merged_fields, combined_text)
    result_text = _format_output(merged_fields)

    return {
        "ok": True,
        "text": result_text,
        "raw_ocr": combined_text.strip()[:1200],
        "timestamp": ts,
    }
