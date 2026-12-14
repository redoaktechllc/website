// Run from this worktree: node .claude/scripts/qa.mjs. No installs or live URLs.
import { spawn } from 'node:child_process';
import { cp, lstat, mkdir, mkdtemp, open, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { serveBuild } from './qa-server.mjs';
import { checkLinks } from './qa-links.mjs';
import { auditHome } from './qa-audit.mjs';

const root = path.resolve(import.meta.dirname, '../..');
if (process.argv.length !== 2 || process.cwd() !== root) throw Error('Use node .claude/scripts/qa.mjs from the worktree root, without arguments');
const shots = path.join(root, 'shots');
await mkdir(shots, { recursive: true });
if (await realpath(shots) !== shots) throw Error('Refusing a symlinked shots directory');
const dir = await mkdtemp(path.join(shots, `qa-${new Date().toISOString().replace(/[:.]/g, '-')}-`));
const scratch = await mkdtemp(path.join(dir, '.work-'));
const project = path.join(scratch, 'project');
const astro = path.join(root, 'node_modules/.bin/astro');
const blocked = reason => ({ status: 'BLOCK', reason });
const gates = Object.fromEntries(['typecheck', 'build', 'links', 'screenshots', 'console', 'lighthouse'].map(k => [k, blocked('Not run')]));
const report = { started: new Date().toISOString(), node: process.version, gates };
let server, browser, child;

// Isolate Astro's .astro/, dist/, node_modules/.vite and temporary sources under
// shots/. Never use an older dist or copy env files. Source directories are read only.
async function prepare() {
  await mkdir(project);
  for (const name of ['astro.config.mjs', 'tsconfig.json', 'package.json']) {
    await symlink(path.join(root, name), path.join(project, name));
  }
  for (const name of ['src', 'public']) {
    await cp(path.join(root, name), path.join(project, name), { recursive: true,
      filter: async file => {
        if (path.basename(file).startsWith('.env')) return false;
        if ((await lstat(file)).isSymbolicLink()) throw Error(`Refusing symlink in ${name}: ${path.relative(root, file)}`);
        return true;
      },
    });
  }
  if (!(await realpath(astro)).startsWith(path.join(root, 'node_modules/astro/'))) throw Error('Missing local Astro CLI');
}

function stopChild() {
  if (child?.pid) {
    try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
  }
}
async function run(command, args, log) {
  const file = await open(path.join(dir, log), 'w');
  try {
    return await new Promise((resolve, reject) => {
      child = spawn(command, args, { cwd: project, detached: true, stdio: ['ignore', file.fd, file.fd],
        env: { PATH: process.env.PATH, HOME: scratch, TMPDIR: scratch, CI: 'true', ASTRO_TELEMETRY_DISABLED: '1',
          npm_config_offline: 'true', npm_config_update_notifier: 'false', npm_config_ignore_scripts: 'true' } });
      const timer = setTimeout(stopChild, 90000);
      child.once('error', reject);
      child.once('close', (code, signal) => { clearTimeout(timer); child = undefined; resolve(code ?? signal); });
    });
  } finally { await file.close(); }
}
async function buildAndCheck() {
  const deps = await run(process.execPath, [path.join(import.meta.dirname, 'astro-check-deps.mjs')], 'check-deps.log');
  if (deps !== 0) gates.typecheck = blocked((await readFile(path.join(dir, 'check-deps.log'), 'utf8')).trim());
  else {
    const code = await run(astro, ['check'], 'check.log');
    const diagnostics = stripVTControlCharacters(await readFile(path.join(dir, 'check.log'), 'utf8'));
    gates.typecheck = { status: code !== 0 ? 'FAIL' : /Result \([1-9]\d* files?\):\s*- 0 errors/m.test(diagnostics) ? 'PASS' : 'BLOCK', code, artifact: 'check.log' };
  }
  // npm run prepends ancestor node_modules/.bin directories. The reviewed local
  // Astro binary was verified in prepare(); offline mode disables npm fetches.
  const { scripts } = JSON.parse(await readFile(path.join(project, 'package.json'), 'utf8'));
  if (scripts.build !== 'astro build' || scripts.prebuild || scripts.postbuild) throw Error('Build script has changed; review the QA runner');
  const code = await run('npm', ['run', 'build'], 'build.log');
  gates.build = { status: code === 0 ? 'PASS' : 'FAIL', code, artifact: 'build.log' };
  return code === 0;
}

async function capture(chromium) {
  browser = await chromium.launch({ timeout: 15000 });
  const captures = [], errors = [], missed = [];
  for (const width of [390, 1440]) {
    const mobile = width === 390;
    const context = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 },
      isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
    try {
      await context.route('**/*', r => new URL(r.request().url()).origin === server.origin && ['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort());
      await context.routeWebSocket('**/*', ws => ws.close());
      for (const [i, route] of server.pages.entries()) {
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const error = message => errors.push({ route, width, message });
        page.on('console', m => { if (m.type() === 'error') error(m.text()); });
        page.on('pageerror', e => error(e.message));
        try {
          const response = await page.goto(server.origin + route, { waitUntil: 'networkidle', timeout: 15000 });
          if (response?.status() !== 200 || new URL(page.url()).pathname !== route) throw Error(`Unexpected navigation: ${response?.status()} ${page.url()}`);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const actualWidth = await page.evaluate(() => window.innerWidth);
          if (actualWidth !== width) throw Error(`Viewport was ${actualWidth}px`);
          const slug = route === '/' ? 'home' : route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
          const artifact = `${i}-${slug}-${width}.png`;
          await page.screenshot({ path: path.join(dir, artifact), fullPage: true, animations: 'disabled' });
          captures.push({ route, width, artifact });
        } catch (e) { missed.push({ route, width, reason: e.message }); }
        finally { await page.close(); }
      }
    } finally { await context.close(); }
  }
  gates.screenshots = { status: missed.length ? 'FAIL' : 'PASS', captures, missed };
  gates.console = { status: errors.length ? 'FAIL' : missed.length ? 'BLOCK' : 'PASS', errors };
}

// A hard deadline also bounds browser calls without individual timeout support.
// On cancellation, preserve partial evidence, stop the child group, and exit;
// browser transports and the in-process HTTP listener close on process exit.
function finish() {
  const states = Object.values(gates).map(g => g.status);
  report.status = states.includes('FAIL') ? 'FAIL' : states.includes('BLOCK') ? 'BLOCK' : 'PASS';
  report.finished = new Date().toISOString();
  const summary = [`QA ${report.status}`, ...Object.entries(gates).map(([name, g]) => `${name}: ${g.status}${g.reason ? ' — ' + g.reason : ''}`), `Evidence: ${path.relative(root, dir)}/report.json`].join('\n');
  return Promise.all([writeFile(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n'),
    writeFile(path.join(dir, 'report.txt'), summary + '\n')]).then(() => {
    console.log(summary); process.exitCode = report.status === 'PASS' ? 0 : report.status === 'FAIL' ? 1 : 2;
  });
}
async function cancel(reason) {
  gates.runner = blocked(reason); stopChild();
  const hardStop = setTimeout(() => process.exit(2), 2000);
  try { await finish(); } finally { clearTimeout(hardStop); process.exit(2); }
}
const deadline = setTimeout(() => cancel('Five-minute QA deadline exceeded'), 300000);
process.once('SIGTERM', () => cancel('Received SIGTERM'));
process.once('SIGINT', () => cancel('Interrupted'));
console.log(`QA artifacts: ${path.relative(root, dir)}/`);
try {
  await prepare();
  if (await buildAndCheck()) {
    server = await serveBuild(path.join(project, 'dist'));
    report.origin = server.origin; report.pages = server.pages;
    try { gates.links = await checkLinks(server); } catch (e) { gates.links = blocked(e.message); }
    try {
      const { chromium } = await import('playwright');
      try { await capture(chromium); } catch (e) { gates.screenshots = gates.console = blocked(e.message); }
      finally { await browser?.close(); }
      try { gates.lighthouse = await auditHome({ origin: server.origin, dir, profile: path.join(scratch, 'chrome'), chromium }); }
      catch (e) { gates.lighthouse = blocked(e.message); }
    } catch (e) { gates.runner = blocked(e.message); }
  }
} catch (e) { gates.runner = blocked(e.message); }
finally {
  try {
    await server?.close();
    if (server) report.serverClosed = true;
    await rm(scratch, { recursive: true, force: true });
  } catch (e) { gates.cleanup = blocked(e.message); }
  await finish(); clearTimeout(deadline);
}
