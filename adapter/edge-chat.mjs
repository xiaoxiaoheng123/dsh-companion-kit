/**
 * dsh-companion-kit — Edge TTS voice adapter for dsh-see-now's external voice hook.
 *
 * dsh-see-now loads the file named by ~/.dsh/voice.json and calls attach(api).
 * We listen to api.onSpeech({state:"due"}) events, synthesize the line with
 * Microsoft Edge TTS (no API key), play it through Windows PowerShell
 * SoundPlayer, and emit the same spoken/skipped callbacks as upstream adapters.
 *
 * A newer line cancels the previous one instead of queueing up — important for
 * short, improvised game-companion remarks. No extra beep or prompt sound.
 *
 * v0.1 is Windows-only (Playback uses System.Media.SoundPlayer + ffmpeg).
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import {
  existsSync, mkdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const adapterName = 'companion-edge-chat';
export const DEFAULT_VOICE = 'zh-CN-YunxiNeural';

const require = createRequire(import.meta.url);
const { MsEdgeTTS, OUTPUT_FORMAT } = require('../vendor/msedge-tts.cjs');

const HOME = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || homedir(), '.dsh');
export const OUT_DIR = join(HOME, 'see-now', 'voice-out');
export const LOG_FILE = join(HOME, 'see-now', 'voice-edge.log');
const TTS_SETTINGS = join(HOME, 'dsh-plugin-tts', 'config', 'settings.json');
let seq = 0;

function log(msg) {
  try {
    mkdirSync(dirname(LOG_FILE), { recursive: true });
    writeFileSync(LOG_FILE, `${new Date().toISOString()} ${msg}\n`, { flag: 'a' });
  } catch {
    // ignore
  }
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

function findOnPath(names) {
  const paths = String(process.env.PATH || '').split(delimiter).filter(Boolean);
  for (const dir of paths) {
    for (const name of names) {
      const full = join(dir, name);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

export function findFfmpeg() {
  const explicit = [
    process.env.DSH_FFMPEG_PATH,
    join(HOME, 'tools', 'ffmpeg', 'bin', 'ffmpeg.exe'),
    join(HOME, 'bin', 'ffmpeg.exe'),
  ].find((p) => p && existsSync(p));
  if (explicit) return explicit;
  return process.env.DSH_FFMPEG_PATH || findOnPath(['ffmpeg.exe', 'ffmpeg']);
}

export function cleanForSpeech(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeXmlText(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Voice selection order:
 *   1. ~/.dsh/companion-voice.json  { "voice": "zh-CN-YunxiNeural" }
 *   2. optional dsh-plugin-tts setting, so chat read-aloud and companion match
 *   3. zh-CN-YunxiNeural
 * "auto" falls through to step 2.
 */
export function readVoiceConfig(home = HOME) {
  const own = readJson(join(home, 'companion-voice.json'));
  let voice = typeof own?.voice === 'string' ? own.voice.trim() : '';
  if (!voice || voice === 'auto' || !/Neural$/i.test(voice)) {
    const chat = readJson(join(home, 'dsh-plugin-tts', 'config', 'settings.json'));
    const chatVoice = chat?.ui?.voice;
    voice = typeof chatVoice === 'string' && /Neural$/i.test(chatVoice) ? chatVoice : DEFAULT_VOICE;
  }
  return { voice };
}

async function synthesize(text, voice) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: false,
      sentenceBoundaryEnabled: false,
    });
    const { audioStream } = tts.toStream(escapeXmlText(text), undefined);
    const chunks = [];
    for await (const c of audioStream) chunks.push(c);
    const buf = Buffer.concat(chunks);
    if (!buf.length || buf[0] !== 0xff) throw new Error(`empty or invalid mp3 (${buf.length} bytes)`);
    return buf;
  } finally {
    try { await tts.close(); } catch { /* ignore */ }
  }
}

function runAbortable(cmd, args, job, onSpawn) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(cmd, args, { stdio: 'ignore', windowsHide: true });
    } catch (e) {
      reject(e);
      return;
    }
    job.children.add(child);
    if (onSpawn) {
      try { onSpawn(); } catch { /* ignore */ }
    }
    child.once('error', (e) => {
      job.children.delete(child);
      reject(e);
    });
    child.once('close', (code) => {
      job.children.delete(child);
      resolve(code);
    });
  });
}

