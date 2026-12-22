'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '@/lib/i18n';
import { bundledContent, findAutobusPack, findTriviaPack, loadContent, type PartyContent } from '@/lib/content';
import { checkTriviaAnswer, drawLetter, scoreAutobusRound, shuffle, triviaPoints } from '@/lib/engine';
import { isFilled } from '@/lib/normalize';
import { saveSoloScore, soloBestFor } from '@/lib/persistence';
import { TimerBar } from '@/components/shared/TimerBar';
import { SettingsForm } from '@/components/play/SettingsForm';
import { DEFAULT_SETTINGS, type RoomSettings } from '@/lib/protocol';
import type { TriviaQuestion } from '@/lib/types';

type Phase = 'setup' | 'autobus' | 'autobus-reveal' | 'trivia' | 'trivia-reveal' | 'done';

const SOLO_AUTOBUS_SECONDS = 60;
const SOLO_TRIVIA_SECONDS = 30;

export default function SoloPage() {
  const { t } = useLang();
  const [content, setContent] = useState<PartyContent>(() => bundledContent());
  const [settings, setSettings] = useState<RoomSettings>({ ...DEFAULT_SETTINGS });
  const [phase, setPhase] = useState<Phase>('setup');
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const [letter, setLetter] = useState('م');
  const [usedLetters, setUsedLetters] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [triviaAnswer, setTriviaAnswer] = useState('');
  const [wager, setWager] = useState(5);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [lastPoints, setLastPoints] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    loadContent().then((loaded) => {
      if (alive) setContent(loaded);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const pack = useMemo(
    () => (settings.mode === 'autobus' ? findAutobusPack(content, settings.packId) : findTriviaPack(content, settings.packId)),
    [content, settings.mode, settings.packId],
  );
  const best = soloBestFor(settings.mode, settings.packId);
  const totalRounds = settings.mode === 'trivia' ? questions.length || settings.rounds : settings.rounds;

  const finishGame = useCallback((finalScore: number) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setNewBest(saveSoloScore(settings.mode, settings.packId, finalScore, settings.rounds));
    setPhase('done');
    setEndsAt(0);
  }, [settings.mode, settings.packId, settings.rounds]);

  const startAutobusRound = useCallback((roundIndex: number, used: string[]) => {
    const nextLetter = drawLetter(settings.allLetters, used, Math.random, settings.letterLang ?? 'ar');
    setLetter(nextLetter);
    setUsedLetters([...used, nextLetter]);
    setRound(roundIndex);
    setAnswers({});
    setEndsAt(Date.now() + SOLO_AUTOBUS_SECONDS * 1000);
    setPhase('autobus');
  }, [settings.allLetters, settings.letterLang]);

  const startTriviaQuestion = useCallback((index: number) => {
    setRound(index);
    setTriviaAnswer('');
    setWager(5);
    setEndsAt(Date.now() + SOLO_TRIVIA_SECONDS * 1000);
    setPhase('trivia');
  }, []);

  const start = () => {
    finishedRef.current = false;
    setScore(0);
    setNewBest(false);
    if (settings.mode === 'autobus') {
      startAutobusRound(1, []);
    } else {
      const triviaPack = findTriviaPack(content, settings.packId);
      const picked = shuffle(triviaPack.questions).slice(0, settings.rounds);
      setQuestions(picked);
      startTriviaQuestion(1);
    }
  };

  const scoreAutobus = useCallback(() => {
    if (pack.kind !== 'autobus') return;
    const scored = scoreAutobusRound({ solo: answers }, pack.categories, letter);
    const delta = scored.totals.solo ?? 0;
    setLastPoints(delta);
    setScore((prev) => prev + delta);
    setPhase('autobus-reveal');
    setEndsAt(0);
  }, [answers, letter, pack]);

  const scoreTrivia = useCallback(() => {
    const question = questions[round - 1];
    if (!question) return;
    const correct = checkTriviaAnswer(triviaAnswer, question);
    const delta = triviaPoints(correct, wager, settings.wagerEnabled);
    setLastCorrect(correct);
    setLastPoints(delta);
    setScore((prev) => prev + delta);
    setPhase('trivia-reveal');
    setEndsAt(0);
  }, [questions, round, triviaAnswer, wager, settings.wagerEnabled]);

  // Timer expiry auto-scores (checked from an interval callback).
  useEffect(() => {
    if (!endsAt || (phase !== 'autobus' && phase !== 'trivia')) return;
    const id = window.setInterval(() => {
      if (Date.now() >= endsAt) {
        window.clearInterval(id);
        if (phase === 'autobus') scoreAutobus();
        else scoreTrivia();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [endsAt, phase, scoreAutobus, scoreTrivia]);

  const nextAfterReveal = () => {
    if (round >= totalRounds) {
      finishGame(score);
      return;
    }
    if (settings.mode === 'autobus') startAutobusRound(round + 1, usedLetters);
    else startTriviaQuestion(round + 1);
  };

  if (phase === 'setup') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">🎯 {t('solo.title')}</h1>
        <p className="mt-2 text-center font-semibold text-muted">{t('solo.sub')}</p>
        <div className="card mt-6 p-5 sm:p-7">
          <h2 className="mb-4 text-lg font-black text-ink">{t('solo.pickMode')}</h2>
          <SettingsForm settings={settings} content={content} onChange={setSettings} />
          {best && (
            <p className="mt-4 rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
              ⭐ {t('solo.best')}: {best.score}
            </p>
          )}
          <button type="button" onClick={start} className="btn-primary mt-6 w-full text-lg">
            🚀 {t('solo.start')}
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'done') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <div className="card p-6 text-center sm:p-8" data-testid="final-results">
          <p className="text-5xl" aria-hidden="true">{newBest ? '🏆' : '🎯'}</p>
          <h1 className="mt-3 text-3xl font-black text-ink">{t('game.results')}</h1>
          {newBest && <p className="mt-2 text-xl font-black text-amber">🎉 {t('solo.newBest')}</p>}
          <p className="mt-4 text-2xl font-black text-ink">
            {t('solo.score')}: <span className="text-teal">{score}</span>
          </p>
          {best && <p className="mt-1 font-bold text-muted">{t('solo.best')}: {Math.max(best.score, score)}</p>}
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={start} className="btn-primary">{t('solo.playAgain')}</button>
            <button type="button" onClick={() => setPhase('setup')} className="btn-ghost">{t('solo.changeMode')}</button>
          </div>
        </div>
      </main>
    );
  }

  if (phase === 'autobus' && pack.kind === 'autobus') {
    const filled = pack.categories.filter((c) => isFilled(answers[c.id] ?? '')).length;
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-black text-muted">{t('game.round')} {round} {t('game.of')} {totalRounds}</p>
            <div className="flex items-center gap-2.5">
              <span className="font-bold text-muted">{t('game.letter')}</span>
              <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-teal text-4xl font-black text-[#06231f]">{letter}</span>
            </div>
            <span className="chip">{t('solo.score')}: {score}</span>
          </div>
          <div className="mt-4"><TimerBar endsAt={endsAt} totalSeconds={SOLO_AUTOBUS_SECONDS} /></div>
        </div>
        <div className="card mt-4 p-5 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {pack.categories.map((cat) => (
              <div key={cat.id}>
                <label htmlFor={`solo-${cat.id}`} className="mb-1.5 flex items-center gap-2 font-bold text-ink">
                  <span aria-hidden="true">{cat.emoji}</span>
                  <span dir="rtl">{cat.name}</span>
                  {isFilled(answers[cat.id] ?? '') && <span className="text-teal">✓</span>}
                </label>
                <input
                  id={`solo-${cat.id}`}
                  data-testid={`autobus-answer-${cat.id}`}
                  className="input"
                  dir="rtl"
                  placeholder={t('demo.placeholder')}
                  value={answers[cat.id] ?? ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                  autoComplete="off"
                />
              </div>
            ))}
          </div>
          <button type="button" onClick={scoreAutobus} className="btn-amber mt-5 w-full text-lg">
            🚌 {t('solo.finishRound')} ({filled}/{pack.categories.length})
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'autobus-reveal' && pack.kind === 'autobus') {
    const scored = scoreAutobusRound({ solo: answers }, pack.categories, letter);
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="card p-5 sm:p-6">
          <h2 className="text-2xl font-black text-ink">{t('game.reveal')} — {t('game.round')} {round} ({letter})</h2>
          <ul className="mt-4 flex flex-col gap-2">
            {pack.categories.map((cat) => {
              const verdict = scored.verdicts.solo?.[cat.id] ?? 'empty';
              const pts = scored.points.solo?.[cat.id] ?? 0;
              return (
                <li key={cat.id} className="flex items-center gap-3 rounded-xl bg-card2/70 px-3 py-2.5">
                  <span aria-hidden="true">{cat.emoji}</span>
                  <span className="w-28 shrink-0 font-bold text-muted" dir="rtl">{cat.name}</span>
                  <span className="flex-1 font-bold text-ink" dir="rtl">{answers[cat.id] || t('game.noAnswer')}</span>
                  <span className={`chip text-xs ${pts > 0 ? 'border-teal/50 text-teal' : 'border-coral/50 text-coral'}`}>
                    {verdict === 'unique' ? t('game.unique') : verdict === 'empty' ? t('game.empty') : t('game.wrongLetter')} · +{pts}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-center text-xl font-black text-ink">
            +{lastPoints} · {t('solo.score')}: <span className="text-teal">{score}</span>
          </p>
          <button type="button" data-testid="next-round" onClick={nextAfterReveal} className="btn-primary mt-5 w-full text-lg">
            {round >= totalRounds ? t('game.finish') : t('game.nextRound')}
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'trivia') {
    const question = questions[round - 1];
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <p className="font-black text-muted">{t('game.question')} {round} {t('game.of')} {totalRounds}</p>
            <span className="chip">{t('solo.score')}: {score}</span>
          </div>
          <h2 className="mt-3 text-2xl font-black leading-relaxed text-ink sm:text-3xl" dir="rtl">{question?.q}</h2>
          <div className="mt-4"><TimerBar endsAt={endsAt} totalSeconds={SOLO_TRIVIA_SECONDS} /></div>
        </div>
        <div className="card mt-4 p-5 sm:p-6">
          <label htmlFor="solo-trivia" className="mb-2 block font-bold text-ink">{t('game.yourAnswer')}</label>
          <input
            id="solo-trivia"
            data-testid="trivia-answer"
            className="input text-lg"
            dir="rtl"
            placeholder={t('demo.placeholder')}
            value={triviaAnswer}
            onChange={(e) => setTriviaAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') scoreTrivia();
            }}
            autoComplete="off"
          />
          {settings.wagerEnabled && (
            <div className="mt-5">
              <p className="mb-2 font-bold text-ink">🎲 {t('game.wagerQ')}</p>
              <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={t('game.wagerQ')}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={wager === n}
                    data-testid={`wager-${n}`}
                    onClick={() => setWager(n)}
                    className={`min-h-[48px] rounded-2xl border text-lg font-black ${wager === n ? 'border-amber bg-amber text-[#3a2503]' : 'border-line bg-card2 text-muted hover:text-ink'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" data-testid="submit-trivia" onClick={scoreTrivia} className="btn-primary mt-5 w-full text-lg">
            {t('game.submit')}
          </button>
        </div>
      </main>
    );
  }

  // trivia-reveal
  const question = questions[round - 1];
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="card p-5 text-center sm:p-7">
        <p className="text-5xl" aria-hidden="true">{lastCorrect ? '🎉' : '😅'}</p>
        <h2 className="mt-3 text-2xl font-black text-ink">{lastCorrect ? t('game.correct') : t('game.wrong')}</h2>
        <p className="mt-3 rounded-2xl bg-teal/10 px-4 py-3 text-lg font-black text-teal">
          {t('game.correctAnswer')}: <span dir="rtl">{question?.a}</span>
        </p>
        {question?.hint && <p className="mt-2 font-semibold text-muted" dir="rtl">{question.hint}</p>}
        <p className="mt-4 text-xl font-black text-ink">
          <span className={lastPoints >= 0 ? 'text-teal' : 'text-coral'}>{lastPoints >= 0 ? `+${lastPoints}` : lastPoints}</span>
          {' · '}{t('solo.score')}: {score}
        </p>
        <button type="button" data-testid="next-round" onClick={nextAfterReveal} className="btn-primary mt-5 w-full text-lg">
          {round >= totalRounds ? t('game.finish') : t('game.nextRound')}
        </button>
      </div>
    </main>
  );
}
