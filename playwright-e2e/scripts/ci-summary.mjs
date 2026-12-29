/**
 * Turn Playwright's JSON report into a short, shareable run summary.
 *
 * Writes a markdown table to the GitHub Actions run page ($GITHUB_STEP_SUMMARY)
 * and a standalone run-summary.md (uploaded as an artifact). This is the
 * sanity/smoke sign-off a non-technical reader can screenshot or forward:
 * counts first, then one line per check with its result and (for skips) the reason.
 *
 * Safe by design: never throws the job red. If results.json is missing it writes
 * a note and exits 0 - the test step's own exit code is what decides pass/fail.
 */
import { readFileSync, appendFileSync, writeFileSync } from 'node:fs';

const RESULTS = 'results.json';
const ICON = { passed: '✅', failed: '❌', timedOut: '⏱️', interrupted: '⚠️', skipped: '⏭️' };

function collectSpecs(suite, out, trail = []) {
  const path = suite.title ? [...trail, suite.title] : trail;
  for (const spec of suite.specs || []) {
    const result = spec.tests?.[0]?.results?.[0] || {};
    const status = result.status || (spec.ok ? 'passed' : 'failed');
    // Playwright marks a test.skip() as "skipped"; surface its reason if present.
    const reason =
      (result.errors || []).map((e) => e.message).join(' ') ||
      spec.tests?.[0]?.annotations?.find((a) => a.type === 'skip')?.description ||
      '';
    out.push({
      title: spec.title,
      file: (path[0] || '').replace(/\\/g, '/'),
      status,
      reason: status === 'skipped' ? reason : '',
    });
  }
  for (const child of suite.suites || []) collectSpecs(child, out, path);
}

let md;
try {
  const report = JSON.parse(readFileSync(RESULTS, 'utf8'));
  const s = report.stats || {};
  const passed = s.expected ?? 0;
  const failed = s.unexpected ?? 0;
  const skipped = s.skipped ?? 0;
  const flaky = s.flaky ?? 0;
  const durationS = Math.round((s.duration ?? 0) / 1000);

  const specs = [];
  for (const suite of report.suites || []) collectSpecs(suite, specs);

  const verdict = failed > 0 ? '❌ FAILED' : flaky > 0 ? '⚠️ PASSED (with flaky)' : '✅ PASSED';
  const when = new Date(s.startTime || Date.now()).toISOString().replace('T', ' ').slice(0, 16);

  const rows = specs
    .map(
      (t) =>
        `| ${ICON[t.status] || t.status} ${t.status} | ${t.title}${
          t.reason ? ` — _${t.reason.replace(/\|/g, '/').slice(0, 120)}_` : ''
        } |`,
    )
    .join('\n');

  md = `## Sanity run — ${verdict}

**${when} UTC · ${durationS}s**

✅ ${passed} passed  ·  ⏭️ ${skipped} skipped  ·  ❌ ${failed} failed${
    flaky ? `  ·  ⚠️ ${flaky} flaky` : ''
}

> Skipped checks need a signed-in account; they are skipped by design on a credential-less run, not failures.

| Result | Check |
|---|---|
${rows}
`;
} catch (err) {
  md = `## Sanity run — summary unavailable\n\nCould not read \`${RESULTS}\` (${err.message}). See the job log and the uploaded HTML report.\n`;
}

// Always write the standalone file (artifact), and the run-page summary when in CI.
writeFileSync('run-summary.md', md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
process.stdout.write(md);
