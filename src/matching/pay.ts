// A role's top pay a year in USD, from its pay text and its stored maximum. Pure; also used by the page.

/** Role.maxCompensation as a number: digits and the decimal point only. null when absent or not above zero. */
export function parseMax(s: string | number | null | undefined): number | null {
  if (s === null || s === undefined || s === '') return null;
  const n = typeof s === 'number' ? s : Number(s.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Currencies other than USD that the pay text can name. A plain $ is not one (C$, A$ and NT$ are).
const OTHER_CURRENCY = /(?<![A-Za-z])(?:EUR|GBP|CAD|AUD|SGD|CHF|TWD)(?![A-Za-z])|€|£|NT\$|(?<![A-Za-z])[CAS]\$/;

/** The largest amount in the text: k, K, M suffixes understood, percentages ignored. null when it names none. */
export function topFigure(text: string): number | null {
  let top: number | null = null;
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*([kKmM]\b)?(\s*%)?/g)) {
    if (m[3]) continue;
    const n = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    const v = m[2] ? n * (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : n;
    if (top === null || v > top) top = v;
  }
  return top;
}

/**
 * The role's top pay a year in USD, or null when unknown.
 * Some roles in a non-USD currency were stored without conversion: when the pay text names another currency and its top figure
 * is the stored maximum, the number is not in USD, so it is not used.
 */
export function payOf(comp: string | null, maxCompensation: string | number | null): number | null {
  const max = parseMax(maxCompensation);
  if (max === null) return null;
  if (comp && OTHER_CURRENCY.test(comp) && topFigure(comp) === max) return null;
  return max;
}
