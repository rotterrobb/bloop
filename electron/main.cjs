const { app, BrowserWindow, globalShortcut, powerMonitor, screen } = require('electron')
const path = require('node:path')

let overlayWindow
let cursorTimer
let idleTimer
let dragMode = false

function sendToPet(channel, payload) {
  if (!overlayWindow || overlayWindow.isDestroyed()) return
  overlayWindow.webContents.send(channel, payload)
}

function createOverlayWindow() {
  const display = screen.getPrimaryDisplay()
  const bounds = display.workArea

  overlayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  overlayWindow.setIgnoreMouseEvents(true, { forward: true })
  overlayWindow.setAlwaysOnTop(true, 'screen-saver')

  overlayWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    query: { desktop: '1' },
  })

  cursorTimer = setInterval(() => {
    const point = screen.getCursorScreenPoint()
    sendToPet('cursor-position', {
      x: point.x - bounds.x,
      y: point.y - bounds.y,
    })
  }, 33)

  idleTimer = setInterval(() => {
    sendToPet('system-idle', powerMonitor.getSystemIdleTime())
  }, 1000)
}

function registerShortcuts() {
  const shortcuts = [
    ['CommandOrControl+Alt+1', 'roam'],
    ['CommandOrControl+Alt+2', 'play'],
    ['CommandOrControl+Alt+3', 'sleep'],
    ['CommandOrControl+Alt+4', 'work'],
    ['CommandOrControl+Alt+5', 'lounge'],
  ]

  for (const [accelerator, mode] of shortcuts) {
    globalShortcut.register(accelerator, () => sendToPet('desktop-mode', mode))
  }

  globalShortcut.register('CommandOrControl+Alt+Q', () => app.quit())
  globalShortcut.register('CommandOrControl+Alt+D', () => {
    dragMode = !dragMode
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.setIgnoreMouseEvents(!dragMode, { forward: true })
    }
    sendToPet('drag-mode', dragMode)
  })
}

app.whenReady().then(() => {
  createOverlayWindow()
  registerShortcuts()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createOverlayWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  if (cursorTimer) clearInterval(cursorTimer)
  if (idleTimer) clearInterval(idleTimer)
  globalShortcut.unregisterAll()
})
