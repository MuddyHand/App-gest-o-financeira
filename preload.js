const { contextBridge, ipcRenderer } = require('electron');
const pedir = n => (...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('disco', Object.fromEntries(['estado', 'criar', 'abrir', 'recuperar', 'mudar', 'ler', 'gravar', 'copia', 'abrirCopia', 'bloquear', 'atividade', 'abrirPasta', 'helloVer', 'helloAtivar', 'helloDesativar', 'helloAbrir'].map(n => [n, pedir(n)])));
