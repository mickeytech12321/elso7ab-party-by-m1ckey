'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLang } from '@/lib/i18n';
import { useAuth } from '@/lib/auth-context';
import { bundledContent, loadContent, type PartyContent } from '@/lib/content';
import { DEFAULT_SETTINGS, type RoomSettings, type RoomState } from '@/lib/protocol';
import { createTransport, TransportError, type RealtimeTransport } from '@/lib/transport';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/room-code';
import {
  centralLoginUrl,
  clearCentralRedirect,
  clearPendingJoin,
  markCentralRedirect,
  readPendingJoin,
  savePendingJoin,
} from '@/lib/central-auth';
import { useCentralLoginUrl } from '@/lib/use-central-login-url';
import { loadDisplayName, saveDisplayName, saveLocalMatch } from '@/lib/persistence';
import { SettingsForm } from '@/components/play/SettingsForm';
import { LobbyView } from '@/components/play/LobbyView';
import { AutobusRoundView } from '@/components/play/AutobusRoundView';
import { TriviaRoundView } from '@/components/play/TriviaRoundView';
import { RevealView } from '@/components/play/RevealView';
import { ResultsView } from '@/components/play/ResultsView';
import { WaitingView } from '@/components/play/WaitingView';
import {
  TurnstileWidget,
  type CaptchaStatus,
} from '@/components/play/TurnstileWidget';
import { PROFILE_PORTRAIT_IDS, profilePortraitUrl } from '@/lib/avatars';
import {
  clearGuestSession,
  GuestError,
  loadGuestSession,
} from '@/lib/guest';

type Screen = 'entry' | 'room' | 'full' | 'closed' | 'kicked';

const ACTIVE_ROOM_KEY = 'elso7ab-active-room';

