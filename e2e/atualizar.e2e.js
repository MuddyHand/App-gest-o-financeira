// Atualização por cima: "semear" usa a versão antiga instalada, "verificar" a nova. Usa a pasta de dados verdadeira da app, só em máquinas de teste.
const { _electron } = require('playwright-core'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), F = require('../test/extratos-ficticios.js');
const fase = process.argv[2];
(async () => {
  if (!process.env.CI && !process.env.GESTAO_PASTA) throw new Error('Este teste mexe nos dados da app. Corre-o só no CI ou com GESTAO_PASTA.');
  const app = await _electron.launch({ executablePath: process.env.GESTAO_EXE || require('electron'), args: [...(process.env.GESTAO_EXE ? [] : [process.env.GESTAO_APP || path.join(__dirname, '..')]), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], timeout: 60000 });
  const p = await app.firstWindow(); p.setDefaultTimeout(20000); const SENHA = 'frase de teste inventada'; await p.waitForSelector('[data-importar], #e-s1, #e-s');
  const versao = await app.evaluate(({ app }) => app.getVersion()), ir = async (h, sel) => { await p.click(`a[href="#${h}"]`); await p.waitForSelector(sel); }, linhas = () => p.locator('#lista .mov .d').allTextContents();
  const aviso = re => p.waitForFunction(r => { const a = document.querySelector('#aviso'); return !a.hidden && new RegExp(r).test(a.textContent); }, re);
  if (fase === 'semear') {
    if (await p.locator('#e-s1').count()) { await p.fill('#e-s1', SENHA); await p.fill('#e-s2', SENHA); await p.click('#entrada .forte'); await p.fill('#e-fim', (await p.textContent('#e-cod')).slice(-5)); await p.click('#entrada .forte'); await p.waitForSelector('[data-importar]'); }
    const f = path.join(os.tmpdir(), 'semente.pdf');
    fs.writeFileSync(f, F.cgd({ movs: [['2026-12-02', 'COMPRA 11 LIDL', -900], ['2026-12-05', 'TRF PARA PESSOA X', -1111], ['2026-12-12', 'TRF PARA PESSOA X', -2222]] }));
    await p.setInputFiles('#ficheiros', f); await p.waitForSelector('#dperg[open]');
    await p.fill('#p-n', 'Jantar'); await p.selectOption('#p-c', 'rest'); await p.check('#p-l'); await p.click('#fperg .forte'); await aviso('1 resposta');
    await ir('movimentos', '#lista .mov'); assert.deepEqual(await linhas(), ['Jantar', 'Jantar', 'COMPRA 11 LIDL']);
  } else {
    assert.equal(versao, require('../package.json').version);
    const pasta = await app.evaluate(({ app }) => app.getPath('userData')), dados = () => fs.readdirSync(pasta).filter(n => /^dados/.test(n));
    if (await p.locator('#e-s1').count()) {
    // Até à 1.4: cria a palavra-passe, os dados mantêm-se e não sobra nenhum ficheiro legível
    assert.ok(dados().includes('dados.json')); await p.waitForSelector('text=Os movimentos que já tens mantêm-se');
    await p.fill('#e-s1', SENHA); await p.fill('#e-s2', SENHA); await p.click('#entrada .forte'); await p.fill('#e-fim', (await p.textContent('#e-cod')).slice(-5)); await p.click('#entrada .forte');
    assert.ok(dados().length >= 2 && dados().every(n => n.endsWith('.cofre')), dados().join()); for (const n of dados()) assert.doesNotMatch(fs.readFileSync(path.join(pasta, n), 'utf8'), /LIDL|PESSOA|Jantar/);
    } else { await p.fill('#e-s', SENHA); await p.click('#entrada .forte'); }
    await p.waitForSelector('#entrada', { state: 'hidden' });
    await ir('movimentos', '#lista .mov'); assert.deepEqual(await linhas(), ['Jantar', 'Jantar', 'COMPRA 11 LIDL']);
    await p.locator('#lista .mov button').first().click(); await p.fill('#f-n', 'Prenda de Natal'); await p.selectOption('#f-c', 'compras'); await p.click('#fmov .forte'); await aviso('^Guardado');
    assert.deepEqual(await linhas(), ['Prenda de Natal', 'Jantar', 'COMPRA 11 LIDL']);
    assert.match(await (async () => { await ir('resumo', '#saldos'); return p.textContent('#saldos'); })(), /CGD/);
    await ir('biblioteca', '[data-dic]'); assert.equal(await p.locator('[data-dic]').count(), 1);
   
    await p.click('#bloquear'); await p.fill('#e-s', SENHA); await p.click('#entrada .forte'); await p.waitForSelector('#entrada', { state: 'hidden' }); assert.ok(fs.existsSync(path.join(pasta, `dados-antes-da-${versao}.cofre`)));
  }
  await app.close(); console.log('Tudo certo:', fase, versao);
})().catch(e => { console.error(e); process.exit(1); });
