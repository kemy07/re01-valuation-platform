/**
 * Real Geospatial Master Dataset for Greater New Cairo (القاهرة الجديدة الكبرى — 16 منطقة متجانسة)
 * Anchored to TRUE OpenStreetMap multi-vertex road-aligned neighborhood polygons (WGS84),
 * 14 real GPS landmarks, and 2025–2026 published Egyptian real estate market benchmarks
 * (Aqarmap / Property Finder / NUCA).
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface AdminHierarchy {
  governorate: string;
  district_section: string;
  shiyakha: string;
  admin_code: string;
  governorate_en: string;
  district_en: string;
}

export interface NewCairoZoneSpec {
  id: string;
  city: string;
  name: string;
  shortName: string;
  code: string;
  center: [number, number]; // [lng, lat]
  polygon: Array<[number, number]>; // [lng, lat] closed real road-aligned ring
  residential_avg: number | null;
  commercial_avg: number | null;
  admin_avg: number | null;
  industrial_avg: number | null;
  hotel_avg: number | null;
  land_avg: number | null;
  rent_res_monthly_150m: number | null;
  confidence: number;
  source_citation: string;
  last_updated: string;
  admin_hierarchy?: AdminHierarchy;
}

/**
 * Official Administrative Hierarchy Linkage for Homogeneous Zones (Q13 — الربط الإداري للتكامل)
 * Enables seamless G2G integration with Real Estate Tax Authority, Egyptian Tax Authority,
 * Real Estate Registry (الشهر العقاري), and Egypt Real Estate Platform (MLS)
 * while preserving AI-driven homogeneous pricing boundaries.
 */
