import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applyCompanionConfig, restoreCompanionConfig, resolveHome, SEE_NOW_DEFAULTS,
} from '../lib/config.js';

const ADAPTER = 'C:/some path/dsh-companion-kit/adapter/edge-chat.mjs';
const OTHER = 'C:/another-plugin/voice.mjs';

function withHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'companion-kit-'));
  try { return fn(home); } finally { rmSync(home, { recursive: true, force: true }); }
}

test('fresh home gets hooked, voice config and safe see-now defaults', () => withHome((home) => {
  const undo = applyCompanionConfig({ home, adapterPath: ADAPTER, config: {} });
  const voice = JSON.parse(readFileSync(join(home, 'voice.json'), 'utf8'));
  assert.equal(voice.adapter, ADAPTER);
  const own = JSON.parse(readFileSync(join(home, 'companion-voice.json'), 'utf8'));
  assert.deepEqual(own, { voice: 'auto' });
  const tuning = JSON.parse(readFileSync(join(home, 'see-now.json'), 'utf8'));
  assert.deepEqual(tuning, SEE_NOW_DEFAULTS);
  undo();
  assert.equal(existsSync(join(home, 'voice.json')), false, 'voice.json created by kit is removed on undo');
  assert.equal(existsSync(join(home, 'companion-kit-backup.json')), false);
}));

test('existing hook is backed up, preserved fields kept, and restored byte-for-byte', () => withHome((home) => {
  const original = '{\n  "adapter": "C:/another-plugin/voice.mjs",\n  "custom": true\n}\n';
  writeFileSync(join(home, 'voice.json'), original, 'utf8');
  const undo = applyCompanionConfig({ home, adapterPath: ADAPTER, config: { voice: 'zh-CN-XiaoxiaoNeural' } });
  const voice = JSON.parse(readFileSync(join(home, 'voice.json'), 'utf8'));
  assert.equal(voice.adapter, ADAPTER);
  assert.equal(voice.custom, true);
  assert.deepEqual(JSON.parse(readFileSync(join(home, 'companion-voice.json'), 'utf8')), { voice: 'zh-CN-XiaoxiaoNeural' });
  undo();
  assert.equal(readFileSync(join(home, 'voice.json'), 'utf8'), original);
}));

test('reapplying while already hooked does not clobber the original backup', () => withHome((home) => {
  const original = JSON.stringify({ adapter: OTHER });
  writeFileSync(join(home, 'voice.json'), original, 'utf8');
  const undo1 = applyCompanionConfig({ home, adapterPath: ADAPTER });
  const undo2 = applyCompanionConfig({ home, adapterPath: ADAPTER });
  undo1();
  undo2(); // idempotent per-instance; second cleanup sees not ours
  assert.equal(readFileSync(join(home, 'voice.json'), 'utf8'), original);
}));

test('existing see-now tuning is never overwritten, only missing keys filled', () => withHome((home) => {
  writeFileSync(join(home, 'see-now.json'), JSON.stringify({ defaultPace: 'game-economic', maxAutonomousWakes: 200, fps: 8 }), 'utf8');
  applyCompanionConfig({ home, adapterPath: ADAPTER, config: {} });
  const tuning = JSON.parse(readFileSync(join(home, 'see-now.json'), 'utf8'));
  assert.equal(tuning.defaultPace, 'game-economic');
  assert.equal(tuning.maxAutonomousWakes, 200);
  assert.equal(tuning.fps, 8);
  assert.equal(tuning.speechPacing, true);
}));

test('takeover:false leaves another hook alone and see defaults can be disabled', () => withHome((home) => {
  const original = JSON.stringify({ adapter: OTHER });
  writeFileSync(join(home, 'voice.json'), original, 'utf8');
  const undo = applyCompanionConfig({ home, adapterPath: ADAPTER, config: { takeover: false, applySeeNowDefaults: false } });
  assert.equal(readFileSync(join(home, 'voice.json'), 'utf8'), original);
  assert.equal(existsSync(join(home, 'see-now.json')), false);
  undo();
  assert.equal(readFileSync(join(home, 'voice.json'), 'utf8'), original);
}));

test('restore does nothing when the hook was replaced by someone else', () => withHome((home) => {
  applyCompanionConfig({ home, adapterPath: ADAPTER });
  writeFileSync(join(home, 'voice.json'), JSON.stringify({ adapter: OTHER }), 'utf8');
  assert.equal(restoreCompanionConfig({ home, adapterPath: ADAPTER }), false);
  assert.equal(JSON.parse(readFileSync(join(home, 'voice.json'), 'utf8')).adapter, OTHER);
}));

test('malformed original voice.json is still restored as raw text', () => withHome((home) => {
  writeFileSync(join(home, 'voice.json'), '{not json', 'utf8');
  const undo = applyCompanionConfig({ home, adapterPath: ADAPTER });
  assert.equal(JSON.parse(readFileSync(join(home, 'voice.json'), 'utf8')).adapter, ADAPTER);
  undo();
  assert.equal(readFileSync(join(home, 'voice.json'), 'utf8'), '{not json');
}));

test('resolveHome honors DSH_HOME first', () => {
  assert.equal(resolveHome({ DSH_HOME: 'X:/dsh' }), 'X:/dsh');
});

test('plugin entry wires ctx.effect to apply and returns a cleanup through it', async () => {
  const home = mkdtempSync(join(tmpdir(), 'companion-kit-entry-'));
  const old = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    const { apply } = await import('../index.js');
    let cleanup;
    apply({ effect(fn) { cleanup = fn(); } }, { voice: 'auto' });
    assert.match(JSON.parse(readFileSync(join(home, 'voice.json'), 'utf8')).adapter, /[\\/]adapter[\\/]edge-chat\.mjs$/);
    assert.equal(typeof cleanup, 'function');
    cleanup();
    assert.equal(existsSync(join(home, 'voice.json')), false);
    mkdirSync(home, { recursive: true });
  } finally {
    if (old === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = old;
    rmSync(home, { recursive: true, force: true });
  }
});
