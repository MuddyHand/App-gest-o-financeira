const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('disco', {
  ler: () => ipcRenderer.invoke('ler'),
  gravar: t => ipcRenderer.invoke('gravar', t),
  abrirPasta: () => ipcRenderer.invoke('pasta'),
});
