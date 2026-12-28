import { test, expect } from '@playwright/test';
import { orgUrl, fanZoneUrl, POLLS_ORG_ID, requireOrgKey, BASE_URL } from './config.js';

/**
 * Anonymous access — a visitor with no account can reach public content.
 *
 * These assert the invariants that hold for every org whatever content is live:
 * the landing page renders, and the polls list is reachable WITHOUT being forced
 * through a login wall. Nothing is submitted, no account is used, so no credentials
 * and no anti-abuse surface are touched — this is the part of the suite that runs
 * green on a secret-less CI.
 */

requireOrgKey(test);

/** A login wall is open when a phone / OTP field is on screen and blocking. */
async function loginWallShowing(page) {
  const phone = page.getByRole('textbox', { name: /Phone Number|Type Phone/i });
  const otp = page.getByRole('textbox', { name: /OTP character 1/i });
  return (
    (await phone.isVisible().catch(() => false)) ||
    (await otp.isVisible().catch(() => false))
  );
}

test('landing page renders for an anonymous visitor', async ({ page }) => {
  test.setTimeout(60000);

  await page.goto(orgUrl(), { waitUntil: 'domcontentloaded' });

  // the page paints real content, not a blank error shell
  await expect(page.getByText(/\S/).first(), 'landing page should render visible content')
    .toBeVisible({ timeout: 30000 });

  // an anonymous visitor is not forced to log in just to see the landing page
  expect(await loginWallShowing(page), 'landing should not force a login wall').toBe(false);
});

test('polls list is reachable anonymously, without a login wall', async ({ page }) => {
  test.skip(!POLLS_ORG_ID, 'POLLS_ORG_ID is not set - see README');
  test.setTimeout(60000);

  await page.goto(fanZoneUrl('polls', POLLS_ORG_ID), { waitUntil: 'domcontentloaded' });

  // the list renders at least one card / row of content
  await expect(page.getByText(/\S/).first(), 'polls list should render content')
    .toBeVisible({ timeout: 30000 });

  // viewing the list does not require an account (voting would - that is a separate,
  // credentialed spec). So no login wall should be blocking the list itself.
  await page.waitForTimeout(1500);
  expect(await loginWallShowing(page), 'browsing polls should not force a login wall').toBe(false);
});
