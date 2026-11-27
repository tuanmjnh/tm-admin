/**
 * Deterministic Code-39 barcode pattern generator for crisp thermal/sticker label rendering.
 * Outputs pure bar widths (narrow = 1, wide = 2.5) so labels render cleanly with standard DOM elements.
 */

const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw',
  B: 'nnwnnwnnw',
  C: 'wnwnnwnnn',
  D: 'nnnnwwnnw',
  E: 'wnnnwwnnn',
  F: 'nnwnwwnnn',
  G: 'nnnnnwwnw',
  H: 'wnnnnwwnn',
  I: 'nnwnnwwnn',
  J: 'nnnnwwwnn',
  K: 'wnnnnnnww',
  L: 'nnwnnnnww',
  M: 'wnwnnnnwn',
  N: 'nnnnwnnww',
  O: 'wnnnwnnwn',
  P: 'nnwnwnnwn',
  Q: 'nnnnnnwww',
  R: 'wnnnnnwwn',
  S: 'nnwnnnwwn',
  T: 'nnnnwnwwn',
  U: 'wwnnnnnnw',
  V: 'nwwnnnnnw',
  W: 'wwwnnnnnn',
  X: 'nwnnwnnnw',
  Y: 'wwnnwnnnn',
  Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw',
  '.': 'wwnnnnwnn',
  ' ': 'nwwnnnwnn',
  $: 'nwnwnwnnn',
  '/': 'nwnwnnnwn',
  '+': 'nwnnnwnwn',
  '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

export interface BarcodeBar {
  dark: boolean;
  units: number;
}

export function encodeCode39Bars(rawValue: string): BarcodeBar[] {
  const sanitized = rawValue
    .toUpperCase()
    .replace(/[^0-9A-Z\-. $/+%]/g, '')
    .slice(0, 24);
  const framed = `*${sanitized || 'SKU'}*`;
  const bars: BarcodeBar[] = [];

  for (let i = 0; i < framed.length; i++) {
    const pattern = CODE39_MAP[framed[i]] ?? CODE39_MAP['-'];
    for (let j = 0; j < pattern.length; j++) {
      bars.push({
        dark: j % 2 === 0,
        units: pattern[j] === 'w' ? 2.5 : 1,
      });
    }
    if (i < framed.length - 1) {
      bars.push({ dark: false, units: 1 });
    }
  }
  return bars;
}
