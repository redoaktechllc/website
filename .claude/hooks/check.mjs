// Local-only commit gate. Never run the proposed Git command or invoke npx.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { pathToFileURL } from 'node:url';

export const root = fs.realpathSync(path.resolve(import.meta.dirname, '../..'));
function block(reason) { throw new Error(reason); }

function localFile(relative, parent) {
  const file = fs.realpathSync(path.join(root, relative));
  if (!file.startsWith(path.join(root, parent) + '/') || !fs.statSync(file).isFile()) block('Expected project-local tool.');
  return file;
}
export function validateScript(script) {
  const manifest = path.join(root, 'package.json');
  const info = fs.lstatSync(manifest);
  if (!info.isFile() || info.nlink !== 1) block('Expected a regular project package.json.');
  const scripts = JSON.parse(fs.readFileSync(manifest, 'utf8')).scripts;
  if (scripts?.[script] !== `astro ${script}` || scripts[`pre${script}`] || scripts[`post${script}`]) {
    block(`Expected only the reviewed astro ${script} npm script (no lifecycle hooks).`);
  }
  return localFile('node_modules/.bin/astro', 'node_modules/astro');
}

export function checkBeforeCommit() {
  for (const pkg of ['@astrojs/check', 'typescript']) {
    try {
      const req = createRequire(path.join(root, 'package.json'));
      const entry = fs.realpathSync(req.resolve(pkg));
      if (!entry.startsWith(path.join(root, 'node_modules', pkg) + '/')) throw new Error();
      localFile(`node_modules/${pkg}/package.json`, `node_modules/${pkg}`);
    } catch { block(`Missing or unusable local ${pkg}; no install attempted.`); }
  }
  const astro = validateScript('build');
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, CI: 'true', NO_COLOR: '1',
    ASTRO_TELEMETRY_DISABLED: '1', npm_config_offline: 'true', npm_config_yes: 'false',
    npm_config_ignore_scripts: 'true', npm_config_audit: 'false', npm_config_update_notifier: 'false' };
  const run = (program, args, label) => {
    const r = spawnSync(program, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8', timeout: 90_000, killSignal: 'SIGKILL', maxBuffer: 2 * 1024 * 1024 });
    if (r.error || r.status !== 0) block(`${label} failed (${r.error?.code ?? r.signal ?? r.status}); commit blocked.`);
    return r.stdout;
  };
  const output = stripVTControlCharacters(run(astro, ['check'], 'astro check'));
  // Astro 5 can return zero if a checker import fails in CI without running diagnostics.
  if (!/^Result \([1-9]\d* files?\):\s*- 0 errors\s*$/m.test(output)) block('astro check did not report completed zero-error diagnostics.');
  run('npm', ['run', 'build'], 'npm run build');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { checkBeforeCommit(); console.log('astro check and npm run build passed.'); }
  catch (e) { console.error(e.message); process.exitCode = 2; }
}
