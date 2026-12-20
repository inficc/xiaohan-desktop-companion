# 开发指南

## 环境准备

目标环境为 Windows 10/11 x64、DeepSeek Harness 桌面版、Node.js 22.12+，以及可用的本地
SenseVoice / DSH Python 运行时。

安装被 `.gitignore` 排除的本地依赖：

```powershell
npm --prefix shell/electron ci
$py = "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\python\python.exe"
& $py -m pip install --target .\pet\vendor\py -r .\pet\requirements-tts.txt
```

如果 DSH 实际安装路径不同，请改为对应 `python.exe`。不要将 `shell/electron/node_modules/`
或 `pet/vendor/py/` 提交到仓库。

## 代码地图

- 宿主入口：`pet/lib/index.js`
- 小涵核心：`pet/lib/xiaohan.js`
- 前端主文件：`pet/lib/client.js`
- 桌面壳桥：`pet/lib/xiaohan-shell.js`
- Electron 主进程：`shell/app/main.js`
- 回归脚本：`tools/`

详细职责见 [架构说明](ARCHITECTURE.md)。

## 构建 Live2D vendor

只有修改 `pet/src/vendor-entry.ts` 或升级 `pixi.js` / `untitled-pixi-live2d-engine` 时才需要重建：

```powershell
Set-Location pet
npm install
npm run build:vendor
```

输出为 `pet/lib/live2d-vendor.js`。重新构建后应核对许可证声明并提交锁文件变更。

## 自动化测试

### 纯 Node 回归

以下测试不启动 DSH 或 Electron，适合每次修改后运行：

```powershell
node tools/release-preflight.mjs
node tools/test-voice-wake.cjs
node tools/test-latency-helpers.mjs
node tools/test-app-whitelist.mjs
node tools/test-tray-menu.cjs
```

`release-preflight.mjs` 检查 Git 候选、必需文件、忽略规则、敏感模式和 Markdown 链接。
基线结果：预检通过，语音唤醒 25 项通过，低延迟辅助、白名单和托盘菜单测试通过。

### 真实桥语音 E2E

该测试需要 DSH、桌面桥和本地 SenseVoice 已运行，格式为：

```powershell
node tools/bridge-voice-e2e.cjs
node tools/bridge-voice-e2e.cjs --with-chat
```

`--with-chat` 会真实调用当前会话与 TTS，可能产生聊天记录、网络请求和 TTS 缓存；只在测试
profile 中使用。

### 隐藏 Electron UI 冒烟

```powershell
node tools/run-shell-ui-smoke.cjs
```

该脚本会连接当前桌面桥并启动隐藏 Electron 页面，检查控制条、聊天记录、设置、状态动作与
语音 UI。Haru 是首批公开仓库排除的可选模型：本机有 Haru 时运行专属四相位动作断言，没有时
输出 `UI_SMOKE_STAGE haru-skipped`。运行前关闭无关隐私窗口，并确认日志不会进入公开仓库。

### 演示截图重建

```powershell
node tools/run-demo-screenshot-capture.cjs
```

脚本使用隐藏 offscreen Electron 页面、虚构聊天/设置/白名单和公开的 DS 鲸鱼娘模型，生成到
`docs/assets/screenshots/`。完成后需按 [截图与演示材料](SCREENSHOTS.md) 人工检查。

### 尚需手工验收

- 真实麦克风远近距离、环境噪声和唤醒率；
- 扬声器实际出声、音色与提示音听感；
- 真实鼠标拖动、穿透和双击归位；
- 系统托盘点按、正常退出与 Windows 登录自启；
- 切换显示器与 DPI 变化。

## 生效方式

- 修改 `pet/lib/xiaohan.js` 等宿主模块后，应正常退出并重开 DSH。
- 修改 `shell/app/main.js` 后，重启桌面壳或 DSH。
- 修改 `pet/lib/client.js` 后，重载客户端或重启 DSH。
- 不要用任务管理器强杀 Electron 或 DSH；强制结束可能留下单实例锁并造成后续启动异常。

## 调试位置

默认数据根为 `%USERPROFILE%\.dsh`，常见日志：

- `xiaohan-pet/xiaohan.log`
- `xiaohan-pet/shell.log`
- 源码树下 `shell/userdata/main.log`

这些日志可能包含窗口标题、本机路径与软件路径，只可在本机查看，不要原样发到公开 Issue。
语音转写日志默认只记录字符数与耗时；需要排查识别文本时，可临时设置
`XIAOHAN_DEBUG_TRANSCRIPTS=1`，排查后关闭并先脱敏再分享。

## 发布前自检

提交前至少执行：

```powershell
node tools/release-preflight.mjs
node tools/test-voice-wake.cjs
node tools/test-latency-helpers.mjs
node tools/test-app-whitelist.mjs
node tools/test-tray-menu.cjs
```

然后按 [发布前检查清单](RELEASE_CHECKLIST.md) 与
[干净环境验收手册](CLEAN_ENVIRONMENT_ACCEPTANCE.md) 完成剩余验收。

## TTS 独立测试

`tools/test-tts.mjs` 使用临时目录保存缓存，并从 `XIAOHAN_PYTHON` 读取解释器路径：

```powershell
$env:XIAOHAN_PYTHON = "<兼容的 python.exe>"
node tools/test-tts.mjs
```

该脚本会真实联网调用 Edge TTS；测试结束会清理临时缓存。

