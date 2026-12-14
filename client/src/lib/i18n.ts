import type { AppLang } from '../context/LanguageContext.tsx';

/**
 * Complete Official Arabic <-> English Domain Dictionary for RE-01 Ministry of Finance Platform (Q20).
 * Translates all 13 Egyptian cities, 32 homogeneous zones, 6 property usages, bases of value,
 * finishing levels, views, proximity categories, government authorities, and status labels.
 */
const AR_TO_EN_EXACT: Record<string, string> = {
  // Cities & Governorates (13)
  'الكل': 'All',
  'القاهرة الجديدة': 'New Cairo',
  'الشيخ زايد': 'Sheikh Zayed',
  'السادس من أكتوبر': '6th of October',
  'مدينة المستقبل': 'Mostakbal City',
  'العاصمة الإدارية الجديدة': 'New Admin Capital',
  'مدينة الشروق': 'El Shorouk City',
  'مدينة العبور': 'El Obour City',
  'بدر والعاشر من رمضان': 'Badr & 10th of Ramadan',
  'القاهرة الكبرى': 'Greater Cairo',
  'الجيزة والقاهرة الوسطى': 'Giza & Central Cairo',
  'الإسكندرية': 'Alexandria',
  'العلمين والساحل الشمالي': 'New Alamein & North Coast',
  'العين السخنة': 'Ain Sokhna',
  'البحر الأحمر (الغردقة)': 'Red Sea (Hurghada)',

  // 32 Homogeneous Zones (Short & Full names)
  'محور التسعين': '90th Street Axis',
  'حي الياسمين': 'Al-Yasmin District',
  'حي البنفسج': 'Al-Banafseg District',
  'حي اللوتس': 'Al-Lotus District',
  'حي النرجس': 'Al-Narges District',
  'الأندلس': 'Al-Andalus Sector',
  'بيت الوطن': 'Beit Al-Watan',
  'المنطقة الصناعية': 'New Cairo Industrial Zone',
  'قطامية هايتس': 'Katameya Heights',
  'المربع الذهبي': 'Golden Square (Mivida / Hyde Park)',
  'الشويفات والحي الأول': 'Choueifat & 1st District',
  'شمال الرحاب وبيت الوطن': 'North Rehab & North House',
  'مدينة الرحاب': 'Al-Rehab City',
  'جنوب الأكاديمية والتجمع الأول': 'South Academy & 1st Settlement',
  'المستثمرين الجنوبية': 'South Investors',
  'التجمع الثالث': '3rd Settlement',
  'مدينتي': 'Madinaty',
  'العاصمة الإدارية': 'New Admin Capital',
  'مصر الجديدة ومدينة نصر': 'Heliopolis & Nasr City',
  'المعادي والمقطم': 'Maadi & Mokattam',
  'المهندسين والدقي والزمالك': 'Mohandessin, Dokki & Zamalek',
  'حدائق أكتوبر والأهرام': 'Hadayek October & Al-Ahram',
  'بدر والعاشر الصناعية': 'Badr & 10th Industrial',
  'العين السخنة والجلالة': 'Ain Sokhna & Galala',
  'الغردقة والبحر الأحمر': 'Hurghada & Red Sea',

  // 6 Asset Usages (Q21)
  'سكني': 'Residential',
  'تجاري': 'Commercial',
  'إداري': 'Administrative',
  'صناعي': 'Industrial',
  'فندقي': 'Hospitality / Hotel',
  'أراضي': 'Vacant Land',
  'فيلا': 'Villa',
  'خدمي': 'Civic / Public',

  // Property Types
  'شقة': 'Apartment',
  'دوبلكس': 'Duplex',
  'بنتهاوس': 'Penthouse',
  'ستوديو': 'Studio',
  'شاليه سياحي': 'Coastal Chalet',
  'تاون / توين هاوس': 'Townhouse / Twin House',
  'محل تجاري': 'Retail Shop',
  'محل تجاري واجهة': 'Street-Front Retail',
  'وحدة تجارية مول': 'Mall Retail Unit',
  'معرض تجاري': 'Commercial Showroom',
  'مكتب إداري': 'Admin Office',
  'مقر شركة إداري': 'Corporate HQ Office',
  'عيادة / وحدة إدارية': 'Clinic / Office Unit',
  'وحدة صناعية': 'Industrial Unit',
  'مصنع مجهز': 'Equipped Factory',
  'مخزن لوجستي صناعي': 'Logistics Warehouse',
  'ورشة إنتاجية صناعية': 'Production Workshop',
  'وحدة فندقية': 'Serviced Hotel Unit',
  'وحدة فندقية مخدومة': 'Serviced Hotel Suite',
  'جناح فندقي': 'Hotel Suite',
  'شقة فندقية مفروشة': 'Furnished Hotel Apt',
  'أرض فضاء': 'Vacant Land Plot',
  'أرض بناء سكنية': 'Residential Land Plot',
  'أرض استثمارية / خدمية': 'Investment / Service Land',
  'قطعة أرض فضاء': 'Vacant Land Parcel',

  // Bases of Value (FRA 191 Standard 102)
  'القيمة السوقية': 'Market Value',
  'القيمة العادلة': 'Fair Value (IFRS 13)',
  'القيمة الاستثمارية': 'Investment Value',
  'تكلفة الإحلال': 'Replacement Cost',
  'قيمة التصفية': 'Liquidation Value',

  // Finishing, Views, Utilities, Structural State
  'سوبر لوكس': 'Super Lux',
  'تشطيب كامل': 'Fully Finished',
  'نصف تشطيب': 'Semi-Finished',
  'طوب أحمر / محارة': 'Core & Shell',
  'تشطيب صناعي جاهز': 'Turnkey Industrial',
  'أرض فضاء ممهدة': 'Graded Vacant Land',
  'إطلالة كاملة على حديقة/محور': 'Full Park / Main Axis View',
  'إطلالة جزئية': 'Partial View',
  'شارع رئيسي': 'Main Street View',
  'خلفي / منور': 'Back / Lightwell View',
  'مرافق كاملة ومصعد': 'Full Utilities & Elevator',
  'مرافق كاملة': 'Full Utilities',
  'تحت الترفيق': 'Under Utility Connection',
  'ممتازة': 'Excellent',
  'جيدة': 'Good',
  'متوسطة': 'Average',
  'تحتاج تجديد': 'Needs Renovation',

  // Confidence & Status
  'مرتفعة': 'High',
  'منخفضة': 'Low',
  'مطابق': 'Compliant',
  'مراقبة': 'Monitor',
  'مؤشر قيمة استرشادي': 'Indicative Valuation Index',
  'صفقة موثقة': 'Verified Sale',
  'معاينة ميدانية': 'Field Inspection',
  'طرح حكومي': 'Gov / NUCA Offering',
  'إعلان مؤشر': 'Market Listing',

  // Q1 Proximity Categories
  'وسط المدينة': 'City Center',
  'طريق سريع': 'Highway Access',
  'محور ومونوريل': 'Transit / Monorail',
  'مدرسة دولية': 'Intl Schools',
  'جامعة': 'University',
  'مستشفى وصيدليات': 'Hospital & Pharmacies',
  'مول تجاري': 'Shopping Mall',
  'نادي وحديقة': 'Club & Park',

  // Gap Status
  'فجوة طلب مرتفعة': 'High Demand Gap',
  'طلب نشط متوازن': 'Balanced Active Demand',
  'عرض كافٍ': 'Sufficient Supply',
};

