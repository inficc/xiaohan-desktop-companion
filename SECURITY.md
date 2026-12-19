# 安全说明

## 支持范围

当前接受第一阶段 `0.2.x` 的安全报告。它依赖 Windows、DeepSeek Harness 桌面版、本地语音模型
与 Edge TTS，相关风险可能来自本项目、DSH 或第三方服务，报告时请尽量区分。

## 私下报告漏洞

公开仓库建立后，请优先使用 GitHub 的私密漏洞报告功能（Security Advisories）。

如果该功能尚未启用：

1. 只提交最小化 Issue，说明“需要私下安全联系渠道”，不要公开利用代码、Token 或用户数据；
2. 等待维护者提供私下渠道；
3. 在修复和协调披露完成前不要公开细节。

请提供受影响版本、复现条件、影响范围和最小证据；不要附带真实聊天记录、Cookie、本机路径、
麦克风录音或 `shell/userdata/` 文件。

## 安全模型

### 本地桥

- 桌面桥只监听 `127.0.0.1`。
- 除 `/shell/health` 外，路由要求随机会话 Token；Token 由宿主生成，通过 HttpOnly Cookie
  传给 Electron 页面。
- 该 Token 用于阻止普通网页直接调用本地桥，不防御拥有同一 Windows 用户权限的恶意本机
  进程。
- `shell.json` 保存端口、PID 和壳路径，不保存 Token。

### Electron 页面

- BrowserWindow 启用 `contextIsolation`，关闭 `nodeIntegration`。
- 页面只从本地桥加载静态资源。
- 启动器当前在 Windows 受限令牌环境中使用 `--no-sandbox`，这是已知的残余风险；发布前应
  评估能否移除，或在文档中明确说明适用范围。

### 受控动作与任务

- 打开网页、软件、文件夹和派发 DSH 任务前必须由用户确认。
- 软件白名单只接受程序名或绝对 `.exe` 路径，拒绝命令行参数、脚本和解释器。
- 拒绝或确认超时不会执行动作。
- DSH 任务继承 DSH 自身的工具审批流程；高风险操作仍应保持 `ask` 策略。

## 数据与网络边界

- 小涵不运营远程服务器，也不采集遥测。
- 语音识别使用本机 DSH `speechToText`；语音转写日志可能包含识别文本，应视为隐私数据。
- 自动朗读会把文本发送到 Edge TTS 所使用的在线服务；敏感内容不应开启自动朗读或应改用
  本地 TTS。
- 普通聊天内容会发送给用户在 DSH 中配置的模型提供商。模型是否在本地由用户的 DSH 配置决定。
- 共享上下文会读取用户允许的 DSH 档案、会话标题与摘录，并写入本地缓存。

## 仓库安全规则

- 不提交 `.env`、密钥、证书、Cookie、聊天记录、日志、缓存、真实音频或 Electron userData。
- 发布前检查 `git ls-files`，确认 `shell/userdata/`、`shell/electron/node_modules/`、
  `pet/vendor/py/`、`runtime/`、`research/`、`upstream/` 与 Haru 模型未被纳入。
- 发现密钥泄露时先撤销/轮换密钥，再清理历史；仅从最新提交删除并不足以止损。

该文件描述工程安全边界，不构成对第三方服务安全性的保证。

