# 截图与演示材料

本目录的公开截图由隐藏 Electron offscreen 页面生成，所有聊天消息、称呼、白名单和确认目标
均为虚构演示数据。画面左上角带有“演示画面 · 虚构数据”标识，不代表用户真实桌面。

## 当前截图

| 文件 | 内容 | 状态 |
|---|---|---|
| `docs/assets/screenshots/01-desktop-shell.png` | 桌面壳主画面、控制条与回复气泡 | 已生成并人工检查 |
| `docs/assets/screenshots/02-chat-history.png` | 控制条内展开的虚构聊天记录 | 已生成并人工检查 |
| `docs/assets/screenshots/03-settings.png` | 设置面板与“对你的称呼”字段 | 已生成并人工检查 |
| `docs/assets/screenshots/04-controlled-action.png` | 打开网页前的允许/拒绝确认卡 | 已生成并人工检查 |

四张图片均为 1440×900 PNG。角色模型使用仓库随附的 DS 鲸鱼娘素材；其署名、非商业使用和
相同方式共享要求见 [`pet/pets/ds-whale-girl/LICENSE`](../pet/pets/ds-whale-girl/LICENSE)。

## 重新生成

前置条件：

- 本地 `shell/electron` 依赖已安装；
- DSH 与桌面桥正在运行，且 `shell.json` 可被发现；
- 只使用测试数据；脚本不会读取真实聊天内容作为截图材料。

```powershell
node tools/run-demo-screenshot-capture.cjs
```

脚本会：

1. 启动隐藏的 offscreen Electron 页面；
2. 强制选择公开仓库内的 `ds-whale-girl` 模型；
3. 用页面内 mock `fetch` 覆盖聊天、设置、白名单、TTS 与确认状态；
4. 用固定虚构数据渲染四张截图；
5. 输出到 `docs/assets/screenshots/`，页面控制台出现错误时以非零状态退出。

生成后仍需人工查看图片；自动化只能保证页面数据来源，不能替代对人物、文字和版式的最终判断。

## 历史与上游图片

| 内容 | 处理 |
|---|---|
| `runtime/shell-shot-full.png`、`runtime/shell-shot-bottom-left.png` | 旧版界面的本机测试截图，保留在忽略目录，不进入公开仓库 |
| `pet/docs/banner.png` | 上游 DS 鲸鱼娘宣传图；如使用必须保留完整署名与 CC BY-NC-SA 4.0 说明 |
| `pet/docs/panel.jpg`、`looks.jpg`、`preview.png` | 上游项目素材与历史截图，不代表小涵当前 UI |
| `pet/docs/qq-group.png` | 上游交流群二维码；不建议用作小涵支持入口 |

## 隐私验收

- 没有个人称呼、真实姓名、邮箱、账号、头像或二维码；
- 没有真实对话、项目名、任务标题、本机路径、Token 或会话 ID；
- 没有系统托盘、任务栏、通知、浏览器标签或桌面背景；
- 白名单应用使用“示例音乐 / 示例视频 / 示例记事本”等虚构名称；
- 确认目标固定为 `https://example.com`；
- 图片保留“演示画面 · 虚构数据”标识；
- DS 鲸鱼娘素材继续遵守 CC BY-NC-SA 4.0。

## 录制视频

3 分钟演示分镜见 [DEMO_SCRIPT.md](DEMO_SCRIPT.md)。若录制真实桌面视频，请另外使用隔离
Windows profile，并在发布前逐帧检查通知、窗口标题、地址栏和文件路径。

