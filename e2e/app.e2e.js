// Abre a app a sério (ou o .exe instalado, com GESTAO_EXE) e usa-a com extratos inventados.
const { _electron } = require('playwright-core'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const F = require('../test/extratos-ficticios.js');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'gestao-')), exe = process.env.GESTAO_EXE;
const pdf = (n, b) => { const p = path.join(pasta, n); fs.writeFileSync(p, b); return p; };
const SENHA = 'frase de teste inventada', OUTRA = 'outra frase inventada';
const acabarCodigo = async p => { const c = await p.textContent('#e-cod', { timeout: 20000 }); await p.fill('#e-fim', c.slice(-5)); await p.click('#entrada .forte'); return c; };
const entrar = async (p, s = SENHA) => { await p.fill('#e-s', s); await p.click('#entrada .forte'); };
const tudo = () => fs.readdirSync(pasta).filter(n => /^dados/.test(n)).map(n => fs.readFileSync(path.join(pasta, n), 'utf8')).join('\n');
async function abrir(mais = {}) {
  const app = await _electron.launch({ executablePath: exe || require('electron'), args: [...(exe ? [] : [path.join(__dirname, '..')]), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env: { ...process.env, GESTAO_PASTA: pasta, ...mais }, timeout: 60000 });
  const p = await app.firstWindow(); p.setDefaultTimeout(process.env.CI ? 20000 : 6000);
  p.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  return { app, p, aviso: async re => { await p.waitForFunction(r => { const a = document.querySelector('#aviso'); return !a.hidden && new RegExp(r).test(a.textContent); }, re).catch(async e => { throw Error(`${re}: ${await p.textContent("#aviso")} ${await p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map(d => d.innerText).join("|"))}`); }); return p.textContent('#aviso span'); } };
}
(async () => {
  const tres = [pdf('cgd.pdf', F.cgd()), pdf('montepio.pdf', F.montepio()), pdf('bcp.pdf', F.bcp())];
  let { app, p, aviso } = await abrir(); const txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ');
  // Primeira vez: palavra-passe e código de recuperação
  await p.waitForSelector('#e-s1'); assert.equal(await p.isVisible('header'), false); await p.screenshot({ path: path.join(pasta, '8-criar.png') });
  await p.fill('#e-s1', SENHA); await p.fill('#e-s2', 'x'); await p.click('#entrada .forte'); await p.waitForSelector('text=não são iguais');
  await p.fill('#e-s2', SENHA); await p.click('#entrada .forte'); await p.waitForSelector('#e-cod', { timeout: 20000 }); await p.screenshot({ path: path.join(pasta, '9-codigo.png') });
  await p.fill('#e-fim', '?????'); await p.click('#entrada .forte'); await p.waitForSelector('text=Não corresponde'); await acabarCodigo(p);
  await p.waitForSelector('[data-importar]');
  await p.screenshot({ path: path.join(pasta, '0-vazio.png') });
  await p.setInputFiles('#ficheiros', tres);
  // Pergunta o que são os movimentos que não reconhece
  await p.waitForSelector('#dperg[open]'); const titulo = () => p.textContent('#dperg-t');
  assert.match(await p.textContent('#p-res'), /^17 movimentos introduzidos/); assert.match(await titulo(), /1 de 2/);
  await p.screenshot({ path: path.join(pasta, '4-pergunta.png') });
  assert.match(await p.textContent('#p-o'), /TRF DE PESSOA EXEMPLO|ZXPTO/);
  while (!/ZXPTO/.test(await p.textContent('#p-o'))) await p.click('#p-saltar');
  await p.click('#fperg .forte'); assert.match(await p.textContent('#p-erro'), /Escolhe/);
  await p.fill('#p-n', 'Explicações'); await p.selectOption('#p-c', '+'); await p.fill('#p-nc', 'Filhos'); await p.click('#fperg .forte');
  await p.waitForFunction(() => !/ZXPTO/.test(document.querySelector('#p-o').textContent) || !document.querySelector('#dperg').open);
  if (await p.locator('#dperg[open]').count()) await p.click('#dperg [data-fechar]');
  assert.match(await aviso('guardada'), /^1 resposta guardada/);
  assert.match((await p.textContent('.numeros')).replace(/\s+/g, ' '), /Receitas1 501,04 €Despesas1 995,45 €/); assert.match((await p.textContent('.total.menos')).replace(/\s/g, ' '), /^−494,41 €$/);
  await p.click('#fecharaviso'); await p.screenshot({ path: path.join(pasta, '1-resumo.png') });
  await p.setInputFiles('#ficheiros', tres);
  assert.match(await aviso('existia'), /^0 movimentos introduzidos.*17 já existiam/);

  await p.click('a[href="#movimentos"]'); await p.selectOption('#fc', 'x'); await p.waitForSelector('[data-escolher]');
  const n = await p.locator('[data-escolher]').count();
  await p.locator('[data-escolher]').first().selectOption('outr'); await aviso('Guardado');
  assert.equal(await p.locator('[data-escolher]').count(), n - 1);
  await p.click('#anular'); await aviso('Anulado'); assert.equal(await p.locator('[data-escolher]').count(), n);

  await p.selectOption('#fc', ''); await p.click('[data-novo]'); await p.fill('#f-v', '12,50'); await p.fill('#f-n', 'Café <b>x</b>'); await p.fill('#f-data', '2026-12-30');
  // A conta é pedida, e pode ser uma nova
  await p.click('#fmov .forte'); await p.waitForSelector('text=Escolhe a conta.'); assert.match(await txt('#f-conta'), /de onde sai/); await p.click('label:has(#f-r)'); assert.equal(await p.isVisible('#g-ct'), true); assert.equal(await p.isVisible('#f-ct'), false); await p.click('label:has(#f-d)');
  await p.selectOption('#f-ct', 'Dinheiro'); await p.screenshot({ path: path.join(pasta, '18-conta.png') }); await p.selectOption('#f-ct', '+'); await p.fill('#f-cn', 'Carteira <b>x</b>');
  await p.click('#fmov .forte'); await aviso('adicionado'); await p.locator('[data-mov]', { hasText: 'Carteira <b>x</b>' }).click(); assert.equal(await p.inputValue('#f-ct'), 'Carteira <b>x</b>'); await p.selectOption('#f-ct', 'Dinheiro'); await p.click('#fmov .forte'); await p.waitForSelector('#dmov:not([open])', { state: 'attached' });
  assert.equal(await p.locator('[data-mov]', { hasText: 'Dinheiro' }).count(), 1);
  await p.screenshot({ path: path.join(pasta, '2-movimentos.png') });

  await p.setInputFiles('#ficheiros', [pdf('errado.pdf', F.bcp({ errado: true }))]); await p.waitForSelector('#drev[open]');
  await p.click('#verrel2'); await p.screenshot({ path: path.join(pasta, '3-relatorio.png') });
  assert.match(await p.inputValue('#rel'), /SALDO INICIAL/); assert.doesNotMatch(await p.inputValue('#rel'), /NETFLIX/);
  await p.click('#drel [data-fechar]'); await p.click('#drev [data-fechar]'); await aviso('não foi introduzido');

  // Os formatos online dos três bancos entram sem pedir confirmação
  await p.setInputFiles('#ficheiros', [pdf('o1.pdf', F.cgdOnline()), pdf('o2.pdf', F.montepioRecente()), pdf('o3.pdf', F.bcpOnline())]);
  await p.waitForSelector('#dperg[open]'); assert.match(await p.textContent('#p-res'), /^10 movimentos introduzidos/); await p.click('#dperg [data-fechar]'); await aviso('10 movimentos introduzidos');
  await p.click('#anular'); await aviso('Anulado');

  // Duas transferências da mesma pessoa: pergunta uma a uma, e editar uma não muda a outra
  await p.setInputFiles('#ficheiros', [pdf('trf.pdf', F.cgd({ movs: [['2026-10-05', 'TRF PARA PESSOA X', -1111], ['2026-10-12', 'TRF PARA PESSOA X', -2222]] }))]);
  await p.waitForSelector('#dperg[open]'); assert.match(await titulo(), /1 de 2/); assert.equal(await p.isChecked('#p-l'), false);
  await p.fill('#p-n', 'Jantar'); await p.selectOption('#p-c', 'rest'); await p.click('#fperg .forte'); await p.waitForFunction(() => /2 de 2/.test(document.querySelector('#dperg-t').textContent));
  assert.match(await p.textContent('#p-ult'), /Jantar/); await p.fill('#p-n', 'Jantar'); await p.selectOption('#p-c', 'rest'); await p.click('#fperg .forte'); await aviso('2 respostas');
  await p.click('a[href="#resumo"]'); await p.selectOption('#fp', 'mes'); await p.selectOption('#fm', '12'); await p.click('a[href="#movimentos"]'); await p.selectOption('#fm', '10');
  const linhas = () => p.locator('#lista .mov .d').allTextContents(), descer = () => p.locator('#lista .mov button').first().click();
  await p.click('a[href="#movimentos"]'); await p.waitForSelector('#lista .mov'); assert.deepEqual(await linhas(), ['Jantar', 'Jantar']);
  await descer(); assert.equal(await p.isChecked('#f-l'), false); await p.fill('#f-n', 'Prenda de Natal'); await p.selectOption('#f-c', 'compras'); await p.click('#fmov .forte'); await aviso('^Guardado');
  assert.deepEqual(await linhas(), ['Prenda de Natal', 'Jantar']); assert.match(await p.textContent('#lista .mov:last-child small'), /Restaurantes/);
  await p.click('a[href="#categorias"]'); await p.locator('[data-retirar]').first().click(); await aviso('retirado, com 2'); await p.click('a[href="#resumo"]');
  await p.selectOption('#fm', '12');

  // Sem rede: nem a página nem a sessão conseguem chegar à internet
  assert.equal(await p.evaluate(() => fetch('https://example.com').then(() => 'ligou', () => 'recusado')), 'recusado');
  assert.equal(await app.evaluate(({ session }) => session.defaultSession.fetch('https://example.com').then(() => 'ligou', () => 'recusado')), 'recusado');
  await app.close();

  assert.doesNotMatch(tudo(), /ZXPTO|NETFLIX|Explica/i); assert.equal(fs.readdirSync(pasta).some(n => /^dados.*\.json/.test(n)), false);
  ({ app, p, aviso } = await abrir());
  await p.waitForSelector('#e-s'); await p.screenshot({ path: path.join(pasta, '10-entrar.png') }); await entrar(p, OUTRA); await p.waitForSelector('text=Não está certa', { timeout: 20000 });
  assert.equal(await p.evaluate(() => globalThis.disco.ler().then(() => 'leu', () => 'recusado')), 'recusado'); await entrar(p); await p.waitForSelector('#entrada', { state: 'hidden', timeout: 20000 });
  await p.click('a[href="#movimentos"]'); await p.waitForSelector('#lista .mov');
  assert.match(await p.textContent('#lista .nota'), /^18 movimentos/);
  // A biblioteca sobrevive ao fecho, é editável e usa-se sozinha no extrato seguinte
  await p.click('a[href="#biblioteca"]'); await p.click('[data-dic]'); assert.equal(await p.inputValue('#d-n'), 'Explicações');
  await p.fill('#d-k', 'ZXPTO'); await p.fill('#d-n', 'Explicações de matemática'); await p.click('#fdic .forte'); await aviso('aplicada a 1 movimento');
  await p.screenshot({ path: path.join(pasta, '5-biblioteca.png') });
  await p.setInputFiles('#ficheiros', [pdf('jan.pdf', F.cgd({ inicial: 100000, movs: [['2026-11-20', 'COMPRA 777 ZXPTO PORTO', -500]] }))]);
  assert.match(await aviso('introduzido'), /^1 movimento introduzido/);
  await p.click('a[href="#movimentos"]'); await p.waitForSelector('#lista .mov'); assert.match(await p.textContent('#lista .mov'), /Explicações de matemática.*Filhos/s);

  // Página principal: período e filtros mudam os totais e os gráficos
  await p.click('a[href="#resumo"]'); const val = async () => (await p.textContent('.total')).replace(/\s/g, ' '), nCol = () => p.locator('.col').count();
  await p.selectOption('#fp', 'ano'); assert.equal(await nCol(), 12); await p.waitForSelector('#svg path');
  await p.screenshot({ path: path.join(pasta, '6-ano.png'), fullPage: true });
  await p.selectOption('#fp', 'tudo'); assert.equal(await nCol(), 2);
  await p.selectOption('#ft', 'r'); assert.equal(await val(), '1 501,04 €');
  await p.selectOption('#fp', 'int'); await p.fill('#fde', '2026-12-28'); await p.fill('#fate', '2026-12-31'); assert.equal(await val(), '41,04 €');
  await p.selectOption('#ft', 'd'); await p.selectOption('#fc', 'super'); await p.selectOption('#fp', 'mes'); await p.selectOption('#fm', '12'); await p.selectOption('#fa', '2026'); assert.equal(await val(), '97,97 €');
  // Limite mensal, calendário e procura
  await p.click('[data-limpar]'); await p.click('[data-limite]'); await p.fill('#l-v', '1500'); await p.click('#flim .forte'); await aviso('Limite guardado');
  assert.match((await p.textContent('.limites')).replace(/\s/g, ' '), /1 500,00 €Limite mensal507,95 €Acima do limite/);
  await p.screenshot({ path: path.join(pasta, '7-orcamento.png') });
  await p.click('[data-diacal="2026-12-05"]'); await p.waitForSelector('#lista .mov'); assert.equal(await p.locator('#lista .mov').count(), 2);
  // Escrever duas letras seguidas antes de o ecrã mudar não pode dar erro
  await p.click('a[href="#resumo"]'); await p.evaluate(() => { const q = document.querySelector('#procura'); for (const t of ['n', 'ne']) { q.value = t; q.dispatchEvent(new Event('input')); } });
  await p.fill('#procura', 'netflix'); await p.waitForFunction(() => document.querySelectorAll('#lista .mov').length === 1);
  await p.click('a[href="#resumo"]'); await p.selectOption('#fp', 'mes'); await p.hover('#svg'); assert.match(await p.textContent('#dica'), /2026/);
  await p.click('a[href="#categorias"]'); await p.locator('[data-retirar]').last().click(); await aviso('retirado, com 8');
  await p.click('[data-editcat=super]'); await p.fill('#c-l', '20'); await p.click('#fcat .forte'); await aviso('Categoria guardada');
  await p.click('a[href="#resumo"]'); await p.waitForSelector('aside .mau');

  // Objetivos, alertas, tendências, saldo por banco e investimentos
  const ir = h => p.click(`nav a[href="#${h}"]`), guardar = () => p.click('#dmais .forte');
  await ir('objetivos'); await p.click('[data-objano]'); await p.fill('#k-v', '1200'); await guardar(); await aviso('Objetivo guardado'); assert.equal(await p.locator('[data-fixo]').count(), 12 - new Date().getMonth());
  const ult = p.locator('[data-fixo="12"]'), sug = await ult.getAttribute('placeholder'); await ult.fill('1'); await ult.press('Tab'); await aviso('Valor fixado'); assert.equal(await ult.inputValue(), '1,00'); await p.click('#anular'); await aviso('Anulado'); assert.equal(await ult.inputValue(), ''); assert.equal(await ult.getAttribute('placeholder'), sug);
  // Em percentagem do rendimento, e de volta a euros
  for (const q of ['objmes', 'objano']) { await p.click(`[data-${q}]`); await p.selectOption('#k-u', 'p'); await p.fill('#k-v', '101'); await guardar(); await p.waitForSelector('text=não pode passar'); await p.fill('#k-v', '20'); await guardar(); await aviso('Objetivo guardado'); await p.click('#fecharaviso'); }
  assert.match(await txt('#objmes'), /20 % do rendimento/); assert.match(await txt('#objano'), /20 % do rendimento.*Rendimento/); await p.screenshot({ path: path.join(pasta, '17-percentagem.png'), fullPage: true });
  await p.click('[data-objmes]'); assert.equal(await p.inputValue('#k-v'), '20'); await p.selectOption('#k-u', 'e'); await p.fill('#k-v', '100'); await guardar(); await aviso('Objetivo guardado'); assert.match(await txt('#objmes'), /100,00 €/);
  await p.click('[data-novoalerta]'); await p.selectOption('#k-alvo', 'g:ess'); await p.fill('#k-v', '50'); await guardar(); await aviso('Alerta guardado'); await p.screenshot({ path: path.join(pasta, '12-objetivos.png'), fullPage: true });
  await ir('resumo'); await p.selectOption('#fm', '12'); await p.selectOption('#fa', '2026'); await p.waitForSelector('.alertas .mau'); assert.match(await txt('.alertas'), /Grupo Essenciais.*acima do alerta de 50,00/);
  await p.locator('[data-saldo="CGD"]').click(); await p.fill('#k-v', '-12,34'); await guardar(); await aviso('Saldo guardado'); assert.match(await txt('[data-saldo="CGD"]'), /-12,34 €.*indicado por ti/);
  await ir('tendencias'); await p.waitForSelector('#tlista, .nota'); await p.screenshot({ path: path.join(pasta, '13-tendencias.png'), fullPage: true });
  await ir('investimentos'); for (const cor of ['Corretora A', 'Corretora B']) { await p.click('[data-novoinv]'); await p.fill('#k-n', 'Título exemplo'); await p.fill('#k-qt', '2,5'); await p.fill('#k-c', cor); await p.fill('#k-pm', '100'); await p.fill('#k-pc', '80'); await p.fill('#k-m', 'usd'); if (cor.endsWith('A')) await p.fill('#k-f', '1,25'); await guardar(); await aviso('Título guardado'); await p.click('#fecharaviso'); }
  assert.match(await txt('#invtot'), /400,00 €/); await p.locator('[data-precos]').first().click(); assert.equal(await p.locator('[id^=k-t]').count(), 1); await p.fill('#k-t0', '200'); await guardar(); await aviso('Preços atualizados'); assert.match(await txt('#invtot'), /800,00 €/); assert.equal(await p.locator('#mapa button').count(), 1); assert.match(await txt('#mapa'), /\+150,00 %/); await p.screenshot({ path: path.join(pasta, '14-investimentos.png'), fullPage: true });

  // Entre contas: dois movimentos ligados, fora dos totais, com os dois saldos a mexer
  const linhasT = () => p.locator('#lista .mov').evaluateAll(v => v.map(x => x.textContent.replace(/\s+/g, ' ').trim())), gravarMov = () => p.click('#fmov .forte');
  await ir('movimentos'); await p.click('[data-limpar]'); await p.selectOption('#fm', '09'); await p.click('[data-novo]'); await p.click('label:has(#f-e)'); await p.fill('#f-v', '50'); await p.fill('#f-data', '2026-09-15');
  await p.selectOption('#f-ct', 'CGD'); await gravarMov(); await p.waitForSelector('text=Escolhe as duas contas'); await p.selectOption('#g-ct', 'CGD'); await gravarMov(); await p.waitForSelector('text=contas diferentes'); await p.selectOption('#g-ct', 'Dinheiro');
  await p.screenshot({ path: path.join(pasta, '19-entre-contas.png') }); await gravarMov(); await aviso('nas duas contas');
  let l = await linhasT(); assert.equal(l.length, 2, l.join('|') + await p.evaluate(() => [...document.querySelectorAll('.filtrar select, #procura')].map(x => x.id + '=' + x.value).join())); assert.ok(l.some(x => /−50,00 €.*Saiu de CGD para Dinheiro/.test(x)) && l.some(x => /\+50,00 €.*Entrou em Dinheiro, vindo de CGD/.test(x)), l.join('|'));
  assert.match(await txt('#lista .nota'), /receitas 0,00 €, despesas 0,00 €, entre contas próprias 50,00 €/);
  // Mudar um lado muda o outro; apagar um apaga os dois
  await p.locator('[data-mov]', { hasText: 'Entrou em' }).click(); await p.fill('#f-v', '60'); await gravarMov(); await aviso('guardada nas duas'); assert.equal((await linhasT()).filter(x => /60,00 €/.test(x)).length, 2);
  await p.locator('[data-mov]', { hasText: 'Saiu de' }).click(); await p.click('#f-apagar'); await aviso('nos dois lados'); assert.equal((await linhasT()).length, 0);
  // Do extrato: pergunta a outra conta, e o extrato do outro banco liga-se ao lado que a app criou
  await p.setInputFiles('#ficheiros', [pdf('t1.pdf', F.cgd({ movs: [['2026-09-10', 'TRF PARA OUTRA CONTA', -20000]] }))]); await p.waitForSelector('#dperg[open]'); await p.selectOption('#p-c', 'proprias'); await p.selectOption('#q-ct', 'Banco Montepio'); await p.screenshot({ path: path.join(pasta, '20-pergunta-conta.png') }); await p.click('#fperg .forte'); await aviso('1 resposta');
  l = await linhasT(); assert.equal(l.length, 2); assert.ok(l.some(x => /Entrou em Banco Montepio, vindo de CGD/.test(x)), l.join('|'));
  await p.setInputFiles('#ficheiros', [pdf('t2.pdf', F.montepio({ movs: [['2026-09-01', 'IMPOSTO DO SELO', -20], ['2026-09-11', 'TRANSFERENCIA DE CONTA', 20000]] }))]); await aviso('1 foi associado'); assert.equal((await linhasT()).length, 3); await p.screenshot({ path: path.join(pasta, '21-lista-contas.png') });
  await p.selectOption('#fb', 'Banco Montepio'); assert.equal((await linhasT()).length, 2); await p.click('[data-limpar]');
  // Escrita à mão depois dos extratos: reconhece os movimentos que já lá estão
  await p.locator('[data-mov]', { hasText: 'Saiu de' }).click(); await p.click('label:has(#f-d)'); await p.selectOption('#f-c', 'outd'); await gravarMov(); await aviso('^Guardado');
  await p.locator('[data-mov]', { hasText: 'Por categorizar' }).click(); await p.click('label:has(#f-e)'); await p.selectOption('#f-ct', 'CGD'); await p.waitForSelector('#f-cand:not([hidden])'); await gravarMov(); await aviso('guardada nas duas'); l = await linhasT(); assert.ok(l.filter(x => /CGD/.test(x) && /Montepio/.test(x)).length === 2 && l.length === 3, l.join('|'));
  await p.click('#fecharaviso'); await ir('resumo'); assert.match(await txt('.numeros'), /Entre contas próprias200,00 €/);

  // ActivoBank em Excel: pergunta a conta uma vez, atualiza o saldo e não repete movimentos
  const xls = n => p.setInputFiles('#ficheiros', path.join(__dirname, '../test', n)); await xls('ab.xls'); await p.waitForSelector('#k-ct'); assert.equal(await p.inputValue('#k-ct'), 'ActivoBank'); assert.match(await txt('#dmais'), /4 movimentos, de 10 de fevereiro de 2026 a 14 de fevereiro de 2026/); await p.screenshot({ path: path.join(pasta, '22-activobank.png') });
  await p.click('#dmais [data-x=fechar]'); await aviso('ab.xls não foi introduzido'); await xls('ab.xls'); await p.waitForSelector('#k-ct'); await guardar(); await p.waitForSelector('#dperg[open]'); assert.match(await txt('#p-res'), /^4 movimentos introduzidos \(ActivoBank\)/); await p.click('#dperg [data-fechar]'); await aviso('4 movimentos introduzidos');
  await xls('ab.xlsx'); await aviso('0 movimentos introduzidos.*4 já existiam'); assert.match(await txt('[data-saldo="ActivoBank"]'), /1 401,95 €/); await ir('movimentos'); await p.waitForSelector('#lista .mov'); assert.equal((await linhasT()).length, 4); await p.screenshot({ path: path.join(pasta, '23-activobank-lista.png') });
  await p.setInputFiles('#ficheiros', pdf('mau.xls', 'nada')); await aviso('Não encontrei movimentos em mau.xls'); await p.click('#fecharaviso');
  await p.setInputFiles('#ficheiros', pdf('foto.pdf', F.bcpOnline({ imagem: true }))); await aviso('foto.pdf não tem texto.*Excel ou CSV'); await p.click('#verrel'); assert.match(await p.inputValue('#rel'), /Letras: 0,.*Imagens: 1/); await p.keyboard.press('Escape'); await p.click('#fecharaviso');

  // Pagamento do cartão: só se desmembra se o total bater certo, não conta duas vezes, e dá para anular
  await p.setInputFiles('#ficheiros', [pdf('m8.pdf', F.montepio({ movs: [['2026-08-01', 'IMPOSTO DO SELO', -20], ['2026-08-31', 'PAGAMENTO CARTAO VISA', -4550]] }))]); await aviso('2 movimentos introduzidos'); l = await linhasT(); assert.ok(l.some(x => /Cartão Visa · Banco Montepio/.test(x)), l.join('|'));
  await p.setInputFiles('#ficheiros', pdf('cartao.pdf', F.cartao())); await aviso('cartao.pdf é um extrato do cartão'); await p.click('#fecharaviso');
  const visa = v => pdf('visa.csv', ['Data;Descrição;Valor', ...v].join('\n')), compras = ['03/07/2026;UBER EATS LISBOA;20,00', '28/07/2026;PAGAMENTO EXTRATO ANTERIOR;-99,00', '05/08/2026;UBER EATS PORTO;15,50', '09/08/2026;QWERTY INVENTADA;15,00', '12/08/2026;REEMBOLSO QWERTY INVENTADA;-5,00'], abrirVisa = async () => { await p.locator('[data-mov]', { hasText: 'Banco Montepio' }).filter({ hasText: '45,50' }).click(); await p.click('#f-desm'); };
  await abrirVisa(); await p.setInputFiles('#visa', visa(compras.slice(0, 4))); await p.waitForSelector('#k-soma'); assert.match(await txt('#dmais .numeros'), /45,50 €.*50,50 €.*-5,00 €/); assert.equal(await p.isDisabled('#dmais .forte'), true); await p.click('#dmais [data-x=fechar]'); assert.equal((await linhasT()).length, 2);
  await abrirVisa(); await p.setInputFiles('#visa', pdf('cartao.pdf', F.cartao({ letras: true }))); await p.waitForSelector('#k-soma'); assert.match(await txt('#k-nota'), /Bate certo/); assert.equal(await p.isChecked('[data-linha="1"]'), false); await p.screenshot({ path: path.join(pasta, '24-cartao.png') }); await guardar();
  await p.waitForSelector('#dperg[open]'); await p.click('#dperg [data-fechar]'); await aviso('desmembrado em 4 movimentos'); l = await linhasT(); assert.equal(l.length, 6, l.join('|')); assert.ok(l.some(x => /UBER EATS LISBOA.*compra de 3\/07/.test(x)), l.join('|')); assert.ok(l.some(x => /UBER EATS PORTO.*Restaurantes e cafés · Cartão Visa · compra de/.test(x)) && l.some(x => /Pagamento do cartão · Banco Montepio · desmembrado em 4/.test(x)), l.join('|'));
  assert.match(await txt('#lista .nota'), /despesas 50,70 €, pagamentos do cartão já desmembrados 45,50 €/); await p.screenshot({ path: path.join(pasta, '25-cartao-lista.png'), fullPage: true });
  await p.locator('[data-mov]', { hasText: 'UBER EATS PORTO' }).click(); assert.equal(await p.isDisabled('#f-v'), true); assert.match(await txt('#f-cartao'), /Compra de 5 de agosto de 2026\. Conta no dia do pagamento do cartão, 31 de agosto/); await p.fill('#f-n', 'Jantar Uber'); await gravarMov(); await aviso('^Guardado');
  // Mudar a data do pagamento leva as compras atrás
  for (const [d, n] of [['2026-08-30', 6], ['2026-08-31', 6]]) { await p.locator('[data-mov]', { hasText: 'desmembrado em' }).click(); await p.fill('#f-data', d); await gravarMov(); await aviso('^Guardado'); assert.equal((await linhasT()).length, n); assert.equal(await p.locator('#lista .dia').count(), 2); await p.click('#fecharaviso'); }
  await p.locator('[data-mov]', { hasText: 'desmembrado em' }).click(); await p.screenshot({ path: path.join(pasta, '26-cartao-pagamento.png') }); await p.click('#f-desm'); await aviso('Desmembramento anulado'); l = await linhasT(); assert.equal(l.length, 2); assert.ok(l.every(x => !/· Cartão Visa/.test(x)) && l.some(x => /Cartão Visa · Banco Montepio/.test(x)), l.join("|")); assert.match(await txt('#lista .nota'), /despesas 45,70 €/); await p.click('#fecharaviso');
  // À mão: o que falta fica em Cartão Visa, não passa do total, completa-se depois, aceita reembolsos e anula-se
  const visaMao = async () => { await p.locator('[data-mov]', { hasText: 'Banco Montepio' }).filter({ hasText: '45,50' }).click(); await p.click('#f-mao'); }, compra = async (k, n, v) => { await p.fill(`#k${k}-n`, n); await p.fill(`#k${k}-v`, v); await p.keyboard.press('Tab'); };
  await visaMao(); await guardar(); await p.waitForSelector('text=Escreve pelo menos uma compra'); await compra(0, 'Uber Eats <i>w</i>', '20'); assert.equal(await p.inputValue('#k0-c'), 'rest'); await p.selectOption('#k0-sc', '+'); await p.fill('#k0-sn', 'Entregas'); await p.click('#k-mais'); await compra(1, 'Uber Eats 2', '30'); assert.equal(await p.isDisabled('#dmais .forte'), true); assert.match(await txt('#k-nota'), /passam.*4,50 €/); await p.fill('#k1-v', '10,50'); await p.fill('#k1-d', '2026-08-05'); await p.selectOption('#k1-sc', '+'); await p.fill('#k1-sn', 'entregas'); await p.screenshot({ path: path.join(pasta, '37-visa-mao.png') }); await guardar(); await aviso('desmembrado em 2 compras. Faltam 15,00.€, que ficam em Cartão Visa');
  l = await linhasT(); assert.equal(l.length, 5, l.join('|')); assert.ok(l.some(x => /desmembrado em 2 movimentos, faltam 15,00 €/.test(x)) && l.some(x => /por desmembrar.*15,00 €/.test(x)) && l.filter(x => /Restaurantes e cafés › Entregas/.test(x)).length === 2 && l.filter(x => /compra de 5\/08/.test(x)).length === 1, l.join('|')); assert.match(await txt('#lista .nota'), /despesas 45,70 €/);
  await visaMao(); assert.equal(await p.inputValue('#k1-d'), '2026-08-05'); await compra(2, 'Loja inventada', '17'); await p.click('#k-mais'); await compra(3, 'Devolução inventada', '-2'); assert.equal(await p.locator('#k3-c option[value=reemb]').count(), 1); assert.match(await txt('#k-nota'), /Bate certo/); await guardar(); await aviso('desmembrado em 4 compras\\.Ver'); l = await linhasT(); assert.ok(l.length === 6 && !/por desmembrar/.test(l.join()), l.join('|')); assert.match(await txt('#lista .nota'), /receitas 2,00 €, despesas 47,70 €/);
  await p.click('#anular'); await aviso('Anulado'); l = await linhasT(); assert.ok(l.length === 5 && /por desmembrar/.test(l.join()), l.join('|'));
  await visaMao(); await p.locator('.compra').nth(1).getByText('Retirar').click(); await guardar(); await aviso('1 compra. Faltam 25,50.€'); await p.locator('[data-mov]', { hasText: 'desmembrado em' }).click(); await p.click('#f-desm'); await aviso('Desmembramento anulado'); assert.equal((await linhasT()).length, 2); await p.click('#fecharaviso');

  // Várias contas no mesmo banco: saldo inicial sem movimento, número da conta, nomes, mudar um extrato de conta
  const saldoDe = b => txt(`[data-saldo="${b}"]`); await ir('resumo'); await p.click('[data-novaconta]'); await p.fill('#k-n', 'cgd'); await guardar(); await p.waitForSelector('text=Já tens uma conta'); await p.fill('#k-n', 'CGD Poupança'); await p.selectOption('#k-bk', 'CGD'); await p.fill('#k-v', '1000'); await p.fill('#k-d', '2026-05-31'); await p.screenshot({ path: path.join(pasta, '27-conta.png') }); await guardar(); await aviso('Conta guardada');
  assert.match(await saldoDe('CGD Poupança'), /1 000,00 €.*indicado por ti/); const jun = [['2026-06-10', 'COMPRA CONTINENTE EXEMPLO', -1500], ['2026-06-20', 'ORDENADO EMPRESA EXEMPLO', 90000]];
  await p.setInputFiles('#ficheiros', pdf('c1.pdf', F.cgd({ movs: jun, conta: 'Conta 1111222233' }))); await p.waitForSelector('#k-ct'); await p.selectOption('#k-ct', 'CGD'); await guardar(); await aviso('2 movimentos introduzidos \\(CGD\\)');
  await p.setInputFiles('#ficheiros', pdf('c2.pdf', F.cgd({ movs: jun, conta: 'Conta Poupança 4444555566' }))); await p.waitForSelector('#k-ct'); assert.equal(await p.inputValue('#k-ct'), ''); assert.match(await txt('#dmais'), /poupança/); await p.screenshot({ path: path.join(pasta, '28-que-conta.png') }); await p.selectOption('#k-ct', 'CGD Poupança'); await guardar(); await aviso('2 movimentos introduzidos \\(CGD Poupança\\)');
  await p.setInputFiles('#ficheiros', pdf('c1b.pdf', F.cgd({ movs: jun, conta: 'Conta 1111222233' }))); await aviso('0 movimentos introduzidos \\(CGD\\)'); await p.setInputFiles('#ficheiros', pdf('c2b.pdf', F.cgd({ movs: jun, conta: 'Conta Poupança 4444555566' }))); await aviso('0 movimentos introduzidos \\(CGD Poupança\\)');
  await ir('categorias'); await p.locator('[data-conta="CGD Poupança"]').click(); await p.fill('#k-n', 'Poupança <i>y</i>'); await guardar(); await aviso('Conta guardada'); await p.screenshot({ path: path.join(pasta, '29-contas.png'), fullPage: true }); await ir('movimentos'); await p.selectOption('#fb', 'Poupança <i>y</i>'); await p.waitForSelector('#lista .mov'); assert.equal((await linhasT()).length, 2); await p.click('[data-limpar]'); assert.equal((await linhasT()).length, 4);
  await ir('categorias'); await p.locator('.mov', { hasText: 'c2.pdf' }).locator('[data-mudarconta]').click(); await p.selectOption('#k-ct', 'CGD'); await guardar(); await aviso('Extrato passado para CGD'); await ir('movimentos'); await p.waitForSelector('#lista .mov'); assert.equal((await linhasT()).length, 2); await p.click('#anular'); await aviso('Anulado'); assert.equal((await linhasT()).length, 4);
  // Eliminar contas: vazia pelo Resumo, com movimentos a passar ou a apagar, e uma transferência cujo outro lado fica
  const nova = async (n, v) => { await ir('resumo'); await p.click('[data-novaconta]'); await p.fill('#k-n', n); await p.fill('#k-v', v); await p.fill('#k-d', '2026-05-31'); await guardar(); await aviso('Conta guardada'); }, contaN = n => p.locator(`[data-saldo="${n}"]`).count(), Y = 'Poupança <i>y</i>';
  await nova('Vazia', '5'); await p.locator('[data-saldo="Vazia"]').click(); await p.click('#dmais [data-x="abrir"]'); await p.waitForSelector('text=Não tem movimentos'); await guardar(); await aviso('Vazia eliminada'); assert.equal(await contaN('Vazia'), 0); await p.click('#anular'); await aviso('Anulado'); assert.match(await saldoDe('Vazia'), /5,00 €/);
  await p.locator(`[data-saldo="${Y}"]`).click(); await p.click('#dmais [data-x="abrir"]'); await guardar(); await p.waitForSelector('text=Escolhe o que fazer'); assert.match(await txt('#dmais'), /Tem 2 movimentos e 2 extratos/); await p.screenshot({ path: path.join(pasta, '32-eliminar-conta.png') });
  await p.selectOption('#k-para', 'pVazia'); await guardar(); await aviso('2 movimentos passaram para Vazia'); assert.equal(await contaN(Y), 0); assert.match(await saldoDe('Vazia'), /2 085,00 €/); await p.click('#anular'); await aviso('Anulado'); assert.match(await saldoDe(Y), /2 085,00 €/); assert.match(await saldoDe('Vazia'), /5,00 €/);
  await p.locator(`[data-saldo="${Y}"]`).click(); await p.click('#dmais [data-x="abrir"]'); await p.selectOption('#k-para', 'pCGD'); await guardar(); await aviso('0 movimentos passaram para CGD, e 2 já lá estavam'); await p.click('#anular'); await aviso('Anulado');
  await p.locator(`[data-saldo="${Y}"]`).click(); await p.click('#dmais [data-x="abrir"]'); await p.selectOption('#k-para', 'x'); await guardar(); await aviso('2 movimentos apagados'); assert.equal(await contaN(Y), 0); await p.click('#anular'); await aviso('Anulado');
  await ir('categorias'); await p.locator('[data-conta="Vazia"]').click(); await p.click('#dmais [data-x="abrir"]'); await guardar(); await aviso('Vazia eliminada');
  await nova('Vazia', '5'); await ir('movimentos'); await p.click('[data-novo]'); await p.click('label:has(#f-e)'); await p.fill('#f-v', '77'); await p.fill('#f-data', '2026-06-15'); await p.selectOption('#f-ct', 'Banco Montepio'); await p.selectOption('#g-ct', 'Vazia'); await gravarMov(); await aviso('nas duas contas'); await ir('resumo'); assert.match(await saldoDe('Vazia'), /82,00 €/); const antesM = await saldoDe('Banco Montepio');
  await p.locator('[data-saldo="Vazia"]').click(); await p.click('#dmais [data-x="abrir"]'); assert.match(await txt('#dmais'), /Uma transferência está ligada a outra conta/); await p.selectOption('#k-para', 'x'); await guardar(); await aviso('1 movimento apagado'); assert.equal(await contaN('Vazia'), 0); assert.equal(await saldoDe('Banco Montepio'), antesM);
  await ir('movimentos'); await p.waitForSelector('#lista .mov'); l = await linhasT(); assert.equal(l.length, 5); await p.locator('[data-mov]', { hasText: '77,00' }).click(); await p.click('#f-apagar'); await aviso('apagad'); assert.equal((await linhasT()).length, 4);
  // Receitas a contar no mês seguinte: junho passa para julho, as datas ficam
  await ir('resumo'); await p.selectOption('#fm', '07'); assert.match(await txt('.heroi .numeros'), /Receitas0,00 €/); await ir('objetivos'); await p.click('[data-adiar]'); await p.selectOption('#k-r', 'c'); await guardar(); await p.waitForSelector('text=Escolhe pelo menos'); await p.screenshot({ path: path.join(pasta, '30-receitas.png') }); await p.selectOption('#k-r', '*'); await guardar(); await aviso('passam a contar');
  await ir('resumo'); assert.match(await txt('.heroi'), /Receitas1 800,00 €.*entraram em junho de 2026/); await p.screenshot({ path: path.join(pasta, '31-receitas-resumo.png') }); await p.selectOption('#fm', '06'); assert.match(await txt('.heroi .numeros'), /Receitas0,00 €Despesas30,00 €/); await ir('movimentos'); assert.match(await txt('#lista .nota'), /receitas 1 800,00 €.*contam em julho de 2026/);
  await ir('categorias'); assert.match(await txt('[data-editcat="sal"]'), / 0,00 €|[^\d]0,00 €/); await p.click('#receitas [data-adiar]'); await p.selectOption('#k-r', ''); await guardar(); await aviso('no mês em que entram'); await p.click('#fecharaviso');

  // Subcategorias: opcionais, num movimento, em vários, na Biblioteca, na análise, e sem mexer no resto
  await ir('resumo'); await p.selectOption('#fc', 'super'); assert.match(await txt('#porsub'), /podes dividi-la/); await p.click('#porsub [data-editcat]'); await p.click('#c-maissub'); await p.keyboard.type('Casa <i>z</i>'); await p.click('#c-maissub'); await p.keyboard.type('casa <i>z</i>'); await p.click('#fcat .forte'); await p.waitForSelector('text=Há duas subcategorias'); await p.keyboard.press('Control+A'); await p.locator('.lsub input').nth(1).fill('Festas'); await p.screenshot({ path: path.join(pasta, '33-editar-sub.png') }); await p.click('#fcat .forte'); await aviso('Categoria guardada');
  assert.match(await txt('#porsub'), /Casa <i>z<\/i>0,00 €.*Sem subcategoria30,00 €2 movimentos · 100 %/); const totS = await txt('.heroi .numeros');
  await ir('movimentos'); await p.locator('#lista [data-mov]').first().click(); assert.equal(await p.isVisible('#f-sub'), true); await p.selectOption('#f-sc', { label: 'Festas' }); await gravarMov(); await aviso('^Guardado'); assert.match((await linhasT())[0], /Supermercado › Festas/); assert.match(await txt('#porsub'), /Festas15,00 €1 movimento · 50 %/);
  await p.click('#porsub [data-fsub="-"]'); assert.equal((await linhasT()).length, 1); await p.selectOption('#fs', { label: 'Festas' }); assert.match((await linhasT()).join(), /Festas/); await ir('resumo'); assert.match(await txt('.heroi h1'), /Supermercado › Festas em junho/); assert.match(await txt('.heroi .total'), /15,00 €/); await p.selectOption('#fs', ''); assert.equal(await txt('.heroi .numeros'), totS); await p.screenshot({ path: path.join(pasta, '34-por-sub.png') });
  // Mudar a categoria larga a subcategoria; criar uma nova no próprio movimento
  await ir('movimentos'); await p.selectOption('#fc', ''); const M = p.locator('#lista [data-mov]', { hasText: 'Festas' }); await M.click(); await p.selectOption('#f-c', 'casa'); await p.selectOption('#f-sc', '+'); await gravarMov(); await p.waitForSelector('text=Escreve o nome da subcategoria'); await p.fill('#f-sn', 'Obras'); await gravarMov(); await aviso('^Guardado'); assert.ok((await linhasT()).some(x => /Casa e contas › Obras/.test(x))); await p.click('#anular'); await aviso('Anulado'); assert.equal(await M.count(), 1);
  // Vários de uma vez: não mistura despesas com receitas
  await p.click('[data-selecionar]'); await p.click('[data-seltodos]'); await p.click('[data-catsel]'); await aviso('só despesas ou só receitas'); await p.click('#fecharaviso'); await p.selectOption('#ft', 'd'); await p.click('[data-catsel]'); assert.equal(await p.inputValue('#k-c'), 'super'); await p.selectOption('#k-sc', { label: 'Casa <i>z</i>' }); await p.screenshot({ path: path.join(pasta, '35-varios-sub.png') }); await guardar(); await aviso('2 movimentos mudados'); assert.ok((await linhasT()).every(x => /› Casa <i>z<\/i>/.test(x))); await p.selectOption('#ft', '');
  // Aplicar aos iguais leva a subcategoria, e a Biblioteca mostra-a
  await p.locator('#lista [data-mov]', { hasText: 'Casa <i>z' }).first().click(); await p.selectOption('#f-sc', { label: 'Festas' }); await p.check('#f-l'); await gravarMov(); await aviso('^Guardado'); await ir('biblioteca'); await p.locator('[data-dic]', { hasText: '› Festas' }).click(); assert.equal(await p.locator('#d-sc option:checked').textContent(), 'Festas'); await p.click('#ddic [data-fechar]');
  // Retirar uma subcategoria deixa o movimento na categoria; anular repõe
  await ir('categorias'); assert.match(await txt('[data-editcat=super]'), /Casa <i>z<\/i>, Festas/); await p.click('[data-editcat=super]'); await p.locator('.lsub', { has: p.locator('input[value="Festas"]') }).locator('button').click(); await p.click('#fcat .forte'); await aviso('sem subcategoria'); await ir('movimentos'); await p.waitForSelector('#lista .mov'); l = await linhasT(); assert.ok(l.length === 4 && l.filter(x => /Supermercado ·/.test(x)).length >= 1 && !/Festas/.test(l.join()), l.join('|')); await p.click('#anular'); await aviso('Anulado'); assert.match((await linhasT()).join(), /Festas/); await p.click('#fecharaviso');
  // Tendências por subcategoria
  await ir('tendencias'); await p.selectOption('#tn', '12'); await p.click('[data-tend=super]'); assert.match(await txt('#tsubs'), /Festas.*por mês/); await p.screenshot({ path: path.join(pasta, '36-tend-sub.png') }); await p.selectOption('#tn', '6');

  // Dividendos: líquido em euros, sem repetir, com ganho com e sem dividendos
  const recAntes = await (async () => { await ir('resumo'); return txt('.heroi .numeros'); })(); await ir('investimentos'); await p.click('[data-novodiv]'); assert.equal(await p.inputValue('#k-m'), 'USD'); await p.fill('#k-b', '12,50'); await p.fill('#k-i', '2,50'); assert.match(await txt('#k-ex'), /8,00 €/); await guardar(); await aviso('Dividendo registado');
  assert.match(await txt('#dividendos'), /Recebido8,00 €Bruto10,00 €Imposto retido2,00 €/); assert.match(await txt('#comdiv'), /com 8,00 € de dividendos/); await p.click('[data-novodiv]'); await p.fill('#k-b', '12,50'); await guardar(); await p.waitForSelector('text=Já registaste'); await p.click('#dmais [data-x=fechar]');
  await p.screenshot({ path: path.join(pasta, '16-dividendos.png'), fullPage: true }); await ir('resumo'); assert.equal(await txt('.heroi .numeros'), recAntes);

  // Eliminar uma categoria da app: os movimentos passam para outra, anula-se, e continua eliminada depois de fechar
  const quantos = async c => { await ir('movimentos'); await p.fill('#procura', ''); await p.selectOption('#fp', 'tudo'); await p.selectOption('#fc', c); return p.locator('#lista .mov').count(); }, antesS = await quantos('super'), antesC = await quantos('compras'); assert.ok(antesS > 0); await p.selectOption('#fc', '');
  const eliminar = async () => { await ir('categorias'); await p.click('[data-editcat=super]'); await p.click('#c-eliminar'); assert.match(await txt('#dmais'), /Nenhum movimento é apagado/); await p.selectOption('#k-c', 'compras'); await guardar(); await aviso('eliminada'); };
  await eliminar(); assert.equal(await p.locator('[data-editcat=super]').count(), 0); await p.click('#anular'); await aviso('Anulado'); assert.equal(await quantos('super'), antesS); await p.selectOption('#fc', '');
  await eliminar(); assert.equal(await quantos('compras'), antesC + antesS); await p.selectOption('#fc', '');

  // Apagar em bloco: só o que passa nos filtros, com confirmação, e dá para anular
  const todos = await quantos(''); await p.selectOption('#ft', 'd'); const comp = await p.locator('#lista .mov').count(); assert.ok(comp > 1 && comp < todos, `${comp} de ${todos}`);
  await p.click('[data-selecionar]'); assert.equal(await p.isDisabled('[data-apagarsel]'), true); await p.click('[data-seltodos]'); assert.match(await txt('#barrasel'), new RegExp(`^${comp} movimentos escolhidos`)); await p.screenshot({ path: path.join(pasta, '15-selecao.png') });
  await p.click('[data-apagarsel]'); assert.match(await txt('#dmais-t'), new RegExp(`Apagar ${comp + 1} movimentos`)); assert.match(await txt('#dmais'), /Inclui o outro lado/); await p.click('#dmais [data-x=fechar]'); assert.equal(await p.locator('#lista .mov').count(), comp);
  await p.click('[data-apagarsel]'); await guardar(); await aviso('apagados'); assert.equal(await p.locator('#lista .mov').count(), 0); await p.selectOption('#ft', ''); assert.equal(await quantos(''), todos - comp - 1); await p.click('#anular'); await aviso('Anulado'); assert.equal(await quantos(''), todos);
  // Mudar de filtro larga os escolhidos que deixam de se ver
  await p.click('[data-selecionar]'); await p.click('[data-seltodos]'); await p.selectOption('#ft', 'd'); assert.match(await txt('#barrasel'), new RegExp(`^${comp} `)); await p.locator('[data-sel]').first().click(); assert.match(await txt('#barrasel'), new RegExp(`^${comp - 1} `)); await p.click('[data-selecionar]'); await p.selectOption('#ft', '');

  // Cópia cifrada, mudar a palavra-passe, bloquear, e repor a cópia feita com a palavra-passe antiga
  await p.click('a[href="#categorias"]'); await p.waitForSelector('#seguranca .nota:last-child'); await p.locator('#seguranca').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(pasta, '11-seguranca.png') });
  const copia = path.join(pasta, 'c.cofre'); fs.writeFileSync(copia, await p.evaluate(() => globalThis.disco.copia())); assert.doesNotMatch(fs.readFileSync(copia, 'utf8'), /NETFLIX/i);
  await p.click('[data-senha]'); await p.fill('#e-s', SENHA); await p.fill('#e-s1', OUTRA); await p.fill('#e-s2', OUTRA); await p.click('#entrada .forte'); await p.waitForSelector('#e-cod', { timeout: 20000 }); const codigo = await acabarCodigo(p); await aviso('mudados');
  await p.click('#bloquear'); await p.waitForSelector('#e-s'); assert.doesNotMatch(await p.content(), /NETFLIX|ZXPTO/i); await entrar(p); await p.waitForSelector('text=Não está certa', { timeout: 20000 });
  await p.click('[data-e=esqueci]'); await p.fill('#e-c', codigo); await p.fill('#e-s1', SENHA); await p.fill('#e-s2', SENHA); await p.click('#entrada .forte'); await p.waitForSelector('#e-cod', { timeout: 20000 }); await acabarCodigo(p); await p.waitForSelector('#seguranca'); assert.equal(await p.locator('[data-editcat=super]').count(), 0);
  await p.setInputFiles('#copia', copia); await p.waitForSelector('#e-s'); await entrar(p, OUTRA); await p.waitForSelector('text=Não está certa', { timeout: 20000 }); await entrar(p); await aviso('Cópia reposta');
  await p.click('nav a[href="#investimentos"]'); await p.waitForSelector('#invtot'); assert.match((await p.textContent('#invtot')).replace(/\s/g, ' '), /800,00 €.*com 8,00 € de dividendos/);
  await app.close();

  // Bloqueio por inatividade
  ({ app, p } = await abrir({ GESTAO_INATIVO: '4000' })); await p.waitForSelector('#e-s'); await entrar(p); await p.waitForSelector('#entrada', { state: 'hidden', timeout: 20000 }); await p.waitForSelector('#e-s', { timeout: 20000 }); await app.close();

  fs.writeFileSync(path.join(pasta, 'dados.cofre'), 'x'); fs.writeFileSync(path.join(pasta, 'dados-anterior.cofre'), 'x');
  ({ app, p } = await abrir());
  await p.waitForSelector('text=Não consegui ler o ficheiro de dados'); await app.close();
  assert.equal(fs.readFileSync(path.join(pasta, 'dados.cofre'), 'utf8'), 'x');
  if (process.env.GESTAO_FOTOS) for (const f of fs.readdirSync(pasta).filter(f => f.endsWith('.png'))) { fs.mkdirSync(process.env.GESTAO_FOTOS, { recursive: true }); fs.copyFileSync(path.join(pasta, f), path.join(process.env.GESTAO_FOTOS, f)); }
  fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  console.log('Tudo certo', exe ? 'no .exe' : 'na app');
})().catch(e => { console.error(e); process.exit(1); });
