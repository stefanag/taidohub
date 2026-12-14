/**
 * The pages the installed app can open without a network, behind the
 * `offline-protocols` flag: an examiner's grading and the protocols in it
 * (docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md,
 * stage 2). Every other page says it needs a network.
 */
const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const OFFLINE_PAGES = [
  new RegExp(`^/gradings/${ID}/?$`, 'i'),
  new RegExp(`^/gradings/${ID}/enrolments/${ID}/protocol/?$`, 'i'),
];

/** Whether `pathname` opens without a network, given the `offline-protocols` flag. */
export function worksOffline(pathname: string, offlineProtocols: boolean): boolean {
  return offlineProtocols && OFFLINE_PAGES.some((re) => re.test(pathname));
}
