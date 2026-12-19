# GitHub 公开发布前检查清单

审计日期：2026-12-19。目标：把当前本地工程整理为可审阅、可回滚、无隐私泄露的公开仓库。

## 当前结论

- 本地 Git 已在 `main` 分支完成首次提交准备，提交包含 182 个候选文件，远程地址尚未配置。
- 已生成的发布材料均为本地文件；尚未创建 GitHub 仓库或推送。
- 已决定的发布策略：仓库名 `xiaohan-desktop-companion`；根代码 MIT；保留 DS 鲸鱼娘并接受
  CC BY-NC-SA 4.0；首批排除 Haru；先发布私有仓库审阅。
- 个人化代码已参数化，转写日志已默认脱敏，测试脚本已清除本机路径与真实应用示例。
- 当前仍有 P0 阻断项：在隔离 Windows 环境实际完成干净安装验收。
- 三项纯 Node 回归已在本机通过：语音 25 项、低延迟辅助、软件白名单。

## P0：公开前必须完成

- [x] **确定仓库名**：`xiaohan-desktop-companion`。
- [x] **补充 GitHub owner 并更新元数据**：owner 为 `inficc`，仓库为
      `inficc/xiaohan-desktop-companion`；`pet/package.json`、根 `LICENSE` 与 README 已更新。
- [x] **确定根代码许可证**：已写入根 `LICENSE` 为 MIT，并保留 A8Chann 的上游 MIT
      声明；DS 鲸鱼娘等素材继续使用独立许可。
- [x] **清除/参数化个人称呼**：新增 `userName` 设置，默认中性称呼「你」；默认人设、
      欢迎语、共享上下文、重置文案、设置界面、工具说明与 Haru 本地配置均已移除个人称呼。
- [x] **清理硬编码本机路径**：`tools/test-tts.mjs` 改用 `XIAOHAN_PYTHON` 与临时目录；
      `test-app-whitelist.mjs`、`shell-ui-smoke.cjs` 已改用虚构应用名和示例路径。
- [x] **排除 Haru**：仓库所有者已确认首批排除。`pet/pets/haru/` 已写入 `.gitignore`；
      正式提交前仍需在首次 `git status --ignored` 中复核。
- [x] **补齐第三方许可证文本**：`licenses/` 已加入 PixiJS、Live2D engine、Electron、
      React 与 dsh-session-notification 的许可文本；Edge TTS 仍按依赖现场安装、不提交
      vendor；`THIRD_PARTY_NOTICES.md` 已更新。
- [x] **接受 DS 鲸鱼娘许可策略**。仓库所有者确认保留并接受 CC BY-NC-SA 4.0 的非商业、
      署名和相同方式共享约束。
- [x] **记录 DS 鲸鱼娘配音来源**。上游说明由 MiniMax 生成；已保留 CC BY-NC-SA 4.0
      权利链、AI 生成和服务条款提示。仅用于非商业包；商业发布前需重新审核。
- [x] **确认自检 WAV 来源**。`voice-selftest.wav` 与 Huihui SAPI 测试产物 PCM 完全一致，
      为合成测试音，不含真人录音。
- [x] **不提交内部记录**：`HANDOVER.md`、`STATUS.md`、userData、vendor、node_modules、
      Haru、research、upstream、runtime 等 12 个入口已由实际 `git check-ignore` 验证排除。
- [ ] **检查 npm 打包边界**：`pet/package.json` 的 `files` 当前包含 `vendor` 与 `pets`。
      即使 Git 已忽略 `pet/vendor/py/` 和 `pet/pets/haru/`，直接从脏工作目录执行
      `npm pack` 仍可能把它们带入 tarball。发布 npm 包或二进制附件前必须用干净暂存目录打包，
      并在解包后核对文件清单。
- [x] **公开截图**。已用隐藏 offscreen Electron 页面与虚构数据生成 4 张截图，并逐张人工检查；
      说明与重建命令见 [截图与演示材料](SCREENSHOTS.md)。
- [ ] **干净环境验收**。在隔离 Windows 用户中仅按 README 执行安装，验证：
      `shell/electron` 依赖安装、TTS 依赖安装、DSH 本地插件加载、桌面壳启动、语音、TTS、
      确认卡、设置保存和正常退出。
- [x] **当前候选秘密扫描**。对当前 182 个候选文件执行 `release-preflight`，敏感命中为 0；
      4 张截图均已人工检查且带“演示画面 · 虚构数据”标识。

## P1：强烈建议公开发布前完成

- [x] 调整语音日志：`xiaohan-voice.js` 默认只记录字符数和耗时；仅当
      `XIAOHAN_DEBUG_TRANSCRIPTS=1` 时记录识别全文。
- [ ] 重新评估 Electron 的 `--no-sandbox` 启动参数，记录 Windows 受限令牌崩溃的复现条件，
      尽可能移除或缩小作用范围。
