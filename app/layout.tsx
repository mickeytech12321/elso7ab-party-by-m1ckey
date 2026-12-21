/* Root layout for Elso7ab Party.
 * Next.js 15 App Router requires every app to have a single root layout.
 * This layout provides the HTML structure, meta tags, and the ThemeProvider
 * (tailwindcss doesn't need a JS provider, but we keep the structure consistent).
 * The `children` prop renders page content. No sidebar, no auth here — just
 * the brand-colored background and font imported in globals.css.
 */

export const metadata = {
  title: 'Elso7ab Party — الصحاب Party',
  description:
    'Arabic party-game platform by m1ckey: Autobus Complete, Trivia Wager and more. Play online with friends!',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className="bg-gray-950 text-gray-100"
    >
      <body>{children}</body>
    </html>
  );
}