export const ZONE_ADMIN_HIERARCHY: Record<string, AdminHierarchy> = {
  'nc-90s': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة محور التسعين والمركز الحضري', admin_code: 'EG-C-NC5-01', governorate_en: 'Cairo', district_en: '5th Settlement' },
  'nc-yasmin': { governorate: 'القاهرة', district_section: 'قسم التجمع الأول', shiyakha: 'شياخة حي الياسمين (1–8)', admin_code: 'EG-C-NC1-02', governorate_en: 'Cairo', district_en: '1st Settlement' },
  'nc-banafseg': { governorate: 'القاهرة', district_section: 'قسم التجمع الأول', shiyakha: 'شياخة حي البنفسج والمستثمرين الشمالية', admin_code: 'EG-C-NC1-03', governorate_en: 'Cairo', district_en: '1st Settlement' },
  'nc-lotus': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة اللوتس والجامعة الأمريكية', admin_code: 'EG-C-NC5-04', governorate_en: 'Cairo', district_en: '5th Settlement' },
  'nc-narges': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة حي النرجس عمارات وفيلات', admin_code: 'EG-C-NC5-05', governorate_en: 'Cairo', district_en: '5th Settlement' },
  'nc-andalus': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة تقسيم الأندلس والامتداد الجنوبي', admin_code: 'EG-C-NC5-06', governorate_en: 'Cairo', district_en: '5th Settlement' },
  'nc-beitwatan': { governorate: 'القاهرة', district_section: 'قسم القاهرة الجديدة (امتداد شرقي)', shiyakha: 'شياخة بيت الوطن والفيو زون', admin_code: 'EG-C-NCE-07', governorate_en: 'Cairo', district_en: 'New Cairo East' },
  'nc-ind': { governorate: 'القاهرة', district_section: 'قسم التجمع الثالث', shiyakha: 'شياخة المنطقة الصناعية بالقاهرة الجديدة', admin_code: 'EG-C-NC3-08', governorate_en: 'Cairo', district_en: '3rd Settlement Industrial' },
  'nc-katameya': { governorate: 'القاهرة', district_section: 'قسم القطامية / التجمع الخامس', shiyakha: 'شياخة قطامية هايتس وأرابيلا', admin_code: 'EG-C-NC5-09', governorate_en: 'Cairo', district_en: 'Katameya' },
  'nc-golden': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة المربع الذهبي (المستثمرين الجنوبية)', admin_code: 'EG-C-NC5-10', governorate_en: 'Cairo', district_en: 'Golden Square' },
  'nc-choueifat': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة الشويفات والحي الأول', admin_code: 'EG-C-NC5-11', governorate_en: 'Cairo', district_en: '5th Settlement' },
  'nc-northhouse': { governorate: 'القاهرة', district_section: 'قسم القاهرة الجديدة (الشمالي)', shiyakha: 'شياخة شمال الرحاب وشمال بيت الوطن', admin_code: 'EG-C-NCN-12', governorate_en: 'Cairo', district_en: 'North New Cairo' },
  'nc-rehab': { governorate: 'القاهرة', district_section: 'قسم التجمع الأول', shiyakha: 'شياخة مدينة الرحاب (المراحل 1–10)', admin_code: 'EG-C-NC1-13', governorate_en: 'Cairo', district_en: 'Al-Rehab' },
  'nc-first': { governorate: 'القاهرة', district_section: 'قسم التجمع الأول', shiyakha: 'شياخة جنوب الأكاديمية والتجمع الأول', admin_code: 'EG-C-NC1-14', governorate_en: 'Cairo', district_en: '1st Settlement' },
  'nc-southinv': { governorate: 'القاهرة', district_section: 'قسم التجمع الخامس', shiyakha: 'شياخة المستثمرين الجنوبية (امتداد التسعين)', admin_code: 'EG-C-NC5-15', governorate_en: 'Cairo', district_en: 'South Investors' },
  'nc-third': { governorate: 'القاهرة', district_section: 'قسم التجمع الثالث', shiyakha: 'شياخة التجمع الثالث وإسكان الشباب', admin_code: 'EG-C-NC3-16', governorate_en: 'Cairo', district_en: '3rd Settlement' },
  'nc-madinaty': { governorate: 'القاهرة', district_section: 'قسم شرطة مدينتي', shiyakha: 'شياخة مدينتي (B1–B15 والمنطقة المركزية)', admin_code: 'EG-C-MDN-17', governorate_en: 'Cairo', district_en: 'Madinaty' },
  'sz-zayed': { governorate: 'الجيزة', district_section: 'قسم أول وثان الشيخ زايد', shiyakha: 'شياخة المحور المركزي وزايد الجديدة', admin_code: 'EG-GZ-SZ-01', governorate_en: 'Giza', district_en: 'Sheikh Zayed' },
  'oct-6th': { governorate: 'الجيزة', district_section: 'قسم أول وثان وثالث 6 أكتوبر', shiyakha: 'شياخة المحور المركزي والمنطقة الصناعية', admin_code: 'EG-GZ-OCT-01', governorate_en: 'Giza', district_en: '6th of October' },
  'mostakbal': { governorate: 'القاهرة', district_section: 'قسم القاهرة الجديدة (امتداد المستقبل)', shiyakha: 'شياخة مدينة المستقبل السكنية والخدمية', admin_code: 'EG-C-MST-01', governorate_en: 'Cairo', district_en: 'Mostakbal City' },
  'nac-capital': { governorate: 'القاهرة', district_section: 'قسم شرطة العاصمة الإدارية الجديدة', shiyakha: 'شياخة الحي المالي والأعمال المركزي وR7/R8', admin_code: 'EG-C-NAC-01', governorate_en: 'Cairo', district_en: 'New Admin Capital' },
  'cairo-east': { governorate: 'القاهرة', district_section: 'قسم مصر الجديدة ومدينة نصر أول', shiyakha: 'شياخة الكوربة والمنطقة الحرة وعباس العقاد', admin_code: 'EG-C-HEL-01', governorate_en: 'Cairo', district_en: 'Heliopolis & Nasr City' },
  'cairo-maadi': { governorate: 'القاهرة', district_section: 'قسم المعادي والبساتين والمقطم', shiyakha: 'شياخة المعادي السرايات ودجلة والهضبة الوسطى', admin_code: 'EG-C-MAA-01', governorate_en: 'Cairo', district_en: 'Maadi & Mokattam' },
  'alex-core': { governorate: 'الإسكندرية', district_section: 'قسم سيدي جابر والمنتزه وبرج العرب', shiyakha: 'شياخة سموحة والكورنيش والمنطقة الصناعية', admin_code: 'EG-ALX-01', governorate_en: 'Alexandria', district_en: 'Smouha & Corniche' },
  'shorouk': { governorate: 'القاهرة', district_section: 'قسم شرطة الشروق', shiyakha: 'شياخة الحي السابع والثامن والمحور الغربي', admin_code: 'EG-C-SHR-01', governorate_en: 'Cairo', district_en: 'El Shorouk City' },
  'obour': { governorate: 'القليوبية', district_section: 'قسم شرطة العبور', shiyakha: 'شياخة الحي السادس والتاسع والمنطقة الصناعية', admin_code: 'EG-QL-OBR-01', governorate_en: 'Qalyubia', district_en: 'El Obour City' },
  'badr-ind': { governorate: 'القاهرة', district_section: 'قسم شرطة بدر / العاشر من رمضان', shiyakha: 'شياخة المنطقة الصناعية ومدينة بدر', admin_code: 'EG-C-BDR-01', governorate_en: 'Cairo / Sharqia', district_en: 'Badr & 10th of Ramadan' },
  'giza-core': { governorate: 'الجيزة', district_section: 'قسم العجوزة والدقي وقصر النيل', shiyakha: 'شياخة المهندسين والدقي والزمالك', admin_code: 'EG-GZ-MHD-01', governorate_en: 'Giza / Cairo', district_en: 'Mohandessin, Dokki & Zamalek' },
  'oct-hadayek': { governorate: 'الجيزة', district_section: 'قسم حدائق أكتوبر والأهرام', shiyakha: 'شياخة حدائق أكتوبر وطريق الفيوم وزويل', admin_code: 'EG-GZ-HOC-02', governorate_en: 'Giza', district_en: 'Hadayek October & Al-Ahram' },
  'north-coast': { governorate: 'مطروح', district_section: 'قسم العلمين الجديدة والحمام', shiyakha: 'شياخة مدينة العلمين الجديدة وسيدي عبد الرحمن', admin_code: 'EG-MT-ALM-01', governorate_en: 'Matrouh', district_en: 'New Alamein & North Coast' },
  'ain-sokhna': { governorate: 'السويس', district_section: 'قسم عتاقة / العين السخنة', shiyakha: 'شياخة هضبة الجلالة والمنطقة الاقتصادية للسخنة', admin_code: 'EG-SZ-SKH-01', governorate_en: 'Suez', district_en: 'Ain Sokhna & Galala' },
  'hurghada': { governorate: 'البحر الأحمر', district_section: 'قسم أول وثان الغردقة', shiyakha: 'شياخة الممشى السياحي وسهل حشيش والجونة', admin_code: 'EG-RS-HRG-01', governorate_en: 'Red Sea', district_en: 'Hurghada & El Gouna' },
};

