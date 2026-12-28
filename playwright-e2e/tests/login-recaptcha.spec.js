import { test, expect } from '@playwright/test';
import { loginUrl, requireOrgKey } from './config.js';

/**
 * Login is protected by Google reCAPTCHA.
 *
 * We deliberately do NOT automate the login itself: the flow is gated by
 * reCAPTCHA plus a single-use OTP, which is exactly what should block a bot — a
 * headless Playwright browser is flagged as a suspicious IP and never completes
 * the challenge. So the thing worth asserting is that the anti-abuse gate is
 * wired into the login page: the reCAPTCHA widget is loaded.
 *
 * This login uses INVISIBLE reCAPTCHA v2 (the anchor iframe carries
 * `size=invisible`): there is no "I'm not a robot" checkbox to click — it runs
 * silently when the form is submitted. So the correct, stable invariant is that
 * the reCAPTCHA anchor iframe is PRESENT in the DOM (attached), carrying the
 * site key — not that a checkbox is visible. Matched on the stable anchor src,
 * never on the iframe's `name`, which is random per load.
 *
 * No credentials, no submission, nothing to flake — runs green on a secret-less CI.
 */

requireOrgKey(test);

test('login page loads the reCAPTCHA anti-abuse widget', async ({ page }) => {
  test.setTimeout(60000);

  await page.goto(loginUrl(), { waitUntil: 'domcontentloaded' });

  // The reCAPTCHA anchor iframe is injected by the reCAPTCHA script and carries
  // the public site key (?k=...). It is invisible by design, so assert it is
  // ATTACHED to the page, not that it is visible.
  const anchor = page.locator('iframe[src*="recaptcha/api2/anchor"]').first();
  await expect(anchor, 'the reCAPTCHA widget should be loaded on the login page')
    .toBeAttached({ timeout: 30000 });

  // And it is a real, keyed reCAPTCHA instance (the site key is in the src).
  const src = await anchor.getAttribute('src');
  expect(src, 'the reCAPTCHA anchor should carry a public site key').toMatch(/[?&]k=[\w-]+/);
});
