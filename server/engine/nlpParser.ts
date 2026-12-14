/**
 * Visible Arabic NLP Property Parser (100% offline deterministic + rule-based AI extractor)
 * Converts free-form Egyptian/MSA Arabic property descriptions into structured 9-field valuation inputs
 * with per-field confidence tags so the user sees the AI extracting every attribute live.
 */

export interface ExtractedFieldChip {
  field: string;
  label: string;
  value: string | number;
  confidence: number;
}

export interface ArabicParseResult {
  original_text: string;
  extracted: {
    zone_id?: string;
    usage?: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
    property_type?: string;
    area_m2?: number;
    floor?: number;
    rooms?: number;
    finishing?: string;
    view_type?: string;
    year_built?: number;
    utilities?: string;
    structural_state?: string;
    lat?: number;
    lng?: number;
  };
  chips: ExtractedFieldChip[];
  summary_note: string;
}

const ZONE_KEYWORDS: Array<{ id: string; label: string; lat: number; lng: number; patterns: string[] }> = [
  { id: 'nc-golden', label: 'المربع الذهبي', lat: 30.0365, lng: 31.5095, patterns: ['المربع الذهبي', 'جولدن سكوير', 'golden', 'ميفيدا', 'بالم هيلز', 'فيليت'] },
  { id: 'nc-katameya', label: 'قطامية هايتس', lat: 29.9975, lng: 31.4255, patterns: ['قطامية هايتس', 'هايتس', 'ارابيلا', 'أرابيلا'] },
  { id: 'nc-rehab', label: 'مدينة الرحاب', lat: 30.0595, lng: 31.4945, patterns: ['الرحاب', 'رحاب'] },
  { id: 'nc-choueifat', label: 'الشويفات وغرب الجولف', lat: 30.0085, lng: 31.4325, patterns: ['الشويفات', 'شويفات', 'غرب الجولف'] },
  { id: 'nc-southacad', label: 'جنوب الأكاديمية', lat: 30.0315, lng: 31.4415, patterns: ['جنوب الاكاديمية', 'جنوب الأكاديمية', 'الاكاديمية'] },
  { id: 'nc-qoronfol', label: 'حي القرنفل', lat: 30.0445, lng: 31.4845, patterns: ['القرنفل', 'قرنفل'] },
  { id: 'nc-tagamoa1', label: 'التجمع الأول', lat: 30.0565, lng: 31.4485, patterns: ['التجمع الاول', 'التجمع الأول', 'اكاديمية الشرطة'] },
  { id: 'nc-tagamoa3', label: 'التجمع الثالث', lat: 29.9845, lng: 31.4425, patterns: ['التجمع الثالث', 'اسكان الشباب', 'الشباب'] },
  { id: 'nc-90s', label: 'محور التسعين', lat: 30.0245, lng: 31.4712, patterns: ['التسعين', 'تسعين', '90', 'البنوك', 'بوينت', 'فيستيفال'] },
  { id: 'nc-narges', label: 'حي النرجس', lat: 30.0145, lng: 31.4682, patterns: ['النرجس', 'نرجس'] },
  { id: 'nc-lotus', label: 'حي اللوتس', lat: 30.0235, lng: 31.5045, patterns: ['اللوتس', 'لوتس', 'الجامعة الأمريكية', 'الامريكية', 'auc'] },
  { id: 'nc-yasmin', label: 'حي الياسمين', lat: 30.0385, lng: 31.4645, patterns: ['الياسمين', 'ياسمين'] },
  { id: 'nc-banafseg', label: 'حي البنفسج', lat: 30.0385, lng: 31.4755, patterns: ['البنفسج', 'بنفسج', 'المونوريل'] },
  { id: 'nc-andalus', label: 'تقسيم الأندلس', lat: 30.0085, lng: 31.5155, patterns: ['الأندلس', 'الاندلس', 'اندلس'] },
  { id: 'nc-beitwatan', label: 'بيت الوطن', lat: 30.0365, lng: 31.5455, patterns: ['بيت الوطن', 'الوطن', 'فيو زون'] },
  { id: 'nc-ind', label: 'المنطقة الصناعية', lat: 29.992, lng: 31.465, patterns: ['الصناعية', 'صناعية', 'مصنع', 'مخزن'] },
];