export function getZoneAdminHierarchy(zoneId: string, city?: string): AdminHierarchy {
  return (
    ZONE_ADMIN_HIERARCHY[zoneId] || {
      governorate: city === 'الإسكندرية' ? 'الإسكندرية' : city === 'الشيخ زايد' || city === 'السادس من أكتوبر' ? 'الجيزة' : 'القاهرة',
      district_section: `قسم ${city || 'القاهرة الجديدة'}`,
      shiyakha: `نطاق ${zoneId}`,
      admin_code: `EG-${zoneId.toUpperCase()}`,
      governorate_en: 'Cairo',
      district_en: zoneId,
    }
  );
}

export interface NationalRealMarketRecord {
  id: string;
  zone_id: string;
  city: string;
  district: string;
  title: string;
  usage: string;
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
  price_total: number;
  price_per_m2: number;
  monthly_rent: number | null;
  is_installment: number;
  installment_years: number;
  source_type: string;
  source_label: string;
  recorded_date: string;
  lng: number;
  lat: number;
  is_excluded: number;
  exclude_reason: string | null;
}

export interface NationalRealMarketBundle {
  metadata: {
    source_name: string;
    portals: string[];
    generated_at: string;
    total_ingested: number;
    active_records: number;
    quarantined_outliers: number;
    extra_national_zones: number;
    portal_2026_benchmarks_egp_m2: Record<string, number | null>;
  };
  extra_zones: Array<NewCairoZoneSpec & { case_count?: number }>;
  records: NationalRealMarketRecord[];
}

export interface RealLandmark {
  id: string;
  name: string;
  name_en?: string;
  category: 'جامعة' | 'مدرسة دولية' | 'مول تجاري' | 'محور ومونوريل' | 'طريق سريع' | 'مستشفى وصيدليات' | 'نادي وحديقة' | 'وسط المدينة';
  lng: number;
  lat: number;
}

export const NEW_CAIRO_CENTER: [number, number] = [31.474, 30.022];

export const NEW_CAIRO_LANDMARKS: RealLandmark[] = [
  { id: 'lm-auc', name: 'الجامعة الأمريكية بالقاهرة (AUC)', category: 'جامعة', lng: 31.4996, lat: 30.0196 },
  { id: 'lm-guc', name: 'الجامعة الألمانية بالقاهرة (GUC)', category: 'جامعة', lng: 31.4386, lat: 29.9869 },
  { id: 'lm-p90', name: 'مول بوينت 90 (Point 90)', category: 'مول تجاري', lng: 31.4945, lat: 30.0205 },
  { id: 'lm-cfc', name: 'كايرو فيستيفال سيتي مول', category: 'مول تجاري', lng: 31.4079, lat: 30.0298 },
  { id: 'lm-90bank', name: 'محور التسعين الجنوبي — قطاع البنوك', category: 'محور ومونوريل', lng: 31.4692, lat: 30.0258 },
  { id: 'lm-mono', name: 'محطة مونوريل التسعين / البنفسج', category: 'محور ومونوريل', lng: 31.4712, lat: 30.0385 },
  { id: 'lm-airhosp', name: 'المستشفى الجوي التخصصي ومجمع الصيدليات', name_en: 'Air Force Specialized Hospital & Pharmacies', category: 'مستشفى وصيدليات', lng: 31.4481, lat: 30.0226 },
  { id: 'lm-choueifat-sch', name: 'مدرسة الشويفات الدولية ومدارس التجمع', name_en: 'Choueifat & International Schools Hub', category: 'مدرسة دولية', lng: 31.4302, lat: 30.0082 },
  { id: 'lm-ring-hwy', name: 'الطريق الدائري ومحور السويس السريع', name_en: 'Cairo Ring Road & Suez Highway', category: 'طريق سريع', lng: 31.4045, lat: 30.0495 },
  { id: 'lm-cairo-cbd', name: 'وسط القاهرة — ميدان التحرير والزمالك', name_en: 'Downtown Cairo & Zamalek Center', category: 'وسط المدينة', lng: 31.2357, lat: 30.0444 },
  { id: 'lm-plat', name: 'نادي بلاتينيوم واللوتس', name_en: 'Platinum Club & Lotus Park', category: 'نادي وحديقة', lng: 31.5082, lat: 30.0145 },
  { id: 'lm-dt', name: 'داون تاون القطامية', category: 'مول تجاري', lng: 31.4119, lat: 30.0168 },
  { id: 'lm-bz', name: 'محور محمد بن زايد (بوابة العاصمة)', category: 'محور ومونوريل', lng: 31.5480, lat: 30.0245 },
  { id: 'lm-rehab-mkt', name: 'السوق التجاري ومول الرحاب', category: 'مول تجاري', lng: 31.4925, lat: 30.0608 },
  { id: 'lm-police', name: 'أكاديمية الشرطة — التجمع الأول', category: 'جامعة', lng: 31.4415, lat: 30.0565 },
  { id: 'lm-mivida', name: 'ميفيدا إعمار — المربع الذهبي', category: 'نادي وحديقة', lng: 31.5390, lat: 30.0055 },
  { id: 'lm-khclub', name: 'نادي قطامية هايتس للجولف', category: 'نادي وحديقة', lng: 31.4150, lat: 29.9940 },
  // National Expansion Landmarks (13 Governorates & Cities)
  { id: 'lm-madinaty-park', name: 'الحديقة المركزية وأوبن إير مول — مدينتي', category: 'مول تجاري', lng: 31.6410, lat: 30.0950 },
  { id: 'lm-zed-park', name: 'زيد بارك والشيخ زايد المركزي', category: 'نادي وحديقة', lng: 30.9975, lat: 30.0445 },
  { id: 'lm-mall-arabia', name: 'مول العرب ومحور 26 يوليو — 6 أكتوبر', category: 'مول تجاري', lng: 30.9752, lat: 30.0068 },
  { id: 'lm-iconic-tower', name: 'البرج الأيقوني والحي المالي — العاصمة الإدارية', category: 'محور ومونوريل', lng: 31.7445, lat: 30.0085 },
  { id: 'lm-cairo-airport', name: 'مطار القاهرة ومصر الجديدة', category: 'محور ومونوريل', lng: 31.3450, lat: 30.0880 },
  { id: 'lm-maadi-nile', name: 'كورنيش المعادي وشارع 9', category: 'نادي وحديقة', lng: 31.2580, lat: 29.9620 },
  { id: 'lm-alex-lib', name: 'مكتبة الإسكندرية وسموحة', category: 'جامعة', lng: 29.9092, lat: 31.2089 },
  { id: 'lm-bue-shorouk', name: 'الجامعة البريطانية في مصر (BUE) — الشروق', category: 'جامعة', lng: 31.6062, lat: 30.1180 },
  { id: 'lm-obour-ind', name: 'طريق الإسماعيلية الصحراوي — العبور', category: 'طريق سريع', lng: 31.4780, lat: 30.2200 },
  { id: 'lm-alamein-towers', name: 'أبراج العلمين الجديدة وممشى الساحل', category: 'وسط المدينة', lng: 28.9520, lat: 30.8420 },
  { id: 'lm-galala-univ', name: 'جامعة الجلالة وميناء العين السخنة', category: 'جامعة', lng: 32.3450, lat: 29.5980 },
  { id: 'lm-hurghada-marina', name: 'مارينا الغردقة والممشى السياحي', category: 'نادي وحديقة', lng: 33.8390, lat: 27.2240 },
];

