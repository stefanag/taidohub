/**
 * The only file that knows driver.js: swap it here and nowhere else.
 */
import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import './tour.css';

export interface RunStep {
  /** CSS selector of the element to highlight; none shows a centred card. */
  element?: string;
  title: string;
  body: string;
  /** A page to open before the step is shown. */
  path?: string;
}

export interface RunTourOptions {
  steps: readonly RunStep[];
  labels: { next: string; previous: string; done: string; close: string; progress: string };
  /** Opens a page; the tour then waits for the step's element to appear. */
  navigate: (path: string) => void;
  currentPath: () => string;
  /** Called once: `completed` after the last step, else `dismissed`. */
  onEnd: (outcome: 'completed' | 'dismissed') => void;
}

/**
 * driver.js marks the highlighted element as the popover's opener
 * (aria-haspopup, aria-expanded, aria-controls). Those attributes are not
 * allowed on a heading or a plain container (axe: aria-allowed-attr), so they
 * are taken off again there; buttons and links keep them.
 */
const OPENER_ATTRIBUTES = ['aria-haspopup', 'aria-expanded', 'aria-controls'] as const;
const INTERACTIVE = 'button, a[href], [role="button"], [role="link"]';

function keepAriaValid(element: Element | undefined): void {
  if (!element || element.matches(INTERACTIVE)) return;
  for (const name of OPENER_ATTRIBUTES) element.removeAttribute(name);
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The tour on screen, if any: only one runs at a time. */
let running: { destroy: () => void; isActive: () => boolean } | null = null;

/** Starts a tour, ending one that is already running; returns a function that stops it. */
export function runTour(options: RunTourOptions): () => void {
  const { steps, labels, navigate, currentPath, onEnd } = options;
  if (running?.isActive()) running.destroy();
  let completed = false;

  const tour = driver({
    animate: !reducedMotion(),
    smoothScroll: !reducedMotion(),
    showProgress: true,
    progressText: labels.progress,
    nextBtnText: labels.next,
    prevBtnText: labels.previous,
    doneBtnText: labels.done,
    closeBtnLabel: labels.close,
    allowKeyboardControl: true,
    overlayClickBehavior: 'none',
    focus: 'popover',
    waitForElement: 4000,
    popoverClass: 'taidohub-tour',
    steps: steps.map((s): DriveStep => ({
      ...(s.element ? { element: s.element } : {}),
      popover: { title: s.title, description: s.body },
    })),
    onNextClick: () => {
      const index = tour.getActiveIndex() ?? 0;
      if (tour.isLastStep()) {
        completed = true;
        tour.destroy();
        return;
      }
      go(index + 1);
    },
    onPrevClick: () => go((tour.getActiveIndex() ?? 0) - 1),
    // Marked at the start of a step; with animation the step is fully shown
    // only later, so check again then.
    onHighlightStarted: (element) => queueMicrotask(() => keepAriaValid(element)),
    onHighlighted: (element) => keepAriaValid(element),
    // Focus the card's main button, so keyboard and screen-reader users are
    // in the tour from the first step (focus would otherwise stay on the page).
    onPopoverRender: (popover) => requestAnimationFrame(() => popover.nextButton.focus()),
    onDestroyed: () => onEnd(completed ? 'completed' : 'dismissed'),
  });

  /** Opens the step's page when it has one, then shows the step. */
  function go(index: number): void {
    const path = steps[index]?.path;
    if (path && currentPath() !== path) navigate(path);
    tour.drive(index);
  }

  running = tour;
  tour.drive(0);
  return () => {
    if (tour.isActive()) tour.destroy();
  };
}