function PlayInner() {
  const { t, lang } = useLang();
  const { user, loading, configured } = useAuth();
  const searchParams = useSearchParams();

  // Invite deep link (QR scan / shared link): ?join=CODE (legacy ?code= too).
  const deepLinkRaw = searchParams.get('join') ?? searchParams.get('code') ?? '';
  const deepLinkCode = normalizeRoomCode(deepLinkRaw);
  const hasDeepLink = deepLinkRaw.trim().length > 0;
  // Signed guest invite from the host QR/link (?invite=...). With it, a
  // signed-out friend joins by name only — no central-login redirect.
  const inviteToken = searchParams.get('invite') ?? '';
  const hasInvite = inviteToken.length > 20 && isValidRoomCode(deepLinkCode);

  const [content, setContent] = useState<PartyContent>(() => bundledContent());
  const [screen, setScreen] = useState<Screen>('entry');
  const [tab, setTab] = useState<'create' | 'join'>(() =>
    searchParams.get('join') || searchParams.get('code') ? 'join' : 'create',
  );
  const [settings, setSettings] = useState<RoomSettings>(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'trivia') return { ...DEFAULT_SETTINGS, mode: 'trivia', packId: 'trivia-general', rounds: 10 };
    return { ...DEFAULT_SETTINGS };
  });
  const [displayName, setDisplayName] = useState('');
  const [joinCode, setJoinCode] = useState(() =>
    normalizeRoomCode(searchParams.get('join') ?? searchParams.get('code') ?? ''),
  );
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [closedReason, setClosedReason] = useState<string>('');
  const [joinPhase, setJoinPhase] = useState<string | null>(null);
  const [justJoined, setJustJoined] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestAvatar, setGuestAvatar] = useState<string>(PROFILE_PORTRAIT_IDS[0]);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Hidden-captcha status line (Mickey, 2026-12-24): the check starts as
  // soon as the guest screen opens, typing never waits on it, and the
  // join button only enables once verified.
  const [captchaStatus, setCaptchaStatus] = useState<CaptchaStatus>('checking');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [guestBusy, setGuestBusy] = useState(false);
  const [inRoomAsGuest, setInRoomAsGuest] = useState(false);
  const [kickedCode, setKickedCode] = useState('');
  const prevStatusRef = useRef<string | null>(null);
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem('elso7ab-guest-form');
      if (!raw) return;
      const saved = JSON.parse(raw) as { name?: string; avatar?: string; code?: string };
      if (saved.name) setGuestName(saved.name);
      if (saved.code && !searchParams.get('join') && !searchParams.get('code')) {
        setJoinCode(normalizeRoomCode(saved.code));
      }
      if (saved.avatar && PROFILE_PORTRAIT_IDS.includes(saved.avatar as never)) {
        setGuestAvatar(saved.avatar);
      }
    } catch {
      // storage unavailable; the form just starts empty
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        'elso7ab-guest-form',
        JSON.stringify({ name: guestName, avatar: guestAvatar, code: joinCode }),
      );
    } catch {
      // ignore
    }
  }, [guestName, guestAvatar, joinCode]);

  const transportRef = useRef<RealtimeTransport | null>(null);
  const [transport, setTransport] = useState<RealtimeTransport | null>(null);
  const savedMatchRef = useRef<string>('');
  const fullRetryRef = useRef<number | null>(null);
  const displayNameRef = useRef('');
  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const deepLinkInvalid = hasDeepLink && !isValidRoomCode(deepLinkCode);
  const shownError = error ?? (deepLinkInvalid ? t('room.notFound') : null);

  const isDemo = !configured;

  // Central-login CTA for the signed-out entry screen; a deep link keeps
  // its room code through the round trip.
  const signInReturnPath = isValidRoomCode(deepLinkCode)
    ? `/play?join=${deepLinkCode}`
    : '/play';
  const centralSignInHref = useCentralLoginUrl(lang, signInReturnPath);

  // Signed-out visitors are never thrown to forced login (Mickey,
  // 2026-12-25): the play page opens on the guest form — join by room
  // code (or the QR invite when present), creating stays locked.

  useEffect(() => {
    let alive = true;
    loadContent().then((loaded) => {
      if (alive) setContent(loaded);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const saved = loadDisplayName();
      if (saved) setDisplayName(saved);
      else if (user?.displayName) setDisplayName(user.displayName);
    }, 0);
    return () => window.clearTimeout(id);
  }, [user?.displayName]);

  const getTransport = useCallback((): RealtimeTransport => {
    if (!transportRef.current) {
      const transport = createTransport();
      transport.onMessage((msg) => {
        if (msg.type === 'room-state') {
          setRoomState(msg.payload.state);
          if (msg.payload.state.phase === 'closed') {
            window.sessionStorage.removeItem(ACTIVE_ROOM_KEY);
            setClosedReason(msg.payload.state.closedReason ?? '');
            setScreen('closed');
          } else {
            // Remember the room so a page refresh rejoins the same seat.
            window.sessionStorage.setItem(ACTIVE_ROOM_KEY, msg.payload.state.code);
            // We're in — the invite deep link has done its job.
            clearPendingJoin();
            clearCentralRedirect();
            setScreen('room');
          }
          if (msg.payload.state.phase === 'finished' && transport.kind === 'mock') {
            const state = msg.payload.state;
            if (savedMatchRef.current !== state.matchId) {
              savedMatchRef.current = state.matchId;
              saveLocalMatch({
                matchId: state.matchId,
                mode: state.settings.mode,
                packId: state.settings.packId,
                finishedAt: Date.now(),
                players: state.players.map((p) => ({
                  id: p.id,
                  displayName: p.displayName,
                  score: p.score,
                  isWinner: p.id === state.winnerId,
                })),
                winnerId: state.winnerId ?? '',
                context: 'online-mock',
              });
            }
          }
        } else if (msg.type === 'error') {
          const code = String(msg.payload.code);
          if (code === 'ROOM_FULL' || code === 'SERVICE_BUSY') {
            setScreen('full');
          } else if (code === 'ROOM_CLOSED' || code === 'ROOM_NOT_FOUND') {
            clearPendingJoin();
            setClosedReason(code);
            setScreen('closed');
          } else if (code === 'KICKED') {
            // Kick is removal only (Mickey): show a card with a rejoin
            // CTA back into the same room, account or guest.
            const code2 = normalizeRoomCode(
              window.sessionStorage.getItem(ACTIVE_ROOM_KEY) ?? '',
            );
            clearGuestSession();
            window.sessionStorage.removeItem(ACTIVE_ROOM_KEY);
            setInRoomAsGuest(false);
            setRoomState(null);
            setError(null);
            if (isValidRoomCode(code2)) {
              setKickedCode(code2);
              setJoinCode(code2);
            }
            setScreen('kicked');
          } else if (code === 'UNAUTHORIZED') {
            if (loadGuestSession()) {
              clearGuestSession();
              setInRoomAsGuest(false);
              setError('guest.needInvite');
              setScreen('entry');
              return;
            }
            // Session expired mid-flight: sign in centrally and come back
            // to the same room when we know it.
            const known =
              readPendingJoin() ??
              normalizeRoomCode(window.sessionStorage.getItem(ACTIVE_ROOM_KEY) ?? '');
            if (isValidRoomCode(known)) {
              savePendingJoin(known);
              markCentralRedirect(known);
              window.location.replace(centralLoginUrl(langRef.current, `/play?join=${known}`));
            } else {
              window.location.replace(centralLoginUrl(langRef.current, '/play'));
            }
          }
        }
      });
      transportRef.current = transport;
      setTransport(transport);
    }
    return transportRef.current;
  }, [setRoomState, setClosedReason, setScreen, setTransport, setInRoomAsGuest, setError, setKickedCode, setJoinCode]);

  useEffect(() => {
    return () => {
      transportRef.current?.disconnect();
      transportRef.current = null;
      if (fullRetryRef.current !== null) window.clearInterval(fullRetryRef.current);
    };
  }, []);

  const effectiveName = useCallback((): string => {
    const name = displayNameRef.current.trim() || user?.displayName || 'لاعب';
    saveDisplayName(name);
    return name;
  }, [user?.displayName]);

  const handleCreate = async () => {
    setBusy('create');
    setError(null);
    try {
      await getTransport().createRoom(settings, effectiveName());
    } catch (err) {
      setError(err instanceof TransportError ? err.message : t('common.error'));
    } finally {
      setBusy(null);
    }
  };

  const attemptJoin = useCallback(async (code: string, silent = false): Promise<boolean> => {
    try {
      await getTransport().joinRoom(code, effectiveName());
      return true;
    } catch (err) {
      if (err instanceof TransportError && (err.code === 'ROOM_FULL' || err.code === 'SERVICE_BUSY')) {
        if (!silent) setScreen('full');
        return false;
      }
      if (err instanceof TransportError && err.code === 'ROOM_NOT_FOUND') {
        window.sessionStorage.removeItem(ACTIVE_ROOM_KEY);
        clearPendingJoin();
        if (!silent) setError(t('room.notFound'));
        return false;
      }
      if (!silent) setError(err instanceof Error ? err.message : t('common.error'));
      return false;
    }
  }, [effectiveName, getTransport, t, setError, setScreen]);

  const handleJoin = async () => {
    const code = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) {
      setError(t('room.notFound'));
      return;
    }
    setBusy('join');
    setError(null);
    try {
      const check = await getTransport().checkRoom(code);
      if (check.full) {
        setScreen('full');
        return;
      }
      await attemptJoin(code);
    } catch (err) {
      if (err instanceof TransportError && err.code === 'ROOM_NOT_FOUND') {
        clearPendingJoin();
        setError(t('room.notFound'));
      } else if (err instanceof TransportError && (err.code === 'ROOM_FULL' || err.code === 'SERVICE_BUSY')) setScreen('full');
      else setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(null);
    }
  };

  // Background retry while the room is full (no visible queue).
  useEffect(() => {
    if (screen !== 'full') return;
    const code = normalizeRoomCode(joinCode);
    const retry = async () => {
      try {
        const check = await getTransport().checkRoom(code);
        if (!check.full) await attemptJoin(code);
      } catch {
        // keep retrying silently
      }
    };
    fullRetryRef.current = window.setInterval(() => void retry(), 5000);
    return () => {
      if (fullRetryRef.current !== null) window.clearInterval(fullRetryRef.current);
    };
  }, [screen, joinCode, attemptJoin, getTransport]);

  const handleGuestJoin = async () => {
    const name = guestName.trim();
    const code = hasInvite ? deepLinkCode : normalizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) {
      setError(t('guest.needCode'));
      return;
    }
    if (name.length < 2) {
      setError(t('guest.needName'));
      return;
    }
    if (!turnstileToken && configured) {
      setError(t('guest.needVerify'));
      return;
    }
    setGuestBusy(true);
    setError(null);
    try {
      await getTransport().joinAsGuest({
        code,
        name,
        avatarSeed: guestAvatar,
        invite: hasInvite ? inviteToken : undefined,
        turnstileToken: turnstileToken ?? '',
      });
      saveDisplayName(name);
      setInRoomAsGuest(true);
    } catch (err) {
      setTurnstileReset((n) => n + 1);
      if (err instanceof GuestError || err instanceof TransportError) {
        if (err.code === 'RATE_LIMITED') {
          // Worker message is hardcoded Arabic; localize client-side.
          setError(t('guest.rateLimited'));
        } else if (
          !hasInvite &&
          err.code !== 'NAME_INVALID' &&
          err.code !== 'CAPTCHA_FAILED'
        ) {
          // Code-only entry is anti-enumeration: one generic message,
          // never reveal not-found vs closed vs full vs other. Name /
          // captcha errors are about the user's own input, so they stay.
          setError(t('guest.codeJoinFailed'));
        } else if (err.code === 'ROOM_FULL' || err.code === 'SERVICE_BUSY') setScreen('full');
        else if (err.code === 'ROOM_NOT_FOUND') setError(t('room.notFound'));
        else setError(err.message);
      } else {
        setError(hasInvite ? t('common.error') : t('guest.codeJoinFailed'));
      }
    } finally {
      setGuestBusy(false);
    }
  };

  // Guest refresh: rejoin the same seat with the tab's guest token.
  const guestRejoinAttemptedRef = useRef(false);
  useEffect(() => {
    if (!configured || loading || user || guestRejoinAttemptedRef.current) return;
    const session = loadGuestSession();
    if (!session) return;
    if (hasDeepLink && session.code !== deepLinkCode) return;
    guestRejoinAttemptedRef.current = true;
    const id = window.setTimeout(() => {
      setJoinCode(session.code);
      setInRoomAsGuest(true);
      void getTransport().rejoinAsGuest(session).catch(() => {
        clearGuestSession();
        setInRoomAsGuest(false);
      });
    }, 0);
    return () => window.clearTimeout(id);
  }, [configured, loading, user, hasDeepLink, deepLinkCode, getTransport]);

  const leaveRoom = useCallback(() => {
    clearGuestSession();
    setInRoomAsGuest(false);
    window.sessionStorage.removeItem(ACTIVE_ROOM_KEY);
    transportRef.current?.send({ type: 'leave', payload: {} });
    transportRef.current?.disconnect();
    transportRef.current = null;
    setTransport(null);
    setRoomState(null);
    setScreen('entry');
  }, [setTransport, setRoomState, setScreen, setInRoomAsGuest]);

  // Invite deep link / pending join: once signed in, go straight into the
  // room (scanning into a running match lands in the waiting state and
  // activates next round — server-side). Otherwise, after a refresh,
  // silently rejoin the room this tab was in (the server restores the
  // seat, score and submissions for reconnecting players).
  const autoJoinAttemptedRef = useRef(false);
  useEffect(() => {
    if (!configured || loading || !user || autoJoinAttemptedRef.current) return;
    autoJoinAttemptedRef.current = true;
    if (hasDeepLink && !isValidRoomCode(deepLinkCode)) {
      clearPendingJoin();
      return;
    }
    const invite = isValidRoomCode(deepLinkCode) ? deepLinkCode : readPendingJoin();
    if (invite) {
      setJoinCode(invite);
      setTab('join');
      void (async () => {
        try {
          const check = await getTransport().checkRoom(invite);
          if (check.full) {
            setScreen('full');
            return;
          }
        } catch (err) {
          if (err instanceof TransportError && err.code === 'ROOM_NOT_FOUND') {
            clearPendingJoin();
            setError(t('room.notFound'));
            return;
          }
          if (
            err instanceof TransportError &&
            (err.code === 'ROOM_FULL' || err.code === 'SERVICE_BUSY')
          ) {
            setScreen('full');
            return;
          }
          // fall through to the join attempt for a definitive answer
        }
        await attemptJoin(invite);
      })();
      return;
    }
    const saved = normalizeRoomCode(window.sessionStorage.getItem(ACTIVE_ROOM_KEY) ?? '');
    if (!isValidRoomCode(saved)) return;
    setJoinCode(saved);
    void attemptJoin(saved, true);
  }, [configured, loading, user, hasDeepLink, deepLinkCode, attemptJoin, getTransport, t]);

  // Celebrate the waiting -> active transition when the next round starts.
  useEffect(() => {
    const self = roomState?.players.find((p) => p.id === roomState.selfId);
    const status = self?.status ?? null;
    if (prevStatusRef.current === 'waiting' && status === 'active') {
      setJustJoined(true);
      const id = window.setTimeout(() => setJustJoined(false), 5000);
      prevStatusRef.current = status;
      return () => window.clearTimeout(id);
    }
    prevStatusRef.current = status;
  }, [roomState]);

  // Hint on the join tab when the typed code belongs to a match in progress.
  useEffect(() => {
    if (tab !== 'join' || screen !== 'entry') return;
    const code = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) { setJoinPhase(null); return; }
    let alive = true;
    const id = window.setTimeout(() => {
      getTransport().checkRoom(code)
        .then((check) => { if (alive) setJoinPhase(check.phase); })
        .catch(() => { if (alive) setJoinPhase(null); });
    }, 400);
    return () => { alive = false; window.clearTimeout(id); };
  }, [tab, screen, joinCode, getTransport]);

  if (configured && loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="font-bold text-muted">{t('common.loading')}</p>
      </main>
    );
  }

  if (screen === 'kicked') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="card animate-pop p-6 text-center sm:p-8" data-testid="kicked-card">
          <p className="text-5xl" aria-hidden="true">👋</p>
          <h1 className="mt-3 text-3xl font-black text-ink">{t('guest.kicked')}</h1>
          <p className="mx-auto mt-3 max-w-md font-semibold leading-relaxed text-muted">{t('guest.kickedSub')}</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              data-testid="kicked-rejoin"
              onClick={() => {
                setError(null);
                setScreen('entry');
                // Signed-in: rejoin directly. Guest: the guest form
                // reopens with code/name/avatar kept, fresh captcha.
                if (user && isValidRoomCode(kickedCode)) {
                  setTab('join');
                  void attemptJoin(kickedCode);
                }
              }}
              className="btn-primary text-lg"
            >
              🎟️ {t('guest.rejoin')}
            </button>
            <Link href="/solo" className="btn-ghost">{t('play.soloLink')}</Link>
            <Link href="/local" className="btn-ghost">{t('play.localLink')}</Link>
          </div>
          <button type="button" onClick={() => setScreen('entry')} className="mt-4 font-bold text-muted underline underline-offset-4 hover:text-ink">
            {t('room.backToPlay')}
          </button>
        </div>
      </main>
    );
  }

  if (screen === 'full') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="card p-6 text-center sm:p-8" data-testid="room-full">
          <p className="text-5xl" aria-hidden="true">🚌💨</p>
          <h1 className="mt-3 text-3xl font-black text-ink">{t('room.full.title')}</h1>
          <p className="mx-auto mt-3 max-w-md font-semibold leading-relaxed text-muted">{t('room.full.desc')}</p>
          <p className="animate-pulse-soft mt-4 font-bold text-teal">{t('room.reconnecting')}</p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button type="button" onClick={() => void handleJoin()} className="btn-primary">
              {t('room.full.retry')}
            </button>
            <Link href="/solo" className="btn-ghost">{t('play.soloLink')}</Link>
            <Link href="/local" className="btn-ghost">{t('play.localLink')}</Link>
          </div>
          <button type="button" onClick={() => setScreen('entry')} className="mt-4 font-bold text-muted underline underline-offset-4 hover:text-ink">
            {t('room.backToPlay')}
          </button>
        </div>
      </main>
    );
  }

  if (screen === 'closed') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="card p-6 text-center sm:p-8">
          <p className="text-5xl" aria-hidden="true">🚪</p>
          <h1 className="mt-3 text-3xl font-black text-ink">{t('room.closed')}</h1>
          <p className="mt-3 font-semibold text-muted">
            {closedReason === 'host-left' ? t('room.hostLeft') : t('room.notFound')}
          </p>
          <button type="button" onClick={() => setScreen('entry')} className="btn-primary mt-6">
            {t('room.backToPlay')}
          </button>
        </div>
      </main>
    );
  }

  if (screen === 'room' && roomState && transport) {
    const selfPlayer = roomState.players.find((p) => p.id === roomState.selfId);
    const selfWaiting = selfPlayer?.status === 'waiting';
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {justJoined && !selfWaiting && (
          <p data-testid="joined-play-banner" className="animate-pop mb-4 rounded-2xl bg-teal/15 px-4 py-3 text-center text-lg font-black text-teal">
            {t('game.joinedPlay')}
          </p>
        )}
        {selfWaiting && roomState.phase !== 'lobby' && roomState.phase !== 'closed' && roomState.phase !== 'judging' && (
          <WaitingView state={roomState} onLeave={leaveRoom} />
        )}
        {!selfWaiting && roomState.phase === 'lobby' && (
          <LobbyView
            state={roomState}
            content={content}
            onReady={(ready) => transport.send({ type: 'ready', payload: { ready } })}
            onStart={() => transport.send({ type: 'start-game', payload: {} })}
            onUpdateSettings={(next) => transport.send({ type: 'update-settings', payload: { settings: next } })}
            onLeave={leaveRoom}
            onKick={(playerId) => transport.send({ type: 'kick-player', payload: { playerId } })}
          />
        )}
        {!selfWaiting && (roomState.phase === 'playing' || roomState.phase === 'grace') && roomState.settings.mode === 'autobus' && (
          <AutobusRoundView
            state={roomState}
            onSubmitAnswers={(answers) => transport.send({ type: 'submit-answers', payload: { answers } })}
            onPressComplete={() => transport.send({ type: 'press-complete', payload: {} })}
          />
        )}
        {!selfWaiting && roomState.phase === 'playing' && roomState.settings.mode === 'trivia' && (
          <TriviaRoundView
            state={roomState}
            onSubmit={(answer, wager) => transport.send({ type: 'submit-answer', payload: { answer, wager } })}
          />
        )}
        {roomState.phase === 'judging' && (
          <div data-testid="judging-view" className="card animate-pop p-10 text-center" role="status" aria-live="polite">
            <div className="relative mx-auto h-20 w-20" aria-hidden="true">
              <div className="absolute inset-0 rounded-full border-4 border-teal/20" />
              <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-teal border-r-amber" />
              <p className="absolute inset-0 flex items-center justify-center text-3xl">🤖</p>
            </div>
            <h2 className="mt-5 text-2xl font-black text-ink">{t('game.judging')}</h2>
            <p className="mt-2 font-bold text-muted">{t('game.judgingDesc')}</p>
          </div>
        )}
        {!selfWaiting && roomState.phase === 'reveal' && (
          <RevealView
            state={roomState}
            onOverride={(playerId, categoryId, valid) =>
              transport.send({ type: 'host-override', payload: { playerId, categoryId, valid } })}
            onNextRound={() => transport.send({ type: 'next-round', payload: {} })}
          />
        )}
        {!selfWaiting && roomState.phase === 'finished' && (
          <ResultsView
            state={roomState}
            onRematch={() => transport.send({ type: 'rematch', payload: {} })}
            onChangeSettings={leaveRoom}
            onLeave={leaveRoom}
          />
        )}
      </main>
    );
  }

  // Signed out (Mickey, 2026-12-25): never thrown to forced login. The
  // play page opens on the guest form — «ادخل بكود الروم» with code +
  // name + avatar (the QR/link invite skips the code field), same
  // hidden-captcha protections. Creating a room is blurred/locked
  // («لإنشاء روم سجل دخول») until signed in. Solo/local stay free below.
  if (configured && !user && !inRoomAsGuest) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">{hasInvite ? t('guest.title') : t('guest.codeTitle')}</h1>
        <p className="mt-2 text-center font-semibold text-muted">{hasInvite ? t('guest.sub') : t('guest.codeSub')}</p>
        <div className="card animate-pop mt-6 p-6 sm:p-8" data-testid="guest-join-card">
          {hasInvite ? (
            <p className="text-center font-bold text-muted">
              {t('lobby.code')}{' '}
              <span className="text-xl font-black tracking-[0.2em] text-teal" dir="ltr">{deepLinkCode}</span>
            </p>
          ) : (
            <>
              <label htmlFor="guest-code" className="mb-2 block font-bold text-ink">{t('guest.code')}</label>
              <input
                id="guest-code"
                data-testid="guest-code-input"
                className="input text-center text-3xl font-black tracking-[0.3em]"
                dir="ltr"
                value={joinCode}
                onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                placeholder={t('play.codePlaceholder')}
                maxLength={6}
                autoComplete="off"
                autoCapitalize="characters"
              />
              <p className="mt-1.5 text-sm font-semibold text-muted">{t('play.codeHint')}</p>
            </>
          )}
          <label htmlFor="guest-name" className="mb-2 mt-5 block font-bold text-ink">{t('guest.name')}</label>
          <input
            id="guest-name"
            data-testid="guest-name-input"
            className="input"
            dir="auto"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder={t('guest.namePlaceholder')}
            maxLength={24}
            autoComplete="nickname"
            aria-describedby="guest-name-hint"
          />
          <p
            id="guest-name-hint"
            data-testid="guest-name-hint"
            aria-live="polite"
            className={`mt-1.5 flex items-center justify-between text-sm font-semibold ${
              guestName.trim().length < 2 ? 'text-amber' : 'text-muted'
            }`}
          >
            <span>{guestName.trim().length < 2 ? t('guest.nameHint') : ''}</span>
            <span dir="ltr">{guestName.length}/24</span>
          </p>
          <p className="mb-2 mt-5 font-bold text-ink">{t('guest.avatar')}</p>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={t('guest.avatar')}>
            {PROFILE_PORTRAIT_IDS.map((seed) => (
              <button
                key={seed}
                type="button"
                role="radio"
                aria-checked={guestAvatar === seed}
                data-testid={`guest-avatar-${seed}`}
                onClick={() => setGuestAvatar(seed)}
                className={`rounded-full p-0.5 transition-transform ${guestAvatar === seed ? 'ring-4 ring-teal scale-110' : 'ring-1 ring-line opacity-80'}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={profilePortraitUrl(seed) ?? ''} alt="" width={52} height={52} className="h-[52px] w-[52px] rounded-full object-cover" />
              </button>
            ))}
          </div>
          {shownError && (
            <p role="alert" className="mt-4 rounded-2xl bg-coral/10 px-4 py-3 text-center font-bold text-coral">
              {shownError.startsWith('guest.') ? t(shownError as never) : shownError}
            </p>
          )}
          <div
            role="status"
            aria-live="polite"
            data-testid="guest-captcha-status"
            data-status={captchaStatus}
            className={`mt-4 rounded-2xl px-4 py-3 text-center font-bold ${
              captchaStatus === 'verified'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : captchaStatus === 'failed'
                  ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                  : 'bg-amber-400/20 text-amber-800 dark:text-amber-200'
            }`}
          >
            {captchaStatus === 'verified'
              ? `✅ ${t('guest.captchaVerified')}`
              : captchaStatus === 'failed'
                ? `⛔ ${t('guest.captchaFailed')}`
                : `⏳ ${t('guest.captchaChecking')}`}
            {captchaStatus === 'failed' && (
              <span className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
                <button
                  type="button"
                  data-testid="guest-captcha-retry"
                  onClick={() => setTurnstileReset((n) => n + 1)}
                  className="btn-ghost"
                >
                  🔁 {t('guest.captchaRetry')}
                </button>
                <button
                  type="button"
                  data-testid="guest-captcha-reload"
                  onClick={() => window.location.reload()}
                  className="btn-ghost"
                >
                  ↻ {t('guest.captchaReload')}
                </button>
              </span>
            )}
          </div>
          <div className="mt-4">
            <TurnstileWidget
              onToken={setTurnstileToken}
              onStatus={setCaptchaStatus}
              resetKey={turnstileReset}
            />
          </div>
          <button
            type="button"
            data-testid="guest-join"
            onClick={() => void handleGuestJoin()}
            disabled={guestBusy || captchaStatus !== 'verified' || guestName.trim().length < 2 || (!hasInvite && !isValidRoomCode(normalizeRoomCode(joinCode)))}
            className="btn-primary mt-4 w-full text-lg disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guestBusy
              ? t('guest.joining')
              : captchaStatus === 'checking'
                ? `⏳ ${t('guest.needVerify')}`
                : `🎟️ ${t('guest.join')}`}
          </button>
          <a href={centralSignInHref} data-testid="central-signin" className="mt-4 block text-center font-bold text-muted underline underline-offset-4 hover:text-ink">
            {t('guest.orSignIn')}
          </a>
        </div>
        <div className="card relative mt-5 overflow-hidden p-6 text-center sm:p-8" data-testid="create-locked-card">
          <div aria-hidden="true" className="pointer-events-none select-none blur-sm">
            <p className="text-5xl">🚌</p>
            <h2 className="mt-3 text-2xl font-black text-ink">✨ {t('play.create')}</h2>
            <p className="mx-auto mt-2 max-w-md font-semibold leading-relaxed text-muted">{t('play.sub')}</p>
            <div className="btn-primary mt-5 w-full text-lg">🚌 {t('play.createJoin')}</div>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-card2/60 px-6">
            <p className="text-4xl" aria-hidden="true">🔒</p>
            <h2 className="mt-2 text-2xl font-black text-ink">{t('guest.createLocked')}</h2>
            <p className="mx-auto mt-1 max-w-md font-semibold leading-relaxed text-muted">{t('guest.createLockedSub')}</p>
            <a href={centralSignInHref} data-testid="create-locked-signin" className="btn-primary mt-4 text-lg">
              {t('auth.goSignIn')}
            </a>
          </div>
        </div>
        <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/solo" className="btn-ghost flex-1">🎯 {t('play.soloLink')}</Link>
          <Link href="/local" className="btn-ghost flex-1">📱 {t('play.localLink')}</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">{t('play.title')}</h1>
      <p className="mt-2 text-center font-semibold text-muted">{t('play.sub')}</p>
      {isDemo && (
        <p className="mx-auto mt-4 max-w-md rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
          🤖 {t('play.demoMode')}
        </p>
      )}

      <div className="card mt-6 p-5 sm:p-7">
        <label htmlFor="display-name" className="mb-2 block font-bold text-ink">{t('play.displayName')}</label>
        <input
          id="display-name"
          data-testid="display-name-input"
          className="input"
          dir="auto"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder={user?.displayName ?? 'لاعب'}
          maxLength={24}
          autoComplete="nickname"
        />
        <p className="mt-1.5 text-sm font-semibold text-muted">{t('play.displayNameHint')}</p>

        <div className="mt-6 grid grid-cols-2 gap-2" role="tablist" aria-label={t('play.title')}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            onClick={() => setTab('create')}
            className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${tab === 'create' ? 'border-teal bg-teal/15 text-teal' : 'border-line bg-card2 text-muted hover:text-ink'}`}
          >
            ✨ {t('play.create')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'join'}
            onClick={() => setTab('join')}
            className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${tab === 'join' ? 'border-amber bg-amber/15 text-amber' : 'border-line bg-card2 text-muted hover:text-ink'}`}
          >
            🎟️ {t('play.join')}
          </button>
        </div>

        {shownError && (
          <p role="alert" className="mt-4 rounded-2xl bg-coral/10 px-4 py-3 text-center font-bold text-coral">{shownError}</p>
        )}

        {tab === 'create' ? (
          <div className="mt-5">
            <SettingsForm settings={settings} content={content} onChange={setSettings} />
            <button
              type="button"
              data-testid="create-room"
              onClick={() => void handleCreate()}
              disabled={busy !== null}
              className="btn-primary mt-6 w-full text-lg"
            >
              {busy === 'create' ? t('play.creating') : `🚌 ${t('play.createJoin')}`}
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <label htmlFor="join-code" className="mb-2 block font-bold text-ink">{t('lobby.code')}</label>
            <input
              id="join-code"
              data-testid="join-code-input"
              className="input text-center text-3xl font-black tracking-[0.3em]"
              dir="ltr"
              value={joinCode}
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
              placeholder={t('play.codePlaceholder')}
              maxLength={6}
              autoComplete="off"
              autoCapitalize="characters"
            />
            <p className="mt-1.5 text-sm font-semibold text-muted">{t('play.codeHint')}</p>
            {joinPhase && joinPhase !== 'lobby' && joinPhase !== 'closed' && (
              <p data-testid="join-mid-match-hint" className="animate-pop mt-3 rounded-2xl bg-amber/10 px-4 py-2.5 text-center font-bold text-amber">
                ⏳ {t('play.joinMidMatch')}
              </p>
            )}
            <button
              type="button"
              data-testid="join-room"
              onClick={() => void handleJoin()}
              disabled={busy !== null || joinCode.length !== 6}
              className="btn-amber mt-5 w-full text-lg"
            >
              {busy === 'join' ? t('play.joining') : `🎟️ ${t('play.join')}`}
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/solo" className="btn-ghost flex-1">🎯 {t('play.soloLink')}</Link>
        <Link href="/local" className="btn-ghost flex-1">📱 {t('play.localLink')}</Link>
      </div>
    </main>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl px-4 py-16 text-center"><p className="font-bold text-muted">…</p></main>}>
      <PlayInner />
    </Suspense>
  );
}
