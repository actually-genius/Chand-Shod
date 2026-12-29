import type { CoinBubbleInfo, ParsedRate } from '../types';

const TROY_OUNCE_GRAMS = 31.1034768;

interface CoinSpec {
  code: string;
  name: string;
  nameEn: string;
  grossGrams: number;
  purity: number;
}

export const IRAN_COIN_SPECS: CoinSpec[] = [
  { code: 'SEKEE', name: 'سکه امامی (طرح جدید)', nameEn: 'Emami Coin', grossGrams: 8.133, purity: 0.9 },
  { code: 'SEKEB', name: 'سکه بهار آزادی (طرح قدیم)', nameEn: 'Bahar Azadi Coin', grossGrams: 8.133, purity: 0.9 },
  { code: 'NIM', name: 'نیم سکه بهار آزادی', nameEn: 'Half Coin (Nim)', grossGrams: 4.0665, purity: 0.9 },
  { code: 'ROB', name: 'ربع سکه بهار آزادی', nameEn: 'Quarter Coin (Rob)', grossGrams: 2.03225, purity: 0.9 },
  { code: 'GERAMI', name: 'سکه گرمی', nameEn: 'Gerami Coin', grossGrams: 1.01, purity: 0.9 },
];

export function computeCoinBubbles(rates: Record<string, ParsedRate>): CoinBubbleInfo[] {
  const onsUsd = rates.ONS?.usd;
  const usdToman = rates.USD?.toman ?? rates.USDT?.toman;
  if (!onsUsd || onsUsd <= 0 || !usdToman || usdToman <= 0) {
    return [];
  }

  const pureGoldPerGramToman = (onsUsd * usdToman) / TROY_OUNCE_GRAMS;
  const result: CoinBubbleInfo[] = [];

  for (const spec of IRAN_COIN_SPECS) {
    const marketToman = rates[spec.code]?.toman;
    if (!marketToman || marketToman <= 0) continue;

    const pureGoldGrams = Number((spec.grossGrams * spec.purity).toFixed(5));
    const intrinsicToman = Math.round(pureGoldPerGramToman * pureGoldGrams);
    const bubbleToman = marketToman - intrinsicToman;
    const bubblePercent = intrinsicToman > 0 ? Number(((bubbleToman / intrinsicToman) * 100).toFixed(2)) : 0;

    result.push({
      code: spec.code,
      name: spec.name,
      nameEn: spec.nameEn,
      grossGrams: spec.grossGrams,
      purity: spec.purity,
      pureGoldGrams,
      intrinsicToman,
      marketToman,
      bubbleToman,
      bubblePercent,
    });
  }

  return result;
}
