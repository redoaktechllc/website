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

test('dry tool calls: local commands pass; external, destructive and unrecognized forms stop', t => {
  const f = fixture(t);
  for (const cmd of ['git status', 'git diff --stat', 'git worktree list', 'node .claude/scripts/qa.mjs']) verdict(f.bash(cmd), 0, cmd);
  for (const cmd of ['vercel deploy --prod', 'vercel deploy', 'vercel', 'git push', 'gh pr create --draft', 'stripe version', 'npm install', 'npm ci', 'npx astro check', 'rm -rf dist', 'git clean -fd', 'git worktree remove old', 'git status && npm ci', 'node .claude/scripts/qa.mjs --prod', 'cat .env', 'git add .', 'git commit --amend']) verdict(f.bash(cmd), 2, cmd);
  for (const name of ['mcp__plugin_vercel_vercel__deploy_to_vercel', 'mcp__github__create_pull_request', 'mcp__filesystem__read_file', 'PowerShell']) verdict(f.call(name, {}), 2, name);
  verdict(f.call('Bash', { command: 'git status' }, f.brain), 2, 'unexpected cwd');
  verdict(f.raw('{bad json'), 2, 'malformed');
  verdict(f.raw('{}'), 2, 'missing fields');
  assert.equal(hook.onFailure, 'block');
});

test('file tools: enforce canonical project and vault scope including multi-file searches', t => {
  const f = fixture(t);
  const file = (name, file_path, more = {}) => f.call(name, { file_path, ...more });
  verdict(file('Read', 'src/app.ts'), 0, 'source read');
  verdict(file('Edit', 'src/app.ts'), 0, 'source edit');
  verdict(file('Read', path.join(f.brain, 'AGENTS.md')), 0, 'vault rules');
  verdict(file('Read', path.join(f.brain, draft)), 0, 'inbox read');
  verdict(file('Write', path.join(f.brain, draft)), 0, 'claude draft');
  verdict(file('Edit', path.join(f.brain, log), { old_string: 'anchor', new_string: 'anchor\nentry' }), 0, 'log addition');
  for (const rel of [log, '01 Company/Decision Log.md', '09 Agent Inbox/README.md', '09 Agent Inbox/2026-12-11 hermes research - Test.md']) verdict(file('Write', path.join(f.brain, rel)), 2, rel);
  verdict(file('Edit', path.join(f.brain, log), { old_string: 'entry', new_string: '' }), 2, 'log deletion');
  for (const p of ['.env', 'src/.ENV.example', '.git', 'node_modules/a/index.js', 'dist/index.html', 'brand/logo.png', 'shots/archive/390.png', 'package-lock.json', path.join(f.brain, '04 Sales/Clients/test.md'), path.join(f.brain, '_archive/private.md'), `${f.root}-other/file`]) {
    for (const name of ['Read', 'Write', 'Edit']) verdict(file(name, p), 2, `${name} ${p}`);
    verdict(f.call('NotebookEdit', { notebook_path: p }), 2, 'notebook');
  }
  verdict(file('Write', '.claude/hooks/pre-tool-use.mjs'), 2, 'self protection');
  for (const name of ['Grep', 'Glob']) {
    verdict(f.call(name, { path: 'src', pattern: name === 'Grep' ? 'app' : '**/*.ts' }), 0, name);
    verdict(f.call(name, { path: f.brain, pattern: '**/*' }), 2, 'vault traversal');
    verdict(f.call(name, { pattern: '**/*' }), 2, 'implicit whole-workspace search');
  }
  fs.symlinkSync(f.brain, path.join(f.root, 'src/link'));
  verdict(file('Write', 'src/link/new.md'), 2, 'symlink parent');
  verdict(f.call('Grep', { path: 'src', pattern: 'test' }), 2, 'search through nested link');
  verdict(f.call('Glob', { path: 'src', pattern: '../**' }), 2, 'glob traversal');
  f.put(path.join(f.root, 'src/.env.test'), 'fixture only');
  fs.unlinkSync(path.join(f.root, 'src/link'));
  verdict(f.call('Grep', { path: 'src', pattern: 'fixture' }), 2, 'directory containing environment file');
});

test('only direct report and screenshot reads from the newest QA run', t => {
  const f = fixture(t);
  const old = 'shots/qa-2026-12-10T12-34-56-789Z-abc123';
  const latest = 'shots/qa-2026-12-11T12-34-56-789Z-def456';
  for (const run of [old, latest]) for (const file of ['report.json', 'report.txt', '0-home-390.png', '1-insights-1440.png', 'build.log']) f.put(path.join(f.root, run, file));
  for (const file of ['report.json', 'report.txt', '0-home-390.png', '1-insights-1440.png']) {
    verdict(f.call('Read', { file_path: `${latest}/${file}` }), 0, file);
    verdict(f.call('Read', { file_path: `${old}/${file}` }), 2, 'old run');
    verdict(f.call('Write', { file_path: `${latest}/${file}` }), 2, 'callback owns output');
  }
  verdict(f.call('Read', { file_path: `${latest}/build.log` }), 2, 'arbitrary run file');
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
  verdict(f.bash('npm run build'), 2, 'changed build');
  verdict(f.commit(), 2, 'changed build in gate');
});
