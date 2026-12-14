/**
 * Automatic Egyptian PII Redactor & Zero-Sensitive-Storage Guard
 * Complies with ITIDA / MOF Impact Hackathon Technical Execution Guidelines (Dec 10, 2026):
 *  - Automatically detects and masks Egyptian 14-digit National IDs, mobile numbers,
 *    email addresses, and IBAN/card numbers BEFORE any NLP processing or database storage.
 *  - Voice descriptions are transcribed transiently in-browser and NEVER recorded or stored.
 */

export interface PiiRedactionResult {
  redactedText: string;
  redactedCount: number;
  detectedTypes: string[];
}

function normalizeArabicDigitsForScan(str: string): string {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)));
}

export function redactSensitivePii(rawInput: string): PiiRedactionResult {
  if (!rawInput || typeof rawInput !== 'string') {
    return { redactedText: '', redactedCount: 0, detectedTypes: [] };
  }

  let text = rawInput;
  let redactedCount = 0;
  const detectedSet = new Set<string>();

  // Helper to replace both Western and Arabic-Indic digit sequences cleanly
  const replacePattern = (regex: RegExp, mask: string, typeLabel: string) => {
    text = text.replace(regex, (match) => {
      // Extra sanity check for 14-digit National IDs (starts with 2 or 3, valid month 01-12, day 01-31)
      if (typeLabel === 'national_id') {
        const digits = normalizeArabicDigitsForScan(match).replace(/\D/g, '');
        if (digits.length !== 14) return match;
        const month = Number(digits.slice(3, 5));
        const day = Number(digits.slice(5, 7));
        if (month < 1 || month > 12 || day < 1 || day > 31) return match;
      }
      redactedCount += 1;
      detectedSet.add(typeLabel);
      return mask;
    });
  };

  // 1. Egyptian IBAN (EG + 27 digits)
  replacePattern(/\bEG[\s-]?[0-9٠-٩]{2}(?:[\s-]?[0-9٠-٩]{4}){6}[\s-]?[0-9٠-٩]\b/gi, '[حساب بنكي محجوب]', 'iban');

  // 2. 16-digit payment card numbers
  replacePattern(/\b(?:[0-9٠-٩]{4}[\s-]){3}[0-9٠-٩]{4}\b/g, '[بطاقة محجوبة]', 'card');

  // 3. Egyptian 14-digit National ID (Century 2/3 + YYMMDD + Gov + Seq)
  replacePattern(/(?<![0-9٠-٩])[23٢٣][0-9٠-٩]{13}(?![0-9٠-٩])/g, '[رقم قومي محجوب]', 'national_id');

  // 4. Egyptian Mobile Numbers (+20 / 0020 / 010 / 011 / 012 / 015)
  replacePattern(
    /(?<![0-9٠-٩])(?:\+?20[\s-]?|0020[\s-]?)?0?1[0125٠١٢٥][\s-]?[0-9٠-٩]{4}[\s-]?[0-9٠-٩]{4}(?![0-9٠-٩])/g,
    '[هاتف محجوب]',
    'phone'
  );

  // 5. Personal Email Addresses
  replacePattern(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[بريد محجوب]', 'email');

  return {
    redactedText: text,
    redactedCount,
    detectedTypes: Array.from(detectedSet),
  };
}
