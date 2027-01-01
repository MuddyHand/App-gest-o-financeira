// Ponte para o hello.exe, que fala com o Windows Hello. Fora do Windows não existe.
const { execFile } = require('node:child_process'), fs = require('node:fs');
function criarHello(exe) {
  if (process.platform !== 'win32' || !fs.existsSync(exe)) return null;
  const correr = (a, tempo = 90000) => new Promise(ok => execFile(exe, a, { timeout: tempo, windowsHide: true }, (e, out) => ok({ cod: e ? e.code ?? 1 : 0, linhas: String(out).trim().split(/\r?\n/) })));
  const assinar = async (...a) => { const r = await correr(a); return r.cod ? { erro: r.cod === 2 ? 'cancelado' : 'falhou' } : { ass: Buffer.from(r.linhas[0], 'base64'), pub: Buffer.from(r.linhas[1] || '', 'base64') }; };
  return {
    ver: async () => (await correr(['ver'], 10000)).linhas[0] === 'sim',
    criar: (nome, d) => assinar('criar', nome, d.toString('base64')),
    assinar: (nome, d) => assinar('assinar', nome, d.toString('base64')),
    apagar: nome => correr(['apagar', nome], 10000),
  };
}
module.exports = { criarHello };
