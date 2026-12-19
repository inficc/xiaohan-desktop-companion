# 架构说明

## 总览

小涵由三个协作面组成：

1. **DSH 插件宿主**：注册 `/api/live2d-pet` 与 `/api/xiaohan-pet`，维护会话、设置、上下文、
   工具、语音适配、TTS worker 与本地桌面桥。
2. **Live2D 客户端**：在 DSH 页面或桌面壳内渲染角色、控制条、聊天、语音 VAD、气泡与设置。
3. **Electron 桌面壳**：只负责透明置顶窗口、主屏覆盖、鼠标命中穿透、托盘、麦克风权限和
   本地桥页面承载。

```mermaid
flowchart LR
  DSH[DeepSeek Harness 桌面版] --> HOST[插件宿主 pet/lib/index.js]
  HOST --> LH[Live2D 宿主路由]
  HOST --> XH[小涵会话与工具 xiaohan.js]
  XH --> SV[本地 SenseVoice 适配]
  XH --> TTS[Edge TTS worker]
  XH --> CTX[只读共享上下文缓存在本机]
  HOST --> BR[127.0.0.1 本地桥]
  BR --> EL[Electron 桌面壳]
  EL --> CLI[client.js / Live2D UI]
  DSH --> PAGE[DSH 页面内 client.js]
  CLI --> BR
  PAGE --> HOST
```

桌面壳与页面内模式不会同时显示。宿主监听显示层切换并启动或停止桌面壳。

## 模块职责

| 路径 | 责任 |
|---|---|
| `pet/lib/index.js` | 原版 Live2D 插件宿主：路由、模型目录、资产闭包、声音库、共享设置、显示层协调 |
| `pet/lib/client.js` | 页面与桌面壳共用前端：React/Pixi Live2D、气泡、聊天、控制条、VAD、设置与状态反馈 |
| `pet/lib/xiaohan.js` | 小涵专属会话、人设、只读共享上下文、设置、确认路由、工具注册与 API |
| `pet/lib/xiaohan-voice.js` | 复用 DSH `speechToText` 的本机 SenseVoice 适配与预热 |
| `pet/lib/xiaohan-tts.js` | Edge TTS worker 生命周期、缓存、文本清理与回退 CLI |
| `pet/lib/xiaohan-tts-worker.py` | 常驻 Python 进程，逐行 JSON 调用 `edge_tts` |
| `pet/lib/xiaohan-actions.js` | 网页/软件/文件夹受控动作、白名单校验和本地开始菜单候选探测 |
| `pet/lib/xiaohan-dsh.js` | DSH 会话派发、任务状态、列表、重命名和停止 |
| `pet/lib/xiaohan-shell.js` | 本地 HTTP 桥、Token Cookie、静态资源与 Electron 子进程管理 |
| `shell/app/main.js` | Electron 主进程：透明窗口、托盘、命中探测、鼠标穿透、权限与心跳 |
| `tools/` | 纯 Node 回归、真实桥 E2E、隐藏窗口 UI 冒烟和诊断辅助 |

## 文本聊天链路

1. 前端把文本发到 `/api/xiaohan-pet/chat`。
2. 宿主读取设置和人设，必要时使用只读共享上下文快照。
3. 宿主在小涵专属 DSH 会话中发送消息，并等待回复。
4. 宿主把展示消息写入 `state.json`，返回文本给前端。
5. 前端显示锁定气泡；如自动朗读开启，再调用 `/api/xiaohan-pet/tts`。

共享上下文由 `AGENTS.md`、允许的会话标题与最近摘录组成，定期写入
`context-cache.json`。这些内容只作为背景，不能替代用户当前命令。

## 语音链路

```text
麦克风 → 浏览器端 VAD/16kHz PCM16 WAV
       → /api/xiaohan-pet/voice/transcribe
       → DSH 本机 SenseVoice
       → 唤醒词近音匹配
       → /chat（30 秒追问窗口）
       → Edge TTS
       → MP3 缓存与前端播放
```

朗读期间暂停 VAD，避免扬声器回灌；朗读完成后重新进入监听。SenseVoice 与 TTS worker
都会预热，以减少首句延迟。

## 受控动作链路

- 模型可调用网页、白名单软件、白名单文件夹和 DSH 任务工具。
- 宿主先生成一次性确认卡，等待用户允许或拒绝；拒绝或超时不执行。
- 软件白名单在每次执行时实时读取，不信任模型上下文中的旧列表。
- 可执行文件命令不接受参数、脚本路径或常见解释器。

## 本地桥与桌面壳

- 桥只绑定 `127.0.0.1`，优先复用 `shell.json` 中的历史端口以稳定 localStorage origin。
- 每次启动生成 24 字节随机 Token，作为 HttpOnly Cookie 传给 Electron。
- 静态文件与业务路由要求 Token；`/shell/health` 仅返回服务存活状态。
- Electron 每个启动周期只为主显示器创建一个透明窗口。
- 主进程按光标位置调用页面命中函数，动态切换 `setIgnoreMouseEvents`。
- 桥连续三次心跳失败后，桌面壳自动退出，避免留下不可用窗口。

## 数据布局

### `DSH_HOME`（默认 `%USERPROFILE%\.dsh`）

| 路径 | 所有者 |
|---|---|
| `xiaohan-pet/state.json` | 设置与聊天展示记录 |
| `xiaohan-pet/tasks.json` | 已派发任务台账 |
| `xiaohan-pet/context-cache.json` | 共享上下文快照 |
| `xiaohan-pet/tts-cache/` | TTS MP3 缓存 |
| `xiaohan-pet/xiaohan.log` | 小涵宿主日志 |
| `xiaohan-pet/shell.log` | 本地桥与桌面壳日志 |
| `xiaohan-pet/shell.json` | 最近端口、PID 与启动时间 |
| `pet-settings.json` | 上游 Live2D 插件共享设置 |
| `pet-sounds/`、`pets/` | 用户声音与宠物目录 |

### 源码树内运行数据

`shell/userdata/` 是 Electron Chromium userData，可能包括 Cookie、Local Storage、缓存和
渲染日志。它属于本机运行状态，不属于项目源码，必须由 `.gitignore` 排除。

## 关键 API

| 方法与路径 | 用途 |
|---|---|
| `GET /api/xiaohan-pet/state` | 读取展示消息、设置与运行状态 |
| `GET/POST /api/xiaohan-pet/settings` | 读取或保存设置 |
| `POST /api/xiaohan-pet/chat` | 文本聊天 |
| `POST /api/xiaohan-pet/confirm` | 允许/拒绝待处理动作 |
| `POST /api/xiaohan-pet/reset` | 新建会话并清理展示会话 |
| `POST /api/xiaohan-pet/tts` | 合成或命中缓存音频 |
| `GET /api/xiaohan-pet/voice/status` | 语音模型状态与预热 |
| `POST /api/xiaohan-pet/voice/transcribe` | 上传短 WAV 并转写 |
| `GET /api/xiaohan-pet/apps/candidates` | 探测开始菜单软件候选 |
| `/api/live2d-pet/*` | 上游 Live2D 模型、声音、设置与状态路由 |

## 依赖方向

- `client.js` 不直接执行系统程序，只能调用宿主 HTTP API。
- TTS worker 只接收清理后的文本、白名单音色、受限速率和输出路径。
- Electron 页面关闭 Node 集成，只能访问本地桥资源。
- DSH 宿主 API 是外部契约；升级 DSH 后应重新验证会话、工具、事件和语音接口。

