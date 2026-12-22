import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';

import type { FileSystem } from '../ports';

/** A folder of this computer as the phone's, for tests. */
export function nodeFiles(folder: string, { freeBytes = (): number => 1e12 } = {}): FileSystem {
  const at = (name: string) => join(folder, name);
  const mustBeFree = (name: string) => {
    if (fs.existsSync(at(name))) throw new Error('A file is there already.');
  };
  return {
    prepare: () => void fs.mkdirSync(folder, { recursive: true }),
    names: () => fs.readdirSync(folder),
    size: (name) => fs.statSync(at(name)).size,
    rename(from, to) {
      mustBeFree(to);
      fs.renameSync(at(from), at(to));
    },
    copy: (from, to) => fs.promises.copyFile(at(from), at(to), fs.constants.COPYFILE_EXCL),
    create: (name) => fs.writeFileSync(at(name), '', { flag: 'wx' }),
    remove: (name) => fs.unlinkSync(at(name)),
    checksum: (name) =>
      createHash('md5')
        .update(fs.readFileSync(at(name)))
        .digest('hex'),
    freeBytes,
  };
}
