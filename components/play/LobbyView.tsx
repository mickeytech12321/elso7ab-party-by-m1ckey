'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useLang } from '@/lib/i18n';
import type { PartyContent } from '@/lib/content';
import type { RoomSettings, RoomState } from '@/lib/protocol';
import { MAX_PLAYERS } from '@/lib/room-code';
import { inviteUrlFor } from '@/lib/central-auth';
import { useCanonicalOrigin } from '@/lib/use-central-login-url';
import { useAvatarSeeds } from '@/lib/use-avatar-seeds';
import { Avatar } from '@/components/shared/Avatar';
import { SettingsForm } from '@/components/play/SettingsForm';

export function LobbyView({
  state,
  content,
  onReady,
  onStart,
  onUpdateSettings,
  onLeave,
}: {
  state: RoomState;
  content: PartyContent;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onLeave: () => void;
}) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const origin = useCanonicalOrigin();
  const inviteUrl = inviteUrlFor(state.code, origin);
  const isHost = state.hostId === state.selfId;
  const self = state.players.find((p) => p.id === state.selfId);
  const avatarSeeds = useAvatarSeeds(state.players.map((p) => p.id));

  // Room QR code: encodes the invite deep link, generated locally.
  // Preview deployments encode their own origin so scans land back here;
  // production (and its project host) encode the public origin.
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(inviteUrl, { width: 480, margin: 2, errorCorrectionLevel: 'M' })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5 text-center sm:p-7">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-between sm:text-start">
          <div className="text-center sm:text-start">
            <p className="font-bold text-muted">{t('lobby.code')}</p>
            <p data-testid="room-code" className="mt-1 text-5xl font-black tracking-[0.2em] text-teal sm:text-6xl" dir="ltr">
              {state.code}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
              <button type="button" onClick={() => void copyText(state.code, 'code')} className="btn-ghost min-h-[44px] px-5 py-2">
                📋 {copied ? t('lobby.copied') : t('lobby.copy')}
              </button>
              <button
                type="button"
                data-testid="copy-invite-link"
                onClick={() => void copyText(inviteUrl, 'link')}
                className="btn-ghost min-h-[44px] px-5 py-2"
              >
                🔗 {copiedLink ? t('lobby.linkCopied') : t('lobby.copyLink')}
              </button>
            </div>
            <p className="mt-3 font-semibold text-muted">{t('lobby.waitingPlayers')}</p>
          </div>
          {qrDataUrl && (
            <div className="flex shrink-0 flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrDataUrl}
                alt={`${t('lobby.qrAlt')} ${state.code}`}
                data-testid="room-qr"
                data-invite-url={inviteUrl}
                className="h-40 w-40 rounded-2xl bg-white p-2"
                width={160}
                height={160}
              />
              <p className="max-w-[11rem] text-center text-xs font-bold text-muted">
                {t('lobby.qrCaption')}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <h3 className="mb-3 text-lg font-black text-ink">
          {t('lobby.players')} ({state.players.length}/{MAX_PLAYERS})
        </h3>
        <ul data-testid="player-list" className="flex flex-col gap-2">
          {state.players.map((player) => (
            <li key={player.id} className="flex items-center gap-3 rounded-2xl bg-card2/70 px-3 py-2.5">
              <Avatar name={player.displayName} hue={player.hue} size={40} seed={avatarSeeds[player.id]} />
              <span className="min-w-0 flex-1 truncate font-bold text-ink">
                {player.displayName}
                {player.id === state.selfId && <span className="ms-1.5 text-xs text-teal">({t('lobby.you')})</span>}
                {player.id === state.hostId && <span className="chip ms-2 border-amber/50 text-xs text-amber">👑 {t('lobby.host')}</span>}
                {player.isBot && <span className="chip ms-2 text-xs">🤖</span>}
              </span>
              {player.status === 'waiting' ? (
                <span className="chip border-amber/50 text-xs text-amber">⏳ {t('game.waitingBadge')}</span>
              ) : (
                <span className={`chip text-xs ${player.ready ? 'border-teal/50 text-teal' : 'text-muted'}`}>
                  {player.connected ? (player.ready ? `✅ ${t('lobby.readyState')}` : t('lobby.waitingState')) : t('lobby.disconnected')}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      {isHost && (
        <div className="card p-5 sm:p-6">
          <h3 className="mb-4 text-lg font-black text-ink">{t('lobby.settings')}</h3>
          <SettingsForm settings={state.settings} content={content} onChange={onUpdateSettings} />
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          data-testid="ready-toggle"
          onClick={() => onReady(!(self?.ready ?? false))}
          className={self?.ready ? 'btn-ghost flex-1' : 'btn-amber flex-1'}
        >
          {self?.ready ? `↩️ ${t('lobby.notReady')}` : `✋ ${t('lobby.ready')}`}
        </button>
        {isHost ? (
          <button
            type="button"
            data-testid="start-game"
            onClick={onStart}
            disabled={state.players.length < 2}
            className="btn-primary flex-1 text-lg"
          >
            🚀 {t('lobby.start')}
          </button>
        ) : (
          <p className="flex flex-1 items-center justify-center rounded-full bg-card2 px-4 py-3 font-bold text-muted">
            {t('lobby.waitHost')}
          </p>
        )}
      </div>
      <button type="button" onClick={onLeave} className="btn-ghost mx-auto min-h-[44px] px-5 py-2 text-coral">
        {t('lobby.leave')}
      </button>
    </div>
  );
}
