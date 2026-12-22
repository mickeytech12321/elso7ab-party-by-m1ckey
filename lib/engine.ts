/**
 * Pure game engine shared by MockTransport, solo and pass-and-play.
 * The production Worker runs the same rules server-side; the client
 * only renders server-sent scores in online mode.
 */

import { answersMatch, isFilled, normalizeArabic, startsWithLetter } from '@/lib/normalize';
import { POINTS, type AutobusCategory, type CategoryGroup, type TriviaQuestion, type Verdict } from '@/lib/types';

/** Letters excluded unless the host enables "all letters". */
export const HARD_LETTERS = ['ظ', 'ذ', 'ث', 'ض'] as const;

export const LETTER_POOL = [
  'ا', 'ب', 'ت', 'ج', 'ح', 'خ', 'د', 'ر', 'ز', 'س', 'ش', 'ص', 'ط', 'ع', 'غ',
  'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي',
] as const;

export const ALL_LETTERS = [...LETTER_POOL, ...HARD_LETTERS] as const;

/** English-letter Autobus pool (hard Q/X/Z/J only with "all letters"). */
export const EN_LETTER_POOL = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'M', 'N', 'O', 'P',
  'R', 'S', 'T', 'U', 'V', 'W', 'Y',
] as const;

export const EN_HARD_LETTERS = ['J', 'Q', 'X', 'Z'] as const;

export function drawLetter(
  allLetters: boolean,
  used: readonly string[] = [],
  random: () => number = Math.random,
  letterLang: 'ar' | 'en' = 'ar',
): string {
  const base = letterLang === 'en'
    ? (allLetters ? [...EN_LETTER_POOL, ...EN_HARD_LETTERS] : [...EN_LETTER_POOL])
    : (allLetters ? [...ALL_LETTERS] : [...LETTER_POOL]);
  const pool = base.filter((l) => !used.includes(l));
  const source = pool.length > 0 ? pool : base;
  return source[Math.floor(random() * source.length)] ?? (letterLang === 'en' ? 'M' : 'م');
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = a;
  }
  return copy;
}

export interface AutobusRoundResult {
  verdicts: Record<string, Record<string, Verdict>>;
  points: Record<string, Record<string, number>>;
  totals: Record<string, number>;
}

/**
 * Score one Autobus round.
 * answers: playerId -> categoryId -> raw answer.
 * overrides: playerId -> categoryId -> forced validity (host override).
 * Valid = filled + starts with letter, unless overridden.
 * Unique valid = 10, duplicate valid = 5, otherwise 0.
 */
export function scoreAutobusRound(
  answers: Record<string, Record<string, string>>,
  categories: readonly AutobusCategory[],
  letter: string,
  overrides: Record<string, Record<string, boolean>> = {},
): AutobusRoundResult {
  const verdicts: Record<string, Record<string, Verdict>> = {};
  const points: Record<string, Record<string, number>> = {};
  const totals: Record<string, number> = {};
  const playerIds = Object.keys(answers);

  for (const pid of playerIds) {
    verdicts[pid] = {};
    points[pid] = {};
    totals[pid] = 0;
  }

  for (const cat of categories) {
    // First pass: base validity per player.
    const baseValid = new Map<string, boolean>();
    const baseVerdict = new Map<string, Verdict>();
    for (const pid of playerIds) {
      const raw = answers[pid]?.[cat.id] ?? '';
      const override = overrides[pid]?.[cat.id];
      if (!isFilled(raw)) {
        baseValid.set(pid, false);
        baseVerdict.set(pid, 'empty');
      } else if (override !== undefined) {
        baseValid.set(pid, override);
        baseVerdict.set(pid, override ? 'unique' : 'invalid');
      } else if (!startsWithLetter(raw, letter)) {
        baseValid.set(pid, false);
        baseVerdict.set(pid, 'wrong-letter');
      } else {
        baseValid.set(pid, true);
        baseVerdict.set(pid, 'unique');
      }
    }
    // Second pass: duplicate groups among valid answers.
    const groups = new Map<string, string[]>();
    for (const pid of playerIds) {
      if (!baseValid.get(pid)) continue;
      const key = normalizeArabic(answers[pid]?.[cat.id] ?? '');
      const list = groups.get(key) ?? [];
      list.push(pid);
      groups.set(key, list);
    }
    for (const pid of playerIds) {
      const v = verdicts[pid];
      const p = points[pid];
      if (!v || !p) continue;
      if (!baseValid.get(pid)) {
        v[cat.id] = baseVerdict.get(pid) ?? 'invalid';
        p[cat.id] = POINTS.invalid;
      } else {
        const key = normalizeArabic(answers[pid]?.[cat.id] ?? '');
        const dup = (groups.get(key)?.length ?? 1) > 1;
        v[cat.id] = dup ? 'duplicate' : 'unique';
        p[cat.id] = dup ? POINTS.duplicate : POINTS.unique;
      }
      totals[pid] = (totals[pid] ?? 0) + (p[cat.id] ?? 0);
    }
  }

  return { verdicts, points, totals };
}

