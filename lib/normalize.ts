/**
 * Arabic text normalization for answer matching.
 *
 * Pure functions only — no React, no I/O. Used by both Autobus Complete
 * (duplicate detection) and Trivia Wager (accepted-answer checking).
 */

/** Harakat, tatweel, dagger-alif, Quranic annotation marks, zero-width junk. */
const INVISIBLE = /[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200B-\u200F\u202A-\u202E\uFEFF]/g;

/** Letters that are considered the same sound in everyday Egyptian writing. */
const FOLD: Readonly<Record<string, string>> = {
  '\u0623': '\u0627', // أ -> ا
  '\u0625': '\u0627', // إ -> ا
  '\u0622': '\u0627', // آ -> ا
  '\u0671': '\u0627', // ٱ -> ا
  '\u0624': '\u0648', // ؤ -> و
  '\u0626': '\u064A', // ئ -> ي
  '\u0629': '\u0647', // ة -> ه
  '\u0649': '\u064A', // ى -> ي
  '\u06CC': '\u064A', // ی -> ي
  '\u06A9': '\u0643', // ک -> ك
  '\u067E': '\u0628', // پ -> ب
  '\u0686': '\u062C', // چ -> ج
  '\u06AF': '\u0643', // گ -> ك
};

/** Arabic-Indic and Persian digits -> ASCII digits. */
const DIGITS: Readonly<Record<string, string>> = {
  '\u0660': '0', '\u0661': '1', '\u0662': '2', '\u0663': '3', '\u0664': '4',
  '\u0665': '5', '\u0666': '6', '\u0667': '7', '\u0668': '8', '\u0669': '9',
  '\u06F0': '0', '\u06F1': '1', '\u06F2': '2', '\u06F3': '3', '\u06F4': '4',
  '\u06F5': '5', '\u06F6': '6', '\u06F7': '7', '\u06F8': '8', '\u06F9': '9',
};

const DEFINITE_ARTICLE = '\u0627\u0644'; // ال

/**
 * Identity folding only: diacritics removed, letter variants unified,
 * punctuation dropped, Latin lowercased. The definite article is kept.
 */
export function foldArabic(input: string): string {
  if (!input) return '';
  const stripped = input
    .normalize('NFKD')
    .replace(INVISIBLE, '')
    .toLowerCase();

  let out = '';
  for (const ch of stripped) {
    const digit = DIGITS[ch];
    if (digit) {
      out += digit;
      continue;
    }
    // Drop combining marks left over from NFKD on Latin letters.
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x0300 && code <= 0x036f) continue;
    out += FOLD[ch] ?? ch;
  }

  return collapseSpaces(removePunctuation(out));
}

/**
 * Full normalization used to decide whether two answers are "the same".
 * Also strips a leading definite article, so «التمساح» and «تمساح» match.
 */
export function normalizeArabic(input: string): string {
  const folded = foldArabic(input);
  if (folded.length > 4 && folded.startsWith(DEFINITE_ARTICLE)) {
    const without = folded.slice(2);
    if (without.length >= 2) return without;
  }
  return folded;
}

/** Single normalized token, safe to use as a Map/Set key. */
export function answerKey(input: string): string {
  return normalizeArabic(input);
}

/**
 * True when the player's answer begins with the round letter.
 * Accepting both «التمر» and «تمر» for ت is the usual house rule.
 */
export function startsWithLetter(answer: string, letter: string): boolean {
  const target = foldArabic(letter);
  if (!target) return false;
  if (foldArabic(answer).startsWith(target)) return true;
  return normalizeArabic(answer).startsWith(target);
}

/** True when an answer is meaningfully filled in. */
export function isFilled(answer: string): boolean {
  return normalizeArabic(answer).length > 0;
}

/**
 * Compare a player's write-in answer against the accepted answers of a question.
 * Exact normalized match first, then a containment fallback so that
 * «جمهوريه مصر العربيه» still counts as «مصر».
 */
export function answersMatch(answer: string, accepted: readonly string[]): boolean {
  const user = normalizeArabic(answer);
  if (!user) return false;

  for (const option of accepted) {
    const target = normalizeArabic(option);
    if (!target) continue;
    if (user === target) return true;
    const shorter = user.length <= target.length ? user : target;
    const longer = user.length <= target.length ? target : user;
    // Only allow the loose match for real words, never for 1-2 char noise.
    if (shorter.length >= 3 && longer.includes(shorter)) return true;
  }
  return false;
}

/** First folded letter of an answer — handy for labels and debugging. */
export function firstLetter(answer: string): string {
  return foldArabic(answer).charAt(0);
}

function removePunctuation(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    const isAsciiPunct = (code >= 0x21 && code <= 0x2f) || (code >= 0x3a && code <= 0x40) ||
      (code >= 0x5b && code <= 0x60) || (code >= 0x7b && code <= 0x7e);
    const isWidePunct = code >= 0xff01 && code <= 0xff65;
    const isGeneralPunct = code >= 0x2000 && code <= 0x206f;
    if (isAsciiPunct || isWidePunct || isGeneralPunct) {
      out += ' ';
    } else {
      out += ch;
    }
  }
  return out.trim();
}

function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
