/**
 * Hybrid Google Gemini AI Bridge (`@google/genai` Interactions API)
 * Models:
 *  - `gemini-3.5-flash-lite`: Fast structured Arabic/English real-estate NLP extraction
 *  - `gemini-4-hydrogen`: Executive FRA-191 valuation synthesis & decision briefing
 *
 * Security & Compliance (ITIDA Technical Execution Guidelines — Dec 10, 2026):
 *  - Mandatory `redactSensitivePii()` runs BEFORE any text touches Gemini so zero National IDs,
 *    phone numbers, emails, or IBANs ever leave the server or Egypt.
 *  - `store: false` opts out of remote interaction storage.
 *  - Numerical AVM valuations remain 100% deterministic/local (RF + Quantile GBDT + Spatial Kriging),
 *    and all NLP/briefing paths degrade gracefully in <2ms to local offline engines when no key is set.
 */

import { GoogleGenAI } from '@google/genai';
import { redactSensitivePii } from '../security/piiRedactor.ts';
import {
  type ArabicParseResult,
  type ExtractedFieldChip,
  parseArabicPropertyDescription,
} from './nlpParser.ts';

export const GEMINI_MODELS = {
  fast_extraction: 'gemini-3.5-flash-lite',
  executive_reasoning: 'gemini-4-hydrogen',
} as const;

const ZONE_CENTERS: Record<string, { label: string; lat: number; lng: number }> = {
  'nc-golden': { label: 'المربع الذهبي', lat: 30.0365, lng: 31.5095 },
  'nc-katameya': { label: 'قطامية هايتس', lat: 29.9975, lng: 31.4255 },
  'nc-rehab': { label: 'مدينة الرحاب', lat: 30.0595, lng: 31.4945 },
  'nc-choueifat': { label: 'الشويفات وغرب الجولف', lat: 30.0085, lng: 31.4325 },
  'nc-southacad': { label: 'جنوب الأكاديمية', lat: 30.0315, lng: 31.4415 },
  'nc-qoronfol': { label: 'حي القرنفل', lat: 30.0445, lng: 31.4845 },
  'nc-tagamoa1': { label: 'التجمع الأول', lat: 30.0565, lng: 31.4485 },
  'nc-tagamoa3': { label: 'التجمع الثالث', lat: 29.9845, lng: 31.4425 },
  'nc-90s': { label: 'محور التسعين', lat: 30.0245, lng: 31.4712 },
  'nc-narges': { label: 'حي النرجس', lat: 30.0145, lng: 31.4682 },
  'nc-lotus': { label: 'حي اللوتس', lat: 30.0235, lng: 31.5045 },
  'nc-yasmin': { label: 'حي الياسمين', lat: 30.0385, lng: 31.4645 },
  'nc-banafseg': { label: 'حي البنفسج', lat: 30.0385, lng: 31.4755 },
  'nc-andalus': { label: 'تقسيم الأندلس', lat: 30.0085, lng: 31.5155 },
  'nc-beitwatan': { label: 'بيت الوطن', lat: 30.0365, lng: 31.5455 },
  'nc-ind': { label: 'المنطقة الصناعية', lat: 29.992, lng: 31.465 },
  'sz-zayed': { label: 'الشيخ زايد المركزي', lat: 30.0444, lng: 30.9768 },
  'oct-6th': { label: '6 أكتوبر', lat: 29.9723, lng: 30.9426 },
  'nac-capital': { label: 'العاصمة الإدارية الجديدة', lat: 30.0131, lng: 31.7351 },
  'cairo-east': { label: 'مصر الجديدة ومدينة نصر', lat: 30.078, lng: 31.338 },
  'cairo-maadi': { label: 'المعادي', lat: 29.972, lng: 31.278 },
  'alex-core': { label: 'الإسكندرية', lat: 31.215, lng: 29.955 },
};

