const test = require('node:test'), eq = require('node:assert/strict').deepEqual;
require('../app/logica.js'); require('../app/extratos.js');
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
  eq(L.acharProprias(ms), ['1', '2']);
  eq(L.totais(ms.map(m => ({ ...m, c: L.PROPRIAS }))), { rec: 0, des: 0, cats: {}, catsR: {} });
});

test('relatório não deixa passar nomes nem números', async () => {
  const linhas = await X.linhasDoPdf(F.bcp(), pdfjs), r = X.mascarar(linhas).replace(/^p\d+ y-?\d+ \|/gm, '').replace(/\[-?\d+--?\d+\]/g, '');
  eq(/[0-8]|PESSOA|NETFLIX|GALP|HABITACAO/.test(r), false); eq(/SALDO INICIAL/.test(r) && /DEBITO/.test(r), true);
});
test('ficheiro de dados: grava, recupera a versão anterior e não esconde uma perda', () => {
  const fs = require('fs'), path = require('path'), d = fs.mkdtempSync(path.join(require('os').tmpdir(), 'gf-')), k = require('../disco.js').criarDisco(d);
  eq(k.ler(), '{}'); k.gravar('{"a":1}'); k.gravar('{"a":2}'); eq(k.ler(), '{"a":2}');
  fs.writeFileSync(path.join(d, 'dados.json'), '{"a'); eq(k.ler(), '{"a":1}');
  fs.writeFileSync(path.join(d, 'dados.json'), 'x'); fs.writeFileSync(path.join(d, 'dados-anterior.json'), ''); require('node:assert').throws(() => k.ler());
  fs.rmSync(d, { recursive: true });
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
