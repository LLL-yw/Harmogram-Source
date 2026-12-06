// Adapt the generated Makefile only; upstream OpenSSL source is unchanged.
import { readFile, writeFile } from 'node:fs/promises';

const makefile = process.argv[2];
if (!makefile) throw new Error('Expected generated OpenSSL Makefile path');
let count = 0;
const original = await readFile(makefile, 'utf8');
const rewritten = original.replace(/^\t\$\(AR\) \$\(ARFLAGS\) (\S+\.a) (.+)$/gm,
  (_, archive, objects) => {
    // One response file per recipe, including multiple append steps for libcrypto.
    const response = `${archive}.objects-${count++}.rsp`;
    return `\t$(file >${response},${objects.trim()})$(AR) $(ARFLAGS) ${archive} @${response}`;
  });
if (count === 0) throw new Error('No reviewed OpenSSL AR recipes found');
await writeFile(makefile, rewritten, 'utf8');
console.log(`Adapted ${count} generated archive recipes to LLVM response files.`);
