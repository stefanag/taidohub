import { randomUUID } from 'node:crypto';

import { Api } from '../fixtures/api.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

import type { Page } from '@playwright/test';

/**
 * Age-based requirements (docs/superpowers/plans/2026-11-28-age-based-grading-requirements.md):
 * the "Requirements by age" panel appears for kyu and dan ranks once a set and
 * a rank are chosen, and an age group's variant is saved separately from the
 * requirements for all ages.
 */
test.use({ storageState: storageState.sysadmin });

let api: Api | undefined;
let setId: string | undefined;
let setName: string;
const extraSetIds: string[] = [];

test.beforeEach(async () => {
  api = await Api.as(storageState.sysadmin);
  setName = `E2E age groups ${randomUUID().slice(0, 8)}`;
  const set = await api.createGlobalRequirementSet(setName);
  setId = set.id;
  const firstKyu = await api.globalRank('1st Kyu');
  await api.saveEmptyBaseRequirement(firstKyu.id, set.id);
});

test.afterEach(async () => {
  for (const id of [setId, ...extraSetIds.splice(0)]) {
    if (api && id) await api.deleteRequirementSet(id);
  }
  await api?.dispose();
  api = undefined;
  setId = undefined;
});

async function choose(page: Page, rank: string): Promise<void> {
  await page.goto('/admin/rank-requirements');
  await page.getByRole('combobox').filter({ hasText: 'Select a requirement set' }).click();
  await page.getByRole('option', { name: setName }).click();
  await page.getByRole('combobox').filter({ hasText: 'Select a rank' }).click();
  await page.getByRole('option', { name: rank, exact: true }).click();
}

function kihonSection(page: Page) {
  return page.getByRole('region', { name: 'Kihon (techniques)' });
}

test('an age group gets its own requirements, separate from all ages', async ({ page }) => {
  await choose(page, '1st Kyu');

  const panel = page.getByRole('region', { name: 'Requirements by age' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'All ages' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await panel.getByRole('button', { name: 'Manage age groups' }).click();
  await panel.getByRole('button', { name: 'Add age group' }).click();
  await panel.getByLabel('From age').fill('13');
  await panel.getByLabel('To age').fill('15');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();

  const group = panel.getByRole('button', { name: '13–15 years' });
  await group.click();
  await expect(group).toHaveAttribute('aria-pressed', 'true');

  // Add the first technique on offer to this age group's variant only.
  const offered = kihonSection(page).locator('button[aria-pressed="false"]').first();
  const technique = (await offered.innerText()).trim();
  await offered.click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Requirements saved')).toBeVisible();

  // After a reload the variant still has it, and the requirements for all ages do not.
  await choose(page, '1st Kyu');
  await panel.getByRole('button', { name: '13–15 years' }).click();
  await expect(
    kihonSection(page).getByRole('button', { name: `Remove ${technique}` }),
  ).toBeVisible();

  await panel.getByRole('button', { name: 'All ages' }).click();
  await expect(kihonSection(page).getByRole('button', { name: `Remove ${technique}` })).toHaveCount(
    0,
  );
});

test('a mon rank has no age groups', async ({ page }) => {
  // Mon ranks only exist in an organisation's own ladder, so use a set of that organisation.
  const firstMon = await api!.organisationRank('1st Mon');
  const orgSet = await api!.createRequirementSet(`${setName} mon`, firstMon.organisationId);
  setName = orgSet.name;
  extraSetIds.push(orgSet.id);

  await choose(page, '1st Mon');

  await expect(kihonSection(page)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Requirements by age' })).toHaveCount(0);
});
