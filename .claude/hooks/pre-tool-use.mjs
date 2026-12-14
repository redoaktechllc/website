// This hook only gates local git commits. All other actions go through
// Claude's native deny / ask / allow rules; silence is NOT blanket approval.
// This is not a shell sandbox and must not be treated as one.
import fs from 'node:fs';
import { checkBeforeCommit } from './check.mjs';

try {
  const event = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (event.hook_event_name !== 'PreToolUse' || event.tool_name !== 'Bash' ||
      typeof event.tool_input?.command !== 'string' || !event.tool_input.command.trim()) {
    throw new Error('Malformed Bash PreToolUse event.');
  }
  // Cover normal git commit invocations, including git -C/-c and shell chains.
  // Never execute the proposed command. The helper runs only the local checks.
  const commit = /(?:^|[\s;&|()])(?:[\w./-]+\/)?git\s+(?:[^\r\n;&|]*?\s+)?commit(?:\s|$)/;
  if (commit.test(event.tool_input.command)) checkBeforeCommit();
} catch (error) {
  console.error('Red Oak commit gate: ' +
    (error.constructor === Error && !error.code ? error.message : 'Invalid hook input or missing local prerequisite.'));
  process.exitCode = 2;
}
