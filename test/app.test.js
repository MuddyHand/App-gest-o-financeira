const test = require('node:test'), eq = require('node:assert/strict').deepEqual;
require('../app/logica.js'); require('../app/extratos.js'); require('../app/planos.js');
const L = globalThis.Logica, X = globalThis.Extratos, F = require('./extratos-ficticios.js');
const pdfjs = new Function(require('fs').readFileSync(__dirname + '/../app/vendor/pdf.min.js', 'utf8') + ';return pdfjsLib')();
const ler = b => X.ler(b, pdfjs), soma = r => r.linhas.reduce((a, l) => a + (l.t === 'r' ? l.v : -l.v), 0);

test('CGD: datas, sinais, repetidos no mesmo dia e saldo', async () => {
  const r = await ler(F.cgd());
  eq([r.banco, r.fiavel, r.linhas.length, r.avisos], ['CGD', true, 8, []]);
  eq(soma(r), F.MOV_CGD.reduce((a, m) => a + m[2], 0));
  eq(r.linhas[0], { d: '2026-12-02', v: 6482, t: 'd', n: 'COMPRA 4412 CONTINENTE LISBOA', duvida: false });
  eq(r.saldo.d, '2026-12-28');
});
test('CGD do mais recente para o mais antigo', async () => {
  const r = await ler(F.cgd({ desc: true })); eq([r.fiavel, r.linhas.length, r.saldo.d], [true, 8, '2026-12-28']); eq(soma(r), F.MOV_CGD.reduce((a, m) => a + m[2], 0));
});
test('Montepio', async () => {
  const r = await ler(F.montepio()); eq([r.banco, r.fiavel, r.linhas.map(l => l.t).join('')], ['Banco Montepio', true, 'drdr']);
});
test('Millennium: MM.DD, colunas sem sinal, espaços nos milhares, duas páginas', async () => {
  const r = await ler(F.bcp());
  eq([r.banco, r.avisos], ['Millennium bcp', []]);
  eq(r.linhas.map(l => [l.d, l.t, l.v]), [['2026-12-04', 'r', 1000], ['2026-12-07', 'd', 3315], ['2026-12-09', 'd', 1199], ['2026-12-15', 'd', 51234], ['2026-12-29', 'd', 123456]]);
  eq(r.linhas[2].n, 'DD NETFLIX 123 456');
});
test('saldo que não bate pede revisão', async () => { const r = await ler(F.bcp({ errado: true })); eq(r.fiavel, false); eq(r.linhas.filter(l => l.duvida).length, 1); });
test('datas curtas na viragem do ano', () => {
  const l = t => X.montar({ y: 0, h: 8, p: 1, itens: [{ s: t, x: 0, x2: t.length * 4 }] });
  const r = X.interpretar([l('Período 15-12-2026 a 14-01-2027'), l('30-12 30-12 LOJA -5,00 95,00'), l('02-01 02-01 LOJA -5,00 90,00')]);
  eq(r.linhas.map(x => x.d), ['2026-12-30', '2027-01-02']);
});
test('PDF sem movimentos', async () => { const r = await ler(F.pdf([[{ y: 40, cols: [[40, 'Banco Montepio']] }]])); eq([r.linhas.length, r.fiavel], [0, false]); });

test('ler valores escritos à portuguesa', () => {
  eq(['12,5', '12.50', '1.234,56', '1 234,56', '1.234', '1234', '0,07', '12,345', 'abc', '', '-3'].map(L.lerValor), [1250, 1250, 123456, 123456, 123400, 123400, 7, null, null, null, null]);
});
test('o mesmo extrato duas vezes não duplica; compras iguais no mesmo dia mantêm-se', async () => {
  const { linhas, banco } = await ler(F.cgd());
  eq(L.cruzar(linhas, [], banco).novas.length, 8);
  const ex = linhas.map((l, i) => ({ id: '' + i, d: l.d, od: l.d, v: l.v, t: l.t, n: l.n, o: l.n, b: banco }));
  eq(L.cruzar(linhas, ex, banco).novas.length, 0);
  eq(L.cruzar(linhas, ex.filter(m => m.id !== '3'), banco).novas.length, 1);
  eq(L.cruzar(linhas, ex, 'Outro banco').novas.length, 8);
});
test('movimento escrito à mão liga-se ao extrato', () => {
  const r = L.cruzar([{ d: '2026-12-05', v: 500, t: 'd', n: 'CAFE' }], [{ id: 'm', d: '2026-12-03', v: 500, t: 'd', n: 'café', b: '' }], 'CGD');
  eq([r.novas.length, r.ligadas[0].mov.id], [0, 'm']);
});
test('categorias: biblioteca primeiro, regras depois', () => {
  const g = L.criarAdivinho([{ id: 'a', t: 'd', k: 'COMPRA ZXPTO LDA', n: 'Explicações', c: 'educ' }, { id: 'b', t: 'd', k: 'LIDL', n: 'Lidl', c: 'rest', x: 1 }, { id: 'c', t: 'd', k: 'COMPRA', n: 'não', c: 'casa' }]);
  eq(g('COMPRA 99 ZXPTO LDA', 'd'), { c: 'educ', n: 'Explicações', e: 'a' });
  eq(['COMPRA 1 LIDL PORTO', 'COMPRA LIDLANDIA', 'COMPRA PINGO DOCE', 'UBER EATS', 'UBER TRIP', 'QQ', ''].map(x => g(x, 'd').c), ['rest', 'super', 'super', 'rest', 'transp', 'x', 'x']);
  eq([g('ORDENADO', 'r').c, g('COMPRA 99 ZXPTO LDA', 'r').c], ['sal', 'x']);
});
test('transferência entre dois bancos sai dos totais', () => {
  const b = { a: 1, v: 30000 }, ms = [{ ...b, id: '1', t: 'd', b: 'CGD', d: '2026-12-10', o: 'TRF PARA' }, { ...b, id: '2', t: 'r', b: 'Banco Montepio', d: '2026-12-11', o: 'TRANSFERENCIA DE' }];
  eq(L.acharPares(ms), [['1', '2']]); eq(L.acharPares([...ms, { ...ms[1], id: '3' }]), []); eq(L.acharPares([ms[0], { ...ms[1], par: '9' }]), []);
  const lig = [{ ...ms[0], c: L.PROPRIAS, par: '2' }, { ...ms[1], c: L.PROPRIAS, par: '1' }]; eq([L.entreContas(lig), L.entreContas([lig[1]]), L.entreContas(ms)], [30000, 30000, 0]);
  eq([L.candidatos(ms, { t: 'r', v: 30000, d: '2026-12-09', conta: 'Banco Montepio' }).length, L.candidatos(ms, { t: 'r', v: 30000, d: '2026-12-09', conta: 'CGD' }).length], [1, 0]);
  eq(L.totais(ms.map(m => ({ ...m, c: L.PROPRIAS }))), { rec: 0, des: 0, cats: {}, catsR: {} });
});