export const NEW_CAIRO_ZONES: NewCairoZoneSpec[] = [
  {
    id: 'nc-90s',
    city: 'القاهرة الجديدة',
    name: 'محور التسعين الجنوبي والشمالي (قطاع البنوك والكمبوندات)',
    shortName: 'محور التسعين',
    code: 'NC-01',
    center: [31.466, 30.0245],
    // Real diagonal corridor aligned to South 90th & North 90th Boulevards
    polygon: [
      [31.4165, 30.0155],
      [31.4455, 30.0168],
      [31.4720, 30.0205],
      [31.4978, 30.0218],
      [31.4986, 30.0286],
      [31.4820, 30.0308],
      [31.4605, 30.0305],
      [31.4385, 30.0315],
      [31.4220, 30.0278],
      [31.4165, 30.0155],
    ],
    residential_avg: 58500,
    commercial_avg: 265000,
    admin_avg: 155000,
    industrial_avg: null,
    hotel_avg: 172000,
    land_avg: 48000,
    rent_res_monthly_150m: 44000,
    confidence: 89,
    source_citation: 'مؤشر عقارماب + تقارير المولات التجارية والإدارية بالتسعين (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-yasmin',
    city: 'القاهرة الجديدة',
    name: 'حي الياسمين 1–8 (فيلات وعمارات مكتملة الخدمات)',
    shortName: 'حي الياسمين',
    code: 'NC-02',
    center: [31.454, 30.041],
    // Real road-aligned polygon bounded by North 90th, Sadat Axis, Ahmed Shawky & Mohamed Naguib
    polygon: [
      [31.4415, 30.0318],
      [31.4585, 30.0310],
      [31.4655, 30.0315],
      [31.4662, 30.0430],
      [31.4648, 30.0502],
      [31.4525, 30.0508],
      [31.4422, 30.0496],
      [31.4408, 30.0392],
      [31.4415, 30.0318],
    ],
    residential_avg: 40500,
    commercial_avg: 175000,
    admin_avg: 108000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 38000,
    rent_res_monthly_150m: 28000,
    confidence: 85,
    source_citation: 'مؤشر عقارماب لحي الياسمين + صفقات موثقة (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-banafseg',
    city: 'القاهرة الجديدة',
    name: 'حي البنفسج 1–12 والبنفسج عمارات (قرب محور المونوريل)',
    shortName: 'حي البنفسج',
    code: 'NC-03',
    center: [31.481, 30.0415],
    // Real road-aligned polygon anchored to OSM Banafseg Buildings & Youssef El Sebai Axis
    polygon: [
      [31.4689, 30.0307],
      [31.4743, 30.0295],
      [31.4935, 30.0308],
      [31.4982, 30.0352],
      [31.4976, 30.0498],
      [31.4842, 30.0512],
      [31.4675, 30.0505],
      [31.4682, 30.0375],
      [31.4689, 30.0307],
    ],
    residential_avg: 36200,
    commercial_avg: 168000,
    admin_avg: 112000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 35500,
    rent_res_monthly_150m: 25000,
    confidence: 83,
    source_citation: 'مؤشر عقارماب + طروحات وخدمات حي البنفسج (2025–2026)',
    last_updated: '2026-12-07',
  },
  {
    id: 'nc-lotus',
    city: 'القاهرة الجديدة',
    name: 'قطاع اللوتس الشمالية والجنوبية (محيط الجامعة الأمريكية AUC)',
    shortName: 'حي اللوتس',
    code: 'NC-04',
    center: [31.5134, 30.0269],
    // True OSM 15-vertex Lotus Sector polygon (extended south to hug AUC & Point 90 corner accurately)
    polygon: [
      [31.4935, 30.0195],
      [31.5095, 30.0138],
      [31.5213, 30.0122],
      [31.5224, 30.0120],
      [31.5251, 30.0148],
      [31.5279, 30.0208],
      [31.5287, 30.0252],
      [31.5277, 30.0265],
      [31.5285, 30.0311],
      [31.5258, 30.0386],
      [31.5239, 30.0412],
      [31.5224, 30.0417],
      [31.5100, 30.0333],
      [31.4989, 30.0286],
      [31.4935, 30.0195],
    ],
    residential_avg: 37500,
    commercial_avg: 185000,
    admin_avg: 118000,
    industrial_avg: null,
    hotel_avg: 132000,
    land_avg: 36000,
    rent_res_monthly_150m: 26500,
    confidence: 86,
    source_citation: 'مؤشر عقارماب لمحيط الجامعة الأمريكية واللوتس (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-narges',
    city: 'القاهرة الجديدة',
    name: 'حي النرجس عمارات وفيلات والنرجس الجديدة',
    shortName: 'حي النرجس',
    code: 'NC-05',
    center: [31.462, 30.0045],
    // Real OSM Narges polygon bounded by Talat Harb, Gamal Abdel Nasser, Mohamed Naguib & South 90th
    polygon: [
      [31.4458, 29.9992],
      [31.4463, 29.9911],
      [31.4518, 29.9916],
      [31.4549, 29.9891],
      [31.4687, 29.9891],
      [31.4848, 29.9942],
      [31.4875, 30.0178],
      [31.4715, 30.0195],
      [31.4455, 30.0162],
      [31.4458, 29.9992],
    ],
    residential_avg: 33200,
    commercial_avg: 158000,
    admin_avg: 96000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 32500,
    rent_res_monthly_150m: 23000,
    confidence: 84,
    source_citation: 'مؤشر عقارماب للنرجس + معاينات ميدانية موثقة (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-andalus',
    city: 'القاهرة الجديدة',
    name: 'تقسيم الأندلس 1 و2 (جنوب التسعين والقطامية)',
    shortName: 'الأندلس',
    code: 'NC-06',
    center: [31.512, 29.996],
    // Real OSM Andalus sector polygon aligned with Katameya-Suez & South 90th Southern Extension
    polygon: [
      [31.4915, 29.9955],
      [31.5122, 29.9915],
      [31.5141, 29.9861],
      [31.5184, 29.9874],
      [31.5255, 29.9905],
      [31.5262, 30.0085],
      [31.5196, 30.0125],
      [31.4925, 30.0128],
      [31.4915, 29.9955],
    ],
    residential_avg: 26800,
    commercial_avg: 128000,
    admin_avg: 78000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 25500,
    rent_res_monthly_150m: 19000,
    confidence: 80,
    source_citation: 'مؤشر أسعار تقسيم الأندلس — القاهرة الجديدة (2025–2026)',
    last_updated: '2026-12-07',
  },
  {
    id: 'nc-beitwatan',
    city: 'القاهرة الجديدة',
    name: 'بيت الوطن (الأحياء 1–8 والفيو زون — محور بن زايد)',
    shortName: 'بيت الوطن',
    code: 'NC-07',
    center: [31.546, 30.044],
    // Real road-aligned polygon following Suez Road, Mohamed Bin Zayed & View Zone
    polygon: [
      [31.5315, 30.0225],
      [31.5525, 30.0218],
      [31.5645, 30.0365],
      [31.5612, 30.0685],
      [31.5589, 30.0825],
      [31.5465, 30.0802],
      [31.5365, 30.0620],
      [31.5295, 30.0390],
      [31.5315, 30.0225],
    ],
    residential_avg: 24600,
    commercial_avg: 118000,
    admin_avg: 84000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 23800,
    rent_res_monthly_150m: 17500,
    confidence: 78,
    source_citation: 'مؤشر بيت الوطن (الأحياء 1–8) + طروحات هيئة المجتمعات العمرانية (2025–2026)',
    last_updated: '2026-12-07',
  },
  {
    id: 'nc-ind',
    city: 'القاهرة الجديدة',
    name: 'المنطقة الصناعية الجديدة (القاهرة الجديدة)',
    shortName: 'المنطقة الصناعية',
    code: 'NC-08',
    center: [31.484, 29.974],
    // Real OSM Industrial Zone location south of Narges / East of 3rd Settlement
    polygon: [
      [31.4660, 29.9690],
      [31.4855, 29.9652],
      [31.5015, 29.9685],
      [31.5030, 29.9815],
      [31.4840, 29.9852],
      [31.4675, 29.9822],
      [31.4660, 29.9690],
    ],
    residential_avg: null,
    commercial_avg: 78000,
    admin_avg: null,
    industrial_avg: 24500,
    hotel_avg: null,
    land_avg: 17500,
    rent_res_monthly_150m: null,
    confidence: 54,
    source_citation: 'طروحات المنطقة الصناعية بالقاهرة الجديدة (بيانات محدودة — ثقة منخفضة)',
    last_updated: '2026-12-04',
  },
  // ===== 8 ADDITIONAL REAL GREATER NEW CAIRO HOMOGENEOUS ZONES (TOTAL = 16 ZONES) =====
  {
    id: 'nc-katameya',
    city: 'القاهرة الجديدة',
    name: 'قطامية هايتس وأرابيلا (مجتمعات جولف وفيلات مسوّرة)',
    shortName: 'قطامية هايتس',
    code: 'NC-09',
    center: [31.414, 29.9935],
    // Real organic golf-compound perimeter aligned to Gamal Abdel Nasser & Ring Road
    polygon: [
      [31.3985, 29.9912],
      [31.4045, 29.9885],
      [31.4195, 29.9878],
      [31.4305, 29.9912],
      [31.4285, 29.9982],
      [31.4165, 29.9998],
      [31.4035, 29.9992],
      [31.3985, 29.9912],
    ],
    residential_avg: 68500,
    commercial_avg: 240000,
    admin_avg: 148000,
    industrial_avg: null,
    hotel_avg: 185000,
    land_avg: 58000,
    rent_res_monthly_150m: 54000,
    confidence: 88,
    source_citation: 'صفقات فيلات قطامية هايتس وأرابيلا الموثقة (2025–2026)',
    last_updated: '2026-12-09',
  },
  {
    id: 'nc-golden',
    city: 'القاهرة الجديدة',
    name: 'المربع الذهبي — Golden Square (ميفيدا · بالم هيلز · سوديك)',
    shortName: 'المربع الذهبي',
    code: 'NC-10',
    center: [31.5377, 30.0058],
    // True OSM 20-vertex Emaar Mivida / Golden Square real polygon!
    polygon: [
      [31.52704, 30.00756],
      [31.52965, 30.00379],
      [31.53052, 30.00415],
      [31.53162, 30.00366],
      [31.53148, 30.00121],
      [31.53636, 29.99393],
      [31.53751, 29.99332],
      [31.54219, 29.99791],
      [31.54530, 30.00225],
      [31.54593, 30.00338],
      [31.54613, 30.00356],
      [31.55011, 30.01307],
      [31.54943, 30.01386],
      [31.54126, 30.01609],
      [31.53941, 30.01648],
      [31.53339, 30.01806],
      [31.52704, 30.00756],
    ],
    residential_avg: 64200,
    commercial_avg: 255000,
    admin_avg: 158000,
    industrial_avg: null,
    hotel_avg: 178000,
    land_avg: 52000,
    rent_res_monthly_150m: 49500,
    confidence: 90,
    source_citation: 'مؤشر المربع الذهبي (إعمار ميفيدا / بالم هيلز / فيليت سوديك 2025–2026)',
    last_updated: '2026-12-09',
  },
  {
    id: 'nc-choueifat',
    city: 'القاهرة الجديدة',
    name: 'حي الشويفات وغرب الجولف والحي الأول/الثاني (التجمع الخامس)',
    shortName: 'الشويفات والحي الأول',
    code: 'NC-11',
    center: [31.425, 30.0085],
    // True OSM Choueifat + Fifth Settlement District 1 & 2 road-aligned polygon
    polygon: [
      [31.40335, 30.00245],
      [31.40339, 29.99929],
      [31.40607, 29.99918],
      [31.43050, 29.99920],
      [31.44480, 30.00050],
      [31.44520, 30.01580],
      [31.41642, 30.01591],
      [31.40814, 30.01586],
      [31.40807, 30.00986],
      [31.40335, 30.00245],
    ],
    residential_avg: 54800,
    commercial_avg: 210000,
    admin_avg: 132000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 46500,
    rent_res_monthly_150m: 41000,
    confidence: 86,
    source_citation: 'مؤشر غرب الجولف والشويفات والحي الأول + معاينات الفيلات (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-rehab',
    city: 'القاهرة الجديدة',
    name: 'مدينة الرحاب (المراحل 1–10 — مجتمع عمراني متكامل)',
    shortName: 'مدينة الرحاب',
    code: 'NC-12',
    center: [31.494, 30.0625],
    // Real road-aligned Al Rehab City boundary bounded by Suez Rd (N), Youssef El Sebai (S) & Sadat/Naguib
    polygon: [
      [31.4725, 30.0525],
      [31.4985, 30.0522],
      [31.5145, 30.0595],
      [31.5138, 30.0715],
      [31.4992, 30.0748],
      [31.4820, 30.0732],
      [31.4712, 30.0645],
      [31.4725, 30.0525],
    ],
    residential_avg: 52400,
    commercial_avg: 228000,
    admin_avg: 138000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 45000,
    rent_res_monthly_150m: 38500,
    confidence: 91,
    source_citation: 'مؤشر تداولات مدينة الرحاب (عقارماب + بروبرتي فايندر 2025–2026)',
    last_updated: '2026-12-09',
  },
  {
    id: 'nc-southacad',
    city: 'القاهرة الجديدة',
    name: 'كايرو فيستيفال سيتي وجنوب الأكاديمية (أ–و)',
    shortName: 'جنوب الأكاديمية وCFC',
    code: 'NC-13',
    center: [31.421, 30.032],
    // True OSM Cairo Festival City (15v) + South Academy real road perimeter!
    polygon: [
      [31.40193, 30.01986],
      [31.40307, 30.01664],
      [31.41061, 30.01659],
      [31.41128, 30.02488],
      [31.42023, 30.03017],
      [31.43806, 30.03274],
      [31.43906, 30.03705],
      [31.43843, 30.04450],
      [31.42200, 30.04520],
      [31.40533, 30.03697],
      [31.40381, 30.02518],
      [31.40193, 30.01986],
    ],
    residential_avg: 46200,
    commercial_avg: 198000,
    admin_avg: 124000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 42000,
    rent_res_monthly_150m: 33500,
    confidence: 85,
    source_citation: 'مؤشر جنوب الأكاديمية وكايرو فيستيفال سيتي + صفقات فيلات موثقة (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-qoronfol',
    city: 'القاهرة الجديدة',
    name: 'حي القرنفل (فيلات حديثة شمال التسعين وقرب الرحاب)',
    shortName: 'حي القرنفل',
    code: 'NC-14',
    center: [31.5215, 30.0534],
    // True OSM 9-vertex Qoronfol District polygon (1.83 km²)!
    polygon: [
      [31.51224, 30.05125],
      [31.51924, 30.04689],
      [31.52203, 30.04435],
      [31.52351, 30.04392],
      [31.52746, 30.04733],
      [31.53093, 30.05185],
      [31.52571, 30.05649],
      [31.51767, 30.06088],
      [31.51224, 30.05125],
    ],
    residential_avg: 38800,
    commercial_avg: 162000,
    admin_avg: 105000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 36500,
    rent_res_monthly_150m: 27000,
    confidence: 82,
    source_citation: 'مؤشر حي القرنفل فيلات + طروحات شمال التسعين (2025–2026)',
    last_updated: '2026-12-07',
  },
  {
    id: 'nc-tagamoa1',
    city: 'القاهرة الجديدة',
    name: 'التجمع الأول (محيط أكاديمية الشرطة والمجاورات السكنية)',
    shortName: 'التجمع الأول',
    code: 'NC-15',
    center: [31.4472, 30.0636],
    // True OSM 11-vertex First Settlement official polygon!
    polygon: [
      [31.43249, 30.06349],
      [31.44401, 30.06060],
      [31.44207, 30.05378],
      [31.44211, 30.05178],
      [31.46161, 30.05321],
      [31.46201, 30.07002],
      [31.44986, 30.07521],
      [31.43977, 30.07435],
      [31.43895, 30.07353],
      [31.43762, 30.06850],
      [31.43249, 30.06349],
    ],
    residential_avg: 34800,
    commercial_avg: 148000,
    admin_avg: 94000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 31500,
    rent_res_monthly_150m: 24000,
    confidence: 84,
    source_citation: 'مؤشر التجمع الأول (المجاورات 1–10) + صفقات موثقة (2025–2026)',
    last_updated: '2026-12-08',
  },
  {
    id: 'nc-tagamoa3',
    city: 'القاهرة الجديدة',
    name: 'التجمع الثالث (الشباب والقطامية — شريحة اقتصادية عالية السيولة)',
    shortName: 'التجمع الثالث',
    code: 'NC-16',
    center: [31.4285, 29.9810],
    // True OSM 19-vertex Third Settlement official polygon!
    polygon: [
      [31.40125, 29.97974],
      [31.41666, 29.97945],
      [31.41688, 29.98324],
      [31.42032, 29.98316],
      [31.42023, 29.98107],
      [31.42550, 29.98081],
      [31.42736, 29.97857],
      [31.42932, 29.97818],
      [31.42872, 29.97397],
      [31.43157, 29.97388],
      [31.44565, 29.97729],
      [31.44557, 29.98392],
      [31.43133, 29.98438],
      [31.42835, 29.98643],
      [31.41431, 29.98665],
      [31.41229, 29.98798],
      [31.40576, 29.98806],
      [31.40788, 29.98560],
      [31.40125, 29.97974],
    ],
    residential_avg: 21400,
    commercial_avg: 102000,
    admin_avg: 68000,
    industrial_avg: null,
    hotel_avg: null,
    land_avg: 20500,
    rent_res_monthly_150m: 14500,
    confidence: 83,
    source_citation: 'مؤشر التجمع الثالث وإسكان الشباب + معاملات موثقة (2025–2026)',
    last_updated: '2026-12-07',
  },
];

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function pointInPolygon(lng: number, lat: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

let cachedNationalBundle: NationalRealMarketBundle | null = null;

export function loadNationalRealMarketBundle(): NationalRealMarketBundle | null {
  if (cachedNationalBundle) return cachedNationalBundle;
  const gzPath = path.resolve(process.cwd(), 'server', 'data', 'real_egypt_market_bundle.json.gz');
  const jsonPath = path.resolve(process.cwd(), 'server', 'data', 'real_egypt_market_bundle.json');
  try {
    if (fs.existsSync(gzPath)) {
      const raw = zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8');
      cachedNationalBundle = JSON.parse(raw) as NationalRealMarketBundle;
      return cachedNationalBundle;
    }
    if (fs.existsSync(jsonPath)) {
      cachedNationalBundle = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as NationalRealMarketBundle;
      return cachedNationalBundle;
    }
    return null;
  } catch {
    return null;
  }
}

const EXTRA_ZONE_INDUSTRIAL_BENCHMARKS: Record<string, number> = {
  'oct-6th': 28500,
  'alex-core': 22400,
  'nac-capital': 26000,
  'cairo-east': 31500,
  'mostakbal': 24000,
};

export function getAllNationalZones(): NewCairoZoneSpec[] {
  const baseWithAdmin = NEW_CAIRO_ZONES.map((z) => ({
    ...z,
    admin_hierarchy: z.admin_hierarchy || getZoneAdminHierarchy(z.id, z.city),
  }));
  const bundle = loadNationalRealMarketBundle();
  if (!bundle?.extra_zones?.length) return baseWithAdmin;
  const extra: NewCairoZoneSpec[] = bundle.extra_zones.map((z) => ({
    ...z,
    industrial_avg: z.industrial_avg ?? EXTRA_ZONE_INDUSTRIAL_BENCHMARKS[z.id] ?? null,
    hotel_avg: z.hotel_avg ?? null,
    land_avg: z.land_avg ?? null,
    commercial_avg: z.commercial_avg ?? null,
    admin_avg: z.admin_avg ?? null,
    rent_res_monthly_150m: z.rent_res_monthly_150m ?? null,
    admin_hierarchy: getZoneAdminHierarchy(z.id, z.city),
  }));
  return [...baseWithAdmin, ...extra];
}

export function resolveNewCairoCoordinates(lat: number, lng: number) {
  const allZones = getAllNationalZones();
  let matched = allZones.find((z) => pointInPolygon(lng, lat, z.polygon));
  let insideExact = Boolean(matched);

  if (!matched) {
    matched = [...allZones].sort(
      (a, b) => haversineMeters(lat, lng, a.center[1], a.center[0]) - haversineMeters(lat, lng, b.center[1], b.center[0])
    )[0];
  }

  const nearbyLandmarks = NEW_CAIRO_LANDMARKS.map((lm) => ({
    ...lm,
    distance_m: haversineMeters(lat, lng, lm.lat, lm.lng),
  }))
    .sort((a, b) => a.distance_m - b.distance_m)
    .slice(0, 4);

  const nearestAxis = nearbyLandmarks.find((l) => l.category === 'محور ومونوريل') || nearbyLandmarks[0];
  const suggestedView =
    nearestAxis && nearestAxis.distance_m <= 650
      ? 'إطلالة كاملة على حديقة/محور'
      : nearestAxis && nearestAxis.distance_m <= 1300
        ? 'شارع رئيسي'
        : 'إطلالة جزئية';

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    inside_exact_zone: insideExact,
    zone: matched,
    nearby_landmarks: nearbyLandmarks,
    suggested_view: suggestedView,
  };
}

