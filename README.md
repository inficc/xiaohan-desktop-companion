# 小涵 · Live2D 桌面伙伴

小涵是运行在 Windows 10/11 与 DeepSeek Harness（DSH）桌面 profile 中的 AI 虚拟人桌宠。
它既是 DSH 页面内的 Live2D 插件，也可以启动独立的透明置顶桌面壳。桌面壳与页面内模式
互斥，只保留一个活动显示层。

> 当前状态：第一阶段开发版（`0.2.0`）发布候选。仓库名已确定为
> `inficc/xiaohan-desktop-companion`，计划先发布私有仓库审阅。创建仓库前仍需在干净环境
> 完成安装验收，见 [发布前检查清单](docs/RELEASE_CHECKLIST.md) 与
> [拟提交文件清单](docs/COMMIT_CANDIDATES.md)。

## 主要功能

- **独立桌面伙伴**：Electron 透明置顶窗口、主屏显示、鼠标穿透、系统托盘、可拖动控制条。
- **Live2D 表现**：注视光标、待机动作、表情、动作池与 DSH 会话状态联动。
- **文字与语音聊天**：独立 DSH 会话；输入框、聊天气泡、聊天记录与可配置人设。
- **本地语音唤醒**：浏览器端 VAD、本机 DSH SenseVoice 转写、唤醒词近音容错与追问窗口。
- **语音朗读**：Edge TTS 常驻 Python worker，支持音色、语速、自动朗读、缓存与近似口型。
- **受控电脑动作**：打开网页、白名单软件和常用文件夹；每次执行前在聊天中确认。
- **受控 DSH 任务**：经确认后派发独立 DSH 会话，并查询、展示或停止任务。
- **隐私边界清晰**：语音识别在本机完成；不上报遥测；运行数据只写入本机 DSH 数据目录与
  Electron 本地 userData。

## 界面与演示材料

以下画面均由隐藏 Electron 页面以虚构聊天、设置和白名单生成，并带有“演示画面 · 虚构数据”
标识。角色模型来自仓库内的 DS 鲸鱼娘素材，遵循 CC BY-NC-SA 4.0。

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/01-desktop-shell.png" alt="桌面壳、控制条与演示回复气泡"></td>
    <td width="50%"><img src="docs/assets/screenshots/02-chat-history.png" alt="控制条内展开的虚构聊天记录"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/03-settings.png" alt="小涵设置面板"></td>
    <td width="50%"><img src="docs/assets/screenshots/04-controlled-action.png" alt="打开网页前的允许与拒绝确认卡"></td>
  </tr>
</table>

重新生成方法、隐私检查和素材说明见 [截图与演示材料](docs/SCREENSHOTS.md)；录制短片可使用
[3 分钟演示脚本](docs/DEMO_SCRIPT.md)。

## 系统要求

- Windows 10/11 x64
- DeepSeek Harness 桌面版，且已安装可用的本地 `speechToText` / SenseVoice 能力
- Node.js 22.12 或更高版本（仅用于安装 Electron 与 React）
- 与 DSH 内置 Python 相同主/次版本的 Python，以及 `pip`（用于安装 Edge TTS 依赖）
- 可用的麦克风（使用语音唤醒时需要）
- 联网环境（Edge TTS、所配置的 DSH 模型提供商以及网页/软件动作需要网络时）

`pet/package.json` 声明的 DSH 引擎范围为 `>=0.1.5-rc.1`。本项目当前只在 Windows 与
DSH 桌面 profile 上验证，不代表其他平台受支持。

## 从源码安装

1. 获取源码：

   ```powershell
   git clone https://github.com/inficc/xiaohan-desktop-companion.git
   Set-Location xiaohan-desktop-companion
   ```

2. 安装桌面壳依赖。锁文件固定 Electron 44.11.5、React/ReactDOM 18.3.1：

   ```powershell
   npm --prefix shell/electron ci
   ```

   如果 PowerShell 禁止运行 `npm.ps1`，改用 `npm.cmd`。

3. 将 Edge TTS 依赖安装到代码当前使用的本地目录 `pet/vendor/py`：

   ```powershell
   $py = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\python\python.exe"
   & $py -m pip install --target .\pet\vendor\py -r .\pet\requirements-tts.txt
   ```

   请将 `$py` 换成这台机器上 DSH 实际使用的 `python.exe`。如果 DSH 内置 Python 不含
   `pip`，请用与其主/次版本和 Windows 架构一致的 Python 安装；二进制依赖不能跨 Python
   版本混用。也可通过 `XIAOHAN_PYTHON` 指定兼容解释器。

4. 将插件目录以本地链接方式加到 DSH desktop profile：

   ```powershell
   dsh plugin --profile desktop add "link:./pet"
   ```

   若当前 DSH 版本不识别相对 `link:`，请填入 `pet` 目录的绝对路径，或按所用 DSH 版本的
   插件管理界面完成本地安装。

5. 正常退出并重新打开 DSH 桌面版。插件宿主模块、客户端 bundle 与桌面壳会在重启时重新加载。

首次启动后，在设置中确认：

- 唤醒词，默认「小涵」；
- 是否启用桌面壳模式；
- 是否自动朗读、共享 DSH 上下文；
- 可控制软件白名单；
- 本地语音模型是否可用。