test('relatório não deixa passar nomes nem números', async () => {
  const linhas = await X.linhasDoPdf(F.bcp(), pdfjs), r = X.mascarar(linhas).replace(/^p\d+ y-?\d+ \|/gm, '').replace(/\[-?\d+--?\d+\]/g, '');
  eq(/[0-8]|PESSOA|NETFLIX|GALP|HABITACAO/.test(r), false); eq(/SALDO INICIAL/.test(r) && /DEBITO/.test(r), true);
});
const fs = require('node:fs'), path = require('node:path'), cr = require('node:crypto'), as = require('node:assert'), { criarCofre } = require('../cofre.js');
const pastaNova = () => fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'gf-')), SENHA = 'frase de teste inventada', OUTRA = 'outra frase inventada';
const tudo = d => fs.readdirSync(d).map(n => fs.readFileSync(path.join(d, n), 'utf8')).join('\n');

test('cofre: cifra, recupera a versão anterior e não esconde uma perda', async () => {
  const d = pastaNova(), f = path.join(d, 'dados.cofre'), ant = path.join(d, 'dados-anterior.cofre'); let k = criarCofre(d, { versao: '9' });
  eq(k.estado(), { fase: 'criar', antigos: false }); eq(await k.criar('curta'), { erro: 'fraca' }); eq(await k.criar('aaaaaaaaaaaa'), { erro: 'fraca' });
  const { codigo } = await k.criar(SENHA); eq(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/.test(codigo), true);
  eq(k.ler(), '{}'); k.gravar('{"a":"SEGREDO1"}'); k.gravar('{"a":"SEGREDO2"}'); eq(/SEGREDO/.test(tudo(d)), false); eq(/SEGREDO/.test(k.copia()), false);
  k.bloquear(); as.throws(() => k.ler()); as.throws(() => k.gravar('{}')); as.throws(() => k.copia()); eq(k.estado().fase, 'fechado'); await as.rejects(k.criar(SENHA));
  k = criarCofre(d, { versao: '9' }); eq(await k.abrir(OUTRA), { erro: 'errada' }); as.throws(() => k.ler());
  eq(await k.abrir(SENHA), { ok: true, porCifrar: 0 }); eq(k.ler(), '{"a":"SEGREDO2"}'); eq(fs.existsSync(path.join(d, 'dados-antes-da-9.cofre')), true);
  // Estragado: usa a versão anterior. Alterado de propósito, com a soma refeita: o AES-GCM recusa.
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').slice(0, -40)); k.bloquear(); eq((await k.abrir(SENHA)).ok, true); eq(k.ler(), '{"a":"SEGREDO1"}');
  const j = JSON.parse(fs.readFileSync(f)); delete j.soma; j.dados.ct = 'AAAA' + j.dados.ct.slice(4); j.soma = cr.createHash('sha256').update(JSON.stringify(j)).digest('hex'); fs.writeFileSync(f, JSON.stringify(j)); as.throws(() => k.ler());
  fs.writeFileSync(f, 'x'); fs.writeFileSync(ant, 'x'); k.bloquear(); eq(k.estado().fase, 'estragado'); await as.rejects(k.abrir(SENHA)); await as.rejects(k.criar(SENHA)); eq(fs.readFileSync(f, 'utf8'), 'x');
  fs.rmSync(d, { recursive: true });
});
test('cofre: os dados das versões antigas passam a cifrados e não sobra nada legível', async () => {
  const d = pastaNova(), por = (n, t) => fs.writeFileSync(path.join(d, n), t), V = '{"a":"SEGREDO"}';
  por('dados.json', V); por('dados-anterior.json', '{"b":"SEGREDO"}'); por('dados-antes-da-1.4.0.json', '{"c":"SEGREDO"}'); por('dados-danificado-1.json', '{"d":"SEGREDO'); por('dados.json.tmp', 'SEGREDO');
  let k = criarCofre(d); eq(k.estado(), { fase: 'criar', antigos: true }); eq((await k.criar(SENHA)).porCifrar, 0); eq(k.ler(), V);
  eq(fs.readdirSync(d).filter(n => !n.endsWith('.cofre')), []); eq(/SEGREDO/.test(tudo(d)), false);
  eq((await k.abrirCopia(fs.readFileSync(path.join(d, 'dados-antes-da-1.4.0.cofre'), 'utf8'))).docs, '{"c":"SEGREDO"}');
  // Fechou a meio: o que sobrou é tratado na entrada seguinte, sem tocar nos dados atuais
  por('dados.json', '{"e":"SEGREDO"}'); k = criarCofre(d); await k.abrir(SENHA); eq(k.ler(), V); eq(/SEGREDO/.test(tudo(d)), false); eq(fs.readdirSync(d).some(n => n.startsWith('dados-antigos-')), true);
  fs.rmSync(d, { recursive: true });
  // Principal estragado: vale a versão anterior. Os dois estragados: não cria nada por cima.
  const e = pastaNova(); fs.writeFileSync(path.join(e, 'dados.json'), '{"a'); fs.writeFileSync(path.join(e, 'dados-anterior.json'), V); k = criarCofre(e); await k.criar(SENHA); eq(k.ler(), V); fs.rmSync(e, { recursive: true });
  const g = pastaNova(); fs.writeFileSync(path.join(g, 'dados.json'), 'x'); k = criarCofre(g); eq(k.estado().fase, 'estragado'); await as.rejects(k.criar(SENHA)); eq(fs.readdirSync(g), ['dados.json']); fs.rmSync(g, { recursive: true });
});
test('cofre: mudar e recuperar trocam a chave, e as cópias antigas abrem com a palavra-passe de então', async () => {
  const d = pastaNova(); let k = criarCofre(d, { versao: '9' }); const um = await k.criar(SENHA); k.gravar('{"a":1}'); k.bloquear(); await k.abrir(SENHA); const copia = k.copia();
  eq(await k.mudar(OUTRA, OUTRA), { erro: 'errada' }); const dois = await k.mudar(SENHA, OUTRA); eq(k.ler(), '{"a":1}');
  for (const n of fs.readdirSync(d)) eq((await k.abrirCopia(fs.readFileSync(path.join(d, n), 'utf8'))).docs, '{"a":1}');
  eq(await k.abrirCopia(copia), { erro: 'senha' }); eq(await k.abrirCopia(copia, OUTRA), { erro: 'errada' }); eq((await k.abrirCopia(copia, SENHA)).docs, '{"a":1}'); eq((await k.abrirCopia(copia, um.codigo)).docs, '{"a":1}'); eq(await k.abrirCopia('{}'), { erro: 'formato' });
  k = criarCofre(d); eq(await k.abrir(SENHA), { erro: 'errada' }); eq(await k.recuperar(um.codigo, SENHA), { erro: 'errada' });
  const tres = await k.recuperar(dois.codigo.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o'), SENHA); eq([tres.ok, k.ler()], [true, '{"a":1}']);
  k.bloquear(); eq(await k.recuperar(dois.codigo, OUTRA), { erro: 'errada' }); eq((await k.abrir(SENHA)).ok, true); fs.rmSync(d, { recursive: true });
});
test('cofre: o Windows Hello (simulado) abre, só com a assinatura certa, e desliga-se ao mudar a palavra-passe', async () => {
  const d = pastaNova(), chaves = new Map(), apagadas = []; let recusar = false, pss = false;
  const ass = (n, x) => recusar ? { erro: 'cancelado' } : { ass: cr.sign('sha256', x, pss ? { key: chaves.get(n).privateKey, padding: cr.constants.RSA_PKCS1_PSS_PADDING } : chaves.get(n).privateKey), pub: chaves.get(n).publicKey.export({ type: 'spki', format: 'der' }) };
  const hello = { ver: async () => true, criar: async (n, x) => { chaves.set(n, cr.generateKeyPairSync('rsa', { modulusLength: 2048 })); return ass(n, x); }, assinar: async (n, x) => ass(n, x), apagar: async n => { apagadas.push(n); } };
  const k = criarCofre(d, { hello }); await k.criar(SENHA); k.gravar('{"a":1}');
  pss = true; eq(await k.helloAtivar(), { erro: 'falhou' }); pss = false; eq(k.estado().hello, false);
  eq(await k.helloAtivar(), { ok: true }); eq(JSON.parse(k.copia()).hello, undefined); k.bloquear(); eq(k.estado(), { fase: 'fechado', hello: true });
  recusar = true; eq(await k.helloAbrir(), { erro: 'cancelado' }); recusar = false; eq((await k.helloAbrir()).ok, true); eq(k.ler(), '{"a":1}');
  k.bloquear(); const n = [...chaves.keys()].at(-1), certa = chaves.get(n); chaves.set(n, cr.generateKeyPairSync('rsa', { modulusLength: 2048 })); eq(await k.helloAbrir(), { erro: 'falhou' }); as.throws(() => k.ler()); chaves.set(n, certa);
  await k.abrir(SENHA); await k.mudar(SENHA, OUTRA); eq(k.estado().hello, false); eq(apagadas.includes(n), true); k.bloquear(); eq(await k.helloAbrir(), { erro: 'sem' }); fs.rmSync(d, { recursive: true });
});

test('Montepio: só a tabela conta, do mais recente para o mais antigo, com descrição vazia', async () => {
  for (const nome of [true, false]) {
    const r = await ler(F.montepioRecente({ nome }));
    eq([r.banco, r.avisos], ['Banco Montepio', []]);
    eq(r.linhas.map(l => [l.t, l.v, l.n]), [['d', 1500, 'TRF. 0000999'], ['d', 10000, ''], ['r', 2000, 'TRF. 0000998']]);
    eq(r.saldo, { v: 98500, d: '2026-12-30' });
  }
});
test('transferências só com número não se confundem umas com as outras', () => {
  eq([L.chave('TRF. 0000999') === L.chave('TRF. 0000998'), L.chave('COMPRA 11 LIDL') === L.chave('COMPRA 22 LIDL'), L.criarAdivinho([{ id: 'a', t: 'd', k: '', c: 'casa', n: '', x: 1 }])('', 'd').c], [false, true, 'x']);
});

test('Millennium online: cabeçalho em duas linhas, DD/MM/AAAA e coluna Montante', async () => {
  for (const nome of [true, false]) {
    const r = await ler(F.bcpOnline({ nome }));
    eq([r.banco, r.avisos], ['Millennium bcp', []]);
    eq(r.linhas.map(l => [l.d, l.t, l.v]), [['2026-12-30', 'd', 1500], ['2026-12-30', 'd', 10000], ['2026-01-05', 'r', 110000]]);
  }
});

test('CGD online: débito e crédito à esquerda, dois saldos, categoria e descrição em várias linhas', async () => {
  for (const nome of [true, false]) {
    const r = await ler(F.cgdOnline({ nome }));
    eq([r.banco, r.avisos], ['CGD', []]);
    eq(r.linhas.map(l => [l.d, l.t, l.v, l.n]), [['2026-12-30', 'd', 1415, 'LOJA INVENTADA DE TESTE'], ['2026-12-30', 'd', 102290, 'MOVEIS EXEMPLO'], ['2026-12-23', 'r', 150000, 'ORDENADO EXEMPLO'], ['2026-12-22', 'd', 100, 'CAFE']]);
    eq(r.saldo, { v: 98585, d: '2026-12-30' });
  }
});

test('período: meses até dois anos, depois anos; acumulado soma por dia', () => {
  eq(L.intervalos('2026-11-15', '2027-01-02'), ['2026-11', '2026-12', '2027-01']);
  eq([L.intervalos('2025-01-01', '2026-12-31').length, L.intervalos('2024-12-01', '2026-12-31')], [24, ['2024', '2025', '2026']]);
  eq(L.acumulado([{ d: '2026-01-02', v: 5 }, { d: '2026-01-01', v: 3 }, { d: '2026-01-02', v: 1 }], m => m.v), [{ d: '2026-01-01', v: 3 }, { d: '2026-01-02', v: 9 }]);
});

test('transferências: a associação antiga não decide a seguinte; só a escolhida para sempre', () => {
  const e = { id: 'a', t: 'd', k: 'TRF PARA PESSOA X', n: 'Jantar', c: 'rest' }, c = d => L.criarAdivinho(d)('TRF PARA PESSOA X', 'd').c;
  eq([c([e]), c([{ ...e, s: 1 }]), c([{ ...e, x: 1 }])], ['x', 'rest', 'rest']);
  eq(L.criarAdivinho([{ ...e, k: 'COMPRA ZXPTO' }])('COMPRA ZXPTO', 'd').c, 'rest');
});

const P = globalThis.Planos, mv = (d, t, v, c, mais) => ({ id: d + c + v, d, od: d, t, v, c, n: c, o: '', b: '', ...mais });
test('poupança anual: reparte o que falta pelo que costuma sobrar, respeita valores fixos e bate certo ao cêntimo', () => {
  const rm = P.porMes([mv('2026-06-01', 'r', 100000, 'sal'), mv('2026-06-02', 'd', 50000, 'rest'), mv('2026-07-01', 'r', 100000, 'sal'), mv('2026-07-02', 'd', 90000, 'rest'), mv('2026-07-03', 'd', 99999, 'proprias')]);
  eq(rm['2026-07'], { rec: 100000, des: 90000, cats: { rest: 90000 } });
  const somaPlano = d => d.meses.reduce((a, m) => a + m.plano, 0);
  let d = P.distribuir({ alvo: 120001, ano: 2027, rm, agora: '2027-01' }); // jun espera 500 €, jul 100 €, os outros a mediana (300 €)
  eq([d.poupado, d.falta, somaPlano(d)], [0, 120001, 120001]); eq(d.meses[5].plano > d.meses[0].plano && d.meses[0].plano > d.meses[6].plano, true);
  d = P.distribuir({ alvo: 120000, ano: 2027, rm, agora: '2027-01', fixos: { '01': 100000 } }); eq([d.meses[0].plano, somaPlano(d)], [100000, 120000]);
  d = P.distribuir({ alvo: 120000, ano: 2026, rm, agora: '2026-08' }); eq([d.poupado, d.falta, somaPlano(d), d.meses[5].plano], [60000, 60000, 60000, 0]);
  d = P.distribuir({ alvo: 1200000, ano: 2027, rm: {}, agora: '2027-01' }); eq([d.esperado, ...new Set(d.meses.map(m => m.plano))], [null, 100000]);
  eq(P.distribuir({ alvo: 50000, ano: 2026, rm, agora: '2026-08' }).falta, 0);
});
test('tendências e sugestões: só meses terminados, obrigatórias de fora, pagamentos repetidos', () => {
  const ms = [];
  ['01', '02', '03', '04', '05', '06'].forEach((m, i) => { ms.push(mv(`2026-${m}-02`, 'd', i < 3 ? 10000 : 20000, 'rest'), mv(`2026-${m}-03`, 'd', i < 3 ? 50000 : 90000, 'casa'), mv(`2026-${m}-04`, 'd', 1199, 'lazer', { o: 'DD NETFLIX' }), mv(`2026-${m}-05`, 'd', i % 2 ? 8000 : 10000, 'compras')); });
  ms.push(mv('2026-07-01', 'd', 999999, 'rest')); const rm = P.porMes(ms), t = P.tendencias(rm, '2026-07', c => c), r = t.linhas.find(l => l.id === 'rest');
  eq([t.meses.length, r.recente, r.antes, r.dif, r.pct], [6, 20000, 10000, 10000, 100]);
  const e = P.estrategias(ms, rm, '2026-07', c => c === 'casa'); eq(e.map(x => [x.tipo, x.c, x.p]), [['subiu', 'rest', 10000], ['corte', 'compras', 900], ['regulares', undefined, 0]]);
  eq([e[2].itens, e[2].ano], [[{ n: 'lazer', v: 1199 }], 14388]); eq(P.estrategias(ms, rm, '2026-01', () => false), []);
});
test('alertas: euros, percentagem do rendimento e do orçamento, por categoria, grupo e total', () => {
  const rm = P.porMes([mv('2026-10-01', 'r', 100000, 'sal'), mv('2026-11-01', 'r', 200000, 'sal'), mv('2026-12-02', 'd', 9000, 'rest'), mv('2026-12-02', 'd', 7000, 'lazer'), mv('2026-11-02', 'd', 1000, 'rest')]), o = { orcAnual: 1000000, grupoDe: c => ({ rest: 'vida', lazer: 'vida' })[c] || '' }, av = a => { const r = P.avaliar(a, rm, '2026-12', o); return [r.gasto, r.limite, r.estado]; };
  eq(av({ alvo: 'c:rest', p: 'm', u: 'e', v: 10000 }), [9000, 10000, 'perto']); eq(av({ alvo: 'g:vida', p: 'm', u: 'r', v: 1000 }), [16000, 15000, 'passou']);
  eq(av({ alvo: 't', p: 'a', u: 'o', v: 1000 }), [17000, 100000, 'ok']); eq(av({ alvo: 'c:rest', p: 'a', u: 'r', v: 1000 }), [10000, 180000, 'ok']); eq(av({ alvo: 'c:rest', p: 'm', u: 'e', v: 9000 })[2], 'perto');
  eq(P.avaliar({ alvo: 't', p: 'm', u: 'o', v: 100 }, rm, '2026-12', { ...o, orcAnual: 0 }).estado, 'sem');
});
test('saldo por banco: último extrato mais o que entrou depois; o mais recente ganha', () => {
  const im = [{ b: 'CGD', s: 1000, sd: '2026-11-30' }, { b: 'CGD', s: 5000, sd: '2026-12-28' }, { b: 'Millennium bcp', s: null, sd: '' }], ms = [mv('2026-12-28', 'd', 1, 'x', { b: 'CGD' }), mv('2026-12-30', 'd', 700, 'x', { b: 'CGD' }), mv('2026-12-30', 'd', 999, 'x')];
  eq(P.saldos(im, [], ms).map(x => [x.b, x.v, x.depois]), [['CGD', 4300, 1], ['Millennium bcp', null, 0]]);
  eq(P.saldos(im, [{ b: 'CGD', v: -200, d: '2026-12-31' }], ms)[0].v, -200); eq(P.saldos(im, [{ b: 'CGD', v: 9, d: '2026-12-01' }], ms)[0].v, 4300);
});
test('investimentos: quantidades fracionadas, câmbio, pence e falta de câmbio', () => {
  eq([P.lerQuantidade('3,5'), P.lerQuantidade('0'), P.lerQuantidade('1.234,5'), P.lerPreco('104,25'), P.lerPreco('x')], [3500000, null, null, 104.25, null]);
  const f = { USD: { p: 1.25, d: '2026-12-30' }, GBP: { p: 0.8, d: '2026-12-30' } }, v = p => P.valor({ q: 2000000, pm: 100, ...p }, f).v;
  eq([v({ cur: 'EUR' }), v({ cur: 'USD' }), v({ cur: 'GBP' }), v({ cur: 'GBX' }), v({ cur: 'JPY' })], [20000, 16000, 25000, 250, null]); eq(P.valor({ q: 1000000, pm: 10, cur: 'EUR', inv: 800 }, f).ganho, 200);
});
test('mapa de calor: áreas proporcionais, sem sobreposição e dentro do quadro; ganho pelo preço de compra', () => {
  const r = P.mapa([6, 6, 4, 3, 2, 2, 1].map((v, i) => ({ v, i })), 600, 400), ar = r.reduce((a, b) => a + b.w * b.h, 0), perto = (a, b) => Math.abs(a - b) < 0.01;
  eq([r.length, perto(ar, 240000), r.every(b => perto(b.w * b.h, b.v * 10000)), r.every(b => b.x >= 0 && b.y >= 0 && b.x + b.w <= 600.01 && b.y + b.h <= 400.01)], [7, true, true, true]);
  eq(r.some((a, i) => r.some((b, j) => j > i && a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01)), false); eq(r.every(b => Math.max(b.w / b.h, b.h / b.w) < 3), true);
  eq([P.mapa([], 10, 10), P.mapa([{ v: 0 }], 10, 10), P.mapa([{ v: 5 }], 10, 20)], [[], [], [{ v: 5, x: 0, y: 0, w: 10, h: 20 }]]);
  eq([P.valor({ q: 1e6, pm: 120, pc: 100, cur: 'USD' }, { USD: { p: 1.2 } }).ganho, P.valor({ q: 1e6, pm: 120, cur: 'EUR' }, {}).ganho], [1667, null]);
});
test('categoria eliminada: as regras da app deixam de a usar', () => { eq([L.criarAdivinho([])('COMPRA LIDL', 'd').c, L.criarAdivinho([], new Set(['super']))('COMPRA LIDL', 'd').c], ['super', 'x']); });
test('dividendos: câmbio do dia, imposto, totais por mês e título e rendimento de 12 meses', () => {
  eq([P.dividendo({ b: 1250, i: 250, cur: 'USD', fx: 1.25 }), P.dividendo({ b: 10000, i: 0, cur: 'GBX', fx: 0.8 }), P.dividendo({ b: 999, i: 100, cur: 'EUR', fx: 1 })], [{ b: 1000, i: 200, l: 800 }, { b: 125, i: 0, l: 125 }, { b: 999, i: 100, l: 899 }]);
  const d = (n, d, b, i = 0) => ({ n, cor: 'A', d, b, i, cur: 'EUR', fx: 1 }), pos = [{ n: 'X', cor: 'A', q: 1e6, pm: 100, cur: 'EUR', inv: 10000 }, { n: 'Y', cor: 'A', q: 1e6, pm: 100, cur: 'EUR' }];
  const r = P.dividendos([d('X', '2026-03-01', 300, 100), d('X', '2025-12-31', 500), d('X', '2025-01-01', 700), d('Y', '2026-03-09', 50), d('Vendido', '2026-04-01', 40)], pos, {}, 2026, '2026-12-31');
  eq([r.b, r.i, r.l, r.meses[2], r.meses[3], r.total, r.u12, r.rend], [390, 100, 290, 250, 40, 1490, 290, 2]); eq(r.titulos.map(t => [t.n, t.ano, t.total, t.rend]), [['X', 200, 1400, 2], ['Y', 50, 50, null], ['Vendido', 40, 40, null]]);
  eq(P.dividendos([], pos, {}, 2026, '2026-12-31').rend, null);
});
test('objetivos em percentagem: rendimento real nos meses terminados, estimativa nos outros, atrasos repartidos', () => {
  const rm = P.porMes([mv('2026-10-01', 'r', 100000, 'sal'), mv('2026-11-01', 'r', 200000, 'sal'), mv('2026-11-02', 'd', 180000, 'rest'), mv('2026-12-01', 'r', 300000, 'sal'), mv('2027-01-05', 'r', 1000, 'reemb')]), o = { pc: 1000 };
  eq([P.metaMes(o, rm, '2026-11', '2027-01'), P.metaMes(o, rm, '2026-09', '2027-01').v], [{ v: 20000, rend: 200000, est: false }, 0]);
  eq([P.metaMes(o, rm, '2027-01', '2027-01'), P.metaMes(o, rm, '2027-11', '2027-01').v, P.metaMes({ v: 5000 }, rm, '2026-11', '2027-01').v], [{ v: 20000, rend: 200000, est: true }, 20000, 5000]);
  rm['2027-01'].rec = 250000; eq(P.metaMes(o, rm, '2027-01', '2027-01'), { v: 25000, rend: 250000, est: false });
  let d = P.distribuir({ pc: 1000, ano: 2026, rm, agora: '2026-12' }); eq([d.alvo, d.poupado, d.falta], [60000, 120000, 0]);
  rm['2026-10'].des = 100000; d = P.distribuir({ pc: 1000, ano: 2026, rm, agora: '2026-12' }); eq([d.alvo, d.poupado, d.falta, d.meses[11].plano], [60000, 20000, 40000, 40000]);
  d = P.distribuir({ pc: 1000, ano: 2027, rm, agora: '2027-01' }); eq([d.meses[9].plano, d.meses[11].plano, d.meses.reduce((a, m) => a + m.plano, 0) === d.alvo], [10000, 30000, true]); eq(P.distribuir({ pc: 1000, ano: 2027, rm: {}, agora: '2027-01' }).alvo, 0);
});
test('conta dos movimentos à mão: saldo, extrato da mesma conta sem duplicar, outra conta não se liga', () => {
  const l = [{ d: '2026-12-05', v: 500, t: 'd', n: 'CAFE' }], m = (id, ct, d = '2026-12-04') => ({ id, d, od: d, v: 500, t: 'd', n: 'café', o: '', b: '', ct }), lig = (ex, b = 'CGD') => L.cruzar(l, ex, b).ligadas.map(x => x.mov.id);
  eq([lig([m('1', 'Dinheiro')]), lig([m('1', 'CGD')]), lig([m('1', '')]), lig([m('1', ''), m('2', 'CGD')]), lig([m('1', 'Outra')]), lig([m('1', 'Outra')], 'Outro banco'), lig([m('1', 'Dinheiro')], 'Outro banco')], [[], ['1'], ['1'], ['2'], [], ['1'], []]);
  eq(lig([m('1', '', '2026-12-02')]), ['1']);
  const im = [{ b: 'CGD', s: 1000, sd: '2026-12-04' }], ms = [m('1', 'CGD'), m('2', 'CGD', '2026-12-06'), m('3', 'Dinheiro', '2026-12-06'), { ...m('4', 'CGD', '2026-12-06'), od: '2026-12-01' }];
  eq(P.saldos(im, [], ms).map(x => [x.b, x.v, x.depois]), [['CGD', 0, 2], ['Dinheiro', null, 0]]); eq(P.saldos(im, [{ b: 'Dinheiro', v: 2000, d: '2026-12-05' }], ms)[1].v, 1500);
  eq(L.paraCsv([m('1', 'Dinheiro')], x => x || '').split(';').slice(-2), ['Dinheiro', '']); eq(L.paraCsv([m('1', 'Dinheiro')], x => x || '', () => 'Café').split(';').at(-1), 'Café');
  eq(L.criarAdivinho([{ id: 'e', t: 'd', k: 'LOJA QWERTY', c: 'rest', n: '', sc: 's1' }])('LOJA QWERTY', 'd'), { c: 'rest', n: '', e: 'e', sc: 's1' });
});
require('../app/folhas.js'); const H = globalThis.Folhas, bytes = s => new TextEncoder().encode(s);
const AB = [['2026-02-10', 1234, 'd'], ['2026-02-11', 777, 'd'], ['2026-02-11', 44, 'd'], ['2026-02-14', 125000, 'r']], resumoAB = r => [r.fiavel, r.sugestao, r.banco, r.saldo, r.linhas.map(l => [l.d, l.v, l.t])], certoAB = [true, 'ActivoBank', null, { v: 140195, d: '2026-02-14' }, AB];
const CAB = ['Data Lanc.', 'Data Valor', 'Descrição', 'Valor', 'Saldo'], linhasAB = [['10/02/2026', '10/02/2026', 'COMPRA "A"; B', '-12,34', '160,16'], ['11/02/2026', '11/02/2026', 'CAFÉ', '-7,77', '152,39'], ['11/02/2026', '11/02/2026', 'CUSTO', '-0,44', '151,95'], ['14/02/2026', '15/02/2026', 'TRF', '1.250,00', '1.401,95']];
test('ActivoBank em Excel: .xlsx e .xls, com datas e números do Excel', async () => {
  for (const n of ['ab.xlsx', 'ab.xls']) { const r = await H.ler(new Uint8Array(fs.readFileSync(path.join(__dirname, n)))); eq(resumoAB(r), certoAB); eq(r.linhas[1].n, 'COMPRA CAFÉ INVENTADO'); const t = r.relatorio(); eq([/Saldo/.test(t), /INVENTADO|CONTINENTE|[0-8]{3}/.test(t)], [true, false]); }
});
test('ActivoBank em texto: CSV, HTML e XML com nome .xls, ordem inversa e linhas fora da tabela', async () => {
  const cel = s => `"${s.replace(/"/g, '""')}"`, csv = (l, s) => l.map(x => x.map(cel).join(s)).join('\r\n'), html = l => `<html><table><tr><td>Conta&nbsp;X</td></tr>${l.map(x => `<tr>${x.map(c => `<td class=a>${c.replace('É', '&Eacute;')}</td>`).join('')}</tr>`).join('')}</table></html>`;
  const todos = [['Conta', '123'], [], CAB, ...linhasAB, ['', '', 'Total', '1.229,45', '']], inv = [CAB, ...[...linhasAB].reverse()];
  for (const b of [bytes(csv(todos, ';')), bytes(csv(inv, '\t')), new Uint8Array(Buffer.from(csv(inv, ';'), 'latin1')), bytes(html(todos)), new Uint8Array(Buffer.from('\ufeff' + csv(todos, ','), 'utf16le'))]) { const r = await H.ler(b); eq([resumoAB(r).slice(0, 4), r.linhas.map(l => [l.d, l.v, l.t])], [certoAB.slice(0, 4), AB]); eq(r.linhas.find(l => l.v === 777).n, 'CAFÉ'); }
  const xml = `<?xml version="1.0"?><Workbook xmlns:ss="x"><Worksheet ss:Name="F"><Table>${[CAB, ...linhasAB].map(l => `<Row>${l.map(c => `<Cell><Data ss:Type="String">${c}</Data></Cell>`).join('')}</Row>`).join('')}</Table></Worksheet></Workbook>`; eq(resumoAB(await H.ler(bytes(xml))), certoAB);
});
test('Excel: saldo que não bate, sem tabela, valores por ler, banco no ficheiro, com palavra-passe ou estragado', async () => {
  const f = l => [{ nome: '', linhas: l }], mau = H.interpretar(f([CAB, linhasAB[0], linhasAB[2]])); eq([mau.fiavel, mau.linhas[1].duvida], [false, true]);
  eq(H.interpretar(f([['a', 1]])).linhas, []); eq(H.interpretar(f([CAB, linhasAB[0], ['11/02/2026', '', 'x', '7,7,7', '1']])).fiavel, false); eq(H.interpretar(f([CAB, linhasAB[0], ['31/02/2026', '', 'x', '1', '1']])).fiavel, false);
  eq(H.interpretar(f([['ActivoBank'], CAB, ...linhasAB])).banco, 'ActivoBank'); eq(H.interpretar(f([CAB, [...linhasAB[0].slice(0, 2), 'TRF PARA CGD CAIXA GERAL DE DEPOSITOS', '-1', '1']])).banco, null);
  eq(['-7,77', '1.234,56', '1,234.56', '1 234,5', '12.345', '12,34-', '−3', '1.2.3', 'abc', -0.44, 151.95].map(H.valor), [-777, 123456, 123456, 123450, 1234500, -1234, -300, null, null, -44, 15195]);
  eq([H.data(46064), H.data(44602, true), H.data('2026-02-11T00:00:00'), H.data('3/1/26'), H.data('Total'), H.data('31/02/2026')], ['2026-02-11', '2026-02-11', '2026-02-11', '2026-01-03', null, false]);
  for (const b of [new Uint8Array([0x50, 0x4b, 3, 4, 0]), new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...Array(600).fill(0)])]) await as.rejects(H.ler(b));
  eq(L.mesmaConta('ActivoBank', ['CGD', 'Activo Bank']), 'Activo Bank'); eq(L.mesmaConta('ActivoBank', ['CGD']), 'ActivoBank');
});
test('pagamento do cartão: sentido dos sinais, pagamento anterior, repetidos, totais, saldos e extratos', () => {
  const l = (d, t, v, n) => ({ d, t, v, n }), ls = [l('2026-07-03', 'd', 2000, 'UBER EATS'), l('2026-07-28', 'r', 9900, 'PAGAMENTO EXTRATO ANTERIOR'), l('2026-08-05', 'd', 1550, 'LOJA'), l('2026-08-12', 'r', 500, 'REEMBOLSO LOJA')], fica = x => x.map(y => y.fica), troca = ls.map(x => ({ ...x, t: x.t === 'd' ? 'r' : 'd' }));
  for (const x of [ls, troca]) { const y = L.prepararCartao(x, 3050); eq([fica(y), L.somaCartao(y), y[0].t], [[true, false, true, true], 3050, 'd']); }
  const ja = [{ od: '2026-07-03', t: 'd', v: 2000, o: 'UBER EATS', pm: 'p0' }], y = L.prepararCartao([...ls, ls[0]], 3050, ja); eq([y[0].rep, y[4].rep, L.somaCartao(y)], [true, false, 3050]);
  const pai = mv('2026-08-31', 'd', 3050, L.CARTAO, { b: 'CGD', od: '2026-08-31', id: 'p' }), filho = mv('2026-08-05', 'd', 3050, 'rest', { b: '', ct: 'Cartão Visa', pm: 'p', o: 'LOJA', id: 'f' });
  eq(L.totais([pai, filho]).des, 3050); eq(P.porMes([pai, filho])['2026-08'].des, 3050); eq(P.saldos([{ b: 'CGD', s: 10000, sd: '2026-08-01' }], [], [pai, filho]).map(x => [x.b, x.v]), [['CGD', 6950]]);
  eq(L.cruzar([l('2026-08-05', 'd', 3050, 'X')], [filho], 'CGD').novas.length, 1);
});
test('extrato do cartão do Montepio: ano pela data do pagamento, só valores em euros, letras espaçadas', async () => {
  for (const modo of [{}, { letras: true }, { linha: true }]) {
    const r = await X.ler(F.cartao(modo), pdfjs, { d: '2026-08-31' }); eq([r.cartao, r.fiavel], [true, true]);
    eq(r.linhas.map(l => [l.d, l.t, l.v, l.n]), [['2026-07-03', 'd', 2000, 'UBER EATS LISBOA'], ['2026-07-28', 'r', 109900, 'PAGAMENTO EXTRATO ANTERIOR'], ['2026-08-05', 'd', 1550, 'UBER EATS PORTO'], ['2026-08-09', 'd', 1500, 'QWERTY INVENTADA'], ['2026-08-12', 'r', 500, 'REEMBOLSO QWERTY INVENTADA']]);
    eq(L.somaCartao(L.prepararCartao(r.linhas, 4550)), 4550); eq(/UBER|QWERTY|[0-8]/.test(r.relatorio().replace(/^p.*?\|/gm, '').replace(/\[[\d-]+\]/g, '')), false);
  }
  const ano = await X.ler(F.cartao({ movs: [['30/ 12', '29/ 12', 'LOJA A', '', '1 ,00', '', '1 ,00', ''], ['02/ 01', '02/ 01', 'LOJA B', '', '2 ,00', '', '2 ,00', '']] }), pdfjs, { d: '2027-01-05' }); eq(ano.linhas.map(l => l.d), ['2026-12-30', '2027-01-02']);
  eq((await X.ler(F.cgd(), pdfjs, { d: '2026-12-31' })).cartao, undefined);
  const y = L.prepararCartao([{ d: '2026-08-01', t: 'd', v: 1000, n: 'A' }, { d: '2026-08-02', t: 'r', v: 700, n: 'OBRIGADO' }], 1000); eq(y.map(l => l.fica), [true, false]);
});
test('contas: número no extrato, contas sem movimentos no saldo, extratos de poupança', async () => {
  eq([['IBAN: PT50 0035 0123 45678901234 56'], ['Conta n.º 0123456789 01', 'Conta: 012345678901'], ['Conta 11112222', 'Conta 33334444'], ['Movimentos da conta 2026-12-01 a 2026-12-31'], ['Saldo da conta 12,34']].map(L.numeroConta), ['35012345678901234' + '56', '12345678901', '', '', '']);
  eq([L.mesmoNumero('3501234567890156', '12345678901'), L.mesmoNumero('', '1234567'), L.outraConta(['Conta Poupança Jovem']), L.outraConta(['Conta à ordem'])], [true, false, true, false]);
  const r = await ler(F.cgd({ conta: 'Conta Poupança N.º 9988776655' })); eq([r.num, r.outra, r.banco, r.fiavel], ['9988776655', true, 'CGD', true]); eq((await ler(F.cgd())).num, '');
  eq(P.saldos([], [{ b: 'A', v: 500, d: '2026-12-01' }], [mv('2026-12-02', 'd', 100, 'x', { b: '', ct: 'A' })], ['A', 'B']).map(x => [x.b, x.v]), [['A', 400], ['B', null]]);
});
test('receitas no mês seguinte: passagem de ano, só algumas categorias, rendimento e objetivos', () => {
  const ms = [mv('2026-11-28', 'r', 100000, 'sal'), mv('2026-12-05', 'd', 40000, 'rest'), mv('2026-12-28', 'r', 200000, 'sal'), mv('2026-12-15', 'r', 3000, 'juros'), mv('2026-12-15', 'r', 9000, L.PROPRIAS)];
  const t = P.porMes(ms, '*'); eq([t['2026-12'].rec, t['2026-12'].des, t['2027-01'].rec, t['2026-11']], [100000, 40000, 203000, undefined]); eq([P.porMes(ms, 'sal')['2026-12'].rec, P.porMes(ms, 'sal')['2027-01'].rec, P.porMes(ms)['2026-12'].rec], [103000, 200000, 203000]);
  const c = P.contar(ms, '*').find(m => m.v === 200000); eq([c.d, c.dr, ms[2].d], ['2027-01-01', '2026-12-28', '2026-12-28']); eq(P.contar(ms, ''), ms);
  eq(P.metaMes({ pc: 1000 }, t, '2027-01', '2027-01'), { v: 20300, rend: 203000, est: false }); eq(P.metaMes({ pc: 1000 }, P.porMes(ms, '*'), '2027-02', '2027-01').est, true);
  const s = P.porMes([mv('2026-10-03', 'd', 5000, 'rest'), mv('2026-10-28', 'r', 90000, 'sal')], '*'); s['2026-11'].des = 10000; eq(P.comEntradas(s, '2026-12'), ['2026-11']);
});
test('pagamento do Visa: categoria própria, sem apanhar compras, e a do utilizador tem prioridade', () => {
  const g = L.criarAdivinho([]), c = s => g(s, 'd').c;
  eq(['PAGAMENTO CARTAO VISA', 'Cartão Visa 1234', 'PAG. CARTAO CREDITO ****1234', 'PAG CARTAO 12/2026', 'COBRANCA EXTRATO CARTAO'].map(c), Array(5).fill('visa'));
  eq(['COMPRA VISA LOJA QWERTY', 'PAGAMENTO COM CARTAO LOJA', 'DEBITO CARTAO', 'CREDITO DE MONTEPIO'].map(c), Array(4).fill('x')); eq([c('ANUIDADE CARTAO VISA'), c('COMPRA CARTAO VISA CONTINENTE'), g('PAGAMENTO CARTAO VISA', 'r').c], ['banco', 'super', 'x']);
  eq([L.criarAdivinho([], new Set(), 'meu')('CARTAO VISA', 'd').c, L.criarAdivinho([], new Set(['visa']))('CARTAO VISA', 'd').c, ['Cartão Visa', 'visa', 'Cartões Visa', 'Vistas'].map(L.eVisa)], ['meu', 'x', [true, true, true, false]]);
});
test('PDF: texto rodado, em campos de formulário, e página que é só imagem com relatório técnico', async () => {
  const bom = (await ler(F.bcpOnline())).linhas.map(l => [l.d, l.t, l.v, l.n]); eq(bom.length, 3);
  for (const op of [{ virar: '0 1 -1 0 842 0' }, { virar: '-1 0 0 -1 595 842' }, { virar: '0 -1 1 0 -247 595' }, { campo: true }]) { const r = await ler(F.bcpOnline(op)); eq(r.linhas.map(l => [l.d, l.t, l.v, l.n]), bom, JSON.stringify(op)); eq(r.avisos, []); }
  const r = await ler(F.bcpOnline({ imagem: true })), t = r.relatorio(); eq([r.linhas, r.temTexto], [[], false]); eq(/1 páginas.*\nPágina 1: 595x842, rotação 0\. Letras: 0,.*Imagens: 1\./.test(t), true);
  const m = (await ler(F.pdf([[{ y: 50, cols: [[40, 'Maria Inventada 123456']] }]]))).relatorio(); eq([/Letras: 20.*Helvetica/.test(m), /Maria|123/.test(m)], [true, false]);
});
