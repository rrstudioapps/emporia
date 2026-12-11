const regions = new Intl.DisplayNames(['en'], { type: 'region' });

/** English name of a country from an ISO code ("IT" → "Italy"); if unknown it returns the code. */
export function countryName(code: string): string {
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}
