// PreToolUse hook: refuses any edit to a .env file. Exit code 2 blocks the tool call.
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

// `.env` as a whole name, so `.env.example` and `process.env` don't count.
const ENV_NAME = /(?<![\w.-])\.env(?![\w.-])/i
const REDIRECT_TO_ENV = />\s*["']?(?:[^\s"';|&<>]*[\\/])?\.env(?![\w.-])/i
const WRITING_COMMAND =
  /(?<![\w.-])(tee|cp|mv|rm|dd|ln|touch|truncate|sed\s+(\S+\s+)*-i\S*|copy|move|del|ren|(set|add|clear)-content|out-file|tee-object|(new|remove|copy|move|rename)-item)(?![\w.-])/i

/** Windows opens `.ENV` and `.env.` as `.env` too. */
function isEnvFile(path) {
  return basename(path).toLowerCase().replace(/[. ]+$/, '') === '.env'
}

/** A best guess: a script can still write the file in ways no pattern sees. */
function writesEnvFile(command) {
  const segments = command.split(/[;&|\n]/)
  return REDIRECT_TO_ENV.test(command) || segments.some((part) => WRITING_COMMAND.test(part) && ENV_NAME.test(part))
}

const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'))
const path = input.file_path ?? input.notebook_path

if ((path && isEnvFile(path)) || (input.command && writesEnvFile(input.command))) {
  console.error('Blocked: .env must not be edited. Ask the user to make this change themselves.')
  process.exit(2)
}
