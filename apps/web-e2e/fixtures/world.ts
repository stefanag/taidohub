import { readFileSync } from 'node:fs';

/**
 * The club and users the setup project creates for this run:
 * - orgadmin, instructor and student in the run's club;
 * - outsider: a student in the run's other club, for scoping checks;
 * - linguist: a user of their own for the language test, which changes the
 *   user's saved language.
 * Each run gets
 * its own club, so tests never depend on seeded people and runs against the
 * same database don't collide.
 */
export type World = {
  runId: string;
  /** The national federation the test club belongs to (seeded). */
  federation: { id: string; nameEn: string };
  club: { id: string; shortCode: string; nameEn: string };
  /** Shared by the users below; a throwaway value for a throwaway database. */
  password: string;
  users: Record<
    'orgadmin' | 'instructor' | 'student' | 'outsider' | 'linguist',
    { id: string; email: string; name: string }
  >;
};

export const WORLD_PATH = '.auth/world.json';

export function world(): World {
  return JSON.parse(readFileSync(WORLD_PATH, 'utf8')) as World;
}

/** A unique suffix for names and e-mail addresses a test creates. */
export function unique(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
