#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const skipDirs = new Set(['node_modules', '.git', 'vendor', 'coverage', 'voice-out']);
const sourceExt = new Set(['.js', '.mjs', '.cjs']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(root);
let failed = false;

for (const file of files.filter((f) => sourceExt.has(f.slice(f.lastIndexOf('.'))))) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) {
    failed = true;
    console.error(`syntax error: ${relative(root, file)}\n${r.stderr}`);
  }
}

for (const file of files.filter((f) => f.endsWith('.json'))) {
  try {
    JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    failed = true;
    console.error(`invalid json: ${relative(root, file)}: ${e.message}`);
  }
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const rel of Object.values(pkg.exports || {})) {
  if (rel.includes('*')) continue; // wildcard subpath export, e.g. ./locale/*.json
  try { statSync(join(root, rel)); } catch {
    failed = true;
    console.error(`missing export target: ${rel}`);
  }
}

if (failed) process.exit(1);
console.log(`check ok — ${files.length} files inspected`);
