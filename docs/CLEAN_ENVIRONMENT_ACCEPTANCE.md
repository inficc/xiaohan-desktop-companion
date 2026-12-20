# 干净环境验收手册

本手册用于在隔离的 Windows 用户或虚拟机中，从候选源码完成第一次安装和验收。不要在包含
真实聊天、Cookie、麦克风录音或工作文件的日常 profile 上执行会发起聊天/TTS 的集成测试。

## 1. 记录环境

| 项目 | 记录值 |
|---|---|
| 验收日期 | |
| Windows 版本与架构 | |
| DeepSeek Harness 版本 | |
| Node.js / npm | |
| DSH 内置 Python | |
| 候选提交或归档 SHA-256 | |
| 验收人 | |

推荐准备：

- 全新的 Windows 本地用户或虚拟机；
- 独立 `DSH_HOME`；
- 已安装可用的 DSH desktop profile 与本地 SenseVoice；
- 可用的麦克风和扬声器；
- 不登录个人聊天账号，不在测试画面中打开私人文件。

## 2. 准备候选源码

首次提交后使用实际提交克隆；提交前审阅时，应从已核对候选清单生成不含忽略目录的归档。
不要直接压缩当前整个目录，因为其中包含 `shell/userdata/`、`runtime/`、`research/`、
`upstream/`、Python vendor、Node dependencies、Haru 与内部记录。

源码到位后：

```powershell
npm --prefix shell/electron ci
$py = "<与 DSH 内置 Python 主/次版本一致的 python.exe>"
& $py -m pip install --target .\pet\vendor\py -r .\pet\requirements-tts.txt
dsh plugin --profile desktop add "link:<绝对路径>\pet"
```

正常退出并重新打开 DSH。首次启动只检查页面内模式，再按需要切换桌面壳模式。

## 3. 自动检查

### 发布候选只读预检

```powershell
node tools/release-preflight.mjs
```

通过标准：

- `ok` 为 `true`；
- 候选文件中没有 `HANDOVER.md`、`STATUS.md`、userData、vendor、Haru 等路径；
- 敏感模式扫描无命中；
- Markdown 相对链接无缺失；
- `pet/package.json` 的许可证为 MIT，仓库地址为
  `git+https://github.com/inficc/xiaohan-desktop-companion.git`。

### 纯 Node 回归

```powershell
node tools/test-voice-wake.cjs
node tools/test-latency-helpers.mjs
node tools/test-app-whitelist.mjs
node tools/test-tray-menu.cjs
```

通过标准：

- 语音唤醒 / VAD / WAV 编码 25 项全部通过；
- 低延迟辅助测试通过；
- 软件白名单、设置路由与 `userName` 持久化测试通过；
- 托盘左键弹出菜单、隐藏/显示标签同步和退出动作测试通过。

### TTS 独立测试

```powershell
$env:XIAOHAN_PYTHON = "<兼容的 python.exe>"
node tools/test-tts.mjs
```

通过标准：返回 `ok: true`，并生成有效 MP3 字节；测试结束会清理临时目录。该测试需要联网。

### DSH 桥联调

在隔离测试 profile 中、桌面桥已启动时运行：

```powershell
node tools/bridge-voice-e2e.cjs
node tools/bridge-voice-e2e.cjs --with-chat
```

`--with-chat` 会真实调用一次聊天和 TTS，只允许在测试 profile 中运行。

### 隐藏 Electron UI 冒烟

```powershell
node tools/run-shell-ui-smoke.cjs
```

通过标准：

- 输出 `UI_SMOKE_RESULT` 且 `"ok":true`；
- 控制条、聊天记录、设置、白名单、气泡锁定、状态反馈与拖动持久化断言通过；
- 若本机安装了可选 Haru，则同时验证四相位动作；否则输出
  `UI_SMOKE_STAGE haru-skipped`，不视为失败。

### 演示截图重建

```powershell
node tools/run-demo-screenshot-capture.cjs
```