export async function attach(api) {
  if (process.platform !== 'win32') {
    throw new Error('dsh-companion-kit adapter v0.1 currently supports Windows only');
  }
  if (typeof MsEdgeTTS !== 'function') throw new Error('vendored msedge-tts module is unavailable');
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) throw new Error('ffmpeg not found; set DSH_FFMPEG_PATH or put ffmpeg.exe in ~/.dsh/tools/ffmpeg/bin/');
  mkdirSync(OUT_DIR, { recursive: true });

  let alive = true;
  let job = null;

  const cancelJob = (j, reason) => {
    if (!j || j.cancelled) return;
    j.cancelled = true;
    for (const child of j.children) {
      try { child.kill(); } catch { /* already gone */ }
    }
    j.children.clear();
    try { j.tts?.close?.(); } catch { /* ignore */ }
    log(`job ${j.id} cancelled: ${reason}`);
  };

  const startJob = (ev) => {
    const text = cleanForSpeech(ev.text);
    if (!text) return;
    const id = ++seq;
    const now = Date.now();
    const mp3Path = join(OUT_DIR, `say-${process.pid}-${now}-${id}.mp3`);
    const wavPath = join(OUT_DIR, `say-${process.pid}-${now}-${id}.wav`);
    const j = { id, text, at: ev.at ?? null, cancelled: false, children: new Set(), tts: null };
    job = j;
    const cleanup = () => {
      try { rmSync(mp3Path, { force: true }); } catch { /* ignore */ }
      try { rmSync(wavPath, { force: true }); } catch { /* ignore */ }
    };

    (async () => {
      try {
        const cfg = readVoiceConfig();
        const tts = new MsEdgeTTS();
        j.tts = tts;
        await tts.setMetadata(cfg.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
          wordBoundaryEnabled: false,
          sentenceBoundaryEnabled: false,
        });
        if (j.cancelled) return;
        const { audioStream } = tts.toStream(escapeXmlText(text), undefined);
        const chunks = [];
        for await (const c of audioStream) {
          if (j.cancelled) return;
          chunks.push(c);
        }
        if (j.cancelled || !alive) return;
        const buf = Buffer.concat(chunks);
        if (!buf.length || buf[0] !== 0xff) throw new Error(`invalid mp3 (${buf.length} bytes) voice=${cfg.voice}`);
        try { await tts.close(); } catch { /* ignore */ }
        j.tts = null;
        writeFileSync(mp3Path, buf);

        // SoundPlayer only accepts WAV: decode/normalize with ffmpeg first.
        const convCode = await runAbortable(
          ffmpeg,
          ['-y', '-hide_banner', '-loglevel', 'error', '-i', mp3Path, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath],
          j,
        );
        if (j.cancelled || !alive) return;
        if (convCode !== 0) throw new Error(`ffmpeg convert failed code=${convCode}`);

        const ps = [
          `$p = New-Object System.Media.SoundPlayer '${wavPath.replace(/'/g, "''")}'`,
          '$p.Load()',
          '$p.PlaySync()',
          '$p.Dispose()',
        ].join('\r\n');
        const encoded = Buffer.from(ps, 'utf16le').toString('base64');
        let emitted = false;
        const playCode = await runAbortable(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
          j,
          () => {
            emitted = true;
            try { api.emitSpoken({ text: j.text, at: j.at }); } catch { /* ignore */ }
            log(`job ${j.id} speaking voice=${cfg.voice} chars=${text.length}`);
          },
        );
        if (!emitted) throw new Error('playback did not start');
        if (j.cancelled || !alive) return;
        if (playCode !== 0) throw new Error(`playback failed code=${playCode}`);
        log(`job ${j.id} played ok voice=${cfg.voice}`);
      } catch (e) {
        if (!j.cancelled) {
          log(`job ${j.id} failed: ${String(e?.message ?? e)}`);
          try { api.emitSpeech({ text: j.text, at: j.at, state: 'skipped' }); } catch { /* ignore */ }
        }
      } finally {
        cleanup();
        if (job === j) job = null;
      }
    })();
  };

  const off = api.onSpeech((ev) => {
    if (ev?.state !== 'due') return;
    const text = cleanForSpeech(ev.text);
    if (!text || !alive) return;
    if (job) cancelJob(job, 'superseded');
    startJob({ ...ev, text });
  });

  return () => {
    alive = false;
    try { off?.(); } catch { /* ignore */ }
    if (job) cancelJob(job, 'detach');
    job = null;
  };
}

export default attach;