## 使用方式

- 控制条默认位于桌宠头像上方。拖动 `⋮⋮` 可移动并记住位置，双击 `⋮⋮` 归位。
- 点击麦克风开始或停止监听，直接说「小涵」或「小涵，你在吗？」。
- 唤醒后可在窗口内继续追问；点击键盘按钮可打字，点击记录按钮可查看聊天记录。
- 点击设置按钮可修改唤醒词、对你的称呼、回复长度、人设、音色、自动朗读、共享上下文与软件白名单。
- 需要打开网页、应用、文件夹或派发 DSH 任务时，插件会先显示确认卡；拒绝或超时不会执行。
- 不要从任务管理器强杀 Electron。请使用托盘「退出小涵」并正常关闭 DSH。

## 数据与隐私

默认数据根目录为 `%USERPROFILE%\.dsh`，也可由 `DSH_HOME` 覆盖。主要数据包括：

| 路径（相对 `DSH_HOME`） | 内容 |
|---|---|
| `xiaohan-pet/state.json` | 设置和聊天记录 |
| `xiaohan-pet/tasks.json` | 由小涵派发的 DSH 任务台账 |
| `xiaohan-pet/context-cache.json` | 只读共享上下文快照 |
| `xiaohan-pet/tts-cache/` | 最近生成的朗读音频 |
| `xiaohan-pet/xiaohan.log` | 宿主与语音事件日志；默认只记转写字符数，显式调试开关可开启全文 |
| `xiaohan-pet/shell.log` | 桌面桥与 Electron 生命周期日志 |
| `pet-settings.json`、`pet-sounds/`、`pets/` | Live2D 插件设置、声音库与宠物目录 |

Electron 的 Chromium userData 位于源码树下的 `shell/userdata/`。该目录可能包含 Cookie、
Local Storage、缓存和渲染日志，已被 `.gitignore` 排除，绝不能复制到公开仓库或问题附件中。

更多说明见 [隐私与数据说明](docs/PRIVACY_AND_DATA.md) 与 [安全说明](SECURITY.md)。

## 项目结构

```text
pet/                 DSH 插件、宿主 API、Live2D 客户端、语音与受控工具
shell/app/           透明桌面壳 Electron 主进程
shell/electron/      Electron/React 依赖清单与锁文件（node_modules 不提交）
tools/               回归测试、语音桥 E2E 与隐藏窗口 UI 冒烟脚本
docs/                架构、开发、隐私、素材许可与发布说明
licenses/            随客户端分发的第三方许可全文
```

完整模块边界和调用链见 [架构说明](docs/ARCHITECTURE.md)；本地开发与测试见
[开发指南](docs/DEVELOPMENT.md)。

## 测试

当前可在不启动 DSH 的情况下运行三项纯 Node 回归：

```powershell
node tools/test-voice-wake.cjs
node tools/test-latency-helpers.mjs
node tools/test-app-whitelist.mjs
```

2026-12-19 审计时三项均通过，其中语音回归共 25 项。真实 DSH、SenseVoice、TTS 与
Electron 的联调命令及其前置条件见开发指南；运行前应确认不会向公开日志或截图泄露本机数据。
发布候选还提供只读预检：

```powershell
node tools/release-preflight.mjs
```

## 已知限制

- 这是源码工程，不是一键安装包；需要使用 DSH 的本地插件安装方式。
- 语音唤醒和提示音的真实麦克风/扬声器听感仍需在目标机器现场验收。
- Edge TTS 依赖联网与上游服务可用性，不适合作为离线语音方案。
- 桌面壳只创建主显示器窗口，不处理显示器热插拔后的动态重建。
- 浏览器端口型按音量节奏近似驱动，不是逐音素对齐。
- 公开仓库暂不随附 Haru；需要时请先确认 Live2D 官方条款并自行从官方渠道取得。

## 许可证与第三方素材

本仓库并非所有文件采用同一许可证：

- 本项目原创代码与文档采用根 [MIT License](LICENSE)。
- 上游插件代码来自 `A8Chann/dsh-pet-live2d`，保留其 MIT 声明：
  Copyright (c) 2026 A8Chann。
- DS 鲸鱼娘模型、贴图、动作、截图及相关图标为 **CC BY-NC-SA 4.0**，不可商用，改编须以
  相同协议共享并保留完整署名。
- 打包进 `pet/lib/live2d-vendor.js` 的 PixiJS 与 Live2D 引擎为 MIT，分发时必须保留其许可文本。
- 内置提示音的来源与当前 MIT/历史 BSD-3 许可记录见第三方清单。
- Live2D Cubism Core 为专有运行时，不随仓库分发。

逐项审计、权利人和发布前必须补齐的文件见 [第三方素材与许可证审计](docs/THIRD_PARTY_ASSETS.md)。
完整第三方许可全文位于 [`licenses/`](licenses/README.md)；根 MIT 许可不覆盖带独立许可的
美术、音频、模型及第三方组件。

## 参与开发

请先阅读 [贡献指南](CONTRIBUTING.md) 与 [开发指南](docs/DEVELOPMENT.md)。提交代码、日志、
截图或模型前，请确认其中不包含个人称呼、本机绝对路径、会话 ID、Cookie、Token、聊天内容或
未获授权再分发的第三方素材。

安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

