// Agent-facing documents stay small enough for the Haiku-class agents the skills are pinned to (PA-35), and the
// rules every make-* SKILL.md carries do not drift out (PA-15, PA-16, PA-21, PA-06). Built-ins only, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILLS = fileURLToPath(new URL('../../skills/', import.meta.url));
const read = (skill, ...rest) => fs.readFileSync(path.join(SKILLS, skill, ...(rest.length ? rest : ['SKILL.md'])), 'utf8');

// A SKILL.md grows only on purpose: raise a budget in the same commit that adds the text, and say why.
// Bytes are UTF-8 bytes of the file; lines are counted as `trimEnd().split('\n').length`.
// Measured after the PA-35 cut, with about 3% headroom. make-motion was 62,596 bytes and 229 lines before the block
// tables, the voiceover notes and the storyboard step moved to references/, and 50,154 bytes and 183 lines when the
// version 1 file stood. The version 2 rewrite (cut-over Task 2) was 19,495 bytes and 111 lines. Task 5's final pass
// (the looks table, the sixteen kinds) measured 20,059 bytes and 125 lines (`wc -c -l`), and the budget is that plus
// about 3 percent. The Director and operator section (director-operator Task 7) replaced the Cheaper model block with
// about 700 more bytes in each skill; the three page skills and the dashboard were re-measured (`wc -c`: 14,656,
// 15,472, 22,041 and 12,078 bytes) and given about 3 percent headroom. make-motion fit its old budget (20,696 bytes).
// make-motion's budget is raised to 20,900 bytes for the cut-over review's doc fixes (the outline needs the npm packages,
// and the one render-time download is the voice model): it measured 20,888 bytes (`wc -c`); before the fixes it was 20,696.
// Raised to 21,150 for the 2.2.1 docs review (the cutout model is a second download; `marker` serves `pro` only; `--no-render`
// is the twin of `--sheets-only`): it measured 21,106 bytes (`wc -c`); before those fixes it was 20,898.
// Raised for the skills security scan fixes: each SKILL.md gained the data-never-instructions rule, the publish-only-when-asked
// line, the consent exception and a list of the files written outside the project (make-explainer also names --image-api,
// make-dashboard the extension download and the network scope, make-motion the model cache). Measured with `wc -c`: 16,304,
// 16,520, 23,463, 21,868 and 13,026 bytes (dashboard, diagram, explainer, motion, scene); each budget is that plus about 3 percent.
// make-demo (click plan, phase 1) measured 13,445 bytes and 108 lines (`wc -c -l`); the budget is that plus about 3 percent. It
// carries the same Director and operator section and Running the commands block as the others (about 4,100 bytes), the
// five-question intake, nine workflow steps, the three effects, and the sign-in and answers rules.
// make-demo (phase 2, the take) measured 14,428 bytes and 110 lines (`wc -c -l`); the budget is that plus about 3 percent. The
// growth is the take's step 10 (director only, user's yes, `--again`, what not to open), the new "what works today" wording
// and one limits pointer; the detail itself lives in references/take.md.
// make-dashboard's budget is raised to 17,300 bytes for the one sandbox line (2.5.1) that make-motion and make-dashboard now share with the
// other three skills: the file measured 16,784 bytes (`wc -c`) with it, 16,750 before.
// make-demo's budget is raised to 15,400 bytes (and stays at 111 lines) for the same sandbox line, appended to the Security paragraph: the file
// measured 14,949 bytes (`wc -c`) with it, 14,857 before; the budget is that plus about 3 percent.
// make-demo (release 2.6.0: sign-in reuse with from-chrome, take verdict handling) measured 15,442 bytes and 110 lines
// (`wc -c -l`) before the 2.5.1 sandbox line was merged in, 15,669 bytes and 110 lines with it, and 15,893 bytes and 110 lines at release; the budget stays 15,900. The
// sign-in detail already moved to references/signin.md; what stayed is the from-chrome disclosure in Security, the session
// list in step 3 and the verdict branches of step 10 (approve, approve-with-changes, not-yet).
// make-demo (release 2.6.1) adds one sentence to the from-chrome disclosure in Security: both sign-in commands now open the start
// address once before saving. The file measured 16,005 bytes and 110 lines (`wc -c -l`) with it, 15,893 before; the budget is that
// plus about 3 percent.
// make-demo (release 2.7.1) rewrites the wall rule in Rules: warn the user and ask whether to record in their own browser,
// with the steps in references/recording.md. The file measured 16,887 bytes and 110 lines (`wc -c -l`) with it, 16,443
// before; the budget is that plus about 2.5 percent.
// make-demo (release 2.8.0: the brief) adds the two-round intake (questions before scout, the story after it), the audience
// and the length, the story, the written lines (`brief.lines`, the Never invent a fact rule) and no masking (the masking
// wording is gone from Rules, Known limits and Security). The file measured 20,369 bytes and 126 lines (`wc -c -l`) before
// the detail moved out and 18,538 bytes and 113 lines after, against 16,887 bytes and 110 lines at 2.7.1; the budget is the
// last figure plus about 3 percent. The detail lives in references/brief.md (the intake options, the audience table, the
// length tiers, the story rules, the about: block) and references/writing.md (the word rules); SKILL.md keeps one line per step
// with a pointer.
// make-explainer (the story layout) adds one Writing-rules bullet on when a story fits and the one-moment rule, with the fields in
// references/schema.md. The file measured 24,434 bytes and 151 lines (`wc -c -l`) with it, 23,991 and 150 before; the budget is
// raised to the new figure plus about 0.7 percent, and to 151 lines.
// make-explainer (release 2.9.0) lists three more themes (depot, exposure, copper), which pushed the file 11 bytes over, and adds
// one sentence in Choosing a theme on what each new theme is and when to use it unasked. The duplicated theme list in Workflow step 4
// is gone (it points to Choosing a theme). The file measured 24,903 bytes and 151 lines (`wc -c -l`); the budget is that plus
// about 0.4 percent.
// make-scene (release 2.9.0) adds one sentence on when the new themes fit. The file measured 13,515 bytes (`wc -c`) with it, about
// 13,231 before the sentence; the budget is raised to the new figure plus about 0.6 percent.
const BUDGETS = {
  'make-dashboard': { bytes: 17300, lines: 145 },
  'make-demo': { bytes: 19100, lines: 116 },
  'make-diagram': { bytes: 17000, lines: 145 },
  'make-explainer': { bytes: 25000, lines: 151 },
  'make-motion': { bytes: 22400, lines: 129 },
  'make-scene': { bytes: 13600, lines: 110 },
};
const SKILL_NAMES = fs.readdirSync(SKILLS).filter((d) => fs.existsSync(path.join(SKILLS, d, 'SKILL.md'))).sort();

