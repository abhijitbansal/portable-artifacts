// A folder make-demo writes into beside demo.json (scout, click-plan). The repository may ship a symlink at that name, so: the folder
// must lie inside the repository it is in (shared/write-file.mjs), and must not itself be a link, before anything in it is deleted or
// written (make-motion's sheets folder is held to the same rule).
import fs from 'node:fs';
import { UsageError } from '../../shared/cli.mjs';
import { assertContained, ensureOutputFolder } from '../../shared/write-file.mjs';

/** Throws a one-line UsageError when `folder` leads out of its repository or is a link. Makes nothing. -> the absolute path. */
export function checkOwnFolder(folder) {
  const abs = assertContained(folder);
  if (fs.lstatSync(abs, { throwIfNoEntry: false })?.isSymbolicLink()) throw new UsageError(`${abs} is a symbolic link; the folder must be a real folder (remove the link, or pass the folder's real path)`);
  return abs;
}

/** checkOwnFolder, then make the folder (and its parents). */
export function ensureOwnFolder(folder) {
  checkOwnFolder(folder);
  return ensureOutputFolder(folder);
}
