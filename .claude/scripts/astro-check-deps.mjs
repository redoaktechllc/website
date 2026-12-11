// Astro 5 can return zero without running diagnostics if these are missing.
// Import (not just resolve) what Astro itself imports; never prompt or fetch.
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const modules = path.resolve(import.meta.dirname, '../../node_modules');
for (const name of ['@astrojs/check', 'typescript']) {
  try {
    const entry = await realpath(fileURLToPath(import.meta.resolve(name)));
    if (!entry.startsWith(path.join(modules, name) + path.sep)) throw Error('Not installed in this worktree');
    await import(name);
  }
  catch (error) {
    console.error(`BLOCK: astro check needs a working ${name}: ${error.message}`);
    process.exitCode = 2;
  }
}
