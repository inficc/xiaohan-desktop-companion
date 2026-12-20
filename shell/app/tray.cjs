const fs = require('node:fs')

function createTrayController(options) {
  const {
    Tray,
    Menu,
    nativeImage,
    app,
    iconPath,
    getWindows,
    toggleVisibility,
    log = () => {},
  } = options
  let tray = null

  const windows = () => {
    const list = typeof getWindows === 'function' ? getWindows() : []
    return Array.isArray(list) ? list.filter((w) => w && (!w.isDestroyed || !w.isDestroyed())) : []
  }

  const allHidden = () => windows().every((w) => !w.isVisible())

  function openMenu() {
    if (!tray) return
    try {
      tray.popUpContextMenu()
    } catch (error) {
      log('tray menu failed', String((error && error.stack) || error))
    }
  }

  function sync() {
    if (!tray) return
    const visible = !allHidden()
    try {
      tray.setToolTip('小涵 · 单击或右键打开菜单')
      tray.setContextMenu(Menu.buildFromTemplate([
        {
          label: visible ? '隐藏小涵' : '显示小涵',
          click: () => {
            log('tray action', visible ? 'hide' : 'show')
            toggleVisibility()
          },
        },
        { type: 'separator' },
        {
          label: '退出小涵',
          click: () => {
            log('tray action', 'quit')
            app.quit()
          },
        },
      ]))
    } catch (error) {
      log('tray menu sync failed', String((error && error.stack) || error))
    }
  }

  function ensureTray() {
    if (tray) return tray
    try {
      if (!fs.existsSync(iconPath)) {
        log('tray icon missing: ' + iconPath)
        return null
      }
      tray = new Tray(nativeImage.createFromPath(iconPath))
      // Windows 托盘图标左键默认不会自动弹出 setContextMenu 的菜单；显式 popUpContextMenu
      // 才能直接看到“隐藏/显示小涵”和“退出小涵”。右键仍由 Electron 原生菜单处理。
      tray.on('click', () => {
        log('tray open menu')
        openMenu()
      })
      sync()
      for (const w of windows()) {
        w.on('show', sync)
        w.on('hide', sync)
      }
      log('tray ready')
      return tray
    } catch (error) {
      tray = null
      log('tray failed', String((error && error.stack) || error))
      return null
    }
  }

  return {
    ensureTray,
    sync,
    openMenu,
    get tray() { return tray },
  }
}

module.exports = { createTrayController }

