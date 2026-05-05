const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('critterDesktop', {
  isDesktop: true,
  getDesktopState() {
    return ipcRenderer.invoke('desktop:get-state')
  },
  onCursorPosition(callback) {
    const listener = (_event, point) => callback(point)
    ipcRenderer.on('cursor-position', listener)
    return () => ipcRenderer.removeListener('cursor-position', listener)
  },
  onMode(callback) {
    const listener = (_event, mode) => callback(mode)
    ipcRenderer.on('desktop-mode', listener)
    return () => ipcRenderer.removeListener('desktop-mode', listener)
  },
  onDragMode(callback) {
    const listener = (_event, enabled) => callback(enabled)
    ipcRenderer.on('drag-mode', listener)
    return () => ipcRenderer.removeListener('drag-mode', listener)
  },
  onSystemIdle(callback) {
    const listener = (_event, seconds) => callback(seconds)
    ipcRenderer.on('system-idle', listener)
    return () => ipcRenderer.removeListener('system-idle', listener)
  },
  onDesktopState(callback) {
    const listener = (_event, state) => callback(state)
    ipcRenderer.on('desktop-state', listener)
    return () => ipcRenderer.removeListener('desktop-state', listener)
  },
  onDesktopAction(callback) {
    const listener = (_event, actionEvent) => callback(actionEvent)
    ipcRenderer.on('desktop-action', listener)
    return () => ipcRenderer.removeListener('desktop-action', listener)
  },
  setMode(mode) {
    return ipcRenderer.invoke('desktop:set-mode', mode)
  },
  performAction(action) {
    return ipcRenderer.invoke('desktop:perform-action', action)
  },
  updateSettings(patch) {
    return ipcRenderer.invoke('desktop:update-settings', patch)
  },
  updatePosition(position) {
    return ipcRenderer.invoke('desktop:update-position', position)
  },
  captureShortcut(action, accelerator) {
    return ipcRenderer.invoke('desktop:capture-shortcut', action, accelerator)
  },
  togglePinPanel() {
    return ipcRenderer.invoke('desktop:toggle-pin-panel')
  },
})
