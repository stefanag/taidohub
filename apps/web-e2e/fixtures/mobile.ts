import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';

/**
 * What the mobile layout tests look for on a page (see
 * docs/superpowers/plans/2026-12-13-mobile-layout.md):
 * - `overflow`: the page is wider than the screen, so it scrolls sideways
 *   (WCAG 1.4.10 Reflow). A table that scrolls inside its own frame is fine.
 * - `target-size`: a tap target under 24 × 24 px without the spacing WCAG
 *   2.5.8 allows instead (axe's `target-size` rule).
 * - `input-zoom`: a text field, select or text area under 16 px, which iOS
 *   Safari zooms into on focus.
 */
/** The grading the mobile setup creates, for the grading and protocol pages. */
export const MOBILE_DATA_PATH = '.auth/mobile.json';

export type MobileIssue = 'overflow' | 'target-size' | 'input-zoom';

export interface MobileReport {
  issues: MobileIssue[];
  /** What was found, for the failure message. */
  details: string[];
}

export async function measureMobileLayout(page: Page): Promise<MobileReport> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);

  const layout = await page.evaluate(() => {
    const root = document.documentElement;
    const width = root.clientWidth;
    const describe = (el: Element): string => {
      const id = el.getAttribute('data-testid') ?? el.getAttribute('data-slot') ?? '';
      const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      return `${el.tagName.toLowerCase()}${id ? `[${id}]` : ''} "${text}"`;
    };
    const visible = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    // The outermost elements that reach past the screen's right edge.
    const wide = [...document.body.querySelectorAll('*')].filter(
      (el) => visible(el) && el.getBoundingClientRect().right > width + 1,
    );
    const outermost = wide.filter((el) => !wide.includes(el.parentElement as Element));
    const fields = [
      ...document.querySelectorAll(
        'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=hidden]), select, textarea',
      ),
    ].filter((el) => visible(el) && parseFloat(getComputedStyle(el).fontSize) < 16);
    return {
      overflow: root.scrollWidth - width,
      wide: outermost.slice(0, 3).map(describe),
      fields: fields.slice(0, 3).map(describe),
      fieldCount: fields.length,
    };
  });

  const axe = await new AxeBuilder({ page }).withRules(['target-size']).analyze();
  const small = axe.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')));

  const issues: MobileIssue[] = [];
  const details: string[] = [];
  if (layout.overflow > 1) {
    issues.push('overflow');
    details.push(`${layout.overflow}px wider than the screen: ${layout.wide.join(', ')}`);
  }
  if (small.length > 0) {
    issues.push('target-size');
    details.push(`${small.length} small tap targets: ${small.slice(0, 3).join(', ')}`);
  }
  if (layout.fieldCount > 0) {
    issues.push('input-zoom');
    details.push(`${layout.fieldCount} fields under 16px: ${layout.fields.join(', ')}`);
  }
  return { issues, details };
}
