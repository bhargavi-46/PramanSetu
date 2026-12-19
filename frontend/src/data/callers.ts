import type { Lang } from '../i18n';

export interface Caller {
  id: string;
  name: string;
  age: number;
  district: string;
  wardPin: string;
  lang: Lang;
  callbackPhone: string;
  widow: boolean;
  /** what the persona "says" in voice-first mode, in their own language */
  says: string;
}

// Demo personas for the Praman Saathi line. Phone numbers are masked demo numbers.
export const CALLERS: Caller[] = [
  {
    id: 'lakshmi',
    name: 'Lakshmi Narayana',
    age: 83,
    district: 'warangal',
    wardPin: '506002',
    lang: 'te',
    callbackPhone: '98XXXX2201',
    widow: false,
    says: 'నా పెన్షన్ ఆగిపోయింది, బ్యాంకులో వేలిముద్ర పడలేదు, నేను ఒంటరిగా ఉంటాను',
  },
  {
    id: 'venkamma',
    name: 'Venkamma',
    age: 86,
    district: 'vijayawada',
    wardPin: '520002',
    lang: 'te',
    callbackPhone: '98XXXX2202',
    widow: true,
    says: 'నా భర్త పోయారు, పెన్షన్ రావడం లేదు, నేను నడవలేను, ఇంట్లోనే ఉంటాను',
  },
  {
    id: 'shanti',
    name: 'Shanti Devi',
    age: 81,
    district: 'lucknow',
    wardPin: '226010',
    lang: 'hi',
    callbackPhone: '98XXXX2203',
    widow: true,
    says: 'मेरी पेंशन रुक गई है, अंगूठा नहीं लगा, मैं अकेली रहती हूँ',
  },
  {
    id: 'murugan',
    name: 'Murugan',
    age: 84,
    district: 'chennai',
    wardPin: '600017',
    lang: 'ta',
    callbackPhone: '98XXXX2204',
    widow: false,
    says: 'என் ஓய்வூதியம் நின்றுவிட்டது, கைரேகை வேலை செய்யவில்லை, நான் தனியாக இருக்கிறேன்',
  },
];

export const DISTRICT_PINS: Record<string, string[]> = {
  lucknow: ['226004', '226010'],
  kanpur: ['208001', '208012'],
  patna: ['800020', '800001'],
  hyderabad: ['500002', '500016'],
  warangal: ['506002', '506001'],
  vijayawada: ['520002', '520010'],
  chennai: ['600004', '600017'],
};
export const DISTRICT_IDS = Object.keys(DISTRICT_PINS);
