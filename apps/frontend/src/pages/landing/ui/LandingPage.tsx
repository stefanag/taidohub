import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { LocaleSwitcher } from '@/features/locale-switcher';

/**
 * The public start page at `/`, for clubs and their taidoka: what TaidoHub
 * gives the club and each member, with a way to create an account or sign
 * in. Signed-in users never see it (the route sends them to the dashboard).
 * Every claim here is something the app does today; keep it that way.
 */

const WINS = ['requirements', 'paperwork', 'mat'] as const;
const CLUB = ['students', 'gradings', 'members', 'requirements', 'report', 'statistics'] as const;
const TAIDOKA = ['progress', 'training', 'terms', 'history', 'enrol', 'language'] as const;
const GRADING = ['step1', 'step2', 'step3'] as const;
const TRUST = ['access', 'data', 'audit'] as const;

const eyebrow = 'font-label text-sm font-semibold uppercase tracking-[0.12em]';
const sectionTitle =
  'font-headline text-3xl font-extrabold leading-tight tracking-tight md:text-4xl';
const primaryCta =
  'inline-flex min-h-11 items-center rounded-sm bg-secondary px-7 py-3 text-base font-bold text-on-secondary hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary';

export function LandingPage(): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div className="bg-surface text-on-surface">
      <header className="bg-primary-container text-on-primary">
        <div className="container flex flex-wrap items-center gap-x-6 gap-y-2 py-4">
          <Link to="/" className="flex items-center gap-3 text-on-primary no-underline">
            <img src="/logo-mark.svg" alt="" className="h-9 w-9" />
            <span className="font-headline text-xl font-extrabold">TaidoHub</span>
          </Link>
          <nav
            aria-label={t('landing.nav.label')}
            className="ml-auto hidden flex-wrap gap-x-5 md:flex"
          >
            <a
              href="#club"
              className="py-2.5 text-sm font-semibold text-surface-variant hover:text-on-primary"
            >
              {t('landing.nav.club')}
            </a>
            <a
              href="#taidoka"
              className="py-2.5 text-sm font-semibold text-surface-variant hover:text-on-primary"
            >
              {t('landing.nav.taidoka')}
            </a>
            <a
              href="#grading"
              className="py-2.5 text-sm font-semibold text-surface-variant hover:text-on-primary"
            >
              {t('landing.nav.grading')}
            </a>
            <a
              href="#trust"
              className="py-2.5 text-sm font-semibold text-surface-variant hover:text-on-primary"
            >
              {t('landing.nav.trust')}
            </a>
          </nav>
          <LocaleSwitcher variant="onDark" className="ml-auto md:ml-0" />
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center rounded-sm bg-secondary px-5 text-sm font-bold text-on-secondary hover:brightness-95"
          >
            {t('header.signIn')}
          </Link>
        </div>
      </header>

      <main>
        <section className="overflow-hidden bg-primary-container text-on-primary">
          <div className="container flex flex-wrap items-center gap-14 pb-24 pt-16">
            <div className="flex min-w-0 flex-[3_1_480px] flex-col gap-6">
              <p className={`${eyebrow} text-secondary`}>{t('landing.hero.eyebrow')}</p>
              <h1 className="font-headline text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
                {t('landing.hero.title')}
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-surface-variant md:text-xl">
                {t('landing.hero.lead')}
              </p>
              <div className="mt-2 flex flex-wrap gap-3">
                <Link to="/register" className={primaryCta}>
                  {t('landing.hero.start')}
                </Link>
                <a
                  href="#club"
                  className="inline-flex min-h-11 items-center rounded-sm border border-on-primary-container px-7 py-3 text-base font-bold text-on-primary hover:bg-primary-strong"
                >
                  {t('landing.hero.more')}
                </a>
              </div>
            </div>
            <ExampleCard />
          </div>
        </section>

        <section aria-label={t('landing.wins.label')} className="bg-surface-container-lowest">
          <div className="container grid gap-8 py-10 md:grid-cols-3">
            {WINS.map((id) => (
              <div key={id} className="flex flex-col gap-1.5">
                <h2 className="font-headline text-xl font-extrabold">
                  {t(`landing.wins.${id}.title`)}
                </h2>
                <p className="leading-normal text-on-surface-variant">
                  {t(`landing.wins.${id}.text`)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="club" aria-labelledby="landing-club" className="scroll-mt-4">
          <div className="container flex flex-wrap items-start gap-14 pb-12 pt-24">
            <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-3">
              <p className={`${eyebrow} text-primary`}>{t('landing.club.eyebrow')}</p>
              <h2 id="landing-club" className={sectionTitle}>
                {t('landing.club.title')}
              </h2>
              <p className="text-lg leading-relaxed text-on-surface-variant">
                {t('landing.club.lead')}
              </p>
            </div>
            <ul className="flex min-w-0 flex-[3_1_480px] flex-col gap-1">
              {CLUB.map((id) => (
                <li
                  key={id}
                  className="flex flex-col gap-1.5 rounded-md bg-surface-container-lowest px-7 py-6"
                >
                  <h3 className="font-headline text-lg font-extrabold">
                    {t(`landing.club.${id}.title`)}
                  </h3>
                  <p className="leading-normal text-on-surface-variant">
                    {t(`landing.club.${id}.text`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="taidoka" aria-labelledby="landing-taidoka" className="scroll-mt-4">
          <div className="container flex flex-col gap-10 pb-24 pt-12">
            <div className="flex max-w-3xl flex-col gap-3">
              <p className={`${eyebrow} text-primary`}>{t('landing.taidoka.eyebrow')}</p>
              <h2 id="landing-taidoka" className={sectionTitle}>
                {t('landing.taidoka.title')}
              </h2>
            </div>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {TAIDOKA.map((id) => (
                <li key={id} className="flex flex-col gap-2 border-t-[3px] border-secondary pt-5">
                  <h3 className="font-headline text-xl font-extrabold">
                    {t(`landing.taidoka.${id}.title`)}
                  </h3>
                  <p className="leading-relaxed text-on-surface-variant">
                    {t(`landing.taidoka.${id}.text`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="grading"
          aria-labelledby="landing-grading"
          className="bg-tertiary text-on-tertiary"
        >
          <div className="container flex flex-wrap items-center gap-14 py-24">
            <div className="flex min-w-0 flex-[3_1_480px] flex-col gap-4">
              <p className={`${eyebrow} text-secondary`}>{t('landing.grading.eyebrow')}</p>
              <h2 id="landing-grading" className={sectionTitle}>
                {t('landing.grading.title')}
              </h2>
              <p className="text-lg leading-relaxed text-surface-variant">
                {t('landing.grading.lead')}
              </p>
            </div>
            <ol className="flex min-w-0 flex-[2_1_340px] flex-col gap-3">
              {GRADING.map((id, i) => (
                <li
                  key={id}
                  className="flex items-baseline gap-4 rounded-md bg-primary-container px-6 py-5"
                >
                  <span
                    aria-hidden="true"
                    className="font-label text-lg font-semibold text-secondary"
                  >
                    {i + 1}
                  </span>
                  <span className="text-lg leading-normal">{t(`landing.grading.${id}`)}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="trust" aria-labelledby="landing-trust" className="scroll-mt-4">
          <div className="container flex flex-col gap-10 py-24">
            <div className="flex max-w-3xl flex-col gap-3">
              <p className={`${eyebrow} text-primary`}>{t('landing.trust.eyebrow')}</p>
              <h2 id="landing-trust" className={sectionTitle}>
                {t('landing.trust.title')}
              </h2>
            </div>
            <ul className="grid gap-6 md:grid-cols-3">
              {TRUST.map((id) => (
                <li key={id} className="flex flex-col gap-2">
                  <h3 className="font-headline text-xl font-extrabold">
                    {t(`landing.trust.${id}.title`)}
                  </h3>
                  <p className="leading-relaxed text-on-surface-variant">
                    {t(`landing.trust.${id}.text`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="landing-cta" className="bg-secondary text-on-secondary">
          <div className="container flex flex-wrap items-center justify-between gap-8 py-16">
            <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
              <h2 id="landing-cta" className="font-headline text-3xl font-extrabold leading-tight">
                {t('landing.cta.title')}
              </h2>
              <p className="text-lg">{t('landing.cta.lead')}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex min-h-11 items-center rounded-sm bg-primary-container px-7 py-3 text-base font-bold text-on-primary hover:bg-primary-strong"
              >
                {t('landing.cta.create')}
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center rounded-sm border border-on-secondary px-7 py-3 text-base font-bold text-on-secondary hover:bg-on-secondary/5"
              >
                {t('header.signIn')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-primary-container text-surface-variant">
        <div className="container flex flex-wrap items-center gap-6 py-8 text-sm">
          <span className="font-extrabold text-on-primary">TaidoHub</span>
          <span>{t('landing.footer.tagline')}</span>
        </div>
      </footer>
    </div>
  );
}

/** What a taidoka sees in the app, as an illustration, not real data. */
function ExampleCard(): React.ReactElement {
  const { t } = useTranslation();
  const rows = [
    ['Kihon', t('landing.example.mastered'), true],
    ['Kobo', t('landing.example.mastered'), true],
    [t('landing.example.hokei'), t('landing.example.tested'), false],
    [t('landing.example.jissen'), t('landing.example.learning'), false],
  ] as const;
  return (
    <figure
      className="flex min-w-0 flex-[2_1_320px] items-start gap-6"
      aria-label={t('landing.example.label')}
    >
      {/* 躰道 (taido), drawn as decoration: a pseudo-element, not text to read. */}
      <div
        aria-hidden="true"
        className="japanese-text hidden select-none text-8xl font-bold leading-none text-primary-strong [writing-mode:vertical-rl] before:content-['躰道'] lg:block"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-lg bg-surface-container-lowest p-7 text-on-surface shadow-2xl">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-label text-xs uppercase tracking-[0.08em] text-on-surface-variant">
            {t('landing.example.next')}
          </span>
          <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-on-secondary">
            {t('landing.example.badge')}
          </span>
        </div>
        <div className="font-headline text-3xl font-extrabold">3 kyu</div>
        <div className="h-2 rounded-full bg-surface-variant">
          <div className="h-2 w-[72%] rounded-full bg-primary" />
        </div>
        <dl className="flex flex-col gap-2.5 text-[15px]">
          {rows.map(([name, state, done]) => (
            <div key={name} className="flex justify-between gap-3">
              <dt>{name}</dt>
              <dd className={done ? 'font-bold text-primary' : 'font-bold text-on-surface-variant'}>
                {state}
              </dd>
            </div>
          ))}
        </dl>
        <figcaption className="text-xs text-on-surface-variant">
          {t('landing.example.caption')}
        </figcaption>
      </div>
    </figure>
  );
}