export function checkTriviaAnswer(answer: string, question: TriviaQuestion): boolean {
  return answersMatch(answer, question.accepted);
}

export function triviaPoints(correct: boolean, wager: number, wagerEnabled: boolean): number {
  const w = wagerEnabled ? Math.min(10, Math.max(1, Math.round(wager))) : 1;
  return correct ? w : -w;
}

/* ------------------------------------------------------------------ */
/* Bot brains (demo/mock only)                                         */
/* ------------------------------------------------------------------ */

const BOT_WORDS: Record<CategoryGroup, string[]> = {
  name: ['محمد', 'أحمد', 'سارة', 'مريم', 'علي', 'حسن', 'نور', 'كريم', 'ليلى', 'يوسف', 'خالد', 'فاطمة', 'عمر', 'هبة', 'سامي', 'رنا', 'طارق', 'دينا', 'باسم', 'منى', 'جمال', 'ريم', 'حازم', 'سلمى', 'تامر', 'هالة', 'وليد', 'إيمان', 'زياد', 'نادية', 'شريف', 'لينا', 'رامي', 'هند', 'عادل', 'سحر', 'نبيل', 'غادة', 'فرح', 'قاسم'],
  animal: ['أسد', 'كلب', 'قطة', 'حصان', 'فيل', 'نمر', 'ذئب', 'ثعلب', 'أرنب', 'جمل', 'بطة', 'حمامة', 'نسر', 'سمكة', 'قرش', 'حوت', 'نحلة', 'فراشة', 'عنكبوت', 'بطريق', 'نعامة', 'زرافة', 'قرد', 'دب', 'غزال', 'خروف', 'بقرة', 'حمار', 'تمساح', 'سلحفاة', 'بومة', 'صقر', 'حمار وحشي', 'فهد', 'ضبع', 'راكون', 'سنجاب', 'كنغر', 'بطيخ'],
  plant: ['وردة', 'نخلة', 'شجرة', 'قمح', 'أرز', 'تفاح', 'موز', 'عنب', 'زيتون', 'نعناع', 'ريحان', 'ياسمين', 'عباد الشمس', 'ذرة', 'بطاطس', 'طماطم', 'خيار', 'جزر', 'بصل', 'ثوم', 'ليمون', 'برتقال', 'مانجو', 'فراولة', 'خس', 'سبانخ', 'كوسة', 'باذنجان', 'فلفل', 'نرجس'],
  object: ['كرسي', 'باب', 'شباك', 'كتاب', 'قلم', 'موبايل', 'ساعة', 'نظارة', 'شنطة', 'مفتاح', 'عربية', 'عجلة', 'كمبيوتر', 'تلفزيون', 'ثلاجة', 'غسالة', 'مروحة', 'لمبة', 'سرير', 'ترابيزة', 'مراية', 'سكينة', 'معلقة', 'طبق', 'كوباية', 'زجاجة', 'حبل', 'مسطرة', 'دفتر', 'لعبة'],
  country: ['مصر', 'السعودية', 'الأردن', 'لبنان', 'سوريا', 'العراق', 'تونس', 'المغرب', 'الجزائر', 'ليبيا', 'السودان', 'اليمن', 'عمان', 'الكويت', 'قطر', 'البحرين', 'فلسطين', 'تركيا', 'فرنسا', 'إيطاليا', 'إسبانيا', 'ألمانيا', 'بريطانيا', 'أمريكا', 'كندا', 'البرازيل', 'الأرجنتين', 'اليابان', 'الصين', 'الهند', 'القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'أسيوط', 'أسوان', 'الأقصر', 'طنطا', 'الزقازيق', 'بنها'],
  job: ['طبيب', 'مهندس', 'مدرس', 'محامي', 'طباخ', 'سواق', 'نجار', 'كهربائي', 'سباك', 'مزارع', 'صحفي', 'ممثل', 'مغني', 'لاعب كورة', 'حارس', 'ضابط', 'طيار', 'بحار', 'رسام', 'مصور', 'مبرمج', 'محاسب', 'صيدلي', 'حلاق', 'خياط', 'جزار', 'عامل', 'مدير', 'سكرتير', 'ممرض'],
  food: ['كشري', 'فول', 'طعمية', 'محشي', 'ملوخية', 'فتة', 'كبدة', 'حواوشي', 'بيتزا', 'برجر', 'مكرونة', 'رز', 'فراخ', 'لحمة', 'سمك', 'جمبري', 'شاورما', 'كباب', 'كفتة', 'مسقعة', 'بامية', 'عدس', 'شوربة', 'سلطة', 'عيش', 'جبنة', 'بيض', 'بطاطس محمرة', 'حمص', 'سوشي'],
  drink: ['شاي', 'قهوة', 'عصير', 'لبن', 'مياه', 'كاكاو', 'نسكافيه', 'ليموناضة', 'تمر هندي', 'كركديه', 'سوبيا', 'خروب', 'عرقسوس', 'قمر الدين', 'مانجو', 'فراولة', 'برتقال', 'تفاح', 'عنب', 'بطيخ', 'مشروب غازي', 'شاي أخضر', 'يانسون', 'نعناع', 'حليب'],
  fruit: ['تفاح', 'موز', 'برتقال', 'مانجو', 'عنب', 'بطيخ', 'فراولة', 'خوخ', 'كمثرى', 'رمان', 'تين', 'بلح', 'ليمون', 'كيوي', 'أناناس', 'جوافة', 'مشمش', 'برقوق', 'كرز', 'توت', 'جوز الهند', 'بابايا', 'شمام', 'يوسفي', 'نبق'],
  veg: ['طماطم', 'خيار', 'جزر', 'بطاطس', 'بصل', 'ثوم', 'كوسة', 'باذنجان', 'فلفل', 'خس', 'سبانخ', 'ملوخية', 'بامية', 'فاصوليا', 'بسلة', 'ذرة', 'قرنبيط', 'بروكلي', 'كرفس', 'بقدونس', 'كزبرة', 'شبت', 'جرجير', 'لفت', 'بنجر'],
  dessert: ['كنافة', 'بسبوسة', 'قطايف', 'أم علي', 'مهلبية', 'رز بلبن', 'آيس كريم', 'شوكولاتة', 'كيكة', 'بقلاوة', 'زلابية', 'بلح الشام', 'هريسة', 'فطير', 'عسل', 'مربى', 'كريم كراميل', 'تشيز كيك', 'براونيز', 'دونات', 'بسكويت', 'حلوى', 'نوجا', 'تمر', 'فاكهة مجففة'],
  movie: ['الكيت كات', 'إسماعيلية رايح جاي', 'صعيدي في الجامعة الأمريكية', 'اللمبي', 'عسكر في المعسكر', 'فول الصين العظيم', 'بحب السيما', 'عمارة يعقوبيان', 'حين ميسرة', 'إبراهيم الأبيض', 'الجزيرة', 'ولاد رزق', 'الممر', 'كازابلانكا', 'الفيل الأزرق', 'تراب الماس', 'الأصليين', 'مولانا', 'اشتباك', 'نوارة'],
  series: ['الكبير أوي', 'لن أعيش في جلباب أبي', 'رأفت الهجان', 'ليالي الحلمية', 'المال والبنون', 'حديث الصباح والمساء', 'أرابيسك', 'زيزينيا', 'أوبرا عايدة', 'حضرة المتهم أبي', 'يتربى في عزو', 'باب الحارة', 'الاختيار', 'كلبش', 'نسر الصعيد', 'هبة رجل الغراب', 'ريفو', 'بالطو', 'حالة خاصة', 'سفاح الجيزة'],
  person: ['عادل إمام', 'أحمد حلمي', 'محمد هنيدي', 'كريم عبد العزيز', 'أحمد عز', 'منى زكي', 'ياسمين عبد العزيز', 'محمد سعد', 'أحمد مكي', 'دنيا سمير غانم', 'محمد صلاح', 'أم كلثوم', 'عبد الحليم حافظ', 'عمرو دياب', 'تامر حسني', 'شادية', 'فاتن حمامة', 'نور الشريف', 'يحيى الفخراني', 'محمود عبد العزيز'],
  song: ['إنت عمري', 'قارئة الفنجان', 'حبيبي يا نور العين', 'تملي معاك', 'نور العين', 'بحبك وحشتيني', 'يا مسافر وحدك', 'أنا بعشقك', 'حلوة يا بلدي', 'يا حبيبتي يا مصر', 'مصر التي في خاطري', 'سيرة الحب', 'الأطلال', 'ألف ليلة وليلة', 'جانا الهوى', 'يا واد يا تقيل', 'خليك فاكرني', 'معقول', 'حبيبي ولا على باله', 'يا أنا يا لأ'],
  place: ['الأهرامات', 'برج القاهرة', 'قلعة صلاح الدين', 'خان الخليلي', 'الأقصر', 'أسوان', 'شرم الشيخ', 'الغردقة', 'دهب', 'الإسكندرية', 'مكتبة الإسكندرية', 'المتحف المصري', 'النيل', 'قناة السويس', 'سيناء', 'سيوة', 'الفيوم', 'وادي الريان', 'مرسى علم', 'العين السخنة'],
  misc: ['مصري', 'إيطالي', 'ياباني', 'هندي', 'مكسيكي', 'صيني', 'تايلاندي', 'فرنسي', 'شامي', 'خليجي', 'مغربي', 'لبناني', 'سوري', 'تركي', 'كوري', 'أمريكي', 'إسباني', 'يوناني', 'إيراني', 'باكستاني'],
};

export function botAutobusAnswer(category: AutobusCategory, letter: string, random: () => number = Math.random): string {
  const bank = BOT_WORDS[category.group] ?? BOT_WORDS.misc;
  const matches = bank.filter((w) => startsWithLetter(w, letter));
  if (matches.length === 0) return '';
  // Occasionally bots pick a duplicate-prone first match.
  if (random() < 0.35) return matches[0] ?? '';
  return matches[Math.floor(random() * matches.length)] ?? '';
}

export function botTriviaAnswer(question: TriviaQuestion, skill = 0.55, random: () => number = Math.random): { answer: string; wager: number } {
  const correct = random() < skill;
  const wager = 1 + Math.floor(random() * 10);
  if (correct) {
    const variants = question.accepted.length > 0 ? question.accepted : [question.a];
    return { answer: variants[Math.floor(random() * variants.length)] ?? question.a, wager };
  }
  const wrongPool = ['مش عارف', 'القاهرة', 'مصر', 'النيل', 'كورة', 'أحمد', 'الأهلي', 'الشمس', 'سبعة', 'محمد'];
  const wrong = wrongPool.filter((w) => !answersMatch(w, question.accepted));
  return { answer: wrong[Math.floor(random() * wrong.length)] ?? 'مش عارف', wager };
}

export const BOT_NAMES = ['كابتن الباص', 'سوسو', 'حودة', 'نونا', 'زيزو', 'لولو', 'ميدو', 'فراولة'] as const;

export function hueFromSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  return hash;
}
