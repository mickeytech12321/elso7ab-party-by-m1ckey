'use client';

import { useLang } from '@/lib/i18n';
import type { PartyContent } from '@/lib/content';
import type { RoomSettings } from '@/lib/protocol';

export function SettingsForm({
  settings,
  content,
  onChange,
  disabled,
}: {
  settings: RoomSettings;
  content: PartyContent;
  onChange: (settings: RoomSettings) => void;
  disabled?: boolean;
}) {
  const { t } = useLang();

  const set = (patch: Partial<RoomSettings>) => onChange({ ...settings, ...patch });

  const setMode = (mode: 'autobus' | 'trivia') => {
    onChange({
      ...settings,
      mode,
      // Autobus has exactly two letter modes (Arabic / English letters)
      // on the classic categories; packs belong to Trivia only.
      packId: mode === 'autobus' ? 'autobus-classic' : (content.triviaPacks[0]?.id ?? settings.packId),
      rounds: mode === 'trivia' ? 10 : 3,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 font-bold text-ink">{t('play.mode')}</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="mode-autobus"
            disabled={disabled}
            onClick={() => setMode('autobus')}
            className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${settings.mode === 'autobus' ? 'border-teal bg-teal/15 text-teal' : 'border-line bg-card2 text-muted hover:text-ink'}`}
          >
            🚌 {t('modes.autobus.name')}
          </button>
          <button
            type="button"
            data-testid="mode-trivia"
            disabled={disabled}
            onClick={() => setMode('trivia')}
            className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${settings.mode === 'trivia' ? 'border-amber bg-amber/15 text-amber' : 'border-line bg-card2 text-muted hover:text-ink'}`}
          >
            🧠 {t('modes.trivia.name')}
          </button>
        </div>
      </div>

      {settings.mode === 'autobus' ? (
        <div>
          <p className="mb-2 font-bold text-ink">{t('play.letterMode')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="letters-ar"
              disabled={disabled}
              onClick={() => set({ letterLang: 'ar', packId: 'autobus-classic' })}
              className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${(settings.letterLang ?? 'ar') === 'ar' ? 'border-teal bg-teal/15 text-teal' : 'border-line bg-card2 text-muted hover:text-ink'}`}
            >
              🔤 {t('play.lettersAr')}
            </button>
            <button
              type="button"
              data-testid="letters-en"
              disabled={disabled}
              onClick={() => set({ letterLang: 'en', packId: 'autobus-classic' })}
              className={`min-h-[52px] rounded-2xl border px-3 py-2 font-black transition-colors ${settings.letterLang === 'en' ? 'border-teal bg-teal/15 text-teal' : 'border-line bg-card2 text-muted hover:text-ink'}`}
            >
              🔠 {t('play.lettersEn')}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <label htmlFor="pack-select" className="mb-2 block font-bold text-ink">{t('play.pack')}</label>
          <select
            id="pack-select"
            data-testid="pack-select"
            disabled={disabled}
            className="input"
            dir="rtl"
            value={settings.packId}
            onChange={(e) => set({ packId: e.target.value })}
          >
            {content.triviaPacks.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.emoji} {pack.name}
              </option>
            ))}
          </select>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <article className="card relative p-4 opacity-70">
              <span className="chip absolute end-3 top-3 border-amber/50 text-amber">{t('modes.soon')}</span>
              <div className="text-3xl grayscale" aria-hidden="true">🕵️</div>
              <h3 className="mt-2 font-black text-ink">{t('modes.impostor.name')}</h3>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">{t('modes.impostor.desc')}</p>
            </article>
            <article className="card relative p-4 opacity-70">
              <span className="chip absolute end-3 top-3 border-amber/50 text-amber">{t('modes.soon')}</span>
              <div className="text-3xl grayscale" aria-hidden="true">🎨</div>
              <h3 className="mt-2 font-black text-ink">{t('modes.draw.name')}</h3>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">{t('modes.draw.desc')}</p>
            </article>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="rounds-input" className="mb-2 block font-bold text-ink">
            {settings.mode === 'trivia' ? t('game.question') : t('play.rounds')}
          </label>
          <select
            id="rounds-input"
            disabled={disabled}
            className="input"
            value={settings.rounds}
            onChange={(e) => set({ rounds: Number(e.target.value) })}
          >
            {(settings.mode === 'trivia' ? [5, 10, 15, 20] : [1, 2, 3, 5, 7, 10]).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        {settings.mode === 'autobus' ? (
          <div>
            <label htmlFor="round-seconds" className="mb-2 block font-bold text-ink">{t('play.roundSeconds')}</label>
            <select
              id="round-seconds"
              disabled={disabled}
              className="input"
              value={settings.roundSeconds}
              onChange={(e) => set({ roundSeconds: Number(e.target.value) })}
            >
              {[30, 45, 60, 90, 120].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor="trivia-seconds" className="mb-2 block font-bold text-ink">{t('play.triviaSeconds')}</label>
            <select
              id="trivia-seconds"
              disabled={disabled}
              className="input"
              value={settings.triviaSeconds}
              onChange={(e) => set({ triviaSeconds: Number(e.target.value) })}
            >
              {[15, 20, 30, 45, 60].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {settings.mode === 'autobus' ? (
        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl bg-card2 px-4 py-2">
          <span className="font-bold text-ink">{t('play.allLetters')}</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={settings.allLetters}
            onChange={(e) => set({ allLetters: e.target.checked })}
            className="h-6 w-6 accent-[#2DD4BF]"
          />
        </label>
      ) : (
        <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-2xl bg-card2 px-4 py-2">
          <span className="font-bold text-ink">{t('play.wager')}</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={settings.wagerEnabled}
            onChange={(e) => set({ wagerEnabled: e.target.checked })}
            className="h-6 w-6 accent-[#FBBF24]"
          />
        </label>
      )}
    </div>
  );
}
