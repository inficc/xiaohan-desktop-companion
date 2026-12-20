# 变更日志

本项目遵循以功能阶段为主的版本记录。日期使用 Asia/Shanghai 时区。

## [0.2.0] - 2026-12-20

第一阶段正式发布。

### 新增

- 独立 Electron 透明置顶桌面壳、主屏显示、鼠标穿透、系统托盘与控制条。
- 桌面壳本地 HTTP 桥：只监听 `127.0.0.1`，使用随机会话 Token Cookie。
- 小涵独立 DSH 会话、可编辑人设、回复长度与只读共享上下文快照。
- 可配置的「对你的称呼」；默认使用中性称呼「你」，不依赖系统账号名。
- 文字聊天、聊天气泡、聊天记录、控制条拖动与位置持久化。
- 浏览器端 VAD、本地 SenseVoice 语音转写、唤醒词近音容错、追问窗口与 TTS 期间暂停拾音。
- Edge TTS 常驻 Python worker、两种中文音色、语速设置、缓存与音量近似口型。
- 受控电脑动作：打开 http/https 网页、白名单软件和常用文件夹；执行前必须确认。
- 受控 DSH 任务派发、状态查询与停止工具。
- DSH 状态反馈：完成、待确认、待回答、失败分别对应提示音、动作和状态文案。
- 可编辑软件白名单，拒绝带参数命令、脚本及常见解释器。
- 语音转写日志默认只记录字符数与耗时；只有显式开启
  `XIAOHAN_DEBUG_TRANSCRIPTS=1` 才记录识别全文。
- 纯 Node 回归、真实桥语音 E2E 与隐藏 Electron 窗口 UI 冒烟脚本。
- 只读发布预检 `tools/release-preflight.mjs`、干净环境验收手册，以及基于虚构数据的
  offscreen Electron 截图生成工具与 4 张公开演示截图。

### 修复

- 托盘左键改为直接打开“隐藏/显示小涵”和“退出小涵”菜单，修复只能看到图标但不见操作按钮的问题。

### 验证

- 2026-12-20 发布验收通过：
  - `tools/release-preflight.mjs`：通过，184 个候选文件；
  - `node tools/test-voice-wake.cjs`：25 项通过。
  - `node tools/test-latency-helpers.mjs`：通过。
  - `node tools/test-app-whitelist.mjs`：通过。
  - `node tools/test-tray-menu.cjs`：通过。
  - `node tools/test-tts.mjs`、真实桥语音 E2E 与隐藏 Electron UI 冒烟：通过。
- 人工验收：真人语音唤醒、扬声器朗读、鼠标穿透与拖动、托盘菜单隐藏/显示/退出、正常退出
  后重启、Windows 登录自启与 GitHub 私有状态全部通过。

### 发布信息

- Haru 模型按已确认策略不纳入首批公开提交。
- 已确定仓库 `inficc/xiaohan-desktop-companion` 与根代码 MIT 许可证。
- 第三方组件和提示音许可文本已整理到 `licenses/`，演示截图与验收材料已准备。

详细发布说明见 [v0.2.0 Release Notes](docs/RELEASE_NOTES_v0.2.0.md)。

