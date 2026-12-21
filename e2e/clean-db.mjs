// Removes the end-to-end database and its backup, so a run starts from a missing file.
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = join(dirname(fileURLToPath(import.meta.url)), '.tmp')
rmSync(folder, { recursive: true, force: true })
mkdirSync(folder, { recursive: true })
