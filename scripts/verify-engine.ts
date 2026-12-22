/**
 * Engine + MockTransport verification (run: npx tsx scripts/verify-engine.ts).
 * Plays one full mock Autobus match and one Trivia match end to end.
 */

// MockTransport uses window timers; polyfill for Node.
(globalThis as unknown as { window: unknown }).window = globalThis;

import { checkTriviaAnswer, drawLetter, scoreAutobusRound, triviaPoints } from '../lib/engine';
import { MockTransport } from '../lib/transport';
import type { RoomState } from '../lib/protocol';
import type { AutobusCategory, TriviaQuestion } from '../lib/types';

let failures = 0;
function check(name: string, cond: boolean, detail = ''): void {
  if (cond) console.log(`PASS ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

const categories: AutobusCategory[] = [
  { id: 'c1', name: 'حيوان', emoji: '🐕', group: 'animal' },
  { id: 'c2', name: 'بلد', emoji: '🌍', group: 'country' },
  { id: 'c3', name: 'أكلة', emoji: '🍲', group: 'food' },
];

// --- Autobus scoring: unique 10 / duplicate 5 / wrong-letter 0 / empty 0 ---
const scored = scoreAutobusRound(
  {
    p1: { c1: 'تمساح', c2: 'تونس', c3: 'تمر' },
    p2: { c1: 'التمساح', c2: 'تركيا', c3: 'تفاح' },
    p3: { c1: 'أسد', c2: '', c3: 'تمر هندي' },
  },
  categories,
  'ت',
);
check('autobus duplicate via ال-normalization = 5', scored.points.p1?.c1 === 5 && scored.points.p2?.c1 === 5);
check('autobus unique = 10', scored.points.p1?.c2 === 10 && scored.points.p2?.c2 === 10);
check('autobus wrong-letter = 0', scored.points.p3?.c1 === 0 && scored.verdicts.p3?.c1 === 'wrong-letter');
check('autobus empty = 0', scored.points.p3?.c2 === 0 && scored.verdicts.p3?.c2 === 'empty');
check('autobus totals', scored.totals.p1 === 25 && scored.totals.p2 === 25 && scored.totals.p3 === 10,
  JSON.stringify(scored.totals));

// Host override: invalidate p1 c1 -> p2 becomes unique.
const overridden = scoreAutobusRound(
  { p1: { c1: 'تمساح', c2: 'تونس', c3: 'تمر' }, p2: { c1: 'التمساح', c2: 'تركيا', c3: 'تفاح' } },
  categories,
  'ت',
  { p1: { c1: false } },
);
check('host override recomputes duplicates', overridden.points.p1?.c1 === 0 && overridden.points.p2?.c1 === 10);

// --- Trivia checking + wagering ---
const question: TriviaQuestion = { id: 'q1', q: 'أطول نهر؟', a: 'النيل', accepted: ['النيل', 'نهر النيل'] };
check('trivia normalized match', checkTriviaAnswer('نيل', question) === true);
check('trivia wrong rejected', checkTriviaAnswer('الفرات', question) === false);
check('trivia wager +n/-n', triviaPoints(true, 7, true) === 7 && triviaPoints(false, 7, true) === -7);
check('trivia wager clamped', triviaPoints(true, 99, true) === 10 && triviaPoints(false, 0, true) === -1);

// --- Letter pool excludes hard letters by default ---
let hardSeen = false;
for (let i = 0; i < 500; i += 1) {
  if (['ظ', 'ذ', 'ث', 'ض'].includes(drawLetter(false))) hardSeen = true;
}
check('letter pool excludes ظ ذ ث ض', !hardSeen);
let hardSeenAll = false;
for (let i = 0; i < 500; i += 1) {
  if (['ظ', 'ذ', 'ث', 'ض'].includes(drawLetter(true))) hardSeenAll = true;
}
check('allLetters includes hard letters', hardSeenAll);

// --- Full mock matches ---
function waitFor(transport: MockTransport, predicate: (s: RoomState) => boolean, timeoutMs = 30000): Promise<RoomState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('waitFor timeout')), timeoutMs);
    const off = transport.onMessage((msg) => {
      if (msg.type === 'room-state' && predicate(msg.payload.state)) {
        clearTimeout(timer);
        off();
        resolve(msg.payload.state);
      }
    });
  });
}

async function playAutobus(): Promise<void> {
  const transport = new MockTransport();
  const { code } = await transport.createRoom(
    { mode: 'autobus', packId: 'autobus-classic', rounds: 2, roundSeconds: 4, graceSeconds: 1, triviaSeconds: 30, wagerEnabled: true, allLetters: false, letterLang: 'ar' },
    'المختبر',
  );
  check('mock autobus room code valid', code.length === 6, code);
  const lobby = await waitFor(transport, (s) => s.players.length >= 3);
  check('mock bots joined lobby', lobby.players.some((p) => p.isBot), JSON.stringify(lobby.players.map((p) => p.displayName)));
  transport.send({ type: 'ready', payload: { ready: true } });
  transport.send({ type: 'start-game', payload: {} });
  const playing = await waitFor(transport, (s) => s.phase === 'playing' && Boolean(s.round.letter));
  const letter = playing.round.letter ?? 'م';
  const answers: Record<string, string> = {};
  for (const cat of playing.round.categories ?? []) answers[cat.id] = `${letter}لمة`;
  transport.send({ type: 'submit-answers', payload: { answers } });
  await new Promise((resolve) => setTimeout(resolve, 2200)); // let bots submit first
  transport.send({ type: 'press-complete', payload: {} });
  const reveal = await waitFor(transport, (s) => s.phase === 'reveal');
  check('mock autobus reveal has verdicts', Boolean(reveal.reveal?.results[reveal.selfId]?.verdicts));
  const selfResult = reveal.reveal?.results[reveal.selfId];
  check('mock autobus self scored > 0', (selfResult?.points ?? 0) > 0, JSON.stringify(selfResult));
  // Host override flips a filled bot answer invalid, then advance.
  const overrideTarget = (() => {
    for (const p of reveal.players.filter((pl) => pl.isBot)) {
      for (const cat of reveal.round.categories ?? []) {
        if ((reveal.reveal?.results[p.id]?.answers?.[cat.id] ?? '').trim()) return { bot: p, cat };
      }
    }
    return null;
  })();
  if (overrideTarget) {
    const { bot, cat } = overrideTarget;
    const overridePromise = waitFor(transport, (s) => s.phase === 'reveal' && s.reveal?.results[bot.id]?.verdicts?.[cat.id] === 'invalid');
    transport.send({ type: 'host-override', payload: { playerId: bot.id, categoryId: cat.id, valid: false } });
    const afterOverride = await overridePromise;
    check('mock host override applied', afterOverride.reveal?.results[bot.id]?.verdicts?.[cat.id] === 'invalid');
  } else {
    check('mock host override applied', false, 'no filled bot answer found');
  }
  const round2Promise = waitFor(transport, (s) => s.phase === 'playing' && s.round.index === 2);
  transport.send({ type: 'next-round', payload: {} });
  const round2 = await round2Promise;
  const answers2: Record<string, string> = {};
  for (const cat of round2.round.categories ?? []) answers2[cat.id] = `${round2.round.letter ?? 'س'}لمة`;
  transport.send({ type: 'submit-answers', payload: { answers: answers2 } });
  await waitFor(transport, (s) => s.phase === 'reveal' && s.round.index === 2);
  const finishedPromise = waitFor(transport, (s) => s.phase === 'finished');
  transport.send({ type: 'next-round', payload: {} });
  const finished = await finishedPromise;
  check('mock autobus match finished with winner', Boolean(finished.winnerId), finished.winnerId ?? 'none');
  check('mock autobus leaderboard present', (finished.reveal?.leaderboard.length ?? 0) >= 3);
  transport.send({ type: 'rematch', payload: {} });
  const rematch = await waitFor(transport, (s) => s.phase === 'playing' && s.round.index === 1);
  check('mock rematch starts fresh match', rematch.players.every((p) => p.score === 0));
  transport.disconnect();
}

async function playTrivia(): Promise<void> {
  const transport = new MockTransport();
  await transport.createRoom(
    { mode: 'trivia', packId: 'trivia-general', rounds: 2, roundSeconds: 60, graceSeconds: 10, triviaSeconds: 3, wagerEnabled: true, allLetters: false, letterLang: 'ar' },
    'المختبر',
  );
  await waitFor(transport, (s) => s.players.length >= 3);
  transport.send({ type: 'start-game', payload: {} });
  const playing = await waitFor(transport, (s) => s.phase === 'playing' && Boolean(s.round.question));
  check('trivia question hides correct answer', playing.reveal === undefined && playing.round.question !== undefined);
  transport.send({ type: 'submit-answer', payload: { answer: 'مش عارف', wager: 4 } });
  const reveal = await waitFor(transport, (s) => s.phase === 'reveal');
  check('trivia reveal exposes correct answer', Boolean(reveal.reveal?.correctAnswer), reveal.reveal?.correctAnswer ?? 'missing');
  const selfResult = reveal.reveal?.results[reveal.selfId];
  check('trivia wrong answer loses wager', selfResult?.points === -4, JSON.stringify(selfResult));
  const triviaOverridePromise = waitFor(transport, (s) => s.phase === 'reveal' && s.reveal?.results[s.selfId]?.correct === true);
  transport.send({ type: 'host-override', payload: { playerId: reveal.selfId, valid: true } });
  const overriddenState = await triviaOverridePromise;
  check('trivia host override flips to +wager', overriddenState.reveal?.results[overriddenState.selfId]?.points === 4);
  const triviaRound2Promise = waitFor(transport, (s) => s.phase === 'playing' && s.round.index === 2);
  transport.send({ type: 'next-round', payload: {} });
  await triviaRound2Promise;
  transport.send({ type: 'submit-answer', payload: { answer: 'مش عارف', wager: 2 } });
  await waitFor(transport, (s) => s.phase === 'reveal' && s.round.index === 2);
  const triviaFinishedPromise = waitFor(transport, (s) => s.phase === 'finished');
  transport.send({ type: 'next-round', payload: {} });
  const finished = await triviaFinishedPromise;
  check('mock trivia match finished', Boolean(finished.winnerId));
  transport.disconnect();
}

async function main(): Promise<void> {
  await playAutobus();
  await playTrivia();
  console.log(failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

void main().catch((err: unknown) => {
  console.error('FATAL', err);
  process.exit(1);
});
