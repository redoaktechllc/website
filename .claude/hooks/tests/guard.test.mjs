import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const hooks = path.resolve(import.meta.dirname, '..');
const project = path.resolve(hooks, '../..');
const log = '08 Roadmap/Projects/Website Rework/Website Rework - Log.md';
const draft = '09 Agent Inbox/2026-12-11 claude proposal - Test.md';
const settings = JSON.parse(fs.readFileSync(path.join(project, '.claude/settings.json')));
const hook = settings.hooks.PreToolUse[0].hooks[0];

// Exercise the configured shell wrapper, not just the decision function. No tool_input
// command is executed. Even PATH, HOME, vault and the project are local fixtures.
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, 'guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'website with spaces');
  const bin = path.join(dir, 'bin');
  const put = (file, data = '') => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data, { mode: 0o755 });
  };
  const brain = path.join(dir, 'BRAIN');
  const env = { PATH: bin, HOME: dir, CLAUDE_PROJECT_DIR: root };
  fs.mkdirSync(bin);
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  for (const f of fs.readdirSync(hooks).filter(f => f.endsWith('.mjs'))) {
    put(path.join(root, '.claude/hooks', f), fs.readFileSync(path.join(hooks, f)));
  }
  // Only the trusted settings source selects the vault, never the tool payload.
  put(path.join(root, '.claude/settings.json'), JSON.stringify({ permissions: { additionalDirectories: [brain] } }));
  put(path.join(root, 'package.json'), JSON.stringify({ scripts: { build: 'astro build', dev: 'astro dev', preview: 'astro preview' } }));
  put(path.join(root, 'src/app.ts'));
  put(path.join(root, '.claude/scripts/qa.mjs'), 'throw Error("guard must not run QA")');
  put(path.join(brain, log), 'existing log\nanchor');
  put(path.join(brain, 'AGENTS.md'));
  const raw = input => spawnSync('/bin/sh', ['-c', hook.command], { cwd: root, env, input, encoding: 'utf8' });
  const call = (tool_name, tool_input, cwd = root) => raw(JSON.stringify({ hook_event_name: 'PreToolUse', cwd, tool_name, tool_input }));
  const bash = command => call('Bash', { command });
  const stub = (file, body) => put(file, `#!/bin/sh\n${body}\n`);
  return { root, bin, brain, put, call, raw, bash, stub };
}
function verdict(result, code, label) {
  assert.equal(result.status, code, `${label}: ${result.stderr}`);
  assert.equal(result.stdout, '', label);
  if (code === 2) assert(result.stderr.trim(), label);
}

test('normal development commands reach Claude permissions rather than a hook hard deny', t => {
  const f = fixture(t);
  // These are inert hook payloads. No installs, deletes or deployment tools run.
  for (const cmd of ['git status', 'git diff --stat && ls .claude/skills',
    'npm run build', 'npx astro check', 'npx shadcn@latest --version',
    'npm install --save-dev @astrojs/check lighthouse', 'node --test .claude/scripts/qa.test.mjs',
    'git add src/app.ts', 'vercel deploy', 'gh pr view 1']) {
    verdict(f.bash(cmd), 0, cmd);
  }
});

test('configuration uses approval prompts for installs and external actions, not blanket bans', () => {
  const { allow, ask = [], deny, additionalDirectories } = settings.permissions;
  for (const rule of ['Bash(npx *)', 'Bash(npm install *)', 'Bash(vercel *)',
    'Bash(git push *)', 'Bash(gh pr *)', 'Bash(stripe *)']) {
    assert(ask.includes(rule), `missing approval: ${rule}`);
    assert(!deny.includes(rule), `still hard-disabled: ${rule}`);
  }
  for (const rule of ['Read(//**/.env*)', 'Edit(//**/.env*)', 'Edit(/.claude/**)',
    'Bash(vercel *--prod*)', 'Bash(git push *--force*)', 'Bash(git push * main*)']) {
    assert(deny.includes(rule), `missing protection: ${rule}`);
  }
  for (const rule of ['Read(/dist/**)', 'Read(/node_modules/**)', 'Read(/package-lock.json)',
    'Read(/shots/baseline-*/**)']) assert(!deny.includes(rule), `unnecessary read ban: ${rule}`);
  assert(!allow.includes('Bash'), 'do not auto-approve arbitrary shell commands');
  assert(additionalDirectories.includes('/Users/giancarlo/Desktop/Red Oak Consulting'));
  assert.equal(settings.hooks.PreToolUse[0].matcher, 'Bash');
  assert.equal(hook.onFailure, undefined, 'omit unsupported hook options');
});

test('malformed hook events fail closed', t => {
  const f = fixture(t);
  verdict(f.raw('{bad json'), 2, 'malformed');
  verdict(f.raw('{}'), 2, 'missing fields');
});

function gateFixture(t) {
  const f = fixture(t);
  const file = rel => path.join(f.root, rel);
  for (const pkg of ['@astrojs/check', 'typescript']) {
    f.put(file(`node_modules/${pkg}/package.json`), JSON.stringify({ name: pkg, main: 'index.js' }));
    f.put(file(`node_modules/${pkg}/index.js`));
  }
  f.put(file('node_modules/astro/astro.js'), '#!/bin/sh\nprintf "astro %s\\n" "$*" >> calls\ntest "$CI:$npm_config_offline:$1" = true:true:check || exit 1\nprintf "Result (2 files):\\n- 0 errors\\n"\n');
  fs.mkdirSync(file('node_modules/.bin'));
  fs.symlinkSync('../astro/astro.js', file('node_modules/.bin/astro'));
  f.stub(path.join(f.bin, 'npm'), 'printf "npm %s\\n" "$*" >> calls\ntest "$npm_config_ignore_scripts:$npm_config_offline:$*" = "true:true:run build"');
  const commit = () => f.bash('git commit -m "feat: test gate"');
  const calls = () => fs.existsSync(file('calls')) ? fs.readFileSync(file('calls'), 'utf8') : '';
  return { ...f, file, commit, calls };
}
test('commit gate: only completed local diagnostics then npm run build; no git binary', t => {
  const f = gateFixture(t);
  verdict(f.commit(), 0, 'stub commit request');
  assert.equal(f.calls(), 'astro check\nnpm run build\n');
});
for (const pkg of ['@astrojs/check', 'typescript']) test(`commit gate: missing local ${pkg} blocks before execution`, t => {
  const f = gateFixture(t);
  fs.unlinkSync(f.file(`node_modules/${pkg}/index.js`));
  verdict(f.commit(), 2, pkg);
  assert.equal(f.calls(), '');
});
for (const [label, body] of [['failed check', 'exit 1'], ['zero exit but no diagnostics', 'exit 0']]) test(`commit gate: ${label} skips build`, t => {
  const f = gateFixture(t);
  f.stub(f.file('node_modules/astro/astro.js'), `printf 'astro check\\n' >> calls\n${body}`);
  verdict(f.commit(), 2, label);
  assert.equal(f.calls(), 'astro check\n');
});
test('commit gate: failed build blocks; unexpected build scripts are never invoked', t => {
  const f = gateFixture(t);
  f.stub(path.join(f.bin, 'npm'), 'exit 5');
  verdict(f.commit(), 2, 'failed build');
  f.put(f.file('package.json'), JSON.stringify({ scripts: { build: 'unexpected' } }));
  verdict(f.bash('npm run build'), 0, 'normal build reaches permissions');
  verdict(f.commit(), 2, 'changed build in gate');
});
