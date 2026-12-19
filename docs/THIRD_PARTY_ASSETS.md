# 第三方素材与许可证审计

审计日期：2026-12-19。以下结论基于项目内文件、依赖元数据与官方公开条款；不构成法律意见。

## 总表

| 内容 | 位置 | 许可证 / 条款 | 公开仓库建议 | 发布前动作 |
|---|---|---|---|---|
| 上游插件代码 | `pet/lib/*` 中原版部分、`pet/LICENSE` | MIT，Copyright 2026 A8Chann | 可保留 | 保留上游声明；小涵新增代码采用根 MIT |
| DS 鲸鱼娘模型、贴图、动作 | `pet/pets/ds-whale-girl/` | CC BY-NC-SA 4.0 | 可非商业再分发 | 保留三位权利人署名、协议链接、修改说明 |
| DS 鲸鱼娘派生截图/图标 | `pet/docs/`、`pet/icon.png` | CC BY-NC-SA 4.0 | 可附带，须显著标明 | 不得描述为 MIT；商业发布前替换或另获授权 |
| DS 鲸鱼娘配音 | `pet/pets/ds-whale-girl/voice/` | 目录声明 CC BY-NC-SA 4.0；上游说明由 MiniMax 生成 | 可随非商业包保留 | 保留署名与非商业限制，并提示 AI 生成及服务条款 |
| 客户端提示音设计 | `pet/lib/client.js` 内嵌四段 WAV | 当前上游 MIT；历史 fork 记录 BSD-3-Clause | 可保留 | 已附当前 MIT 与历史 BSD-3 文本及 dingyi222666 署名 |
| PixiJS 8.19.0 | `pet/lib/live2d-vendor.js` | MIT | 可保留 | 完整 MIT 文本已加入 `licenses/` |
| untitled-pixi-live2d-engine 1.3.5 | `pet/lib/live2d-vendor.js` | MIT | 可保留 | 完整 MIT 文本已加入 `licenses/` |
| Live2D Cubism Core | 未入库，运行时下载/缓存 | Live2D 专有 | 不提交 | 遵守 Live2D SDK 与部署条款 |
| Haru 示例模型 | `pet/pets/haru/` | Live2D Free Material License + Sample Data Terms | **已决定首批排除** | 当前已被 `.gitignore` 排除；以后重新决定是否补齐材料后纳入 |
| Electron 44.11.5 | npm 安装，不入库 | MIT + Chromium 第三方组件 | 源码仓库不提交 | Electron MIT 文本已加入；发布安装包时另附 Chromium notices |
| React / ReactDOM 18.3.1 | npm 安装，不入库 | MIT | 源码仓库不提交 | React/ReactDOM MIT 文本已加入 |
| edge-tts 7.4.2 及依赖 | `pet/vendor/py/` 本地安装 | LGPL-3.0-only/MIT 及多种开源许可 | 不提交 vendor 目录 | 通过 `requirements-tts.txt` 安装；若随二进制分发则满足 LGPL |
| Edge 在线 TTS 服务 | 运行时联网 | Microsoft 服务与语音使用条款 | 不随仓库分发 | README 明确联网依赖和非官方接口风险 |
| 字体 | 未发现随项目分发的字体文件 | 不适用 | 无动作 | 后续新增字体必须单独审计 |
| 本地测试音频 | `pet/assets/voice-selftest.wav` | Windows Huihui SAPI 合成测试音 | 可保留 | 已确认与 `runtime/wake-test-16k-sapi.wav` PCM 完全一致，不含真人录音 |
| 调研与上游副本 | `research/`、`upstream/`、根 `py/` | 多种第三方许可 | 不提交 | 保持忽略 |

## 1. 上游插件与 DS 鲸鱼娘

上游 `A8Chann/dsh-pet-live2d` 将代码与美术明确分开：

- 代码：MIT，Copyright (c) 2026 A8Chann；
- DS 鲸鱼娘模型及由其派生的截图/图标：CC BY-NC-SA 4.0。

DS 鲸鱼娘权利链：

1. 上善无形：原创 OC「溟月」；
2. ZipZipPipe：加入 DeepSeek 元素的女仆鲸鱼娘二次设计；
3. 氵六青：Live2D 绑定、动作与表情。

CC BY-NC-SA 4.0 要求署名、非商业性使用、注明修改，并以同一协议分享改编。模型作者同意
转载不消除底层角色权利人的 NC/SA 条件。仓库根 README 必须显著说明“代码与美术不是同一
许可证”。

配音目录由上游说明为 MiniMax 生成并随 CC BY-NC-SA 4.0 素材包分发。对外发布时应保留
AI 生成标识和上游署名，不得用于违法、冒充、侵权或违反服务条款的用途；商业使用前仍需
分别确认角色权利人与相关生成服务条款。