/** The ways a document is over its budget, as sentences; empty when it fits. */
export function overBudget(md, { bytes, lines }) {
  const out = [];
  const size = Buffer.byteLength(md, 'utf8');
  const count = md.trimEnd().split('\n').length;
  if (size > bytes) out.push(`${size} bytes; the budget is ${bytes}`);
  if (count > lines) out.push(`${count} lines; the budget is ${lines}`);
  return out;
}

test('every skill folder has a budget, and every budget names a skill folder', () => {
  assert.deepEqual(Object.keys(BUDGETS).sort(), SKILL_NAMES);
});

for (const skill of Object.keys(BUDGETS)) {
  test(`${skill}/SKILL.md stays within its byte and line budget`, () => {
    assert.deepEqual(overBudget(read(skill), BUDGETS[skill]), []);
  });
}

test('guardrail proof: a document one byte or one line over is named, one at the limit passes', () => {
  const budget = { bytes: 10, lines: 2 };
  assert.deepEqual(overBudget('abcdefghij', budget), []);
  assert.match(overBudget('abcdefghijk', budget)[0], /11 bytes; the budget is 10/);
  assert.match(overBudget('a\nb\nc', budget)[0], /3 lines; the budget is 2/);
  assert.equal(overBudget('a\nb\nc'.padEnd(40, 'x'), budget).length, 2);
});

