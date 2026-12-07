/**
 * Generates the information model in `docs/information-model/` from the
 * Drizzle schema.
 *
 *   pnpm --filter backend info-model:generate   write the .puml files and README.md
 *   pnpm --filter backend info-model:check      CI: fail if they don't match the schema
 *   pnpm --filter backend info-model:render     render the SVGs, to see the diagrams locally
 *
 * Only the text is committed. The SVGs are rendered when the app is built
 * (`deploy/hetzner/Dockerfile`, CI's web e2e job) with the pinned PlantUML
 * image, because PlantUML's SVG depends on the fonts of the machine. `render`
 * uses that image through Docker, or a local `plantuml.jar` of the same version
 * when `PLANTUML_JAR` is set (needs Java and Graphviz).
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { INFO_MODEL_AREAS } from './areas.js';
import { buildInfoModel, checkAreas, describeTables, type SchemaModules } from './info-model.js';

/** Keep in step with `deploy/hetzner/Dockerfile` and `.github/workflows/ci.yml`. */
export const PLANTUML_IMAGE = 'plantuml/plantuml:1.2026.8';

const schemaDir = resolve(import.meta.dirname, '../schema');
const outDir = resolve(import.meta.dirname, '../../../../../../docs/information-model');

async function loadSchema(): Promise<{ modules: SchemaModules; files: string[] }> {
  const files = readdirSync(schemaDir)
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts' && !f.endsWith('.spec.ts'))
    .sort();
  const modules: SchemaModules = {};
  for (const file of files) {
    modules[file] = (await import(pathToFileURL(join(schemaDir, file)).href)) as Record<
      string,
      unknown
    >;
  }
  return { modules, files };
}

function render(): void {
  const pumls = readdirSync(outDir).filter((f) => f.endsWith('.puml'));
  const args = ['-tsvg', '-charset', 'UTF-8', '-failfast2', ...pumls];
  const jar = process.env.PLANTUML_JAR;
  if (jar) {
    execFileSync('java', ['-jar', jar, ...args], { cwd: outDir, stdio: 'inherit' });
  } else {
    const user =
      typeof process.getuid === 'function' && typeof process.getgid === 'function'
        ? ['--user', `${process.getuid()}:${process.getgid()}`]
        : [];
    execFileSync(
      'docker',
      ['run', '--rm', ...user, '-v', `${outDir}:/data`, '-w', '/data', PLANTUML_IMAGE, ...args],
      { stdio: 'inherit' },
    );
  }
  console.info(`[info-model] rendered ${pumls.length} SVG(s) in docs/information-model/`);
}

async function main(): Promise<void> {
  if (process.argv.includes('--render')) {
    render();
    return;
  }
  const check = process.argv.includes('--check');
  const { modules, files } = await loadSchema();

  const { unmapped, missing } = checkAreas(INFO_MODEL_AREAS, files);
  if (unmapped.length > 0 || missing.length > 0) {
    throw new Error(
      `areas.ts is out of date. Add these schema files to an area: ${unmapped.join(', ') || '-'}; ` +
        `remove these, which no longer exist: ${missing.join(', ') || '-'}.`,
    );
  }

  const expected = buildInfoModel(INFO_MODEL_AREAS, describeTables(modules));
  const read = (f: string): string | null =>
    existsSync(join(outDir, f)) ? readFileSync(join(outDir, f), 'utf8') : null;
  const stale = Object.keys(expected).filter((f) => read(f) !== expected[f]);
  const stray = (existsSync(outDir) ? readdirSync(outDir) : []).filter(
    (f) => f.endsWith('.puml') && !(f in expected),
  );

  if (check) {
    const problems = [
      ...stale.map((f) => `${f} does not match the schema`),
      ...stray.map((f) => `${f} belongs to no area`),
    ];
    if (problems.length > 0) {
      console.error(
        `[info-model] docs/information-model/ is out of date:\n  ${problems.join('\n  ')}\n` +
          'Run `pnpm --filter backend info-model:generate` and commit docs/information-model/.',
      );
      process.exit(1);
    }
    console.info('[info-model] up to date');
    return;
  }

  mkdirSync(outDir, { recursive: true });
  for (const f of stray) unlinkSync(join(outDir, f));
  for (const f of stale) writeFileSync(join(outDir, f), expected[f]!);
  console.info(`[info-model] wrote ${stale.length} file(s), removed ${stray.length}`);
}

main().catch((err: unknown) => {
  console.error('[info-model] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
