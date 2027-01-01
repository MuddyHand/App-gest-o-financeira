// Abre a app a sério (ou o .exe instalado, com GESTAO_EXE) e usa-a com extratos inventados.
const { _electron } = require('playwright-core'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const F = require('../test/extratos-ficticios.js');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gestao-')), exe = process.env.GESTAO_EXE;
const pdf = (n, b) => { const p = path.join(pasta, n); fs.writeFileSync(p, b); return p; };
async function abrir() {
  const app = await _electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [path.join(__dirname, '..')]), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env: { ...process.env, GESTAO_PASTA: pasta }, timeout: 60000 });
  const p = await app.firstWindow(); p.setDefaultTimeout(15000);
  p.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  return { app, p, aviso: async re => { await p.waitForFunction(r => { const a = document.querySelector('#aviso'); return !a.hidden && new RegExp(r).test(a.textContent); }, re); return p.textContent('#aviso span'); } };
}
(async () => {
  const tres = [pdf('cgd.pdf', F.cgd()), pdf('montepio.pdf', F.montepio()), pdf('bcp.pdf', F.bcp())];
  let { app, p, aviso } = await abrir();
  await p.waitForSelector('[data-importar]');
  await p.screenshot({ path: path.join(pasta, '0-vazio.png') });
  await p.setInputFiles('#ficheiros', tres);
  assert.match(await aviso('introduzido'), /^17 movimentos introduzidos.*3 por categorizar/);
  assert.match((await p.textContent('.dois-val')).replace(/\s/g, ' '), /Receitas1 501,04 €Despesas1 995,45 €/);
  await p.click('#fecharaviso'); await p.screenshot({ path: path.join(pasta, '1-resumo.png') });
  await p.setInputFiles('#ficheiros', tres);
  assert.match(await aviso('existia'), /^0 movimentos introduzidos.*17 já existiam/);

  await p.click('[data-cat=x]'); await p.waitForSelector('[data-escolher]');
  const n = await p.locator('[data-escolher]').count();
  await p.locator('[data-escolher]').first().selectOption('compras'); await aviso('Guardado');
  assert.equal(await p.locator('[data-escolher]').count(), n - 1);
  await p.click('#anular'); await aviso('Anulado'); assert.equal(await p.locator('[data-escolher]').count(), n);

  await p.selectOption('#fc', ''); await p.click('[data-novo]'); await p.fill('#f-v', '12,50'); await p.fill('#f-n', 'Café <b>x</b>'); await p.fill('#f-data', '2026-12-30');
  await p.click('#fmov .forte'); await aviso('adicionado');
  await p.screenshot({ path: path.join(pasta, '2-movimentos.png') });

  await p.setInputFiles('#ficheiros', [pdf('errado.pdf', F.bcp({ errado: true }))]); await p.waitForSelector('#drev[open]');
  await p.click('#verrel2'); await p.screenshot({ path: path.join(pasta, '3-relatorio.png') });
  assert.match(await p.inputValue('#rel'), /SALDO INICIAL/); assert.doesNotMatch(await p.inputValue('#rel'), /NETFLIX/);
  await p.click('#drel [data-fechar]'); await p.click('#drev [data-fechar]'); await aviso('não foi introduzido');

  // Os formatos online dos três bancos entram sem pedir confirmação
  await p.setInputFiles('#ficheiros', [pdf('o1.pdf', F.cgdOnline()), pdf('o2.pdf', F.montepioRecente()), pdf('o3.pdf', F.bcpOnline())]);
  assert.match(await aviso('introduzido'), /^10 movimentos introduzidos/);
  await p.click('#anular'); await aviso('Anulado');

  // Sem rede: nem a página nem a sessão conseguem chegar à internet
  assert.equal(await p.evaluate(() => fetch('https://example.com').then(() => 'ligou', () => 'recusado')), 'recusado');
  assert.equal(await app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com').then(() => 'ligou', () => 'recusado')), 'recusado');
  await app.close();

  ({ app, p, aviso } = await abrir());
  await p.click('a[href="#movimentos"]'); await p.waitForSelector('#lista .mov');
  assert.match(await p.textContent('#lista .nota'), /^18 movimentos/);
  await p.click('a[href="#categorias"]'); await p.locator('[data-retirar]').last().click(); await aviso('retirado, com 8');
  await p.click('[data-editcat=super]'); await p.fill('#c-l', '20'); await p.click('#fcat .forte'); await aviso('Categoria guardada');
  await p.click('a[href="#resumo"]'); await p.waitForSelector('.barra .mau');
  await app.close();

  fs.writeFileSync(path.join(pasta, 'dados.json'), 'x'); fs.writeFileSync(path.join(pasta, 'dados-anterior.json'), 'x');
  ({ app, p } = await abrir());
  await p.waitForSelector('text=Não consegui ler o ficheiro de dados'); await app.close();
  assert.equal(fs.readFileSync(path.join(pasta, 'dados.json'), 'utf8'), 'x');
  if (process.env.GESTAO_FOTOS) for (const f of fs.readdirSync(pasta).filter(f => f.endsWith('.png'))) { fs.mkdirSync(process.env.GESTAO_FOTOS, { recursive: true }); fs.copyFileSync(path.join(pasta, f), path.join(process.env.GESTAO_FOTOS, f)); }
  fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  console.log('Tudo certo', exe ? 'no .exe' : 'na app');
})().catch(e => { console.error(e); process.exit(1); });
