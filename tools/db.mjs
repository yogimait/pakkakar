/**
 * Prisma runner that loads the repository-root .env, so workspace scripts behave the same from
 * any terminal. Usage: node tools/db.mjs deploy|migrate|generate|studio
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from 'node:process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) loadEnvFile(envFile);

const commands = {
  deploy: ['migrate', 'deploy'],
  migrate: ['migrate', 'dev'],
  generate: ['generate'],
  studio: ['studio'],
};
const command = commands[process.argv[2]];
if (!command) {
  console.error('Usage: node tools/db.mjs deploy|migrate|generate|studio');
  process.exit(1);
}

const prismaCli = join(root, 'node_modules', 'prisma', 'build', 'index.js');
if (!existsSync(prismaCli)) {
  console.error('Prisma CLI not found. Run npm install first.');
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  [prismaCli, ...command, '--schema', 'apps/api/prisma/schema.prisma'],
  { cwd: root, stdio: 'inherit' },
);
process.exit(result.status ?? 1);