function resolveApiKey(runtimeKey?: string): string | undefined {
  const k = (runtimeKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  return k.length >= 12 ? k : undefined;
}

export function getGeminiStatus(runtimeKey?: string) {
  const apiKey = resolveApiKey(runtimeKey);
  return {
    sdk_package: '@google/genai',
    configured: Boolean(apiKey),
    mode: apiKey ? 'hybrid-gemini-live' : 'sovereign-offline-fallback',
    active_models: { ...GEMINI_MODELS },
    pii_guard_active: true,
    retention_policy: 'store: false (Zero PII & Zero External Retention)',
    offline_fallback_active: true,
  };
}

export interface HybridParseResult extends ArabicParseResult {
  engine_used: string;
  gemini_enhanced: boolean;
  pii_redacted_count: number;
  pii_detected_types: string[];
  sanitized_text: string;
}

export async function parsePropertyWithGeminiOrOffline(
  rawText: string,
  options?: { runtimeApiKey?: string; timeoutMs?: number }
): Promise<HybridParseResult> {
  const pii = redactSensitivePii(rawText);
  const cleanText = pii.redactedText;
  const offline = parseArabicPropertyDescription(cleanText);

  const apiKey = resolveApiKey(options?.runtimeApiKey);
  if (!apiKey) {
    return {
      ...offline,
      engine_used: 'offline-deterministic-nlp',
      gemini_enhanced: false,
      pii_redacted_count: pii.redactedCount,
      pii_detected_types: pii.detectedTypes,
      sanitized_text: cleanText,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 4500);

    const interaction = await ai.interactions.create(
      {
        model: GEMINI_MODELS.fast_extraction,
        store: false,
        system_instruction:
          'Extract Egyptian real-estate valuation fields from Arabic or English descriptions. Never invent personal data. Valid usage values: سكني, تجاري, إداري, صناعي, فندقي, أراضي. Valid finishing values: سوبر لوكس, تشطيب كامل, نصف تشطيب, طوب أحمر / محارة, أرض فضاء.',
        input: cleanText,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              zone_id: { type: 'string' },
              usage: { type: 'string' },
              property_type: { type: 'string' },
              area_m2: { type: 'number' },
              floor: { type: 'number' },
              rooms: { type: 'number' },
              finishing: { type: 'string' },
              view_type: { type: 'string' },
              year_built: { type: 'number' },
              utilities: { type: 'string' },
            },
          },
        },
      },
      { signal: controller.signal }
    );
    clearTimeout(timer);

    const rawJson = interaction.output_text || '';
    const parsedJson = rawJson ? (JSON.parse(rawJson) as Record<string, unknown>) : null;
    if (!parsedJson) {
      throw new Error('Empty structured output');
    }

    const merged = { ...offline.extracted };
    const chips: ExtractedFieldChip[] = [...offline.chips];
    const upsertChip = (field: string, label: string, value: string | number, conf: number) => {
      const idx = chips.findIndex((c) => c.field === field);
      const chip = { field, label, value, confidence: conf };
      if (idx >= 0) chips[idx] = chip;
      else chips.push(chip);
    };

    if (typeof parsedJson.zone_id === 'string' && ZONE_CENTERS[parsedJson.zone_id]) {
      const zMeta = ZONE_CENTERS[parsedJson.zone_id];
      merged.zone_id = parsedJson.zone_id;
      merged.lat = zMeta.lat;
      merged.lng = zMeta.lng;
      upsertChip('zone_id', 'الحي المتجانس', zMeta.label, 97);
    }
    const validUsages = ['سكني', 'تجاري', 'إداري', 'صناعي', 'فندقي', 'أراضي'] as const;
    if (typeof parsedJson.usage === 'string' && (validUsages as readonly string[]).includes(parsedJson.usage)) {
      merged.usage = parsedJson.usage as (typeof validUsages)[number];
      upsertChip('usage', 'الاستخدام', parsedJson.usage, 97);
    }
    if (typeof parsedJson.property_type === 'string' && parsedJson.property_type.trim().length >= 2) {
      merged.property_type = parsedJson.property_type.trim();
    }
    if (typeof parsedJson.area_m2 === 'number' && parsedJson.area_m2 >= 20 && parsedJson.area_m2 <= 50000) {
      merged.area_m2 = Math.round(parsedJson.area_m2);
      upsertChip('area_m2', 'المساحة', `${merged.area_m2} م²`, 98);
    }
    if (typeof parsedJson.floor === 'number' && parsedJson.floor >= 0 && parsedJson.floor <= 50) {
      merged.floor = Math.round(parsedJson.floor);
      upsertChip('floor', 'الدور', merged.floor === 0 ? 'أرضي' : `الدور ${merged.floor}`, 95);
    }
    if (typeof parsedJson.rooms === 'number' && parsedJson.rooms >= 0 && parsedJson.rooms <= 25) {
      merged.rooms = Math.round(parsedJson.rooms);
      upsertChip('rooms', 'الغرف', `${merged.rooms}`, 95);
    }
    if (typeof parsedJson.finishing === 'string' && parsedJson.finishing.trim().length >= 2) {
      merged.finishing = parsedJson.finishing.trim();
      upsertChip('finishing', 'التشطيب', merged.finishing, 96);
    }
    if (typeof parsedJson.view_type === 'string' && parsedJson.view_type.trim().length >= 2) {
      merged.view_type = parsedJson.view_type.trim();
      upsertChip('view_type', 'الإطلالة', merged.view_type, 94);
    }
    if (typeof parsedJson.year_built === 'number' && parsedJson.year_built >= 1950 && parsedJson.year_built <= 2026) {
      merged.year_built = Math.round(parsedJson.year_built);
      upsertChip('year_built', 'سنة البناء', merged.year_built, 97);
    }
    if (typeof parsedJson.utilities === 'string' && parsedJson.utilities.trim().length >= 2) {
      merged.utilities = parsedJson.utilities.trim();
      upsertChip('utilities', 'المرافق', merged.utilities, 94);
    }

    return {
      original_text: cleanText,
      extracted: merged,
      chips,
      summary_note: `تم التحليل الدلالي بنموذج ${GEMINI_MODELS.fast_extraction} واستخراج ${chips.length} خصائص بنجاح (مع حجب أي بيانات شخصية آليًا).`,
      engine_used: GEMINI_MODELS.fast_extraction,
      gemini_enhanced: true,
      pii_redacted_count: pii.redactedCount,
      pii_detected_types: pii.detectedTypes,
      sanitized_text: cleanText,
    };
  } catch {
    return {
      ...offline,
      engine_used: 'offline-deterministic-nlp',
      gemini_enhanced: false,
      pii_redacted_count: pii.redactedCount,
      pii_detected_types: pii.detectedTypes,
      sanitized_text: cleanText,
    };
  }
}

