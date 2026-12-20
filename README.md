# dsh-companion-kit · 桌宠陪看语音包

给 [dsh-see-now](https://github.com/SAOS-3624/dsh-see-now) 的悬浮窗补上「像平时聊天朗读一样自然」的声音，并把陪看/陪玩的省钱默认值一次配好。

> **当前状态：v0.1.0 MVP（Windows / DSH Desktop 0.3.x）。** 这是可安装的 DSH bundle，源码已在 [GitHub](https://github.com/xiaoxiaoheng123/dsh-companion-kit) 开源，尚未发布到 npm。欢迎 fork、改名、提 PR。

## 它解决什么

`dsh-see-now` 能让 AI 偶尔看一眼你的屏幕，在悬浮窗里用文字点评；但它的语音槽位需要自己配。这个项目把「配声音 + 配陪玩模式」做成可安装的 DSH 插件：

- **自然语音**：用微软 Edge TTS（免 API Key）朗读悬浮窗里的 `say` 弹幕，默认音色 `zh-CN-YunxiNeural`（云希）；也可以自动跟随 `dsh-plugin-tts` 的聊天朗读音色。
- **不积压**：新的一句会打断上一句，适合游戏里随口短评；不加提示音。
- **即插即用**：启用插件时自动把 `~/.dsh/voice.json` 指向包内的语音适配器；停用或卸载时恢复原来的配置。
- **只补不盖**：给 `~/.dsh/see-now.json` 填上缺失的省钱默认值（`calm`、最多 24 次自动叫醒、4 fps、说话时降低采集），你已写过的设置绝不覆盖。
- **自带依赖**：Edge TTS 客户端已按 MIT 许可内置，不要求先装 `dsh-voice-mode`。
- **可独立冒烟测试**：附带命令行工具，能在不开 DSH 会话的情况下检查依赖、查看状态、朗读一句话。

## 它不是什么

- 不是豆包式「实时语音通话 + 全程共享屏幕」。本插件是给 DSH 已有的**屏幕观察 + 弹幕 + 语音**能力补上声音和配置。
- 不包含屏幕采集、模型、录音或语音识别；这些由 `dsh-see-now` 和 DSH 自己提供。
- 不赚钱、不提供任何分成或绕过计费的能力。模型 token 由你自己的 DSH 账号/API Key 承担。
- v0.1 只支持 **Windows** 播放（PowerShell `SoundPlayer` + ffmpeg 转 WAV）。

## 前置条件

1. Windows 10/11，Node.js ≥ 20。
2. 已安装并启用社区插件 [`dsh-see-now`](https://github.com/SAOS-3624/dsh-see-now)（Apache-2.0）。
3. 本机有 `ffmpeg.exe`：放在 PATH，或在 `~/.dsh/tools/ffmpeg/bin/ffmpeg.exe`，或用环境变量 `DSH_FFMPEG_PATH` 指定。
4. 能访问微软 Edge TTS 网络服务（无需申请密钥）。

## 安装（本地源码目录）

1. 先确保 `dsh-see-now` 已在 DSH 的插件管理里装好并启用。
2. 在 DSH **插件 / Plugins** 页面选择添加本地插件目录，指向本仓库根目录 `dsh-companion-kit/`。
3. 启用 **Companion voice kit / 桌宠陪看语音包**。
4. 让 AI 用 `see_now` 说一句话，应该听到云希的声音。若没声音，见下方「排查」。

启用后可以看 `~/.dsh/voice.json` 是否指向本包的 `adapter/edge-chat.mjs`；停用插件应还原成之前的内容。

> 说明：插件本体只做两件事——写语音钩子和补齐缺失的默认值，不注册新的模型工具。`see_now` 工具由 `dsh-see-now` 提供。

## 配置

插件行默认配置（见 [`cordis.patch.yml`](./cordis.patch.yml)）：

```yaml
- insert:
    - id: companion-kit
      name: dsh-companion-kit
      config:
        voice: auto                  # auto | 任意 Edge 神经音色，如 zh-CN-XiaoxiaoNeural
        takeover: true               # 启用时接管 ~/.dsh/voice.json；false 则不动别人的钩子
        applySeeNowDefaults: true    # 只补 see-now.json 里缺失的省钱默认值
```

音色选择顺序：`~/.dsh/companion-voice.json` 的显式音色 → `~/.dsh/dsh-plugin-tts/config/settings.json` 的聊天朗读音色 → `zh-CN-YunxiNeural`。`voice: auto` 会跳过第一步。

常用中文 Edge 音色：`zh-CN-YunxiNeural`（云希）、`zh-CN-XiaoxiaoNeural`（晓晓）、`zh-CN-XiaoyiNeural`（晓伊）、`zh-CN-YunyangNeural`（云扬）。

## 命令行

```powershell
cd dsh-companion-kit
node bin/companion-kit.mjs status       # 看 voice.json、音色、see-now 设置
node bin/companion-kit.mjs check        # 检查操作系统/Node/内置 TTS/ffmpeg/音色
node bin/companion-kit.mjs say "你好呀"  # 不走窗口，直接合成并播放一句作冒烟测试
node bin/companion-kit.mjs install      # 手动写钩子（不用 DSH 插件机制时）
node bin/companion-kit.mjs restore      # 还原启用前的 voice.json
```

安装为 npm bin 后也可以直接用 `companion-kit <命令>`。

## 陪玩模式配方

插件只负责「声音 + 安全默认值」。想要「只飘弹幕不弹窗、偶尔短评」的陪玩体验，用 `see_now` 的工具参数即可，详见 [`docs/GAME-MODE.md`](./docs/GAME-MODE.md) 和可复制的 [`examples/game-companion-prompt.zh.md`](./examples/game-companion-prompt.zh.md)。

## 花费与隐私（请先读）

- **看一次屏幕的每一帧都要作为图片送进模型**，每次被叫醒还会触发一整轮模型推理——它们都消耗 token。把自动采集常驻是需要花钱的。默认值故意偏保守，但最强省钱方式是**平时关掉，需要时再叫它看**。
- 弹幕文字会发送到微软 Edge TTS 的在线服务合成语音；图片会发送给你当前 DSH 配置的模型提供方。本项目本身不收集、不上传任何遥测数据。
- 这是社区项目，与 Microsoft、DeepSeek 官方无关。

## 排查

| 现象 | 检查 |
| --- | --- |
| 没有声音 | `node bin/companion-kit.mjs check` 看 ffmpeg 是否 `missing`；确认在 Windows 上运行 |
| 声音不是想要的音色 | 看 `~/.dsh/companion-voice.json`；`auto` 会跟随已装的 `dsh-plugin-tts` |
| 提示 hook 被别人改了 | 可能安装了其他也会写 `voice.json` 的声音插件；把本插件 `takeover` 设 true 或移除冲突插件 |
| 朗读日志失败 | 看 `~/.dsh/see-now/voice-edge.log`，常见是网络访问 Edge TTS 失败或音频转换失败 |
| 之前是别人的语音 | 停用本插件应当还原；也可运行 `restore` |

## 开发与测试

```powershell
npm test          # 12 个 node:test 单元测试（配置接管/还原、音色选择、文本清洗等）
npm run check     # 语法 + JSON + 导出目标检查
```

目录结构：

```text
dsh-companion-kit/
├─ index.js                    # DSH Host 插件入口（ctx.effect → 写/还原配置）
├─ lib/config.js               # voice.json 接管/还原、默认值合并
├─ adapter/edge-chat.mjs       # dsh-see-now 外部语音钩子：Edge TTS → ffmpeg → SoundPlayer
├─ vendor/msedge-tts.cjs       # 来自 dsh-voice-mode 的 MIT 组件（见 vendor/NOTICE.md）
├─ bin/companion-kit.mjs       # CLI
├─ locale/                     # 插件管理显示名与说明
├─ docs/、examples/            # 陪玩配方与提示词模板
└─ test/                       # node:test
```

已验证环境：Windows + DSH Desktop `0.3.0-rc.4` + `dsh-see-now 0.4.2`；Edge TTS、转码、播放链路见提交说明与测试。当前版本的 DSH 插件激活与还原也在本机安装验证过。

## Roadmap

- [x] 发布到 GitHub 开源仓库：[https://github.com/xiaoxiaoheng123/dsh-companion-kit](https://github.com/xiaoxiaoheng123/dsh-companion-kit)
- [ ] 发布到 npm（需要 npm 维护者账号）
- [x] 本地可安装的 DSH bundle v0.1.0
- [ ] 跨平台播放后端（Linux `aplay`/macOS `afplay`）
- [ ] 音色/语速的插件内配置页面
- [ ] 更多语言的陪玩提示词模板

## 许可

本项目代码以 [MIT](./LICENSE) 发布。内置 `vendor/msedge-tts.cjs` 来自 MIT 许可的 `dsh-voice-mode`，见 [`vendor/NOTICE.md`](./vendor/NOTICE.md)。`dsh-see-now` 是独立的 Apache-2.0 项目，不在本仓库内分发。