- [ ] 在 `pet/package.json` 更新版本与描述，确认 `pet/CHANGELOG.md` 与根 `CHANGELOG.md`
      的版本关系。
- [ ] 添加 GitHub Topics、Issue 模板、截图和仓库简介；首个 Release 可先设为 Pre-release。
- [ ] 添加只运行纯 Node 测试的 CI。需要 DSH、麦克风和 Electron GUI 的 E2E 保持手工/自托管。
- [ ] 评估是否从公开 fork 移除上游 `pet/README.md`、`pet/docs/qq-group.png` 和上游市场宣传图，
      改为明确标注来源的上游说明。
- [ ] 检查 README 中安装命令在最新 DSH 版本上仍然有效；记录实测 DSH 版本号。
- [ ] 准备 GitHub Release 附件策略：源码包不附带 `node_modules`、Python vendor、TTS 缓存、
      日志和 Haru。

## 必须忽略的目录与文件

根 `.gitignore` 已覆盖以下目标：

```text
HANDOVER.md
STATUS.md
research/
upstream/
runtime/
py/
.npm-cache/
shell/userdata/
shell/electron/node_modules/
tools/asar/node_modules/
pet/vendor/py/
pet/pets/haru/
```

检查命令示例：

```powershell
git status --short --ignored
git ls-files | Select-String -Pattern '^(shell/userdata/|runtime/|research/|upstream/|pet/vendor/|pet/pets/haru/|HANDOVER\.md|STATUS\.md)'
```

第二条命令应没有输出。

## 敏感内容审计结果

### 已确认必须留在本地的内容

| 内容 | 位置 | 风险 |
|---|---|---|
| Chromium Cookie、Local Storage、Trust Tokens、缓存 | `shell/userdata/` | 账号会话、设备/页面状态 |
| 约 1 MB 渲染与运行日志 | `shell/userdata/main.log` | 对话、路径和页面调试信息 |
| 开发轮次与交接记录 | `STATUS.md`、`HANDOVER.md` | 个人称呼、本机路径、会话 ID、聊天片段 |
| 调研网页/仓库快照 | `research/`、`upstream/` | 无关第三方代码、许可混合与体积 |
| 测试录音/截屏 | `runtime/` | 旧界面、旧 UI 与潜在个人测试文本 |
| Python/Node 安装产物 | `pet/vendor/py/`、`node_modules/`、`.npm-cache/` | 大体积、平台绑定、许可证维护 |

### 已完成的代码脱敏

- 默认人设、欢迎语、共享上下文、重置文案与状态提示已改为中性或可配置的 `userName`；
- 工具说明和拒绝消息使用「用户」等中性称呼；
- Haru 的本地配置也已清除个人称呼，但该目录仍不进入首批公开提交；
- `tools/test-tts.mjs` 改为读取 `XIAOHAN_PYTHON` 并使用临时目录；
- `tools/test-app-whitelist.mjs` 与 `tools/shell-ui-smoke.cjs` 改用临时路径、虚构应用名和
  示例 exe 路径；
- 现有检查未发现 API Key、GitHub Token、私钥或真实 Cookie 被写入第一方代码。

### 日志隐私

`pet/lib/xiaohan-voice.js` 默认只写入识别字符数、时长与耗时。调试模式可通过
`XIAOHAN_DEBUG_TRANSCRIPTS=1` 显式记录识别全文；开启后产生的日志位于
`DSH_HOME/xiaohan-pet/xiaohan.log`，不应直接公开上传。

## 本机运行的基线命令

```powershell
node tools/release-preflight.mjs
node tools/test-voice-wake.cjs
node tools/test-latency-helpers.mjs
node tools/test-app-whitelist.mjs
```

需要运行真实桥或 UI 冒烟时，使用隔离测试 profile：

```powershell
node tools/bridge-voice-e2e.cjs --with-chat
node tools/run-shell-ui-smoke.cjs
```

完整隔离环境步骤与人工验收表见 [干净环境验收手册](CLEAN_ENVIRONMENT_ACCEPTANCE.md)。

## 推荐发布步骤

1. 完成干净环境验收。
2. 生成一次不包含忽略文件的候选归档，在隔离环境按 README 验收。
3. 创建 **私有 GitHub 仓库**，检查网页端文件列表和许可证识别结果。
4. 确认无遗漏后切换为公开，打 `v0.2.0` 标签并发布预发布版 Release。
5. 若任何秘密曾进入公开历史，立即轮换秘密；仅删除最新提交不够。

## 后续仍需提供或完成

1. 在隔离 Windows profile 按 README 完成干净环境验收；
2. 由仓库所有者发出创建私有远程仓库及推送的明确指令；
3. 私有仓库审阅完成后，再由仓库所有者决定转为公开。

