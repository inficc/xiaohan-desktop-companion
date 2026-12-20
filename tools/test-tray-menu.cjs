// 系统托盘回归：左键必须弹出菜单，不能直接无提示地切换可见性；
// 右键原生菜单使用的模板必须包含隐藏/显示与退出，并在窗口状态变化后同步标签。
const assert = require('node:assert/strict')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const { createTrayController } = require('../shell/app/tray.cjs')

class MockTray extends EventEmitter {
  constructor(icon) {
    super()
    this.icon = icon
    this.tooltip = ''
    this.menu = null
    this.popups = 0
  }

  setToolTip(value) { this.tooltip = value }
  setContextMenu(menu) { this.menu = menu }
  popUpContextMenu() { this.popups += 1 }
  isDestroyed() { return false }
}

class MockWindow {
  constructor() {
    this.events = new EventEmitter()
    this.visible = true
  }

  isDestroyed() { return false }
  isVisible() { return this.visible }
  on(event, listener) { this.events.on(event, listener) }
  showInactive() { this.visible = true; this.events.emit('show') }
  hide() { this.visible = false; this.events.emit('hide') }
}

const windows = [new MockWindow()]
let toggleCalls = 0
let quitCalls = 0
const logs = []
const app = { quit: () => { quitCalls += 1 } }
const Menu = { buildFromTemplate: (template) => template }
const nativeImage = { createFromPath: (file) => ({ file }) }
const iconPath = path.resolve(__dirname, '..', 'pet', 'icon.png')

function toggleVisibility() {
  toggleCalls += 1
  const hidden = windows.every((w) => !w.isVisible())
  for (const w of windows) {
    if (hidden) w.showInactive()
    else w.hide()
  }
}

const controller = createTrayController({
  Tray: MockTray,
  Menu,
  nativeImage,
  app,
  iconPath,
  getWindows: () => windows,
  toggleVisibility,
  log: (...parts) => logs.push(parts.join(' ')),
})

const tray = controller.ensureTray()
assert.ok(tray, 'tray was not created')
assert.equal(controller.ensureTray(), tray, 'ensureTray should be idempotent')
assert.match(tray.tooltip, /单击或右键打开菜单/)
assert.equal(tray.menu[0].label, '隐藏小涵')
assert.equal(tray.menu[1].type, 'separator')
assert.equal(tray.menu[2].label, '退出小涵')

tray.emit('click')
assert.equal(tray.popups, 1, 'left click must open the tray menu')
assert.equal(toggleCalls, 0, 'left click must not silently toggle visibility')
assert.ok(logs.some((line) => line === 'tray open menu'))

tray.menu[0].click()
assert.equal(toggleCalls, 1)
assert.equal(windows[0].visible, false)
assert.equal(tray.menu[0].label, '显示小涵')

tray.menu[0].click()
assert.equal(toggleCalls, 2)
assert.equal(windows[0].visible, true)
assert.equal(tray.menu[0].label, '隐藏小涵')

tray.menu[2].click()
assert.equal(quitCalls, 1)
assert.ok(logs.includes('tray action hide'))
assert.ok(logs.includes('tray action show'))
assert.ok(logs.includes('tray action quit'))

console.log('ALL TRAY MENU TESTS PASSED')