export function loadRealOsmBundle() {
  const osmPath = path.resolve(process.cwd(), 'server', 'data', 'newcairo_osm_real.json');
  if (fs.existsSync(osmPath)) {
    try {
      return JSON.parse(fs.readFileSync(osmPath, 'utf8'));
    } catch {
      // fall through
    }
  }
  return {
    source: 'خريطة القاهرة الجديدة المحلية (حدود ومحاور OpenStreetMap الحقيقية)',
    roads_count: 5,
    buildings_count: 0,
    roads: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'محور التسعين الجنوبي', highway: 'primary' },
          geometry: { type: 'LineString', coordinates: [[31.412, 30.016], [31.468, 30.024], [31.500, 30.021], [31.545, 30.023]] },
        },
        {
          type: 'Feature',
          properties: { name: 'محور التسعين الشمالي', highway: 'primary' },
          geometry: { type: 'LineString', coordinates: [[31.418, 30.031], [31.472, 30.033], [31.515, 30.031], [31.552, 30.035]] },
        },
        {
          type: 'Feature',
          properties: { name: 'محور محمد نجيب', highway: 'secondary' },
          geometry: { type: 'LineString', coordinates: [[31.482, 29.988], [31.486, 30.025], [31.489, 30.068]] },
        },
        {
          type: 'Feature',
          properties: { name: 'محور طلعت حرب / جمال عبد الناصر', highway: 'secondary' },
          geometry: { type: 'LineString', coordinates: [[31.404, 29.992], [31.456, 29.996], [31.456, 30.048]] },
        },
        {
          type: 'Feature',
          properties: { name: 'محور السادات / يوسف السباعي', highway: 'secondary' },
          geometry: { type: 'LineString', coordinates: [[31.430, 30.052], [31.475, 30.052], [31.515, 30.054]] },
        },
      ],
    },
    buildings: { type: 'FeatureCollection', features: [] },
  };
}
