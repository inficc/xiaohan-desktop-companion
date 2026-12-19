/**
 * 小涵的“指挥 DSH”层：列出会话 + 经确认后把一件工作派给独立 DSH 会话 +
 * 查看/停止自己派出的任务。
 *
 * 任务会话是 standard DSH agent（不套小涵的 chat 工具限制），但创建后会通过
 * approval 服务把它设为 `ask`，让高风险工具走 DSH 自己的确认流程。
 * 只有明确的委托才会创建；单次最多同时 3 个 working 任务。
 */

import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

function clip(value, max) {
  const text = String(value ?? '')
  return text.length <= max ? text : text.slice(0, max) + '…'
}

function textBlocks(content) {
  if (!Array.isArray(content)) return ''
  const out = []
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') out.push(block.text)
  }
  return out.join('')
}

const TASK_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean' },
    message: { type: 'string' },
    taskId: { type: 'string' },
    status: { type: 'string' },
  },
}

function taskRenderer(_args, value) {
  return [{ type: 'text', text: value && typeof value.message === 'string' ? value.message : '没有返回消息' }]
}

function result(ok, message, extra = {}) {
  return { ok, message, ...extra }
}

export function createXiaohanDsh(options) {
  const { host, confirm, note, getAgentOptions, home } = options
  const tasksFile = join(home, 'xiaohan-pet', 'tasks.json')
  const tasks = new Map()

  function loadTasks() {
    try {
      const raw = JSON.parse(readFileSync(tasksFile, 'utf8'))
      for (const entry of Array.isArray(raw?.tasks) ? raw.tasks : []) {
        if (!entry || typeof entry.id !== 'string') continue
        // 上一个进程里 running 的任务已没有可靠句柄；保留它做历史记录。
        const status = entry.status === 'working' ? 'unknown' : entry.status
        tasks.set(entry.id, { ...entry, status, parts: [] })
      }
    } catch { /* first run or corrupted file */ }
  }

  function persistTasks() {
    try {
      mkdirSync(join(home, 'xiaohan-pet'), { recursive: true })
      const rows = [...tasks.values()]
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, 30)
        .map(({ id, title, prompt, status, startedAt, finishedAt, lastReply, lastError, sessionId, approvalSet }) => ({
          id, title, prompt, status, startedAt, finishedAt, lastReply, lastError, sessionId, approvalSet,
        }))
      writeFileSync(tasksFile, JSON.stringify({ version: 1, tasks: rows }, null, 2), 'utf8')
    } catch (error) {
      note('dsh tasks persist failed: ' + String(error?.message || error))
    }
  }

  loadTasks()

  function statusLabel(status) {
    switch (status) {
      case 'working': return '进行中'
      case 'completed': return '已完成'
      case 'failed': return '失败'
      case 'stopped': return '已停止'
      case 'unknown': return '已结束（当前进程不再持有句柄）'
      default: return String(status || '未知')
    }
  }

  function summaryOf(task) {
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt || null,
      lastReply: task.lastReply ? clip(task.lastReply, 1500) : '',
      lastError: task.lastError || '',
    }
  }

  function summary() {
    const all = [...tasks.values()].sort((a, b) => b.startedAt - a.startedAt)
    return {
      working: all.filter((task) => task.status === 'working').length,
      recent: all.slice(0, 6).map(summaryOf),
    }
  }

  host.on('session/event', (session, event) => {
    try {
      const id = String(session?.id ?? '')
      const task = tasks.get(id)
      if (!task) return
      const type = event?.type
      const data = event?.data
      if (type === 'turn/start') {
        task.turn = data?.turn ?? task.turn ?? null
        task.parts = []
        task.status = 'working'
        task.finishedAt = null
        return
      }
      if (type === 'assistant/message') {
        const text = textBlocks(data?.message?.content ?? data?.content).trim()
        if (text) task.parts.push(text)
        return
      }
      if (type === 'turn/end') {
        const kind = data?.reason?.kind
        const joined = task.parts.join('\n').trim()
        if (joined) task.lastReply = joined
        task.parts = []
        task.finishedAt = Date.now()
        if (kind === 'completed') task.status = 'completed'
        else if (kind === 'aborted') task.status = 'stopped'
        else {
          task.status = 'failed'
          task.lastError = String(kind ?? 'unknown')
        }
        note(`dsh task ${id} ${task.status}`)
        persistTasks()
      }
    } catch (error) {
      note('dsh task event error: ' + String(error?.message || error))
    }
  })

  async function pickWorkingDirectory() {
    try {
      const records = await host.sessionQuery.listSessions()
      for (const record of records) {
        const header = record?.header
        if (!header || header.origin === 'subagent') continue
        const cwd = typeof header.cwd === 'string' ? header.cwd : ''
        const normalized = cwd.replace(/\\/g, '/').toLowerCase()
        // 不要把任务派进 DSH 自己的内部数据目录（语音通话工作区、小涵自己的
        // 数据目录等）；优先跟用户平时用的项目工作区放在一起。
        if (normalized.includes('/.dsh/') || normalized.endsWith('/.dsh')) continue
        if (normalized.endsWith(':/.dsh')) continue
        if (cwd && existsSync(cwd)) return cwd
      }
    } catch { /* fall through */ }
    return home
  }

  async function delegate(rawPrompt, requestedTitle) {
    const prompt = String(rawPrompt ?? '').trim()
    if (!prompt) return result(false, '任务内容不能为空。')
    if (prompt.length > 3000) return result(false, '这件任务写得有点长，请压缩到 3000 字以内。')
    const working = [...tasks.values()].filter((task) => task.status === 'working').length
    if (working >= 3) return result(false, '小涵已经派了 3 个进行中的任务，等它们收一收再派新的吧。')

    const allowed = await confirm({
      kind: 'dsh_delegate_task',
      title: '派一个 DSH 任务',
      detail: '新建一条独立 DSH 会话去处理：\n' + clip(prompt, 700) + '\n\n如果它要用高风险工具，会在那条会话里按 DSH 的确认流程等用户处理。',
    })
    if (!allowed) return result(false, '用户没有允许，所以没有派这个任务。', { denied: true })

    const id = randomUUID()
    const title = '小涵转交 · ' + clip(String(requestedTitle || prompt).replace(/\s+/g, ' ').trim(), 28)
    const cwd = await pickWorkingDirectory()
    let handle
    try {
      handle = await host.agents.create({
        sessionId: id,
        meta: { cwd },
        ...(getAgentOptions() ? { agentOptions: getAgentOptions() } : {}),
      })
    } catch (error) {
      note('dsh task create failed: ' + String(error?.message || error))
      return result(false, '新会话没建起来：' + clip(String(error?.message || error), 240))
    }
    const agent = handle?.agent
    if (!agent) return result(false, '新会话建起来了，但没有拿到可用的 agent。')

    const task = {
      id,
      title,
      prompt,
      status: 'working',
      startedAt: Date.now(),
      finishedAt: null,
      lastReply: '',
      lastError: '',
      sessionId: id,
      approvalSet: false,
      parts: [],
    }
    tasks.set(id, task)

    try {
      const titleService = host.get?.('sessionTitle') ?? host.sessionTitle
      if (titleService && typeof titleService.rename === 'function' && agent.session) {
        titleService.rename(agent.session, title)
      }
    } catch (error) {
      note('dsh task rename skipped: ' + String(error?.message || error))
    }
    try {
      const approval = host.get?.('approval') ?? host.approval
      if (approval && typeof approval.setPolicy === 'function') {
        approval.setPolicy(agent, 'ask')
        task.approvalSet = true
        note('dsh task approval policy set to ask')
      }
    } catch (error) {
      note('dsh task approval policy failed: ' + String(error?.message || error))
    }

    try {
      agent.followup({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: prompt }],
        source: { kind: 'plugin:xiaohan-live2d-pet' },
      })
    } catch (error) {
      task.status = 'failed'
      task.finishedAt = Date.now()
      task.lastError = 'followup failed: ' + String(error?.message || error)
      persistTasks()
      return result(false, '任务会话已经在 DSH 里建好，但第一句没送进去：' + clip(String(error?.message || error), 200))
    }
    persistTasks()
    note(`dsh task delegated ${id} cwd=${cwd}`)
    return result(true, `已经开了一条独立的 DSH 会话「${title}」在后台处理。小涵会看着它的状态；高风险操作它会按 DSH 流程等你确认。`, { taskId: id, status: 'working' })
  }

  function statusOf(taskId) {
    if (taskId) {
      const task = tasks.get(String(taskId))
      if (!task) return result(false, '没有找到这个由小涵派出的任务。', { taskId: String(taskId) })
      let message = `任务「${task.title}」：${statusLabel(task.status)}。`
      if (task.status === 'completed' && task.lastReply) message += '\n结果：' + clip(task.lastReply, 1400)
      if (task.status === 'failed') message += '\n原因：' + clip(task.lastError || '未说明', 300)
      return result(true, message, { taskId: task.id, status: task.status, task: summaryOf(task) })
    }
    const all = [...tasks.values()].sort((a, b) => b.startedAt - a.startedAt).slice(0, 6)
    if (all.length === 0) return result(true, '小涵还没有派过 DSH 任务。', { tasks: [] })
    const lines = all.map((task) => `- ${task.title}（${statusLabel(task.status)}）${task.lastReply && task.status === 'completed' ? '：' + clip(task.lastReply.replace(/\s+/g, ' '), 120) : ''}`)
    return result(true, '小涵派过的 DSH 任务：\n' + lines.join('\n'), { tasks: all.map(summaryOf) })
  }

  function stopTask(taskId) {
    const task = tasks.get(String(taskId || ''))
    if (!task) return result(false, '没有找到这个由小涵派出的任务。')
    if (task.status !== 'working') return result(true, `任务「${task.title}」现在不是进行中（${statusLabel(task.status)}），不用停。`, { taskId: task.id, status: task.status })
    let live
    try { live = host.agents.get(task.id) } catch { live = undefined }
    if (!live) {
      task.status = 'unknown'
      persistTasks()
      return result(false, '这个任务当前进程已经拿不到句柄，不能从中途停止；可以在 DSH 会话列表里打开它手动处理。', { taskId: task.id })
    }
    try {
      live.cancel({ kind: 'user' })
      task.status = 'stopped'
      task.finishedAt = Date.now()
      persistTasks()
      note('dsh task stop requested ' + task.id)
      return result(true, `已经叫停任务「${task.title}」。`, { taskId: task.id, status: 'stopped' })
    } catch (error) {
      return result(false, '叫停没成功：' + clip(String(error?.message || error), 200))
    }
  }

  async function listSessions() {
    try {
      const records = await host.sessionQuery.listSessions()
      const picked = []
      for (const record of records) {
        const header = record?.header
        if (!header || header.origin === 'subagent') continue
        let title = ''
        try { const snapshot = await host.sessionQuery.readTitle(header.id); title = String(snapshot?.title || '').trim() } catch { /* ignore */ }
        if (!title) continue
        picked.push({ id: header.id, title, live: !!record.live })
        if (picked.length >= 8) break
      }
      if (picked.length === 0) return result(true, 'DSH 里暂时没有带标题的会话。', { sessions: [] })
      const lines = picked.map((entry) => `- ${entry.title}${entry.live ? '（活跃）' : ''} [${entry.id.slice(0, 8)}]`)
      return result(true, 'DSH 最近的会话：\n' + lines.join('\n'), { sessions: picked })
    } catch (error) {
      return result(false, '读取 DSH 会话列表失败：' + clip(String(error?.message || error), 200))
    }
  }

  const definitions = [
    {
      name: 'xiaohan_dsh_list_sessions',
      description: '查看 DeepSeek Harness 里最近的会话标题和 id（只读）。当用户问“DSH 现在有哪些会话”时可以用。',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      output: { schema: TASK_OUTPUT_SCHEMA, render: taskRenderer },
      async execute() { return await listSessions() },
    },
    {
      name: 'xiaohan_dsh_delegate_task',
      description: '在用户确认后，把一件明确的、较大的工作交给一条新的独立 DSH 会话在后台执行。任务会话可以使用 DSH 的完整工具，但会被设为每次高风险操作都确认（ask）。只在用户明确让你安排/委派任务时使用；简单的打开网页、应用、文件夹不要走这里。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['prompt'],
        properties: {
          prompt: { type: 'string', description: '交给独立 DSH 会话的完整任务说明，最多 3000 字' },
          title: { type: 'string', description: '可选的简短标题，不超过 30 字' },
        },
      },
      output: { schema: TASK_OUTPUT_SCHEMA, render: taskRenderer },
      async execute(args) { return await delegate(args?.prompt, args?.title) },
    },
    {
      name: 'xiaohan_dsh_task_status',
      description: '查看小涵派出的 DSH 任务的状态与已完成任务的结果。不传 taskId 时列出最近 6 个任务；传 taskId 时看单个任务。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          taskId: { type: 'string', description: 'xiaohan_dsh_delegate_task 返回的任务 id（可省略）' },
        },
      },
      output: { schema: TASK_OUTPUT_SCHEMA, render: taskRenderer },
      async execute(args) { return statusOf(args?.taskId) },
    },
    {
      name: 'xiaohan_dsh_stop_task',
      description: '停止一个由小涵派出的、正在运行的 DSH 任务。只能停小涵自己创建的任务；只有用户明确要求停止时才调用。',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['taskId'],
        properties: {
          taskId: { type: 'string', description: '要停止的任务 id' },
        },
      },
      output: { schema: TASK_OUTPUT_SCHEMA, render: taskRenderer },
      async execute(args) { return stopTask(args?.taskId) },
    },
  ]

  function register(scope) {
    if (!scope?.tools || typeof scope.tools.register !== 'function') throw new Error('agent tools registry unavailable')
    for (const definition of definitions) scope.tools.register(definition)
  }

  return { register, summary, statusOf, stopTask, delegate, tasks }
}
