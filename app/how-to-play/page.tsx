'use client';

import Link from 'next/link';
import { useLang } from '@/lib/i18n';

export default function HowToPlayPage() {
  const { t, lang } = useLang();
  const ar = lang === 'ar';

  const autobusRules = ar
    ? [
        { icon: '🔤', title: 'الحرف بيطلع', desc: 'كل جولة بيظهر حرف عشوائي وخانات من الباك اللي اخترتوه (اسم ولد، حيوان، بلد...).' },
        { icon: '✍️', title: 'املأ الخانات', desc: 'اكتب إجابة في كل خانة تبدأ بنفس الحرف. كلمة «ال» في الأول مش بتتحسب، فـ«التمساح» تنفع لحرف التاء.' },
        { icon: '🚌', title: 'اصرخ أتوبيس كومبليت', desc: 'أول واحد يملأ كل الخانات يدوس «أتوبيس كومبليت!» ويبدأ عد تنازلي 10 ثواني للباقيين.' },
        { icon: '🏅', title: 'النقط', desc: 'إجابة فريدة = 10 نقط، إجابة مكررة مع حد تاني = 5 نقط، فاضية أو مش بالحرف = صفر.' },
        { icon: '👑', title: 'صاحب الأوضة يحسم', desc: 'لو إجابة عليها خلاف، صاحب الأوضة يدوس عليها ويقلب صحتها والنقط بتتحسب من جديد.' },
      ]
    : [
        { icon: '🔤', title: 'A letter drops', desc: 'Each round shows a random letter and categories from your pack (boy name, animal, country...).' },
        { icon: '✍️', title: 'Fill every category', desc: 'Write an answer starting with the letter in each category. A leading “ال” is ignored, so «التمساح» counts for ت.' },
        { icon: '🚌', title: 'Shout Autobus Complete', desc: 'The first player to fill everything presses “Autobus Complete!” and a 10-second grace countdown starts for everyone else.' },
        { icon: '🏅', title: 'Scoring', desc: 'Unique answer = 10 points, duplicated answer = 5, empty or wrong letter = 0.' },
        { icon: '👑', title: 'Host settles disputes', desc: 'If an answer is disputed, the host taps it to flip its validity and scores recompute instantly.' },
      ];

  const triviaRules = ar
    ? [
        { icon: '❓', title: 'سؤال وإجابة مكتوبة', desc: 'كل سؤال له 30 ثانية، وإنت بتكتب الإجابة بنفسك.. مفيش اختيارات جاهزة.' },
        { icon: '🎲', title: 'راهن على ثقتك', desc: 'قبل ما تبعت، اختار رهانك من 1 لـ 10: واثق على الآخر؟ راهن كبير. متردد؟ راهن صغير.' },
        { icon: '💰', title: 'النقط', desc: 'إجابة صح تكسبك قيمة رهانك، وإجابة غلط تخسرك نفس القيمة. الرهان ممكن يبقى سالب.. خلي بالك!' },
        { icon: '🔍', title: 'الكشف', desc: 'بعد كل سؤال بتظهر الإجابة الصح وإجابات الكل ورهاناتهم، والترتيب بيتحرك قدامكم.' },
        { icon: '👑', title: 'صاحب الأوضة يحسم', desc: 'إجابة قريبة بس النظام قال غلط؟ صاحب الأوضة يقدر يقلبها صح والنقط تتعدل.' },
      ]
    : [
        { icon: '❓', title: 'Write-in answers', desc: 'Each question gives you 30 seconds to type your answer — no multiple choice.' },
        { icon: '🎲', title: 'Wager your confidence', desc: 'Pick a wager from 1 to 10 before submitting. Sure? Bet big. Unsure? Bet small.' },
        { icon: '💰', title: 'Scoring', desc: 'A correct answer wins your wager; a wrong one loses it. Scores can go negative — bet wisely!' },
        { icon: '🔍', title: 'The reveal', desc: 'After each question you see the correct answer, everyone’s answers and wagers, and the live leaderboard.' },
        { icon: '👑', title: 'Host settles disputes', desc: 'Close answer marked wrong? The host can flip it correct and points adjust.' },
      ];

  const modes = ar
    ? [
        { icon: '🌐', title: 'أونلاين', desc: 'اعمل أوضة وخد كود من 6 حروف، ابعته لصحابك، والعبوا سوا لحد 12 لاعب. محتاج حساب.' },
        { icon: '🎯', title: 'لوحدك', desc: 'العب ضد الوقت وحطم رقمك القياسي في كل باك. من غير حساب ومن غير نت حتى.' },
        { icon: '📱', title: 'نفس الجهاز', desc: 'موبايل واحد يلف على 2 لـ 6 لاعبين: كل واحد يجاوب في سره، والنتيجة تظهر بعد ما الكل يخلص.' },
      ]
    : [
        { icon: '🌐', title: 'Online', desc: 'Create a room, share the 6-character code, and play with up to 12 friends. Needs an account.' },
        { icon: '🎯', title: 'Solo', desc: 'Play against the clock and beat your personal best in every pack. No account needed.' },
        { icon: '📱', title: 'Pass & play', desc: 'One phone goes around 2–6 players: everyone answers in secret, results show after all are done.' },
      ];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-center text-3xl font-black text-ink sm:text-4xl">🎲 {t('howto.title')}</h1>

      <section className="card mt-8 p-5 sm:p-7">
        <h2 className="text-2xl font-black text-ink">🚌 {t('howto.autobus.title')}</h2>
        <div className="mt-5 flex flex-col gap-4">
          {autobusRules.map((rule) => (
            <div key={rule.title} className="flex gap-4 rounded-2xl bg-card2/70 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card text-2xl" aria-hidden="true">{rule.icon}</span>
              <div>
                <h3 className="font-black text-ink">{rule.title}</h3>
                <p className="mt-1 font-semibold leading-relaxed text-muted">{rule.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <span className="chip border-teal/50 text-teal">{t('game.unique')} · 10</span>
          <span className="chip border-amber/50 text-amber">{t('game.duplicate')} · 5</span>
          <span className="chip border-coral/50 text-coral">{t('game.empty')} / {t('game.wrongLetter')} · 0</span>
        </div>
      </section>

      <section className="card mt-6 p-5 sm:p-7">
        <h2 className="text-2xl font-black text-ink">🧠 {t('howto.trivia.title')}</h2>
        <div className="mt-5 flex flex-col gap-4">
          {triviaRules.map((rule) => (
            <div key={rule.title} className="flex gap-4 rounded-2xl bg-card2/70 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card text-2xl" aria-hidden="true">{rule.icon}</span>
              <div>
                <h3 className="font-black text-ink">{rule.title}</h3>
                <p className="mt-1 font-semibold leading-relaxed text-muted">{rule.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {[1, 5, 10].map((n) => (
            <span key={n} className="chip border-amber/50 text-amber">{t('game.wagerLabel')} {n} → ±{n}</span>
          ))}
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        {modes.map((mode) => (
          <article key={mode.title} className="card p-5 text-center">
            <p className="text-4xl" aria-hidden="true">{mode.icon}</p>
            <h3 className="mt-2 text-xl font-black text-ink">{mode.title}</h3>
            <p className="mt-2 font-semibold leading-relaxed text-muted">{mode.desc}</p>
          </article>
        ))}
      </section>

      <div className="mt-8 text-center">
        <Link href="/play" className="btn-primary text-lg">🚌 {t('nav.playNow')}</Link>
      </div>
    </main>
  );
}
