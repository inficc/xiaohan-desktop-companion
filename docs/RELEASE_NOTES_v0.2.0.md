# v0.2.0 发布说明

小涵 · Live2D 桌面伙伴第一阶段开发版。

## 亮点

- 独立的透明置顶 Electron 桌面壳，主屏显示并支持鼠标穿透和托盘控制。
- 小涵专属 DSH 会话、可编辑人设与只读共享上下文。
- 本地 SenseVoice 语音唤醒、近音容错、30 秒追问窗口和联网 Edge TTS 朗读。
- 聊天记录、可拖动控制条、气泡锁定、DSH 状态动作/提示音和软件白名单。
- 网页、软件、文件夹与 DSH 任务均通过确认卡执行。

## 适用环境

- Windows 10/11 x64
- DeepSeek Harness 桌面版及本地语音模型
- Node.js 22.12+（安装依赖）
- 与 DSH 兼容的 Python（安装 Edge TTS 依赖）

## 安装摘要

```powershell
npm --prefix shell/electron ci
$py = "<DSH 内置 python.exe>"
& $py -m pip install --target .\pet\vendor\py -r .\pet\requirements-tts.txt
dsh plugin --profile desktop add "link:./pet"
```

完成后正常退出并重新打开 DSH。详见根目录 README。

## 验证情况

2026-12-20 发布验收通过：

- 语音唤醒/ VAD/ WAV 编码 25 项；
- 低延迟辅助逻辑；
- 软件白名单、设置读写与候选探测。
- 托盘菜单、隐藏/显示与退出；
- 真实桥、SenseVoice、Edge TTS 与隐藏 Electron UI 冒烟；
- 真人麦克风唤醒、扬声器听感、鼠标穿透与拖动、正常退出后的重启及 Windows 登录自启；
- GitHub 发布材料、许可证、敏感信息和忽略边界检查。

## 已知限制

- 尚无安装器或签名构建。
- 依赖 DSH 桌面版与 Windows。
- 当前只创建主屏桌面窗口，不处理显示器热插拔。
- Edge TTS 需要联网。
- 口型为节奏近似，不是逐音素口型。

## 许可提示

原创代码与文档采用根 `LICENSE` 的 MIT 许可；上游代码保留 A8Chann 的 MIT 声明。
DS 鲸鱼娘美术、配音、视觉派生图与第三方库不是统一许可证，完整说明与许可全文见
`THIRD_PARTY_NOTICES.md` 和 `licenses/`。Haru 不包含在首批公开仓库中。

