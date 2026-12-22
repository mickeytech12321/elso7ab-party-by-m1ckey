'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '@/lib/i18n';
import { bundledContent, findAutobusPack, findTriviaPack, loadContent, type PartyContent } from '@/lib/content';
import { checkTriviaAnswer, drawLetter, hueFromSeed, scoreAutobusRound, shuffle, triviaPoints } from '@/lib/engine';
import { isFilled } from '@/lib/normalize';
import { saveLocalMatch } from '@/lib/persistence';
import { Avatar } from '@/components/shared/Avatar';
import { Leaderboard } from '@/components/shared/Leaderboard';
import { SettingsForm } from '@/components/play/SettingsForm';
import { DEFAULT_SETTINGS, type RoomSettings } from '@/lib/protocol';
import type { TriviaQuestion } from '@/lib/types';

interface LocalPlayer {
  id: string;
  name: string;
  score: number;
}

type Phase = 'setup' | 'handoff' | 'answer' | 'reveal' | 'done';

export default function LocalPage() {
  const { t } = useLang();
  const [content, setContent] = useState<PartyContent>(() => bundledContent());
  const [settings, setSettings] = useState<RoomSettings>({ ...DEFAULT_SETTINGS });
  const [names, setNames] = useState<string[]>(['', '']);
  const [phase, setPhase] = useState<Phase>('setup');
  const [players, setPlayers] = useState<LocalPlayer[]>([]);
  const [round, setRound] = useState(0);
  const [letter, setLetter] = useState('م');
  const [usedLetters, setUsedLetters] = useState<string[]>([]);
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [autobusAnswers, setAutobusAnswers] = useState<Record<string, Record<string, string>>>({});
  const [triviaAnswers, setTriviaAnswers] = useState<Record<string, { answer: string; wager: number }>>({});
  const [currentAnswers, setCurrentAnswers] = useState<Record<string, string>>({});
  const [currentTrivia, setCurrentTrivia] = useState('');
  const [currentWager, setCurrentWager] = useState(5);
  const [overrides, setOverrides] = useState<Record<string, Record<string, boolean>>>({});
  const [triviaOverrides, setTriviaOverrides] = useState<Record<string, boolean>>({});
  const [setupError, setSetupError] = useState<string | null>(null);
  const savedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    loadContent().then((loaded) => {
      if (alive) setContent(loaded);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const autobusPack = useMemo(() => findAutobusPack(content, settings.packId), [content, settings.packId]);
  const totalRounds = settings.mode === 'trivia' ? questions.length || settings.rounds : settings.rounds;
  const currentPlayer = players[turnIndex];

  const startGame = () => {
    const clean = names.map((n) => n.trim()).filter(Boolean);
    if (clean.length < 2) {
      setSetupError(t('local.needTwo'));
      return;
    }
    if (clean.length > 6) {
      setSetupError(t('local.maxSix'));
      return;
    }
    setSetupError(null);
    const roster = clean.map((name, i) => ({ id: `local-${i + 1}`, name, score: 0 }));
    setPlayers(roster);
    savedRef.current = false;
    if (settings.mode === 'trivia') {
      const pack = findTriviaPack(content, settings.packId);
      setQuestions(shuffle(pack.questions).slice(0, settings.rounds));
    }
    beginRound(1, [], roster);
  };

  const beginRound = (roundIndex: number, used: string[], roster: LocalPlayer[]) => {
    setRound(roundIndex);
    setTurnIndex(0);
    setAutobusAnswers({});
    setTriviaAnswers({});
    setOverrides({});
    setTriviaOverrides({});
    if (settings.mode === 'autobus') {
      const nextLetter = drawLetter(settings.allLetters, used, Math.random, settings.letterLang ?? 'ar');
      setLetter(nextLetter);
      setUsedLetters([...used, nextLetter]);
    }
    setPlayers(roster);
    setPhase('handoff');
  };

  const beginTurn = () => {
    setCurrentAnswers({});
    setCurrentTrivia('');
    setCurrentWager(5);
    setPhase('answer');
  };

  const finishTurn = () => {
    if (!currentPlayer) return;
    if (settings.mode === 'autobus') {
      setAutobusAnswers((prev) => ({ ...prev, [currentPlayer.id]: { ...currentAnswers } }));
    } else {
      setTriviaAnswers((prev) => ({ ...prev, [currentPlayer.id]: { answer: currentTrivia.trim(), wager: settings.wagerEnabled ? currentWager : 1 } }));
    }
    if (turnIndex + 1 >= players.length) {
      applyScores();
      setPhase('reveal');
    } else {
      setTurnIndex(turnIndex + 1);
      setPhase('handoff');
    }
  };

  const computeDeltas = (
    autobus: Record<string, Record<string, string>>,
    trivia: Record<string, { answer: string; wager: number }>,
    autobusOv: Record<string, Record<string, boolean>>,
    triviaOv: Record<string, boolean>,
  ): Record<string, number> => {
    const deltas: Record<string, number> = {};
    if (settings.mode === 'autobus') {
      const scored = scoreAutobusRound(autobus, autobusPack.categories, letter, autobusOv);
      for (const p of players) deltas[p.id] = scored.totals[p.id] ?? 0;
    } else {
      const question = questions[round - 1];
      for (const p of players) {
        const sub = trivia[p.id] ?? { answer: '', wager: 1 };
        const correct = triviaOv[p.id] ?? (question ? checkTriviaAnswer(sub.answer, question) : false);
        deltas[p.id] = triviaPoints(correct, sub.wager, settings.wagerEnabled);
      }
    }
    return deltas;
  };

  const [appliedDeltas, setAppliedDeltas] = useState<Record<string, number>>({});

  const applyScores = () => {
    const autobus = settings.mode === 'autobus' && currentPlayer
      ? { ...autobusAnswers, [currentPlayer.id]: { ...currentAnswers } }
      : autobusAnswers;
    const trivia = settings.mode === 'trivia' && currentPlayer
      ? { ...triviaAnswers, [currentPlayer.id]: { answer: currentTrivia.trim(), wager: settings.wagerEnabled ? currentWager : 1 } }
      : triviaAnswers;
    const deltas = computeDeltas(autobus, trivia, overrides, triviaOverrides);
    setAppliedDeltas(deltas);
    setPlayers((prev) => prev.map((p) => ({ ...p, score: p.score + (deltas[p.id] ?? 0) })));
  };

  const reapplyWithOverrides = (
    autobusOv: Record<string, Record<string, boolean>>,
    triviaOv: Record<string, boolean>,
  ) => {
    const deltas = computeDeltas(autobusAnswers, triviaAnswers, autobusOv, triviaOv);
    setPlayers((prev) => prev.map((p) => ({ ...p, score: p.score + (deltas[p.id] ?? 0) - (appliedDeltas[p.id] ?? 0) })));
    setAppliedDeltas(deltas);
  };

  const toggleAutobusOverride = (playerId: string, categoryId: string, valid: boolean) => {
    const next = { ...overrides, [playerId]: { ...(overrides[playerId] ?? {}), [categoryId]: valid } };
    setOverrides(next);
    reapplyWithOverrides(next, triviaOverrides);
  };

  const toggleTriviaOverride = (playerId: string, valid: boolean) => {
    const next = { ...triviaOverrides, [playerId]: valid };
    setTriviaOverrides(next);
    reapplyWithOverrides(overrides, next);
  };

  const nextRound = () => {
    if (round >= totalRounds) {
      if (!savedRef.current) {
        savedRef.current = true;
        const sorted = [...players].sort((a, b) => b.score - a.score);
        saveLocalMatch({
          matchId: `local-${Date.now().toString(36)}`,
          mode: settings.mode,
          packId: settings.packId,
          finishedAt: Date.now(),
          players: players.map((p) => ({ id: p.id, displayName: p.name, score: p.score, isWinner: p.id === sorted[0]?.id })),
          winnerId: sorted[0]?.id ?? '',
          context: 'local',
        });
      }
      setPhase('done');
      return;
    }
    beginRound(round + 1, usedLetters, players);
  };

  if (phase === 'setup') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">📱 {t('local.title')}</h1>
        <p className="mt-2 text-center font-semibold text-muted">{t('local.sub')}</p>
        <div className="card mt-6 p-5 sm:p-7">
          <h2 className="mb-3 text-lg font-black text-ink">{t('local.addPlayers')}</h2>
          <div className="flex flex-col gap-2.5">
            {names.map((name, i) => (
              <div key={i} className="flex items-center gap-2">
                <Avatar name={name || `${i + 1}`} hue={hueFromSeed(name || `p${i}`)} size={40} />
                <input
                  className="input flex-1"
                  dir="auto"
                  aria-label={`${t('local.playerName')} ${i + 1}`}
                  placeholder={`${t('local.playerName')} ${i + 1}`}
                  value={name}
                  maxLength={20}
                  onChange={(e) => setNames((prev) => prev.map((n, j) => (j === i ? e.target.value : n)))}
                />
                {names.length > 2 && (
                  <button
                    type="button"
                    aria-label={t('local.remove')}
                    onClick={() => setNames((prev) => prev.filter((_, j) => j !== i))}
                    className="chip min-h-[44px] min-w-[44px] justify-center text-coral"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
          {names.length < 6 && (
            <button type="button" onClick={() => setNames((prev) => [...prev, ''])} className="btn-ghost mt-3 min-h-[44px] px-4 py-2">
              ➕ {t('local.add')}
            </button>
          )}
          {setupError && <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-4 py-2.5 text-center font-bold text-coral">{setupError}</p>}
          <div className="mt-6 border-t border-line pt-5">
            <SettingsForm settings={settings} content={content} onChange={setSettings} />
          </div>
          <button type="button" onClick={startGame} className="btn-primary mt-6 w-full text-lg">
            🚀 {t('local.startGame')}
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'handoff' && currentPlayer) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="card p-6 text-center sm:p-8">
          <p className="font-black text-muted">
            {settings.mode === 'autobus' ? `${t('game.round')} ${round} ${t('game.of')} ${totalRounds}` : `${t('game.question')} ${round} ${t('game.of')} ${totalRounds}`}
          </p>
          <p className="mt-6 text-xl font-bold text-muted">{t('local.passTo')}</p>
          <div className="mt-3 flex justify-center">
            <Avatar name={currentPlayer.name} hue={hueFromSeed(currentPlayer.name)} size={84} />
          </div>
          <h1 className="mt-3 text-4xl font-black text-ink">{currentPlayer.name}</h1>
          <p className="mt-2 font-semibold text-muted">🔒 {t('local.privateHint')}</p>
          <button type="button" onClick={beginTurn} className="btn-primary mt-6 w-full max-w-xs text-lg">
            ✋ {t('local.imReady')}
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'answer' && currentPlayer) {
    if (settings.mode === 'autobus') {
      const filled = autobusPack.categories.filter((c) => isFilled(currentAnswers[c.id] ?? '')).length;
      return (
        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <div className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-black text-ink">{currentPlayer.name} · {t('game.round')} {round}/{totalRounds}</p>
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-muted">{t('game.letter')}</span>
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-teal text-4xl font-black text-[#06231f]">{letter}</span>
              </div>
            </div>
          </div>
          <div className="card mt-4 p-5 sm:p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {autobusPack.categories.map((cat) => (
                <div key={cat.id}>
                  <label htmlFor={`local-${cat.id}`} className="mb-1.5 flex items-center gap-2 font-bold text-ink">
                    <span aria-hidden="true">{cat.emoji}</span>
                    <span dir="rtl">{cat.name}</span>
                    {isFilled(currentAnswers[cat.id] ?? '') && <span className="text-teal">✓</span>}
                  </label>
                  <input
                    id={`local-${cat.id}`}
                    data-testid={`autobus-answer-${cat.id}`}
                    className="input"
                    dir="rtl"
                    placeholder={t('demo.placeholder')}
                    value={currentAnswers[cat.id] ?? ''}
                    onChange={(e) => setCurrentAnswers((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                    autoComplete="off"
                  />
                </div>
              ))}
            </div>
            <button type="button" onClick={finishTurn} className="btn-amber mt-5 w-full text-lg">
              ✅ {t('local.done')} ({filled}/{autobusPack.categories.length})
            </button>
          </div>
        </main>
      );
    }
    const question = questions[round - 1];
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="card p-5 sm:p-6">
          <p className="font-black text-muted">{currentPlayer.name} · {t('game.question')} {round}/{totalRounds}</p>
          <h2 className="mt-3 text-2xl font-black leading-relaxed text-ink sm:text-3xl" dir="rtl">{question?.q}</h2>
        </div>
        <div className="card mt-4 p-5 sm:p-6">
          <label htmlFor="local-trivia" className="mb-2 block font-bold text-ink">{t('game.yourAnswer')}</label>
          <input
            id="local-trivia"
            data-testid="trivia-answer"
            className="input text-lg"
            dir="rtl"
            placeholder={t('demo.placeholder')}
            value={currentTrivia}
            onChange={(e) => setCurrentTrivia(e.target.value)}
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
                    aria-checked={currentWager === n}
                    data-testid={`wager-${n}`}
                    onClick={() => setCurrentWager(n)}
                    className={`min-h-[48px] rounded-2xl border text-lg font-black ${currentWager === n ? 'border-amber bg-amber text-[#3a2503]' : 'border-line bg-card2 text-muted hover:text-ink'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="button" data-testid="submit-trivia" onClick={finishTurn} className="btn-primary mt-5 w-full text-lg">
            ✅ {t('local.done')}
          </button>
        </div>
      </main>
    );
  }

  if (phase === 'reveal') {
    const question = questions[round - 1];
    const scored = settings.mode === 'autobus'
      ? scoreAutobusRound(autobusAnswers, autobusPack.categories, letter, overrides)
      : null;
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="card p-5 sm:p-6">
          <h2 className="text-2xl font-black text-ink">
            {t('game.reveal')} — {settings.mode === 'autobus' ? `${t('game.round')} ${round} (${letter})` : `${t('game.question')} ${round}`}
          </h2>
          <p className="mt-2 font-semibold text-muted">{t('local.everyoneDone')}</p>
          {settings.mode === 'trivia' && question && (
            <p className="mt-3 rounded-2xl bg-teal/10 px-4 py-3 text-center text-lg font-black text-teal">
              {t('game.correctAnswer')}: <span dir="rtl">{question.a}</span>
            </p>
          )}
          <p className="mt-3 rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
            👑 {t('game.hostOverrideHint')}
          </p>
          {settings.mode === 'autobus' && scored ? (
            <div className="mt-5 flex flex-col gap-5">
              {autobusPack.categories.map((cat) => (
                <div key={cat.id}>
                  <h3 className="mb-2 font-black text-ink"><span aria-hidden="true">{cat.emoji}</span> <span dir="rtl">{cat.name}</span></h3>
                  <ul className="flex flex-col gap-1.5">
                    {players.map((player) => {
                      const verdict = scored.verdicts[player.id]?.[cat.id] ?? 'empty';
                      const pts = scored.points[player.id]?.[cat.id] ?? 0;
                      const valid = verdict === 'unique' || verdict === 'duplicate';
                      return (
                        <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2">
                          <Avatar name={player.name} hue={hueFromSeed(player.name)} size={30} />
                          <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.name}</span>
                          <button
                            type="button"
                            data-testid="host-override"
                            data-player-id={player.id}
                            data-category-id={cat.id}
                            onClick={() => toggleAutobusOverride(player.id, cat.id, !valid)}
                            className="min-h-[40px] flex-1 rounded-lg px-2 text-start font-bold text-ink underline decoration-dotted underline-offset-4 hover:bg-card"
                            dir="rtl"
                          >
                            {autobusAnswers[player.id]?.[cat.id] || t('game.noAnswer')}
                          </button>
                          <span className={`chip text-xs ${pts === 10 ? 'border-teal/50 text-teal' : pts === 5 ? 'border-amber/50 text-amber' : 'border-coral/50 text-coral'}`}>
                            {verdict === 'unique' ? t('game.unique') : verdict === 'duplicate' ? t('game.duplicate') : verdict === 'empty' ? t('game.empty') : t('game.wrongLetter')} · {pts}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="mt-5 flex flex-col gap-2">
              {players.map((player) => {
                const sub = triviaAnswers[player.id] ?? { answer: '', wager: 1 };
                const correct = triviaOverrides[player.id] ?? (question ? checkTriviaAnswer(sub.answer, question) : false);
                const delta = triviaPoints(correct, sub.wager, settings.wagerEnabled);
                return (
                  <li key={player.id} className="flex items-center gap-2.5 rounded-xl bg-card2/70 px-3 py-2.5">
                    <Avatar name={player.name} hue={hueFromSeed(player.name)} size={34} />
                    <span className="w-24 shrink-0 truncate text-sm font-bold text-muted">{player.name}</span>
                    <button
                      type="button"
                      data-testid="host-override"
                      data-player-id={player.id}
                      onClick={() => toggleTriviaOverride(player.id, !correct)}
                      className="min-h-[40px] flex-1 rounded-lg px-2 text-start font-bold text-ink underline decoration-dotted underline-offset-4 hover:bg-card"
                      dir="rtl"
                    >
                      {sub.answer || t('game.noAnswer')}
                    </button>
                    <span className="chip text-xs">{t('game.wagerLabel')}: {sub.wager}</span>
                    <span className={`chip text-xs ${correct ? 'border-teal/50 text-teal' : 'border-coral/50 text-coral'}`}>
                      {correct ? t('game.correct') : t('game.wrong')} · {delta > 0 ? `+${delta}` : delta}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="mt-4">
          <Leaderboard entries={players.map((p) => ({ playerId: p.id, displayName: p.name, score: p.score, hue: hueFromSeed(p.name), delta: appliedDeltas[p.id] }))} />
        </div>
        <button type="button" data-testid="next-round" onClick={nextRound} className="btn-primary mt-4 w-full text-lg">
          {round >= totalRounds ? `🏆 ${t('game.finish')}` : `➡️ ${t('local.nextRound')}`}
        </button>
      </main>
    );
  }

  // done
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="card p-6 text-center sm:p-8" data-testid="final-results">
        <p className="text-5xl" aria-hidden="true">🏆</p>
        <h1 className="mt-3 text-3xl font-black text-ink">{t('local.results')}</h1>
        {sorted[0] && <p className="mt-2 text-xl font-black text-amber">{t('game.winner')}: {sorted[0].name} 🎉</p>}
      </div>
      <div className="mt-4">
        <Leaderboard entries={sorted.map((p) => ({ playerId: p.id, displayName: p.name, score: p.score, hue: hueFromSeed(p.name) }))} />
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button type="button" data-testid="rematch" onClick={() => {
          const roster = players.map((p) => ({ ...p, score: 0 }));
          savedRef.current = false;
          if (settings.mode === 'trivia') {
            const pack = findTriviaPack(content, settings.packId);
            setQuestions(shuffle(pack.questions).slice(0, settings.rounds));
          }
          beginRound(1, [], roster);
        }} className="btn-primary flex-1 text-lg">
          🔄 {t('local.playAgain')}
        </button>
        <button type="button" onClick={() => setPhase('setup')} className="btn-ghost flex-1">
          ⚙️ {t('game.changeSettings')}
        </button>
      </div>
    </main>
  );
}
