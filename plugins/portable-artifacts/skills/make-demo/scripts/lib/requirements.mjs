// What this skill needs, per doctor target. Side-effect free: imports only built-ins and ../../shared/.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ALL, nodeVersion, nodeModules, browser, ffmpeg, sisterSkill, builderAgent } from '../../shared/doctor.mjs';

// This skill starts Playwright's bundled Chromium only (scripts/lib/browser.mjs says why), so an installed Google Chrome
// is not a browser here. The shared browser() check accepts one, so this one asks Playwright where its own Chromium is.
async function bundledChromiumPresent(ctx) {
  if (!ctx.exists(path.join(ctx.skillDir, 'node_modules', 'playwright-core'))) return false;
  try {
    const require = createRequire(path.join(ctx.skillDir, 'package.json'));
    const mod = await import(pathToFileURL(require.resolve('playwright')).href);
    const chromium = mod.chromium ?? mod.default?.chromium;
    return Boolean(chromium) && ctx.exists(chromium.executablePath());
  } catch {
    return false;
  }
}

const bundledBrowser = () => ({
  ...browser({ required: true }),
  why: "opens pages in Playwright's bundled Chromium (an installed Chrome is not used)",
  check: bundledChromiumPresent,
});

// The plan (scout, the click plan page, the take, the guide) needs node, this folder's packages (playwright is a production
// dependency here, so node_modules keeps it), the browser and make-explainer. A film adds make-motion, which renders it. An
// import also adds ffmpeg, which cuts a recording's ranges (import.mjs). The builder agent is optional. `check` (the keyword
// every skill's doctor takes before check.mjs), a spec .json path (what make.mjs passes) and an unknown target give the plan
// set; --fix passes ALL for every need.
export const targets = ['check', 'plan', 'film', 'import'];

export const requirementsFor = (spec) => {
  const all = spec === ALL;
  return [
    nodeVersion(20),
    nodeModules({ omitDev: false }),
    bundledBrowser(),
    ...(all || spec === 'import' ? [ffmpeg()] : []),
    sisterSkill('make-explainer'),
    ...(all || spec === 'film' || spec === 'import' ? [sisterSkill('make-motion')] : []),
    builderAgent(),
  ];
};
