import fs from 'node:fs';
import path from 'node:path';
import { root } from './check.mjs';

const [vault] = JSON.parse(fs.readFileSync(path.join(root, '.claude/settings.json'))).permissions.additionalDirectories;
const projectNotes = '08 Roadmap/Projects/Website Rework/Website Rework - ';
const log = projectNotes + 'Log.md';
const vaultReads = new Set(['AGENTS.md', '09 Agent Inbox/README.md', log, projectNotes + 'Brief.md', projectNotes + 'Tasks.md',
  '01 Company/Company Overview.md', '01 Company/Business Facts.md', '01 Company/Decision Log.md',
  '02 Offers/Offer Ladder & Pricing.md', '02 Offers/Ideal Clients.md', '03 Marketing/Messaging & Brand Voice.md',
  '03 Marketing/Marketing Engine.md', '03 Marketing/Outreach Scripts.md', '03 Marketing/Content System.md',
  '04 Sales/Sales Process.md', '04 Sales/Discovery Call Script.md', '05 Delivery/Delivery Standards.md',
  '07 Operations/Payments & Revenue Architecture.md', '07 Operations/AI Operating System.md',
  '07 Operations/Workspace Registry.md', '07 Operations/Owner Daily Rhythm.md', '08 Roadmap/90-Day Launch Plan.md']);
const draft = /^09 Agent Inbox\/\d{4}-\d\d-\d\d (\w+) [\w-]+ - [^/.][^/]*\.md$/;
const denied = message => { throw new Error(message); };
const under = (p, dir) => p === dir || p.startsWith(dir + '/');

// Reject ambiguous paths rather than normalizing them into an allowed location.
// Check every existing component, including parents of not-yet-created files.
function inspect(base, full) {
  if (fs.realpathSync(base) !== base) denied('Unexpected scope root.');
  let p = base, info = fs.lstatSync(base);
  for (const part of path.relative(base, full).split('/').filter(Boolean)) {
    p = path.join(p, part);
    info = fs.lstatSync(p, { throwIfNoEntry: false });
    if (info && !(info.isDirectory() || (info.isFile() && info.nlink === 1))) denied('Links and special files are outside scope.');
  }
  return info;
}
function projectPath(rel, write) {
  const lower = rel.toLowerCase();
  const parts = lower.split('/');
  const blocked = parts.some(p => (p.startsWith('.') && p !== '.claude') ||
    ['node_modules', 'dist', 'package-lock.json', 'secrets', 'credentials', 'settings.local.json'].includes(p) ||
    /(?:\.(?:pem|key|p12|pfx)|^id_(?:rsa|ed25519))$/.test(p));
  if (blocked || /^brand\/.*\.png$/.test(lower)) denied('Protected environment, generated, or private path.');
  if (parts.includes('shots') && (write || !currentShot(rel))) denied('Historical or unrecognized QA artifact.');
  if (write && (!/^(src|public)\//.test(rel) || parts.includes('.claude'))) denied('Edits are limited to site source and public assets.');
}

// qa.mjs creates qa-<ISO UTC timestamp>-<mkdtemp suffix>. Compare directory
// names, not mutable file mtimes. Never open historical files or follow links.
function currentShot(rel) {
  const parts = rel.split('/');
  const run = /^qa-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z)-[A-Za-z0-9]{6}$/;
  if (parts.length !== 3 || parts[0] !== 'shots' || !run.test(parts[1]) ||
      !/^(?:report\.(?:json|txt)|\d+-[a-z\d-]*-(?:390|1440)\.png)$/i.test(parts[2])) return false;
  const dir = path.join(root, 'shots');
  if (!inspect(root, dir)?.isDirectory()) return false;
  const stamp = run.exec(parts[1])[1];
  let found = false;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const other = entry.isDirectory() && run.exec(entry.name);
    if (!other) continue;
    if (entry.name === parts[1]) found = true;
    else if (other[1] >= stamp) return false; // includes ambiguous simultaneous runs
  }
  return found;
}
function authorize(raw, cwd, mode, input = {}) {
  if (typeof raw !== 'string' || !raw || /[\x00-\x1f\\*?\[\]{}~]/.test(raw) || raw.split('/').includes('..')) denied('Expected a single literal path.');
  const full = path.resolve(cwd, raw);
  const isVault = under(full, vault);
  if (!isVault && !under(full, root)) denied('Path is outside the project and approved vault notes.');
  const base = isVault ? vault : root;
  const rel = path.relative(base, full);
  const write = mode !== 'Read';
  if (isVault) {
    const author = draft.exec(rel)?.[1];
    if (write && rel === log) {
      if (mode !== 'Edit' || input.replace_all || typeof input.old_string !== 'string' || !input.old_string ||
          typeof input.new_string !== 'string' || !input.new_string.startsWith(input.old_string + '\n')) denied('Log edits must append after the final anchor.');
    } else if (write ? author !== 'claude' : !author && !vaultReads.has(rel)) denied('Not an approved vault destination.');
  } else projectPath(rel, write);
  const info = inspect(base, full);
  if (isVault && write && rel === log) {
    const text = fs.readFileSync(full, 'utf8');
    const anchor = input.old_string;
    if ((!text.endsWith(anchor) && !text.endsWith(anchor + '\n')) || text.indexOf(anchor) !== text.lastIndexOf(anchor)) denied('Use a unique final log anchor.');
  }
  return { full, info, isVault };
}
export function fileTool(tool, input, cwd) {
  const search = tool === 'Grep' || tool === 'Glob';
  if (!search) {
    const p = tool === 'NotebookEdit' ? input.notebook_path : input.file_path;
    const { info } = authorize(p, cwd, tool, input);
    if (info?.isDirectory()) denied('Use a scoped search instead of a directory read/write.');
    return;
  }
  if (typeof input.pattern !== 'string' || !input.path) denied('Specify a bounded search path.');
  // Glob patterns must stay inside the specified directory. Do not accept rg option/glob expressions.
  const glob = tool === 'Glob' ? input.pattern : input.glob;
  if (glob !== undefined && (!/^[\w*?./ -]+$/.test(glob) || glob.startsWith('/') || glob.startsWith('-') || glob.includes('..'))) denied('Unsafe search glob.');
  const { full, info, isVault } = authorize(input.path, cwd, 'Read');
  if (info?.isFile()) return;
  if (!info?.isDirectory() || isVault || !/^(src|public)(\/|$)/.test(path.relative(root, full))) denied('Search a site source subtree or one approved note.');
  // File denies do not themselves constrain every recursive tool. Inspect metadata
  // only; refuse mixed or oversized trees rather than ever opening their contents.
  let budget = 3000;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (--budget < 0) denied('Search a smaller subtree.');
      const next = path.join(dir, entry.name);
      const { info: child } = authorize(next, cwd, 'Read');
      if (child?.isDirectory()) walk(next);
      else if (!child?.isFile()) denied('Unexpected search entry.');
    }
  }
  walk(full);
}
export function sourceFile(raw) {
  if (!/^(src|public)\/[\w./-]+$/.test(raw)) denied('Use a single explicit source file.');
  const { info } = authorize(raw, root, 'Edit');
  if (!info?.isFile()) denied('Expected an existing site file.');
}