export function parseArabicPropertyDescription(text: string): ArabicParseResult {
  const norm = text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .toLowerCase();

  const extracted: ArabicParseResult['extracted'] = {};
  const chips: ExtractedFieldChip[] = [];

  // 1. Zone matching (with automatic GPS coordinates update!)
  for (const z of ZONE_KEYWORDS) {
    if (z.patterns.some((p) => norm.includes(p.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase()))) {
      extracted.zone_id = z.id;
      extracted.lat = z.lat;
      extracted.lng = z.lng;
      chips.push({ field: 'zone_id', label: 'الحي المتجانس', value: z.label, confidence: 95 });
      break;
    }
  }

  // 2. Usage & Property Type
  if (norm.includes('محل') || norm.includes('تجاري') || norm.includes('معرض') || norm.includes('كافيه')) {
    extracted.usage = 'تجاري';
    extracted.property_type = 'محل تجاري';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'تجاري (محل)', confidence: 96 });
  } else if (norm.includes('مكتب') || norm.includes('اداري') || norm.includes('عياده') || norm.includes('شركه')) {
    extracted.usage = 'إداري';
    extracted.property_type = 'مكتب إداري';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'إداري (مكتب)', confidence: 96 });
  } else if (norm.includes('مصنع') || norm.includes('صناعي') || norm.includes('مخزن') || norm.includes('ورشه')) {
    extracted.usage = 'صناعي';
    extracted.property_type = 'وحدة صناعية';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'صناعي', confidence: 94 });
  } else if (norm.includes('فندقي') || norm.includes('فندق')) {
    extracted.usage = 'فندقي';
    extracted.property_type = 'وحدة فندقية';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'فندقي', confidence: 94 });
  } else if (norm.includes('ارض') || norm.includes('قطعه')) {
    extracted.usage = 'أراضي';
    extracted.property_type = 'أرض فضاء';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'أراضي', confidence: 95 });
  } else if (norm.includes('فيلا') || norm.includes('تاون') || norm.includes('توين')) {
    extracted.usage = 'سكني';
    extracted.property_type = 'فيلا';
    chips.push({ field: 'usage', label: 'الاستخدام', value: 'سكني (فيلا)', confidence: 97 });
  } else if (norm.includes('شقه') || norm.includes('دوبلكس') || norm.includes('بنتهاوس') || norm.includes('سكني')) {
    extracted.usage = 'سكني';
    extracted.property_type = norm.includes('دوبلكس') ? 'دوبلكس' : 'شقة';
    chips.push({ field: 'usage', label: 'الاستخدام', value: `سكني (${extracted.property_type})`, confidence: 97 });
  }

  // 3. Area (m²)
  const areaMatch = norm.match(/(\d{2,4})\s*(متر|م2|م²|م\b)/);
  if (areaMatch) {
    const area = Number(areaMatch[1]);
    if (area >= 25 && area <= 10000) {
      extracted.area_m2 = area;
      chips.push({ field: 'area_m2', label: 'المساحة', value: `${area} م²`, confidence: 98 });
    }
  }

  // 4. Floor
  const floorWords: Array<[RegExp, number]> = [
    [/ارضي|ارضى/, 0],
    [/الدور\s*الاول|دور\s*اول/, 1],
    [/الدور\s*الثاني|الدور\s*التاني|دور\s*تاني/, 2],
    [/الدور\s*الثالث|الدور\s*التالت|دور\s*تالت/, 3],
    [/الدور\s*الرابع|دور\s*رابع/, 4],
    [/الدور\s*الخامس|دور\s*خامس/, 5],
    [/الدور\s*السادس|دور\s*سادس/, 6],
    [/الدور\s*السابع|دور\s*سابع/, 7],
    [/دور\s*(\d{1,2})|الدور\s*(\d{1,2})/, -1],
  ];
  for (const [rx, val] of floorWords) {
    const m = norm.match(rx);
    if (m) {
      const fl = val === -1 ? Number(m[1] || m[2]) : val;
      extracted.floor = fl;
      chips.push({ field: 'floor', label: 'الدور', value: fl === 0 ? 'أرضي' : `الدور ${fl}`, confidence: 93 });
      break;
    }
  }

  // 5. Rooms (automatically 0 for commercial / industrial / land unless explicitly mentioned!)
  const roomMatch = norm.match(/(\d)\s*(غرف|غرفه|اوض|نوم)/);
  if (roomMatch) {
    extracted.rooms = Number(roomMatch[1]);
    chips.push({ field: 'rooms', label: 'الغرف', value: `${extracted.rooms} غرف`, confidence: 95 });
  } else if (extracted.usage === 'تجاري' || extracted.usage === 'صناعي' || extracted.usage === 'أراضي') {
    extracted.rooms = 0;
  }

  // 6. Finishing
  if (norm.includes('سوبر لوكس') || norm.includes('الترا') || norm.includes('فاخر')) {
    extracted.finishing = 'سوبر لوكس';
    chips.push({ field: 'finishing', label: 'التشطيب', value: 'سوبر لوكس', confidence: 96 });
  } else if (norm.includes('نصف تشطيب') || norm.includes('نص تشطيب')) {
    extracted.finishing = 'نصف تشطيب';
    chips.push({ field: 'finishing', label: 'التشطيب', value: 'نصف تشطيب', confidence: 96 });
  } else if (norm.includes('تشطيب كامل') || norm.includes('متشطب')) {
    extracted.finishing = 'تشطيب كامل';
    chips.push({ field: 'finishing', label: 'التشطيب', value: 'تشطيب كامل', confidence: 92 });
  } else if (norm.includes('طوب احمر') || norm.includes('احمر')) {
    extracted.finishing = 'طوب أحمر';
    chips.push({ field: 'finishing', label: 'التشطيب', value: 'طوب أحمر', confidence: 95 });
  }

  // 7. View (check explicit 'شارع رئيسي' BEFORE 'محور' so 'محور التسعين واجهة شارع رئيسي' never misclassifies!)
  if (norm.includes('حديقه') || norm.includes('لاندسكيب') || norm.includes('فيو مفتوح') || norm.includes('جاردن')) {
    extracted.view_type = 'إطلالة كاملة على حديقة/محور';
    chips.push({ field: 'view_type', label: 'الإطلالة', value: 'كاملة على حديقة/محور', confidence: 93 });
  } else if (norm.includes('شارع رئيسي') || norm.includes('واجهه')) {
    extracted.view_type = 'شارع رئيسي';
    chips.push({ field: 'view_type', label: 'الإطلالة', value: 'شارع رئيسي', confidence: 92 });
  } else if (norm.includes('اطلاله محور') || norm.includes('يطل علي محور') || norm.includes('بتبص علي محور')) {
    extracted.view_type = 'إطلالة كاملة على حديقة/محور';
    chips.push({ field: 'view_type', label: 'الإطلالة', value: 'كاملة على حديقة/محور', confidence: 91 });
  } else if (norm.includes('داخلي') || norm.includes('خلفي')) {
    extracted.view_type = 'داخلي';
    chips.push({ field: 'view_type', label: 'الإطلالة', value: 'داخلي', confidence: 91 });
  }

  // 8. Year built
  const yrMatch = norm.match(/\b(199\d|200\d|201\d|202[0-6])\b/);
  if (yrMatch) {
    extracted.year_built = Number(yrMatch[1]);
    chips.push({ field: 'year_built', label: 'سنة البناء', value: extracted.year_built, confidence: 97 });
  }

  // 9. Utilities / Elevator
  if (norm.includes('اسانسير') || norm.includes('مصعد')) {
    extracted.utilities = 'مرافق كاملة ومصعد';
    chips.push({ field: 'utilities', label: 'المرافق', value: 'مرافق كاملة ومصعد', confidence: 94 });
  }

  return {
    original_text: text,
    extracted,
    chips,
    summary_note:
      chips.length > 0
        ? `استخرج الذكاء الاصطناعي ${chips.length} خصائص تلقائيًا من وصفك — يمكنك مراجعتها أو تعديلها قبل التشغيل.`
        : 'لم يتم التقاط خصائص كافية من النص؛ جرّب ذكر المساحة والحي ونوع العقار (مثال: شقة 170م في النرجس الدور الرابع تشطيب سوبر لوكس).',
  };
}
