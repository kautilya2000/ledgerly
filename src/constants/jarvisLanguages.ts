/**
 * Languages Jarvis can listen in. Non-English speech is transcribed by the
 * phone's recognizer in that language, then understood by the free LLM
 * (when configured) or translated to English on-device with Google ML Kit
 * and parsed offline. Add a language here + its wake-phrase spellings in
 * src/domain/voiceParser.ts.
 */
export type JarvisLanguageCode = 'en' | 'te' | 'hi';

export interface JarvisLanguage {
  code: JarvisLanguageCode;
  /** Shown in pickers, in the language itself. */
  label: string;
  englishName: string;
  /** BCP-47 locale for the speech recognizer; null = the device's own locale. */
  speechLocale: string | null;
  /** ML Kit translation source language; null = no translation needed. */
  translateFrom: string | null;
  /** Example command shown while listening. */
  example: string;
}

export const JARVIS_LANGUAGES: readonly JarvisLanguage[] = [
  {
    code: 'en',
    label: 'English',
    englishName: 'English',
    speechLocale: null,
    translateFrom: null,
    example: '“$50 at Sam’s Club for fuel”',
  },
  {
    code: 'te',
    label: 'తెలుగు',
    englishName: 'Telugu',
    speechLocale: 'te-IN',
    translateFrom: 'te',
    example: '“సామ్స్ క్లబ్‌లో పెట్రోల్‌కి 50 డాలర్లు”',
  },
  {
    code: 'hi',
    label: 'हिन्दी',
    englishName: 'Hindi',
    speechLocale: 'hi-IN',
    translateFrom: 'hi',
    example: '“सैम्स क्लब में पेट्रोल के लिए 50 डॉलर”',
  },
] as const;

export function getJarvisLanguage(code: string | null | undefined): JarvisLanguage {
  return JARVIS_LANGUAGES.find((l) => l.code === code) ?? JARVIS_LANGUAGES[0]!;
}
