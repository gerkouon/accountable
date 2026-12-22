// PreToolUse hook for the reviewer agent only: lets it run one read-only git or grep command.
// Exit code 2 blocks the tool call.
import { readFileSync } from 'node:fs'

const READ_ONLY_COMMAND = /^(git (status|diff|log|show|ls-files)|git branch --show-current|grep|rg)(\s|$)/
const CHAINING_OR_REDIRECT = /[;&|<>`\n]|\$\(/
const WRITES_FILE = /--output\b/

const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'))
const command = (input.command ?? '').trim()

const allowed = READ_ONLY_COMMAND.test(command) && !CHAINING_OR_REDIRECT.test(command) && !WRITES_FILE.test(command)
if (!allowed) {
  console.error('Blocked: the reviewer may run only one read-only git or grep command, with no pipes, chaining or redirects.')
  process.exit(2)
}
