/**
 * The system documentation shown to sysadmins: Markdown files from the repo,
 * bundled at build time. Each document is its own lazy chunk, so the page
 * loads one document at a time. The information-model diagrams are SVGs
 * rendered when the app is built (see `docs/information-model/README.md`);
 * a build without them shows the PlantUML source instead.
 *
 * The repo is public, so nothing here is secret; the page is still only
 * linked and routed for sysadmins.
 */

// Paths are relative to this file: lib → slice → pages → src → frontend → apps → repo root.
const documents = import.meta.glob<string>(
  [
    '../../../../../../README.md',
    '../../../../../../DESIGN.md',
    '../../../../../../deploy/hetzner/*.md',
    '../../../../../../docs/**/*.md',
  ],
  { query: '?raw', import: 'default' },
);
const diagrams = import.meta.glob<string>('../../../../../../docs/information-model/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
});
const diagramSources = import.meta.glob<string>('../../../../../../docs/information-model/*.puml', {
  query: '?raw',
  import: 'default',
});

const ROOT = '../../../../../../';
const byRepoPath = <T>(entries: Record<string, T>): Map<string, T> =>
  new Map(Object.entries(entries).map(([key, value]) => [key.slice(ROOT.length), value]));

const documentLoaders = byRepoPath(documents);
const diagramUrls = byRepoPath(diagrams);
const diagramSourceLoaders = byRepoPath(diagramSources);

export const DEFAULT_DOC = 'README.md';
export const INFO_MODEL_DOC = 'docs/information-model/README.md';
export const ARCHITECTURE_DOC = 'docs/architecture.md';

export type DocSectionId =
  'overview' | 'architecture' | 'informationModel' | 'operations' | 'history' | 'specs' | 'plans';

export interface DocEntry {
  /** Repo-relative path, e.g. `docs/local-database.md`. Also the `?doc=` value. */
  path: string;
  /** Label for the navigation; a fixed name for the main documents, otherwise from the file name. */
  label: string;
  /** `YYYY-MM-DD` from a dated spec or plan's file name. */
  date?: string;
}

export interface DocSection {
  id: DocSectionId;
  docs: DocEntry[];
}

const SECTION_ORDER: DocSectionId[] = [
  'overview',
  'architecture',
  'informationModel',
  'operations',
  'history',
  'specs',
  'plans',
];

/**
 * Sections that record how the solution got here rather than how it is. The
 * navigation shows them folded unless the open document is in one of them.
 */
export const HISTORY_SECTIONS: ReadonlySet<DocSectionId> = new Set(['history', 'specs', 'plans']);

const LABELS: Record<string, string> = {
  'README.md': 'README',
  'DESIGN.md': 'Design system',
  [INFO_MODEL_DOC]: 'Information model',
  [ARCHITECTURE_DOC]: 'Architecture',
  'docs/history/design-mockups.md': 'Design mockups (2026-05)',
  'deploy/hetzner/README.md': 'Hetzner: staging and production',
  'deploy/hetzner/PROMOTE-STAGING-TO-PRODUCTION.md': 'Promote staging to production',
};

export function sectionOf(path: string): DocSectionId {
  if (path === INFO_MODEL_DOC) return 'informationModel';
  if (path.startsWith('deploy/')) return 'operations';
  if (path.startsWith('docs/superpowers/specs/')) return 'specs';
  if (path.startsWith('docs/superpowers/plans/')) return 'plans';
  if (path.startsWith('docs/history/')) return 'history';
  if (path.startsWith('docs/')) return 'architecture';
  return 'overview';
}

export function entryFor(path: string): DocEntry {
  const fixed = LABELS[path];
  if (fixed) return { path, label: fixed };
  const file = path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/, '');
  const dated = /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(file);
  const words = (dated ? dated[2]! : file).replace(/[-_]+/g, ' ');
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return dated ? { path, label, date: dated[1]! } : { path, label };
}

/** Sections in reading order; dated documents newest first, the rest by name. */
export function buildCatalog(paths: Iterable<string>): DocSection[] {
  const sections = new Map<DocSectionId, DocEntry[]>();
  for (const path of paths) {
    const id = sectionOf(path);
    sections.set(id, [...(sections.get(id) ?? []), entryFor(path)]);
  }
  return SECTION_ORDER.filter((id) => sections.has(id)).map((id) => ({
    id,
    docs: sections.get(id)!.sort((a, b) =>
      a.date && b.date
        ? b.date.localeCompare(a.date) || a.label.localeCompare(b.label)
        : id === 'overview'
          ? a.path.localeCompare(b.path)
          : // The architecture description leads its section; the guides follow by name.
            Number(b.path === ARCHITECTURE_DOC) - Number(a.path === ARCHITECTURE_DOC) ||
            a.label.localeCompare(b.label),
    ),
  }));
}

export const catalog: DocSection[] = buildCatalog(documentLoaders.keys());

export function hasDocument(path: string): boolean {
  return documentLoaders.has(path);
}

export function loadDocument(path: string): Promise<string> {
  const load = documentLoaders.get(path);
  return load ? load() : Promise.reject(new Error(`No document ${path}`));
}

/** URL of a rendered diagram, if this build has it. */
export function diagramUrl(path: string): string | undefined {
  return diagramUrls.get(path);
}

/** Loads the PlantUML source behind `docs/information-model/<id>.svg`, if there is one. */
export function loadDiagramSource(svgPath: string): Promise<string> | undefined {
  return diagramSourceLoaders.get(svgPath.replace(/\.svg$/, '.puml'))?.();
}