该命令连接本机正在运行的桌面桥，但使用隐藏 offscreen 页面、虚构消息和虚构白名单，输出到
`docs/assets/screenshots/`。运行后必须人工检查四张图片不含真实聊天、账号或桌面内容。

## 4. 手工验收

### 启动与模式切换

- [ ] DSH 能正常加载 `xiaohan-pet` 插件，无未处理异常。
- [ ] 页面内模式显示宠物与聊天入口。
- [ ] 勾选桌面壳模式后只显示一个桌面壳，页面内入口隐藏。
- [ ] 关闭桌面壳模式后回到页面内模式，无双重显示。

### 桌面壳

- [ ] 只在主显示器创建一个透明置顶窗口。
- [ ] 鼠标在空白区域可穿透，在宠物/控制条/卡片上可点击。
- [ ] `⋮⋮` 可拖动、重启后恢复位置、双击归位。
- [ ] 托盘可隐藏/显示并正常退出，不强杀进程。
- [ ] 正常退出 DSH 后桌面壳随之退出，无孤儿窗口。

### 聊天与设置

- [ ] 设置中的「对你的称呼」默认为「你」；改为测试称呼后保存、重启仍保留。
- [ ] 默认人设、欢迎语和状态文案使用配置称呼，不读取系统账号名。
- [ ] 文本输入、Enter 发送、Esc 收起、聊天记录显示均正常。
- [ ] 唤醒词、回复长度、共享上下文、自动朗读、音色和软件白名单可保存。

### 语音与 TTS

- [ ] 首次点击麦克风后能获得权限，界面显示监听状态与实时音量。
- [ ] 说「小涵，你在吗？」能唤醒，30 秒内可直接追问。
- [ ] VAD 丢弃单帧尖峰和弱噪声，正常语音不被截断。
- [ ] 自动朗读期间暂停拾音，播完恢复监听。
- [ ] 真实扬声器可听、口型与播放状态同步；音量显示不异常。

### 受控动作

- [ ] 打开 `https://example.com` 时出现确认卡；拒绝不执行，允许后由默认浏览器打开。
- [ ] 白名单内软件可在确认后打开；不在白名单、带参数、脚本或解释器路径被拒绝。
- [ ] 常用文件夹入口只在路径存在时打开。
- [ ] 派发一个测试 DSH 任务，可查询状态并停止；高风险工具仍走 DSH `ask` 确认。

### 隐私与安全

- [ ] `shell/userdata/` 被 Git 忽略，不出现在候选归档或 Release 附件。
- [ ] 默认日志只写转写字符数，不含识别全文。
- [ ] 仅在显式设置 `XIAOHAN_DEBUG_TRANSCRIPTS=1` 时才记录转写全文。
- [ ] 没有向仓库写入 API Key、Cookie、Token、真实会话 ID 或本机账号路径。
- [ ] 公开截图全部由虚构数据生成，并保留“演示画面 · 虚构数据”标识。

### 素材与许可

- [ ] DS 鲸鱼娘目录保留 `CC BY-NC-SA 4.0` 与三位权利人署名。
- [ ] `licenses/` 中第三方许可全文存在且被 README / NOTICE 链接。
- [ ] 公开候选不包含 `pet/pets/haru/`。
- [ ] 任何新增截图、音频或模型都有来源与许可记录。

## 5. 验收记录模板

```text
结论：通过 / 通过但有待办 / 不通过
环境：
候选版本或归档哈希：

自动检查：
- release-preflight：
- 纯 Node 回归：
- TTS：
- bridge-voice-e2e：
- run-shell-ui-smoke：

手工项：
- 启动与模式切换：
- 桌面壳：
- 聊天与设置：
- 语音与 TTS：
- 受控动作：
- 隐私与安全：
- 素材与许可：

未通过或未验证项：
证据文件：
```

## 6. 清理

验收完成后正常退出 DSH 与桌面壳。按需删除隔离 profile 中的
`DSH_HOME/xiaohan-pet/`、测试 TTS 缓存和测试截图；不要把含日志的 userData 或候选之外的
临时文件带入 Release。

