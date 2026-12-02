// What scout writes, and only once the walk is over: the pictures of this scout (older p*.jpg go), then scout.json last. Every file is
// written through a temp file and a rename (shared/write-file.mjs), so a scout that stops early leaves what was there before, and a link
// the repository planted at a name is replaced, never followed.
import fs from 'node:fs';
import path from 'node:path';
import { writeFileReplacing } from '../../shared/write-file.mjs';
import { ensureOwnFolder } from './own-folder.mjs';

const OLD_SHOT = /^p\d+\.jpg$/;

/** Write scout/ beside demo.json (`dir`). `shots` maps a page id to a JPEG buffer. Returns the path of scout.json. */
export function writeScout(dir, scout, shots) {
  const folder = path.join(dir, 'scout');
  ensureOwnFolder(folder);
  for (const name of fs.readdirSync(folder)) if (OLD_SHOT.test(name)) fs.rmSync(path.join(folder, name));
  for (const [id, picture] of shots) writeFileReplacing(path.join(folder, `${id}.jpg`), picture);
  const file = path.join(folder, 'scout.json');
  return writeFileReplacing(file, `${JSON.stringify(scout, null, 2)}\n`);
}
