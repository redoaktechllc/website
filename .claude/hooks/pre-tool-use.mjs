// Claude command hook: silence on success (normal permissions still apply), 2 to block.
import fs from 'node:fs';
import path from 'node:path';
import { root, checkBeforeCommit, validateScript } from './check.mjs';
import { fileTool, sourceFile } from './files.mjs';

function block(reason) { throw new Error(reason); }
const metadata = new Set(['git status', 'git status --short', 'git diff --stat', 'git worktree list', 'git log -1 --oneline']);
const files = new Set(['Read', 'Edit', 'Write', 'NotebookEdit', 'Grep', 'Glob']);
const passive = new Set(['AskUserQuestion', 'TodoWrite', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate', 'EnterPlanMode', 'ExitPlanMode']);

function shell(input, cwd) {
  if (cwd !== root || fs.realpathSync(process.cwd()) !== root) block('Run local commands from the project root.');
  if (input.dangerouslyDisableSandbox || input.run_in_background && input.command !== 'npm run dev' && input.command !== 'npm run preview') block('Unsafe execution mode.');
  const cmd = input.command;
  if (typeof cmd !== 'string' || !cmd || /[\x00-\x1f\x7f]/.test(cmd)) block('Expected one literal command.');
  if (metadata.has(cmd)) return;
  if (cmd === 'node .claude/hooks/check.mjs') return;
  if (cmd === 'node .claude/scripts/qa.mjs') {
    const callback = path.join(root, '.claude/scripts/qa.mjs');
    if (fs.realpathSync(callback) !== callback || !fs.statSync(callback).isFile()) block('Missing project QA callback.');
    return;
  }
  const script = /^npm run (dev|build|preview)$/.exec(cmd);
  if (script) { validateScript(script[1]); return; }
  const single = /^git (?:add|diff) -- ([\w./-]+)$/.exec(cmd);
  if (single) { sourceFile(single[1]); return; }
  if (/^git switch -c (?:feat|rework)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cmd)) return;
  // Deliberately no generic shell parser: only an ordinary quoted message, no
  // flags, expansions, redirections, secondary commands or multi-line input.
  if (/^git commit -m (?:"[a-zA-Z0-9][a-zA-Z0-9 .,:()/_-]{0,119}"|'[a-zA-Z0-9][a-zA-Z0-9 .,:()/_-]{0,119}')$/.test(cmd)) { checkBeforeCommit(); return; }
  block('Command outside the project allowlist. Use file tools, a named local check, or an owner-run action.');
}

try {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'));
  const { hook_event_name, tool_name, tool_input, cwd } = event;
  if (hook_event_name !== 'PreToolUse' || !tool_input || typeof tool_input !== 'object' || Array.isArray(tool_input) || !path.isAbsolute(cwd)) block('Malformed PreToolUse event.');
  if (tool_name === 'Bash') shell(tool_input, cwd);
  else if (files.has(tool_name)) fileTool(tool_name, tool_input, cwd);
  else if (!passive.has(tool_name) && tool_name !== 'Agent' && tool_name !== 'Task' && tool_name !== 'Skill') block('Tool outside project policy (including MCP).');
  else if (tool_input.isolation || tool_input.mode === 'bypassPermissions') block('Unexpected delegation mode.');
} catch (error) {
  // Never echo the tool payload, file contents, command output or secret values.
  console.error('Red Oak policy: ' + (error.constructor === Error && !error.code ? error.message : 'Invalid input or missing project prerequisite.'));
  process.exitCode = 2;
}