export interface GeminiBriefRequest {
  lang: 'ar' | 'en';
  zoneName: string;
  city: string;
  usage: string;
  areaM2: number;
  basisOfValue: string;
  marketMin?: number | null;
  marketMid?: number | null;
  marketMax?: number | null;
  annualRentMin?: number | null;
  annualRentMax?: number | null;
  confidenceScore: number;
  closestApproach: string;
  topFactors: Array<{ label: string; impact_pct: number; direction: string }>;
}

export async function generateExecutiveGeminiBrief(
  payload: GeminiBriefRequest,
  options?: { runtimeApiKey?: string; timeoutMs?: number }
): Promise<{ brief: string; engine_used: string; gemini_generated: boolean }> {
  // Scrub string inputs so zero PII can ever touch external APIs
  const safeZone = redactSensitivePii(payload.zoneName).redactedText;
  const safeCity = redactSensitivePii(payload.city).redactedText;
  const safeApproach = redactSensitivePii(payload.closestApproach).redactedText;

  const fmtM = (n?: number | null) =>
    n && n > 0
      ? n >= 1_000_000
        ? `${(n / 1_000_000).toFixed(2)}M EGP`
        : `${Math.round(n).toLocaleString('en-US')} EGP`
      : 'N/A';

  const topDriversText = payload.topFactors
    .slice(0, 3)
    .map((f) => `${redactSensitivePii(f.label).redactedText} (${f.impact_pct}%)`)
    .join(' · ');

  const offlineFallbackBrief =
    payload.lang === 'en'
      ? `Executive Decision Brief (FRA Decree 191/2026): For the ${payload.areaM2}m² ${payload.usage} asset in ${safeZone} (${safeCity}) under "${payload.basisOfValue}", the indicative Market Value band (P10–P90) stands at ${fmtM(payload.marketMin)} – ${fmtM(payload.marketMax)} (Confidence: ${payload.confidenceScore}%), while the independent Annual Rental band is ${fmtM(payload.annualRentMin)} – ${fmtM(payload.annualRentMax)}. ${safeApproach} leads the reconciliation, driven primarily by ${topDriversText || 'location & asset fundamentals'}. Strictly an indicative G2G benchmark with zero automated tax calculation; final sign-off rests with a licensed appraiser.`
      : `موجز القرار التنفيذي (قرار 191 لسنة 2026): لوحدة ${payload.usage} بمساحة ${payload.areaM2} م² في «${safeZone} — ${safeCity}» على أساس «${payload.basisOfValue}»، يتحدد النطاق السعري الاسترشادي (P10–P90) بين ${payload.marketMin ? Math.round(payload.marketMin).toLocaleString('ar-EG') : '—'} و${payload.marketMax ? Math.round(payload.marketMax).toLocaleString('ar-EG') : '—'} ج، والقيمة الإيجارية السنوية المستقلة بين ${payload.annualRentMin ? Math.round(payload.annualRentMin).toLocaleString('ar-EG') : '—'} و${payload.annualRentMax ? Math.round(payload.annualRentMax).toLocaleString('ar-EG') : '—'} ج/سنة (درجة الثقة ${payload.confidenceScore}%). يتصدّر «${safeApproach}» بدعم رئيسي من (${topDriversText || 'الموقع ومواصفات الأصل'}). النتيجة مؤشر استرشادي لجهات الوزارة دون حساب أي ضريبة، والاعتماد النهائي للمقيّم المرخّص.`;

  const apiKey = resolveApiKey(options?.runtimeApiKey);
  if (!apiKey) {
    return {
      brief: offlineFallbackBrief,
      engine_used: 'offline-deterministic-summarizer',
      gemini_generated: false,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 6000);

    const prompt =
      payload.lang === 'en'
        ? `Write a concise 3-sentence Ministry of Finance executive valuation brief in English under FRA Decree 191/2026 (strictly indicative, zero tax computation, no PII). Data: Asset=${payload.usage}, Area=${payload.areaM2}m2, Zone=${safeZone} (${safeCity}), Basis=${payload.basisOfValue}, MarketRange=${fmtM(payload.marketMin)}-${fmtM(payload.marketMax)}, AnnualRent=${fmtM(payload.annualRentMin)}-${fmtM(payload.annualRentMax)}, Confidence=${payload.confidenceScore}%, LeadingApproach=${safeApproach}, TopDrivers=${topDriversText}.`
        : `اكتب موجزًا تنفيذيًا مقتضبًا من 3 جمل بالعربية الفصحى لمسؤولي وزارة المالية وفق قرار 191 لسنة 2026 (مؤشر استرشادي فقط دون حساب ضرائب أو أي بيانات شخصية). المعطيات: النوع=${payload.usage}، المساحة=${payload.areaM2}م²، النطاق=${safeZone} (${safeCity})، أساس القيمة=${payload.basisOfValue}، النطاق السوقي=${fmtM(payload.marketMin)}-${fmtM(payload.marketMax)}، الإيجار السنوي=${fmtM(payload.annualRentMin)}-${fmtM(payload.annualRentMax)}، الثقة=${payload.confidenceScore}%، الأسلوب المرجّح=${safeApproach}، أهم العوامل=${topDriversText}.`;

    const interaction = await ai.interactions.create(
      {
        model: GEMINI_MODELS.executive_reasoning,
        store: false,
        system_instruction:
          'You are an institutional real-estate valuation analyst advising the Egyptian Ministry of Finance under FRA Decree 191/2026. Be crisp, factual, never mention citizen PII, and never calculate taxes.',
        input: prompt,
      },
      { signal: controller.signal }
    );
    clearTimeout(timer);

    const txt = (interaction.output_text || '').trim();
    if (!txt) throw new Error('Empty brief');
    return {
      brief: txt,
      engine_used: GEMINI_MODELS.executive_reasoning,
      gemini_generated: true,
    };
  } catch {
    return {
      brief: offlineFallbackBrief,
      engine_used: 'offline-deterministic-summarizer',
      gemini_generated: false,
    };
  }
}
