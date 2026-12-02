// click-plan.json beside demo.json: the plan page's spec. A link planted at that name is replaced, never followed.
import path from 'node:path';
import { ensureOutputFolder, writeFileReplacing } from '../../shared/write-file.mjs';

/** Write `plan` as click-plan.json in `dir` (the demo folder). -> the file's path. */
export function writePlanFile(dir, plan) {
  ensureOutputFolder(dir);
  return writeFileReplacing(path.join(dir, 'click-plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
}