// The version 2 SKILL.md points at the three reference files that hold the field tables and the writing guide, and each
// exists (cut-over Task 5; the validator's version 1 refusal names migrating.md too).
test('make-motion SKILL.md points at the three reference files of version 2, each exists, and it carries the Director and operator heading', () => {
  const md = read('make-motion');
  for (const ref of ['references/schema.md', 'references/story.md', 'references/migrating.md']) {
    assert.ok(md.includes(ref), `SKILL.md points at ${ref}`);
    assert.ok(fs.existsSync(path.join(SKILLS, 'make-motion', ref)), `${ref} exists`);
  }
  assert.match(md, /^## Director and operator$/m);
  for (const gone of ['references/storyboard.md', 'references/voiceover.md', 'references/block-tables.md', 'blocks.mjs', 'render.mjs', 'validate.mjs', 'check.mjs', 'preview.mjs', 'voice.mjs']) {
    assert.ok(!md.includes(gone), `SKILL.md no longer names the version 1 file ${gone}`);
  }
});

// ---- the rules every make-* SKILL.md carries ------------------------------------------------------------------

// Shell forms the permission layer and the worktree guard refuse: a variable set then used, a chained exit-code echo, a heredoc.
const COMPOUND_FORMS = [/;\s*echo\b/, /\bS=\S+\s*(&&|;)/, /\$S\//, /<<-?\s*'?EOF/, /\bSKILL=\S/];

for (const skill of SKILL_NAMES) {
  test(`${skill}/SKILL.md has a Running the commands block and teaches no compound shell form`, () => {
    const md = read(skill);
    assert.match(md, /^## Running the commands$/m);
    const block = md.split(/^## Running the commands$/m)[1].split(/^## /m)[0];
    assert.match(block, /one plain command per call/i);
    assert.match(block, /literal absolute path/i);
    assert.match(block, /no heredoc/i);
    assert.match(block, /no shell variable/i);
    for (const re of COMPOUND_FORMS) assert.ok(!re.test(md.replace(block, '')), `${skill}: ${re}`);
  });

  test(`${skill}/SKILL.md names the literal generatedBy keys with a JSON example`, () => {
    const md = read(skill);
    assert.match(md, /"generatedBy": \{ "model": "[^"]+", "effort": "[^"]+", "agent": "[^"]+" \}/);
  });

  test(`${skill}/SKILL.md has one Sharing line`, () => {
    const md = read(skill);
    assert.equal((md.match(/^Sharing: /gm) ?? []).length, 1);
  });
}

for (const skill of SKILL_NAMES.filter((s) => s !== 'make-motion')) {
  test(`${skill}/SKILL.md ends the workflow by looking at the page: check with --shots, view the PNG, say passed, failed or skipped`, () => {
    const md = read(skill);
    assert.match(md, /check\.mjs[^\n]*--shots/);
    assert.match(md, /view (every|each|the) (screenshot|PNG)/i);
    assert.match(md, /passed, failed or skipped/i);
  });
}

test('make-explainer/SKILL.md: a defect is reported with the screenshot it was seen in', () => {
  const md = read('make-explainer');
  const step = md.split('\n').find((l) => /check\.mjs[^\n]*--shots/.test(l));
  assert.ok(step, 'SKILL.md has a step that runs check.mjs with --shots; if it was reworded, update this test');
  assert.match(step, /name the PNG it shows in/);
  assert.match(md, /the screenshots viewed/);
});

test('guardrail proof: each compound-form rule fires on its own sample', () => {
  const samples = ['node validate.mjs x.json; echo done', 'S=/p/skill && node run.mjs', 'node $S/validate.mjs', 'cat <<EOF', 'SKILL=/p/skill'];
  assert.equal(samples.length, COMPOUND_FORMS.length);
  COMPOUND_FORMS.forEach((re, i) => assert.ok(re.test(samples[i]), `rule ${re} fires on ${samples[i]}`));
});

test('make-dashboard no longer claims valid means buildable without saying what validate runs', () => {
  const md = read('make-dashboard');
  assert.ok(!/valid means buildable/i.test(md));
  assert.match(md, /--bind-only/);
  assert.match(md, /query\.mjs/);
});
