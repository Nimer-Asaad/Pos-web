import { ar, en } from './strings';
import { useSettings, type Lang } from './settings';

/** Words the data itself holds. They are saved in English in both languages. */
const words: Record<string, string> = {
  Cash: 'نقد', Card: 'بطاقة', Transfer: 'تحويل', Credit: 'آجل', Return: 'مرتجع',
  All: 'الكل', Received: 'مستلم', Diagnosing: 'قيد الفحص', 'Waiting Parts': 'بانتظار قطع', Fixing: 'قيد الإصلاح', Ready: 'جاهز', Delivered: 'تم التسليم',
  sale: 'بيع', repair: 'صيانة', service: 'خدمة',
};

export type StringKey = keyof typeof ar;

export function translate(lang: Lang, key: StringKey): string {
  return (lang === 'ar' ? ar : en)[key];
}

/** `t` reads the shared strings; `tr` is for text the Flutter screens wrote inline as an Arabic/English pair. */
export function useT() {
  const lang = useSettings((s) => s.lang);
  return {
    lang,
    isAr: lang === 'ar',
    t: (key: StringKey) => translate(lang, key),
    word: (value: string) => (lang === 'ar' ? (words[value] ?? value) : value),
    /** Descriptions of sales end in "Payment: Cash". */
    describe: (text: string) => (lang === 'ar' ? text.replace(/Payment: (\w+)$/, (_, type: string) => `الدفع: ${words[type] ?? type}`) : text),
    tr: (arText: string, enText: string) => (lang === 'ar' ? arText : enText),
  };
}

/** Same as `useT().tr`, for code that runs outside a component. */
export const trNow = (arText: string, enText: string) => (useSettings.getState().lang === 'ar' ? arText : enText);
