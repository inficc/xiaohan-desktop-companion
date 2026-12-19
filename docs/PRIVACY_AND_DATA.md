# 隐私与数据说明

## 原则

小涵不运营用于收集数据的远程服务器，也不包含遥测、分析 SDK 或崩溃上报服务。它会把运行
数据保存在本机，并在用户启用相关功能时访问 DSH、模型提供商和 Edge TTS。

## 本机保存的数据

默认 `DSH_HOME` 为 `%USERPROFILE%\.dsh`，可通过环境变量 `DSH_HOME` 覆盖。

| 数据 | 位置 | 说明 |
|---|---|---|
| 设置与聊天记录 | `xiaohan-pet/state.json` | 可包含用户输入、助手回复、人设与白名单 |
| 派发任务 | `xiaohan-pet/tasks.json` | 任务标题、ID、状态、工作目录等 |
| 上下文缓存 | `xiaohan-pet/context-cache.json` | DSH 档案、会话标题与摘录的只读快照 |
| TTS 缓存 | `xiaohan-pet/tts-cache/` | 最近合成音频，默认最多保留 60 个文件 |
| 小涵日志 | `xiaohan-pet/xiaohan.log` | 运行事件；默认只记录转写字符数，显式调试开关可记录全文 |
| 桌面桥日志 | `xiaohan-pet/shell.log` | 端口、进程与桥事件 |
| 桌面壳日志 | `xiaohan-pet/shell.json` 与本地日志 | 最近端口、PID、窗口生命周期 |
| Chromium userData | 仓库内 `shell/userdata/` | Cookie、Local Storage、缓存、渲染日志 |
| Live2D 设置与声音 | `pet-settings.json`、`pet-sounds/`、`pets/` | 插件设置、上传声音与模型 |

`shell/userdata/` 是本机运行状态，可能在用户不知情时积累浏览器指纹、Cookie 和日志。它
永远不应进入 Git、发布包、云盘同步目录或公开问题附件。

## 数据去向

- **本地语音识别**：录音片段发送到本机插件桥，再交给本机 DSH SenseVoice；不会由小涵直接
  上传到远程 STT 服务。
- **聊天与 DSH 任务**：文本进入 DSH。是否云端处理取决于用户的 DSH 模型配置。
- **Edge TTS**：待朗读文本会发送给 Edge TTS 使用的在线服务。关闭自动朗读可避免自动外发。
- **网页/软件动作**：只有用户确认后才执行；打开网页时浏览器会访问目标站点。
- **共享上下文**：启用时读取 DSH 的用户档案、会话标题与最近摘录，并缓存在本机。关闭
  「共享 DSH 的记忆与工作上下文」可停止该行为。

## 日志风险

`xiaohan-voice.js` 默认只记录转写字符数、音频时长和耗时。只有显式设置
`XIAOHAN_DEBUG_TRANSCRIPTS=1` 时才会把识别全文写入日志；即使如此，日志仍可能包含环境
对话、姓名、地址或其他敏感内容，分享前必须人工脱敏并关闭该调试开关。`*.log` 与
`shell/userdata/` 已永久忽略。

## 清理数据

清理前先正常退出 DSH 和桌面壳，并备份需要保留的记录。可分别处理：

- 应用内「重置」：新建小涵会话并清理展示消息，不保证删除所有日志或缓存。
- 清理 TTS 缓存：删除 `DSH_HOME/xiaohan-pet/tts-cache/`。
- 彻底移除小涵运行数据：备份后删除 `DSH_HOME/xiaohan-pet/` 与
  `DSH_HOME/pet-settings.json` 等对应文件。
- 清理 Chromium 状态：删除源码树内 `shell/userdata/`。

上述删除不可由插件自动撤销，请确认路径后再操作。

## 发布仓库前的数据检查

发布前必须确认以下路径不在 `git ls-files` 中：

- `shell/userdata/`
- `HANDOVER.md`、`STATUS.md`
- `runtime/`、`research/`、`upstream/`
- `.npm-cache/`、根 `py/`
- `pet/vendor/py/`、所有 `node_modules/`

同时检查代码和文档中不含个人称呼、真实会话 ID、用户目录、Cookie、Token、测试录音、聊天
摘录和未经处理的本机应用列表。