## 2. 客户端 JavaScript bundle

`pet/lib/live2d-vendor.js` 是编译产物，包含 PixiJS 与 untitled-pixi-live2d-engine。MIT
不是“只写名字即可”；公开分发时应附：

- 两个项目的版权行；
- 完整 MIT 许可文本；
- 确切的版本和来源链接。

完整版权与 MIT 文本已保存到 `licenses/PixiJS-8.19.0-MIT.txt` 与
`licenses/untitled-pixi-live2d-engine-1.3.5-MIT.txt`。

## 3. 内置提示音

四段内嵌 WAV 沿用 `dingyi222666/dsh-session-notification` 的音高、波形与包络。
A8Chann fork 的旧通知根据当时 `package.json` 将上游记为 BSD-3-Clause；该仓库当时没有
LICENSE 文件。2026-12-19 核对的当前仓库版本 `0.2.12` 已包含 MIT LICENSE，版权人为
`Copyright (c) 2026 dingyi222666`。

为覆盖历史声明的归属，本项目同时保留当前 MIT 与历史 BSD-3 文本，并在
`THIRD_PARTY_NOTICES.md` 记明版本差异。两份许可均为宽松许可，均要求保留版权与免责声明。

## 4. Haru 示例模型

项目内 Haru 共 48 个文件、约 4.08 MB，包含：

- 模型与贴图；
- 表情、动作；
- 4 个 WAV 文件；
- 可供公开版继续清理的中文状态文案。

Live2D 官方条款把 Haru 归类为 Live2D Original Character。官方要求：

- 使用前同意 Free Material License Agreement 与 Sample Data Terms；
- 保留指定版权声明；
- 一般用户或年销售额低于 1000 万日元的小规模企业可在符合角色个别条件时使用和发布；
- 中大型企业、促销、声音再分发、模型文件再分发等场景有额外限制，应逐项确认。

当前目录没有完整的 Live2D 许可/版权声明文件；仓库所有者已决定首批公开不包含 Haru，
该目录也已在根 `.gitignore` 中排除。配置中的个人称呼已经清理；若以后决定纳入，仍必须：

1. 记录正确官方版权声明；
2. 保存官方条款链接与适用版本日期；
3. 明确模型和 4 个 WAV 的再分发是否符合当时的官方条款。

## 5. Python / Edge TTS

当前 `pet/vendor/py/` 是约 6 MB 的 Windows 安装产物，包含编译扩展和可执行文件。直接提交
会带来：

- Python ABI/平台绑定；
- 第三方许可证维护成本；
- Edge TTS 的 LGPLv3 合规责任；
- 仓库体积和依赖过期问题。

因此公开仓库只提交 `pet/requirements-tts.txt`，并通过 `pip --target` 安装到忽略目录。
`edge-tts` 7.4.2 元数据声明 `LGPL-3.0-only AND MIT`；如果未来发布内含这些文件的安装包，
必须附带对应许可证、版权信息并评估 LGPL 的源码和替换要求。

Edge TTS 调用的是 Microsoft Edge 在线朗读服务，并非本项目提供的正式授权 API。README
需要说明联网依赖，并提醒商业使用或大规模生成音频的用户自行确认 Microsoft 服务条款。

## 6. Electron、React、字体与音频

- Electron/React 只在本地通过锁文件安装，不提交 `node_modules`。
- 如发布便携包或安装包，必须附带 Electron/Chromium 的许可文件。
- 项目没有随附字体文件；当前使用系统字体。
- `runtime/` 中测试 WAV/MP3 不提交。
- `pet/assets/voice-selftest.wav` 已确认是 Windows Huihui SAPI 合成的「小涵，你在吗？」；
  其 PCM 数据与 `runtime/wake-test-16k-sapi.wav` 完全一致（同为 80,000 字节 PCM，
  SHA-256 为 `b658f6e8…fa52d55`）。它不含真人录音，可保留在功能自检中。

## 官方依据

- [Live2D Free Material License Agreement](https://www.live2d.jp/en/terms/live2d-free-material-license-agreement/)
- [Terms of Use for Live2D Cubism Sample Data](https://www.live2d.com/eula/live2d-sample-model-terms_en.html)
- [Haru 官方示例页](https://www.live2d.com/en/learn/sample/haru/)
- [dsh-session-notification 上游仓库（含当前 LICENSE）](https://github.com/dingyi222666/dsh-session-notification)
- [edge-tts 许可证](https://github.com/rany2/edge-tts/blob/master/LICENSE)
- [MiniMax Open Platform Terms of Service](https://platform.minimax.io/protocol/terms-of-service)
- [MiniMax Audio Terms of Use](https://www.minimax.io/audio/doc/terms-of-service-music.html)
- [Creative Commons CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