const FRAGMENT_REPLACEMENTS: Array<[string, string]> = [
  ['مصلحة الضرائب العقارية', 'Real Estate Tax Authority (RETA)'],
  ['مصلحة الضرائب المصرية', 'Egyptian Tax Authority (ETA)'],
  ['جهاز إدارة والتصرف في الأموال المستردة والمتحفظ عليها', 'Recovered & Confiscated Funds Authority'],
  ['الهيئة العامة للخدمات الحكومية', 'General Authority for Government Services'],
  ['مصلحة الشهر العقاري والتوثيق', 'Real Estate Publicity & Registry'],
  ['منصة مصر العقارية', 'Egypt Real Estate Platform (MLS)'],
  ['وزارة المالية', 'Ministry of Finance'],
  ['القاهرة الجديدة', 'New Cairo'],
  ['العاصمة الإدارية الجديدة', 'New Admin Capital'],
  ['السادس من أكتوبر', '6th of October'],
  ['الشيخ زايد', 'Sheikh Zayed'],
  ['الإسكندرية', 'Alexandria'],
  ['محور التسعين', '90th St Axis'],
  ['حي النرجس', 'Al-Narges'],
  ['المربع الذهبي', 'Golden Square'],
  ['مدينة الرحاب', 'Al-Rehab'],
  ['بيت الوطن', 'Beit Al-Watan'],
  ['مدينتي', 'Madinaty'],
  ['مصر الجديدة ومدينة نصر', 'Heliopolis & Nasr City'],
  ['المعادي والمقطم', 'Maadi & Mokattam'],
  ['مدينة الشروق', 'El Shorouk'],
  ['مدينة العبور', 'El Obour'],
  ['العلمين والساحل الشمالي', 'New Alamein & North Coast'],
  ['العين السخنة', 'Ain Sokhna'],
  ['الغردقة', 'Hurghada'],
  ['أسلوب السوق', 'Market Approach'],
  ['أسلوب الدخل', 'Income Approach'],
  ['أسلوب التكلفة', 'Cost Approach'],
];

export function trTerm(val: string | null | undefined, lang: AppLang): string {
  if (!val) return '';
  if (lang === 'ar') return val;
  const trimmed = val.trim();
  if (AR_TO_EN_EXACT[trimmed]) return AR_TO_EN_EXACT[trimmed];

  // Partial translation for composite Arabic labels (e.g., "محور التسعين الجنوبي والشمالي (...)")
  let out = trimmed;
  for (const [ar, en] of FRAGMENT_REPLACEMENTS) {
    if (out.includes(ar)) {
      out = out.replaceAll(ar, en);
    }
  }
  return out;
}

export function fmtMoneyBilingual(n: number | null | undefined, lang: AppLang): string {
  if (n === null || n === undefined || !Number.isFinite(n)) {
    return lang === 'en' ? 'N/A' : 'غير متاح';
  }
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (lang === 'en') {
    if (abs >= 1_000_000_000) return `${sign}EGP ${(abs / 1_000_000_000).toFixed(2)}B`;
    if (abs >= 1_000_000) return `${sign}EGP ${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}EGP ${Math.round(abs).toLocaleString('en-US')}`;
    return `${sign}EGP ${Math.round(abs)}`;
  }
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)} مليار ج`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)} مليون ج`;
  return `${sign}${Math.round(abs).toLocaleString('ar-EG')} ج`;
}

export function fmtNumBilingual(n: number | null | undefined, lang: AppLang): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'ar-EG');
}
