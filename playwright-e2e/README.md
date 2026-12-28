# Playwright E2E Suite

End-to-end UI automation for a live web application (React Native Web), running locally and
in GitHub Actions.

## What is here

Two kinds of spec. The **anonymous** specs need no account and run green on every CI run;
the **account** specs skip automatically when no credentials are configured.

### Anonymous (no login — always runnable)

| Spec | Covers |
|---|---|
| `tests/anonymous-access.spec.js` | A visitor with no account can load the org landing page and reach the polls list, without being forced through a login wall |
| `tests/login-recaptcha.spec.js` | The login page loads the Google reCAPTCHA anti-abuse widget (invisible reCAPTCHA v2, asserted present in the DOM). The login flow itself is intentionally not automated — reCAPTCHA + single-use OTP are exactly what should block a bot |

### Account required (skip without credentials)

| Spec | Covers |
|---|---|
| `tests/reaction-test.spec.js` | Reaction-time mini-game: login, start a level, react to the trigger, assert success copy, reaction time, confetti and reward counters |
| `tests/poll-answer.spec.js` | Answer a poll and edit the user profile |
| `tests/challenge-join.spec.js` | Join a challenge as a competitor |
| `tests/profile-edit.spec.js` | Edit the profile alias and move the account to a second number |
| `tests/config.js` | All environment-specific values (URLs, tenant ids, slug, credentials) read from env vars |

## Running locally

```bash
npm ci
npx playwright install --with-deps chromium

# provide the environment under test (see .env.example)
export APP_BASE_URL="https://app.example.com"
export ORG_KEY="demo-club"   # the /<slug>/ landing and /login/ path
export ORG_ID="..."
export POLLS_ORG_ID="..."
export TEST_PHONE="+10000000000"   # account specs only
export TEST_OTP="000000"           # account specs only

npm test                  # all projects
npm run test:chromium     # single browser
npm run test:headed       # watch it run
npm run report            # open the HTML report
```

Specs that need an account are skipped automatically when `TEST_PHONE` / `TEST_OTP` are not set;
the anonymous specs need only `APP_BASE_URL` + `ORG_KEY` (+ `POLLS_ORG_ID` for the polls check),
so the suite stays green on a fresh clone and on a secret-less CI run.

## CI

`.github/workflows/e2e.yml` runs the suite on push, on pull requests, and on demand
(**Actions → E2E Tests → Run workflow**, with browser and `--grep` inputs). A nightly schedule is
present but commented out — it is enabled only after the manual run is proven green. The HTML
report is uploaded as an artifact on every run; traces, screenshots and video are uploaded on
failure.

Configuration lives under **Settings → Secrets and variables → Actions**, split by sensitivity:

* **Variables** (public, non-secret): `APP_BASE_URL`, `ORG_KEY`, `ORG_ID`, `POLLS_ORG_ID`,
  `CHALLENGE_ORG_ID`, `CHALLENGE_ID`. These are the stage client host and the org ids/slug that
  appear in every fan's URL, so the anonymous specs run green from them alone.
* **Secrets** (credentials): `TEST_PHONE`, `TEST_OTP`. Leave them unset to keep the account specs
  skipping with a reason.

Nothing environment-specific is committed to the repository.

## Notes on testing a timed, canvas-like UI

The reaction game surfaced a few problems that are worth recording, since they apply to most
React Native Web apps:

* **Clicks can be swallowed by overlays.** A site-wide banner sat above the game tiles, and
  `force: true` does not help - it skips the actionability check but the browser still delivers
  the event to the topmost element. The suite navigates by deep link and dispatches a
  `pointerdown → mousedown → pointerup → mouseup → click` sequence on the element resolved with
  `elementFromPoint`.
* **Reacting too fast is treated as cheating.** Tapping ~16 ms after the trigger appeared was
  scored as a *false start*, so the test waits a human-realistic 300 ms before tapping.
* **State differs between runs.** A level that was already completed opens its results screen
  instead of starting a round, so `ensureRoundRunning()` normalises the state first.
* **Rewards are capped per day.** Coins/XP only increase while the daily allowance lasts; the
  suite asserts they never decrease and enforces a strict increase only when run with
  `EXPECT_REWARDS=1`, which keeps nightly runs meaningful instead of flaky.
