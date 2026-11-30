#!/usr/bin/env node
'use strict';
/**
 * Brings the schema to head and seeds a fully-populated demo hospital.
 *
 * Idempotent: running it again when the `demo` tenant already exists is a
 * no-op. To start over, delete the demo hospital first (or drop the database
 * and re-run this script).
 *
 * Run with:  npm run db:demo
 */
const { execFileSync } = require('child_process');
const path = require('path');

const isWin  = process.platform === 'win32';
const apiDir = path.resolve(__dirname, '..', 'apps', 'api');
const binDir = isWin ? path.join(apiDir, 'venv', 'Scripts') : path.join(apiDir, 'venv', 'bin');
const python = path.join(binDir, isWin ? 'python.exe' : 'python');
const alembic = path.join(binDir, isWin ? 'alembic.exe' : 'alembic');

function run(exe, args) {
  execFileSync(exe, args, { stdio: 'inherit', cwd: apiDir });
}

// The backend migrates on boot, but running the demo seed standalone should
// work too — this makes it safe to run before the API has ever been started.
run(alembic, ['upgrade', 'head']);

const shouldReset = process.argv.includes('--reset');

const snippet = [
  'from app.demo import seed_demo, reset_demo',
  'from app.database import SessionLocal',
  'db = SessionLocal()',
  'try:',
  `    if ${shouldReset ? 'True' : 'False'}:`,
  '        reset_demo(db)',
  '    result = seed_demo(db)',
  '    print(result)',
  'finally:',
  '    db.close()',
].join('\n');

try {
  run(python, ['-c', snippet]);
} catch (err) {
  process.exit(err.status ?? 1);
}
