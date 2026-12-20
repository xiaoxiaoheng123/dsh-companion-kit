#!/usr/bin/env node
/**
 * companion-kit CLI — status, check, install/restore voice hook, and smoke-test
 * speech without opening a DSH session.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyCompanionConfig, resolveHome, restoreCompanionConfig,
} from '../lib/config.js';

const ADAPTER_PATH = fileURLToPath(new URL('../adapter/edge-chat.mjs', import.meta.url));
const HOME = resolveHome();
const cmd = (process.argv[2] || 'status').toLowerCase();

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; }
}

function status() {
  const voice = readJson(join(HOME, 'voice.json'));
  const own = readJson(join(HOME, 'companion-voice.json'));
  const seeNow = readJson(join(HOME, 'see-now.json'));
  console.log(`DSH home          : ${HOME}`);
  console.log(`bundled adapter   : ${ADAPTER_PATH}`);
  console.log(`voice.json adapter: ${voice?.adapter ?? '(none)'}`);
  console.log(`using this kit    : ${voice?.adapter === ADAPTER_PATH ? 'yes' : 'no'}`);
  console.log(`companion voice   : ${own?.voice ?? '(not configured)'}`);
  console.log(`see-now tuning    : ${seeNow ? JSON.stringify(seeNow) : '(none)'}`);
}

async function check() {
  const adapter = await import('../adapter/edge-chat.mjs');
  const ffmpeg = adapter.findFfmpeg();
  const voice = adapter.readVoiceConfig(HOME);
  const vendorOk = existsSync(fileURLToPath(new URL('../vendor/msedge-tts.cjs', import.meta.url)));
  console.log(`platform          : ${process.platform}`);
  console.log(`node              : ${process.version}`);
  console.log(`vendored edge tts : ${vendorOk ? 'ok' : 'missing'}`);
  console.log(`ffmpeg            : ${ffmpeg ?? 'missing'}`);
  console.log(`voice             : ${voice.voice}`);
  if (process.platform !== 'win32') console.log('WARN: adapter v0.1 playback is Windows-only');
  if (!ffmpeg || !vendorOk) process.exitCode = 1;
}

async function say(text) {
  if (!text) {
    console.error('usage: companion-kit say "你好呀"');
    process.exitCode = 2;
    return;
  }
  const adapter = await import('../adapter/edge-chat.mjs');
  const logFile = adapter.LOG_FILE;
  const startSize = existsSync(logFile) ? statSync(logFile).size : 0;
  const subs = new Set();
  let skipped = false;
  const api = {
    onSpeech(fn) { subs.add(fn); return () => subs.delete(fn); },
    emitSpoken() { /* adapter log marks completion */ },
    emitSpeech(ev) { if (ev?.state === 'skipped') skipped = true; },
  };
  const detach = await adapter.attach(api);
  for (const fn of subs) fn({ state: 'due', text, at: Date.now() });

  const deadline = Date.now() + 120_000;
  let outcome = null;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 220));
    if (!existsSync(logFile)) continue;
    let appended = '';
    try { appended = readFileSync(logFile, 'utf8').slice(startSize); } catch { continue; }
    const lines = appended.split(/\r?\n/).filter(Boolean);
    const done = lines.find((l) => /played ok|failed:|cancelled:/.test(l));
    if (done) { outcome = done; break; }
  }
  try { detach(); } catch { /* ignore */ }
  if (outcome && outcome.includes('played ok')) {
    console.log(`ok: ${outcome}`);
  } else {
    console.error(outcome ? `speech did not finish: ${outcome}` : 'speech timed out');
    if (skipped) console.error('(adapter reported skipped — see voice-edge.log)');
    process.exitCode = 1;
  }
}

switch (cmd) {
  case 'status':
    status();
    break;
  case 'check':
    await check();
    break;
  case 'install': {
    applyCompanionConfig({ home: HOME, adapterPath: ADAPTER_PATH });
    console.log('voice hook installed (run `companion-kit restore` to undo).');
    console.log('note: when this package is installed as a DSH plugin, enabling/disabling it manages the hook automatically.');
    break;
  }
  case 'restore':
    console.log(restoreCompanionConfig({ home: HOME, adapterPath: ADAPTER_PATH }) ? 'restored previous voice hook.' : 'nothing to restore (voice.json does not point to this kit).');
    break;
  case 'say':
    await say(process.argv.slice(3).join(' ').trim());
    break;
  case 'help':
  case '--help':
  case '-h':
  default:
    console.log('usage: companion-kit <status|check|say "text"|restore>');
    if (!['help', '--help', '-h'].includes(cmd)) process.exitCode = cmd === 'status' ? 0 : 2;
}
