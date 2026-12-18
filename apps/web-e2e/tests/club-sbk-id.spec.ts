import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

/**
 * A Swedish club's number at Svenska Budo & Kampsportsförbundet (SB&K):
 * the club's administrator sets it on "My club"; a sysadmin sees it on the
 * club's page and changes it on the club's edit page. The number is removed
 * again at the end, since it is unique across clubs.
 */
test.use({ storageState: storageState.orgadmin });

test('a club administrator sets the SB&K ID; a sysadmin sees and changes it', async ({
  page,
  browser,
}) => {
  // Unique per run, 6 digits.
  const number = String(100_000 + (Date.now() % 900_000));
  await page.goto('/my-organisation');
  const section = page.getByRole('region', { name: 'SB&K ID' });
  const field = section.getByRole('textbox', { name: 'SB&K ID' });

  try {
    await field.fill('12a');
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(section.getByRole('alert')).toContainText('1–6 digits');

    await field.fill(number);
    await section.getByRole('button', { name: 'Save' }).click();
    await expect(section.getByRole('status')).toHaveText('Saved.');
    await page.reload();
    await expect(field).toHaveValue(number);

    const admin = await browser.newContext({ storageState: storageState.sysadmin });
    await admin.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    const adminPage = await admin.newPage();
    await adminPage.goto(`/admin/organisations/${world().club.id}`);
    await expect(adminPage.getByTestId('org-sbk-id')).toHaveText(number);
    await expect(adminPage.getByRole('textbox', { name: 'SB&K ID' })).toHaveCount(0);

    await adminPage.goto(`/admin/organisations/${world().club.id}/edit`);
    const editField = adminPage.getByRole('textbox', { name: 'SB&K ID' });
    await expect(editField).toHaveValue(number);
    const changed = String(Number(number) === 999_999 ? 100_000 : Number(number) + 1);
    await editField.fill(changed);
    await adminPage.getByRole('button', { name: /^Save/ }).click();
    await expect(adminPage).toHaveURL(new RegExp(`/admin/organisations/${world().club.id}$`));
    await expect(adminPage.getByTestId('org-sbk-id')).toHaveText(changed);
    await admin.close();
  } finally {
    await page.goto('/my-organisation');
    await expect(field).toBeVisible();
    if ((await field.inputValue()) !== '') {
      await field.fill('');
      await section.getByRole('button', { name: 'Save' }).click();
      await expect(section.getByRole('status')).toHaveText('Saved.');
    }
  }
});
