import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  adapterName, cleanForSpeech, escapeXmlText, readVoiceConfig, DEFAULT_VOICE,
} from '../adapter/edge-chat.mjs';

test('adapter exposes a stable name and strips markdown before speaking', () => {
  assert.equal(adapterName, 'companion-edge-chat');
  assert.equal(cleanForSpeech('**冲啊**  `A点`\n\n> 他们来了'), '冲啊 A点 他们来了');
  assert.equal(cleanForSpeech('看这个\n```js\nconst x = 1\n```\n好'), '看这个 好');
  assert.equal(cleanForSpeech('   '), '');
});

test('xml escape protects text sent to TTS', () => {
  assert.equal(escapeXmlText(`a<b>&"'`), 'a&lt;b&gt;&amp;&quot;&apos;');
});

test('voice selection: explicit -> dsh-plugin-tts setting -> default', () => {
  const home = mkdtempSync(join(tmpdir(), 'companion-adapter-'));
  try {
    assert.equal(readVoiceConfig(home).voice, DEFAULT_VOICE);

    mkdirSync(join(home, 'dsh-plugin-tts', 'config'), { recursive: true });
    writeFileSync(join(home, 'dsh-plugin-tts', 'config', 'settings.json'), JSON.stringify({ ui: { voice: 'zh-CN-XiaoyiNeural' } }));
    assert.equal(readVoiceConfig(home).voice, 'zh-CN-XiaoyiNeural');

    writeFileSync(join(home, 'companion-voice.json'), JSON.stringify({ voice: 'auto' }));
    assert.equal(readVoiceConfig(home).voice, 'zh-CN-XiaoyiNeural');

    writeFileSync(join(home, 'companion-voice.json'), JSON.stringify({ voice: 'zh-CN-YunyangNeural' }));
    assert.equal(readVoiceConfig(home).voice, 'zh-CN-YunyangNeural');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
