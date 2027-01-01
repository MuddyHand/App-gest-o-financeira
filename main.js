// Janela da app. Os dados ficam num ficheiro deste computador e a app não tem acesso à rede.
const { app, BrowserWindow, ipcMain, session, Menu, shell } = require('electron');
const path = require('node:path');
const { criarDisco } = require('./disco.js');

const base = process.env.GESTAO_PASTA || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Gestao Financeira Dados') : null);
if (base) app.setPath('userData', base);

// Nem o próprio motor do navegador liga para fora: sem atualizações, dicionários ou DNS
for (const s of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(s);
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('proxy-server', 'direct://');

let janela;
function abrirJanela() {
  janela = new BrowserWindow({
    width: 1400, height: 900, minWidth: 420, minHeight: 500, backgroundColor: '#eff0f5', title: 'Gestão financeira',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', e => e.preventDefault());
  janela.loadFile(path.join(__dirname, 'app', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setSpellCheckerEnabled(false);
    // Só ficheiros da própria app: qualquer pedido à internet é recusado
    session.defaultSession.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }));
    session.defaultSession.setPermissionRequestHandler((_, p, ok) => ok(p === 'clipboard-sanitized-write'));
    const disco = criarDisco(app.getPath('userData'));
    try { disco.antesDaVersao(app.getVersion()); } catch { /* a cópia é uma segurança extra: a app abre na mesma */ }
    const daApp = e => { if (!e.senderFrame?.url.startsWith('file:')) throw new Error('origem recusada'); };
    ipcMain.handle('ler', e => { daApp(e); return disco.ler(); });
    ipcMain.handle('gravar', (e, t) => { daApp(e); return disco.gravar(t); });
    ipcMain.handle('pasta', e => { daApp(e); return shell.openPath(app.getPath('userData')); });
    abrirJanela();
  });
  app.on('window-all-closed', () => app.quit());
}
