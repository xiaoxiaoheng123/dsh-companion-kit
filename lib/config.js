/**
 * Configuration wiring shared by the DSH plugin and the `companion-kit` CLI.
 *
 * Files touched (all inside the DSH home, normally ~/.dsh):
 *   voice.json            — dsh-see-now external voice hook (backed up & restored)
 *   companion-voice.json  — voice settings read by adapter/edge-chat.mjs
 *   see-now.json          — only MISSING defaults are filled in, never overrides
 *   companion-kit-backup.json — original voice.json while this plugin is active
 *   companion-kit.log     — tiny append-only activity log
 */
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const SEE_NOW_DEFAULTS = Object.freeze({
  defaultPace: 'calm',
  maxAutonomousWakes: 24,
  fps: 4,
  speechPacing: true,
});

export function resolveHome(env = process.env) {
  if (env.DSH_HOME) return env.DSH_HOME;
  return join(env.USERPROFILE || env.HOME || homedir(), '.dsh');
}

function readJsonFile(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

function writeJsonFile(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function log(home, message) {
  try {
    mkdirSync(home, { recursive: true });
    appendFileSync(join(home, 'companion-kit.log'), `${new Date().toISOString()} ${message}\n`, 'utf8');
  } catch {
    // Logging must never take DSH down.
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Restore the previous voice.json if (and only if) it still points at us.
 * Safe to call repeatedly.
 */
export function restoreCompanionConfig({ home = resolveHome(), adapterPath } = {}) {
  const voiceFile = join(home, 'voice.json');
  const backupFile = join(home, 'companion-kit-backup.json');
  try {
    const current = readJsonFile(voiceFile);
    if (!isObject(current) || current.adapter !== adapterPath) return false;
    const backup = readJsonFile(backupFile);
    if (isObject(backup) && backup.hadVoiceFile === true && typeof backup.raw === 'string') {
      writeFileSync(voiceFile, backup.raw, 'utf8');
      log(home, 'restored previous voice.json');
    } else {
      rmSync(voiceFile, { force: true });
      log(home, 'removed voice.json created by companion-kit');
    }
    rmSync(backupFile, { force: true });
    return true;
  } catch (e) {
    log(home, `restore failed: ${e?.message ?? e}`);
    return false;
  }
}

/**
 * Activate the kit. Returns a cleanup function that restores the prior hook.
 */
export function applyCompanionConfig({
  home = resolveHome(), adapterPath, config = {},
} = {}) {
  if (!adapterPath) throw new Error('applyCompanionConfig: adapterPath is required');
  mkdirSync(home, { recursive: true });

  const cfg = isObject(config) ? config : {};
  const voiceFile = join(home, 'voice.json');
  const backupFile = join(home, 'companion-kit-backup.json');

  let rawExisting = null;
  let existing = null;
  try {
    if (existsSync(voiceFile)) {
      rawExisting = readFileSync(voiceFile, 'utf8');
      existing = JSON.parse(rawExisting.replace(/^\uFEFF/, ''));
    }
  } catch {
    existing = null;
  }

  if (cfg.takeover !== false) {
    const alreadyOurs = isObject(existing) && existing.adapter === adapterPath;
    if (!alreadyOurs) {
      if (!existsSync(backupFile)) {
        writeJsonFile(backupFile, { hadVoiceFile: rawExisting !== null, raw: rawExisting });
      }
      const next = { ...(isObject(existing) ? existing : {}), adapter: adapterPath };
      writeJsonFile(voiceFile, next);
      log(home, `voice hook -> ${adapterPath}`);
    }
  }

  const voice = typeof cfg.voice === 'string' && cfg.voice.trim() ? cfg.voice.trim() : 'auto';
  writeJsonFile(join(home, 'companion-voice.json'), { voice });

  if (cfg.applySeeNowDefaults !== false) {
    const tuningFile = join(home, 'see-now.json');
    const current = readJsonFile(tuningFile);
    const merged = isObject(current) ? { ...current } : {};
    let changed = false;
    for (const [key, value] of Object.entries(SEE_NOW_DEFAULTS)) {
      if (merged[key] === undefined) {
        merged[key] = value;
        changed = true;
      }
    }
    if (changed) {
      writeJsonFile(tuningFile, merged);
      log(home, 'filled missing safe see-now defaults');
    }
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    restoreCompanionConfig({ home, adapterPath });
  };
}
