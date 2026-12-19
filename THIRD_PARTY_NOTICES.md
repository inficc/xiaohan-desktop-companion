# 第三方组件与素材声明

本文件记录当前公开候选包中的第三方代码、素材及许可文本，不替代法律意见。仓库所有者选择
根代码 MIT、保留 DS 鲸鱼娘的非商业许可，并首批排除 Haru。

## 上游插件

- 项目：`A8Chann/dsh-pet-live2d`
- 上游仓库：<https://github.com/A8Chann/dsh-pet-live2d>
- 已核对版本：3.7.0
- 代码许可证：MIT，`Copyright (c) 2026 A8Chann`
- 保留位置：`pet/LICENSE`、`pet/README.md`、`pet/CHANGELOG.md`

小涵 fork 对上游代码的修改不改变上游 MIT 声明。小涵新增代码与文档采用根
`LICENSE` 中的 MIT 许可；带独立许可的素材与第三方组件除外。

## DS 鲸鱼娘美术与配音素材

适用于 `pet/pets/ds-whale-girl/`、由其截图或裁切派生并放在 `pet/docs/` 与 `pet/icon.png`
中的图像。上述内容采用：

- **CC BY-NC-SA 4.0**
- 协议：<https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh>

必须保留的署名与权利链：

| 权利人 | 贡献 |
|---|---|
| 上善无形 | 鲸鱼娘角色形象原作，原创 OC「溟月」 |
| ZipZipPipe | 加入 DeepSeek 元素的女仆鲸鱼娘二次设计 |
| 氵六青 | Live2D 绑定、动作、表情 |

使用条件包括署名、非商业性使用、注明是否修改、改编作品以相同协议共享。商业使用需分别
取得各权利人授权。目录内声音文件由上游说明为 MiniMax 生成；上游按上述许可链随包分发。
使用者仍应遵守 MiniMax 服务条款中关于合法输入、内容责任和 AI 生成内容标识的要求，且不得
将素材用于违法、侵权或冒充用途。

## 打包进客户端的 JavaScript 库

`pet/lib/live2d-vendor.js` 打包了：

| 组件 | 版本 | 许可证 |
|---|---:|---|
| PixiJS | 8.19.0 | MIT |
| untitled-pixi-live2d-engine | 1.3.5 | MIT |

| 组件 | 完整许可文本 |
|---|---|
| PixiJS | [`licenses/PixiJS-8.19.0-MIT.txt`](licenses/PixiJS-8.19.0-MIT.txt) |
| untitled-pixi-live2d-engine | [`licenses/untitled-pixi-live2d-engine-1.3.5-MIT.txt`](licenses/untitled-pixi-live2d-engine-1.3.5-MIT.txt) |

## 提示音设计来源

`pet/lib/client.js` 中四段内置提示音的音高、波形与包络设计来自：

- 项目：`dingyi222666/dsh-session-notification`
- 上游：<https://github.com/dingyi222666/dsh-session-notification>
- 上游当前许可证：MIT，`Copyright (c) 2026 dingyi222666`
- A8Chann 上游 fork 的旧声明：BSD-3-Clause

历史 fork 在引用该设计时记录 `dsh-session-notification` 的包元数据为 BSD-3-Clause，但当时
上游没有 LICENSE 文件。2026-12-19 核对的当前上游仓库（`0.2.12`）已包含 MIT 许可文件。
为消除历史快照的归属歧义，本项目保留 dingyi222666 / dsh-session-notification 署名，并同时
随附当前 MIT 文本与历史通知中记录的 BSD-3-Clause 文本：

- [`licenses/dingyi222666-dsh-session-notification-MIT.txt`](licenses/dingyi222666-dsh-session-notification-MIT.txt)
- [`licenses/dingyi222666-dsh-session-notification-BSD-3-Clause.txt`](licenses/dingyi222666-dsh-session-notification-BSD-3-Clause.txt)

## 语音自检音频

`pet/assets/voice-selftest.wav` 是 Windows Huihui SAPI 合成的「小涵，你在吗？」测试音。
其 80,000 字节 PCM 数据与项目内 SAPI 测试产物完全一致，不包含真人录音。它是功能自检
样本，不是 DS 鲸鱼娘配音，也不按角色美术素材主张权利。

## 桌面壳运行时

桌面壳通过 npm 安装以下依赖，不把 `node_modules` 提交进源码仓库：

| 组件 | 锁定版本 | 许可证 |
|---|---:|---|
| Electron | 44.11.5 | MIT |
| React | 18.3.1 | MIT |
| ReactDOM | 18.3.1 | MIT |

完整许可文本：

- [`licenses/Electron-44.11.5-MIT.txt`](licenses/Electron-44.11.5-MIT.txt)
- [`licenses/React-18.3.1-MIT.txt`](licenses/React-18.3.1-MIT.txt)

若将来发布包含 Electron/Chromium 二进制的安装包，还必须随发行物附带其对应的第三方许可
与版权声明文件。

## Edge TTS Python 依赖

Edge TTS 不提交到源码仓库，由 `pet/requirements-tts.txt` 安装到本地忽略目录：

- `edge-tts` 7.4.2：`LGPL-3.0-only AND MIT`（其中 `srt.py` 为 MIT，其余为 LGPLv3）
- 其余传递依赖包括 Apache-2.0、MIT、BSD-3-Clause、MPL-2.0、PSF-2.0 等

如果发行二进制包时随附这些组件或修改版，需要保留相应许可证、版权声明，并满足 LGPL 对
源码、可替换/重新链接等适用要求。项目自身不通过网络服务提供任何 Microsoft 语音 API
授权保证；使用者应自行评估 Edge 朗读服务及生成音频的使用条款。

## Live2D Cubism Core

`live2dcubismcore.min.js` 是 Live2D Inc. 的专有运行时，不在本仓库内。插件宿主会按上游实现
从 Live2D 官方渠道取得并缓存。再分发、离线部署和商业用途应遵循 Live2D 的 SDK 与素材条款。

## Haru 示例模型

Haru 当前不进入公开仓库。它是 Live2D Original Character，使用时必须同时遵守：

- [Live2D Free Material License Agreement](https://www.live2d.jp/en/terms/live2d-free-material-license-agreement/)
- [Terms of Use for Live2D Cubism Sample Data](https://www.live2d.com/eula/live2d-sample-model-terms_en.html)

使用官方原始角色时需保留 Live2D 指定的版权声明。涉及模型文件再分发、声音文件、商业发布
及中大型企业用途时，应先确认适用条件。

## 不纳入公开仓库的本地材料

`research/`、`upstream/`、`runtime/`、`.npm-cache/`、根目录 `py/`、内部状态文档和所有
`node_modules` / vendor 安装目录均不作为本项目的公开源码分发。

