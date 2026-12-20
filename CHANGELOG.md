# Changelog

## 0.1.0 — 2026-12-19

首个 MVP，本地可安装的开源版本。

### Added
- DSH bundle manifest and host plugin (`id: companion-kit`) for DSH `^0.3.0-rc.4`.
- Windows Edge TTS adapter for `dsh-see-now`'s external voice hook: cloud neural voices, no API key, interrupt-on-new-line, WAV conversion and synchronous playback through PowerShell `SoundPlayer`.
- Portable voice selection: explicit `companion-voice.json` → `dsh-plugin-tts` chat voice → `zh-CN-YunxiNeural`.
- `voice.json` takeover with raw backup and byte-for-byte restore on disable; malformed originals restored too.
- Safe `see-now.json` defaults filled only when missing (`calm`, 24 autonomous wakes, 4 fps, `speechPacing`).
- CLI: `status`, `check`, `say`, `install`, `restore`, `help`.
- Localization (`zh`, `en`), original SVG icon, README, game-mode recipe, persona prompt template.
- Unit tests for config wiring/restoration and adapter helpers; syntax/JSON check script.

### Known limitations
- Playback only on Windows.
- Requires ffmpeg on PATH, in `~/.dsh/tools/ffmpeg/bin/`, or `DSH_FFMPEG_PATH`.
- Uses the public Edge TTS online service; availability and voice list are controlled by Microsoft.
- Published to GitHub: https://github.com/xiaoxiaoheng123/dsh-companion-kit (not yet published to npm).
