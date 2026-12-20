# 陪玩模式配方

本文件是用法示例，不是保证的默认值；具体字段以你安装的 `dsh-see-now` 版本为准。

## 1. 让 `see_now` 只飘弹幕、收进后台

在会话里让助手调用（或在 dsh-see-now 的悬浮窗/配置界面里设置）：

- 窗口：`see_now({ action: "window", show: false, danmaku: true })` —— 收进后台托盘，文字以弹幕飘出，不挡游戏。
- 节奏：`pace: "game-economic"` —— 动作游戏用，减少出帧频率和数量。
- 音色：本插件默认云希；`~/.dsh/companion-voice.json` 可改成别的 Edge 音色。

之后 `see_now({ action: "watch", pace: "game-economic" })` 进入常驻；不想看时 `see_now({ action: "stop" })` 或关掉悬浮窗。

## 2. 显示在桌面

不开游戏、只想陪聊时，`see_now({ action: "window", show: true })` 把窗放回屏幕；`danmaku` 仍然生效。

## 3. 省钱设置

`~/.dsh/see-now.json` 常用旋钮（本插件首次只补缺失项，不会覆盖已有值）：

```json
{
  "defaultPace": "calm",
  "maxAutonomousWakes": 24,
  "fps": 4,
  "speechPacing": true
}
```

- `game-economic` 适合动作游戏，`calm` 适合桌面陪聊，`normal` 居中。
- 每次自动叫醒会完整跑一轮模型；`maxAutonomousWakes` 是连续无人理时的上限。预算紧就把自动叫醒调低，或者不用时直接停。
- 模型侧建议为陪玩会话选择快而便宜的模型；不要用推理很重的模型跑高频弹幕。

## 4. 说话风格

把 [`../examples/game-companion-prompt.zh.md`](../examples/game-companion-prompt.zh.md) 贴进会话开头或作为人格设定。要点：短、随口、不深想、没值得说的就不说、不要输出系统状态话。
