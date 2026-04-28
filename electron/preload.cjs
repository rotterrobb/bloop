const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('critterDesktop', {
  isDesktop: true,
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
})
