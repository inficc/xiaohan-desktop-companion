# 拟提交文件清单

更新日期：2026-12-19。本清单记录首次本地提交所包含的 182 个候选文件，供私有仓库建立前
审阅。提交只存在于本地 `main`，没有配置远程地址。

## 总体规模

首次提交前由 `git ls-files --others --exclude-standard` 核对为 182 个候选文件，总大小约
10.16 MB。提交后可使用 `git ls-files` 查看同一清单。
大体积依赖、运行数据、内部记录、调研副本、Haru 与 Python vendor 均不包含在内。

## 根目录

```text
.gitignore
CHANGELOG.md
CONTRIBUTING.md
LICENSE
README.md
SECURITY.md
THIRD_PARTY_NOTICES.md
```

## `docs/`

```text
docs/ARCHITECTURE.md
docs/CLEAN_ENVIRONMENT_ACCEPTANCE.md
docs/COMMIT_CANDIDATES.md
docs/DEMO_SCRIPT.md
docs/DEVELOPMENT.md
docs/PRIVACY_AND_DATA.md
docs/RELEASE_CHECKLIST.md
docs/RELEASE_NOTES_v0.2.0.md
docs/SCREENSHOTS.md
docs/THIRD_PARTY_ASSETS.md
```

## `docs/assets/screenshots/`

```text
docs/assets/screenshots/01-desktop-shell.png
docs/assets/screenshots/02-chat-history.png
docs/assets/screenshots/03-settings.png
docs/assets/screenshots/04-controlled-action.png
```

## `licenses/`

```text
licenses/README.md
licenses/PixiJS-8.19.0-MIT.txt
licenses/untitled-pixi-live2d-engine-1.3.5-MIT.txt
licenses/Electron-44.11.5-MIT.txt
licenses/React-18.3.1-MIT.txt
licenses/dingyi222666-dsh-session-notification-MIT.txt
licenses/dingyi222666-dsh-session-notification-BSD-3-Clause.txt
```

## `pet/`

```text
pet/CHANGELOG.md
pet/LICENSE
pet/NOTICE.md
pet/README.md
pet/cordis.patch.yml
pet/icon.png
pet/package.json
pet/requirements-tts.txt
pet/screenshots.json

pet/assets/voice-selftest.wav

pet/docs/banner.png
pet/docs/downscale-fix.png
pet/docs/looks.jpg
pet/docs/panel.jpg
pet/docs/preview.png
pet/docs/qq-group.png
pet/docs/README.md

pet/lib/client.js
pet/lib/desktop.js
pet/lib/display.js
pet/lib/index.js
pet/lib/live2d-vendor.js
pet/lib/settings.js
pet/lib/sound-files.js
pet/lib/xiaohan-actions.js
pet/lib/xiaohan-dsh.js
pet/lib/xiaohan-shell-boot.js
pet/lib/xiaohan-shell-page.html
pet/lib/xiaohan-shell-runtime.js
pet/lib/xiaohan-shell.js
pet/lib/xiaohan-tts-worker.py
pet/lib/xiaohan-tts.js
pet/lib/xiaohan-voice.js
pet/lib/xiaohan.js

pet/locale/en.json
pet/locale/zh.json

pet/pets/ds-whale-girl/**
pet/src/vendor-entry.ts
```

`pet/pets/ds-whale-girl/**` 包含模型、动作、表情、贴图、声音、截图及独立
`CC BY-NC-SA 4.0` 许可证；不得按根 MIT 许可证描述。

## `shell/`

```text
shell/app/main.js
shell/app/package.json
shell/electron/package-lock.json
shell/electron/package.json
```

`shell/electron/node_modules/` 与 `shell/userdata/` 均不提交。

## `tools/`

```text
tools/asar-list.cjs
tools/asar-probe.cjs
tools/asar-search.cjs
tools/asar/package-lock.json
tools/asar/package.json
tools/bridge-voice-e2e.cjs
tools/capture-demo-screenshots.cjs
tools/cjs-check.cjs
tools/fetch-packages.mjs
tools/read-lines.cjs
tools/release-preflight.mjs
tools/run-demo-screenshot-capture.cjs
tools/run-shell-ui-smoke.cjs
tools/shell-ui-smoke.cjs
tools/syntax-check.cjs
tools/test-app-whitelist.mjs
tools/test-latency-helpers.mjs
tools/test-tts.mjs
tools/test-voice-wake.cjs
```

`tools/asar/node_modules/` 不提交。

## 明确排除

| 路径 | 原因 |
|---|---|
| `HANDOVER.md`、`STATUS.md` | 含本机路径、会话信息、个人称呼和开发过程记录 |
| `shell/userdata/` | Chromium Cookie、Local Storage、缓存与运行日志 |
| `shell/electron/node_modules/`、`tools/asar/node_modules/` | 可由锁文件重建的本地依赖 |
| `pet/vendor/py/` | Python 平台产物与 third-party vendor 文件，可由 requirements 重建 |
| `pet/pets/haru/` | 仓库所有者决定首批排除；许可通知未完成 |
| `runtime/` | 旧截图、测试音频与临时验证产物 |
| `research/`、`upstream/` | 调研材料和上游参考副本，不属于第一方公开源码 |
| 根 `py/`、`.npm-cache/` | 本地依赖与缓存 |
| 任意 `*.log`、`*.pid`、`*.tmp`、`*.part-*` | 运行态与临时文件 |

## 首次提交前复核结果

2026-12-19 已在 `main` 分支完成候选核对和以下只读检查：

```powershell
git status --short --ignored
git ls-files --others --exclude-standard
git ls-files --others --exclude-standard | Select-String -Pattern '^(shell/userdata/|runtime/|research/|upstream/|pet/vendor/|pet/pets/haru/|HANDOVER\.md|STATUS\.md)'
```

最后一条命令应没有任何输出。随后人工检查图片、声音和非文本文件，并执行根目录中的发布前
敏感信息扫描。

本次实际结果：

- 首次提交文件：182 个，约 10.16 MB；
- 敏感模式扫描：0 命中；
- 禁止目录/文件误入：0；
- `.gitignore` 命中：12 个本地入口；
- 远程地址：未配置。

上述候选随初始提交写入本地 `main`；没有创建 GitHub 远程仓库或执行推送。

