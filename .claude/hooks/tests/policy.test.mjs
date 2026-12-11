import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const settings = JSON.parse(readFileSync(new URL('../../settings.json', import.meta.url)));
const vault = '/Users/giancarlo/Desktop/Red Oak Consulting';

test('project settings preserve BRAIN and wire blocking command hooks', () => {
  assert.deepEqual(settings.permissions.additionalDirectories, [vault]);
  const hooks = settings.hooks?.PreToolUse ?? [];
  for (const name of ['Bash', 'Read', 'Edit', 'Write', 'NotebookEdit', 'Grep', 'Glob', 'mcp__plugin_vercel_vercel__deploy_to_vercel']) {
    const rows = hooks.filter(r => new RegExp(r.matcher).test(name)).flatMap(r => r.hooks);
    assert.equal(rows.length, 1, `expected one hook for ${name}`);
    assert.equal(rows[0].type, 'command');
    assert.match(rows[0].command, /"\$CLAUDE_PROJECT_DIR\/\.claude\/hooks\//);
    assert.match(rows[0].command, /\|\| exit 2$/);
  }
  assert(settings.permissions.allow.includes('Bash(node .claude/scripts/qa.mjs)'));
  assert(!settings.permissions.allow.some(r => r.startsWith('Bash') && r.includes('*')));
});
