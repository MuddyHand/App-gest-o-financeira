// Gera PDFs de extratos inventados, nos formatos dos três bancos. Nenhum dado é real.
const W = 595, H = 842, TAM = 8;
// Larguras aproximadas da Helvetica, só para alinhar valores à direita
const larg = s => [...s].reduce((a, c) => a + (/[.,\s]/.test(c) ? 0.278 : c === '-' ? 0.333 : 0.556), 0) * TAM;
const esc = s => s.replace(/[\\()]/g, '\\$&');

// virar: matriz aplicada à página; campo: o texto vai num campo de formulário; imagem: só desenhos, sem texto
function pdf(paginas, { virar = '', campo = false, imagem = false } = {}) {
  const obj = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', '<</Type/Font/Subtype/Type1/BaseFont/Courier/Encoding/WinAnsiEncoding>>'], kids = [];
  for (const linhas of paginas) {
    const c = linhas.flatMap(({ y, cols }) => cols.map(([x, s, dir, tc, fixa]) =>
      `${virar ? `q ${virar} cm ` : ''}BT /F${fixa ? 2 : 1} ${TAM} Tf ${tc || 0} Tc ${(dir ? x - larg(s) : x).toFixed(2)} ${H - y} Td (${esc(s)}) Tj ET${virar ? ' Q' : ''}`)).join('\n').replace(/[^]*/, t => t && (campo ? '' : imagem ? 'q 500 0 0 700 40 40 cm BI /W 1 /H 1 /BPC 8 /CS /G ID \x80 EI Q' : t));
    const anots = campo ? linhas.map(({ y, cols }) => `<</Type/Annot/Subtype/Widget/FT/Tx/T(c${y})/V(${esc(cols.map(x => x[1]).join(' '))})/Rect[40 ${H - y - 2} 560 ${H - y + 8}]>>`).join('') : '';
    obj.push(`<</Length ${Buffer.byteLength(c, 'latin1')}>>stream\n${c}\nendstream`);
    obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${obj.length} 0 R/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>${anots ? `/Annots[${anots}]` : ''}>>`);
    kids.push(`${obj.length} 0 R`);
  }
  obj[1] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.join(' ')}]>>`;
  let s = '%PDF-1.4\n'; const off = [];
  obj.forEach((o, i) => { off.push(Buffer.byteLength(s, 'latin1')); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(s, 'latin1');
  s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new Uint8Array(Buffer.from(s, 'latin1'));
}
const fmt = (c, mil, dec) => { const a = Math.abs(c); return (c < 0 ? '-' : '') + String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+$)/g, mil) + dec + String(a % 100).padStart(2, '0'); };
const pt = c => fmt(c, '.', ',');
const linhasDe = (y0, arr) => arr.map((cols, i) => ({ y: y0 + i * 13, cols }));

// [data, descrição, valor em cêntimos]
const MOV_CGD = [
  ['2026-12-02', 'COMPRA 4412 CONTINENTE LISBOA', -6482], ['2026-12-03', 'PAGAMENTO EDP COMERCIAL', -7150],
  ['2026-12-05', 'COMPRA 4412 PASTELARIA SOL', -240], ['2026-12-05', 'COMPRA 4412 PASTELARIA SOL', -240],
  ['2026-12-10', 'TRF PARA CONTA POUPANCA', -30000], ['2026-12-18', 'COMPRA 4412 ZXPTO LDA', -1999],
  ['2026-12-23', 'ORDENADO DEZEMBRO EMPRESA EXEMPLO', 145000], ['2026-12-28', 'REEMBOLSO WORTEN', 3999],
];
function cgd({ movs = MOV_CGD, inicial = 120000, desc = false, conta = '' } = {}) {
  let s = inicial;
  let l = movs.map(([d, n, v]) => { s += v; return [[40, d], [100, d], [160, n], [430, pt(v), 1], [540, pt(s), 1]]; });
  if (desc) l.reverse();
  return pdf([[
    { y: 40, cols: [[40, 'Caixa Geral de Depósitos, S.A.']] }, ...(conta ? [{ y: 50, cols: [[40, conta]] }] : []), { y: 60, cols: [[40, 'Consulta de movimentos 2026-12-01 a 2026-12-31']] },
    { y: 75, cols: [[40, 'Saldo contabilístico'], [540, pt(s) + ' EUR', 1]] },
    { y: 95, cols: [[40, 'Data Mov.'], [100, 'Data Valor'], [160, 'Descrição'], [410, 'Valor'], [470, 'Saldo Contabilístico']] },
    ...linhasDe(110, l), { y: 800, cols: [[40, 'Página 1 de 1 - emitido em 2027-01-01']] }]]);
}
function montepio({ movs = [['2026-12-01', 'IMPOSTO DO SELO', -20], ['2026-12-11', 'TRANSFERENCIA DE CONTA CGD', 30000], ['2026-12-12', 'DEB. DIRETO SEGURO AUTOMOVEL', -4210], ['2026-12-31', 'JUROS CREDORES', 105]] } = {}) {
  let s = 50000;
  const l = movs
    .map(([d, n, v]) => { s += v; return [[40, d], [100, d], [160, n], [430, pt(v), 1], [540, pt(s), 1]]; });
  return pdf([[{ y: 40, cols: [[40, 'Banco Montepio']] }, { y: 60, cols: [[40, 'Consulta de Movimentos']] },
    { y: 95, cols: [[40, 'Data Mov.'], [100, 'Data Valor'], [160, 'Descrição'], [390, 'Importância'], [500, 'Saldo Cont.']] }, ...linhasDe(110, l)]]);
}
// Extrato do cartão: cabeçalho em três alturas, datas sem ano e letras espaçadas. letras: cada letra é escrita à parte
const CARTAO = [['03/ 07', '01/ 07', 'UBER EATS LISBOA', 'NLD', '20 ,00', '', '20 ,00', ''], ['28/ 07', '28/ 07', 'PAGAMENTO EXTRATO ANTERIOR', '', '', '', '', '1.099 ,00'], ['05/ 08', '04/ 08', 'UBER EATS PORTO', 'NLD', '15 ,50', '', '15 ,50', ''],
  ['09/ 08', '08/ 08', 'QWERTY INVENTADA', 'USA', '17 ,25', '1 ,1500', '15 ,00', ''], ['12/ 08', '12/ 08', 'REEMBOLSO QWERTY INVENTADA', '', '5 ,00', '', '', '5 ,00']];
function cartao({ movs = CARTAO, letras = false, linha = false } = {}) {
  const X = [30, 95, 148, 320, 420, 480, 530, 575], P = 5.2, esp = s => letras ? s.replace(/(\d) ,/g, '$1,').replace('/ ', '/') : s;
  const col = (x, s, dir) => { const t = esp(s), x0 = dir ? x - t.length * P : x; return letras ? [...t].map((c, i) => [x0 + i * P, c]).filter(c => c[1] !== ' ') : [[dir ? x - larg(t) - t.length * 0.6 : x, t, 0, 0.6]]; };
  // Courier a 8 pontos: 4,8 por letra
  const inteira = m => { let t = ''; m.forEach((s, k) => { if (!s) return; const c = Math.round((X[k] - 30) / 4.8) - (k > 3 ? s.length : 0); t = t.padEnd(c) + s; }); return t; };
  return pdf([[{ y: 40, cols: [[30, 'Banco Montepio']] }, { y: 60, cols: [[30, 'Detalhe de Movimentos']] },
    { y: 80, cols: [[34, 'Data'], [95, 'Data'], [390, 'Moeda'], [450, 'Taxa'], [500, 'Débito'], [550, 'Crédito']] }, { y: 85, cols: [[170, 'Descrição'], [320, 'País']] }, { y: 90, cols: [[34, 'Mov.'], [95, 'Valor'], [388, 'Original'], [446, 'Câmbio'], [498, 'EUR(+)'], [548, 'EUR(-)']] },
    ...movs.map((m, i) => ({ y: 110 + i * 12, cols: linha ? [[30, inteira(m), 0, 0, 1]] : m.flatMap((s, k) => s ? col(X[k], s, k > 3) : []) })), { y: 300, cols: [[148, 'Total'], [530, '50,50', 1]] }]]);
}
const bcpV = c => fmt(c, ' ', '.');
function bcp({ errado = false } = {}) {
  let s = 5500000;
  const m = [['12.04', 'TRF DE PESSOA EXEMPLO', 1000], ['12.07', 'COMPRA 8811 PINGO DOCE PORTO', -3315], ['12.09', 'DD NETFLIX 123 456', -1199], ['12.15', 'CREDITO HABITACAO PRESTACAO', -51234], ['12.29', 'COMPRA 8811 GALP PORTO', -123456]];
  const l = m.map(([d, n, v], i) => { s += v; if (errado && i === 2) s -= 500; return [[40, d], [80, d], [120, n], [v < 0 ? 400 : 470, bcpV(Math.abs(v)), 1], [550, bcpV(s), 1]]; });
  const cab = y => [{ y, cols: [[40, 'DATA'], [80, 'DATA']] }, { y: y + 10, cols: [[40, 'LANC.'], [80, 'VALOR'], [120, 'DESCRITIVO'], [400, 'DEBITO', 1], [470, 'CREDITO', 1], [550, 'SALDO', 1]] }];
  return pdf([
    [{ y: 40, cols: [[40, 'EXTRATO COMBINADO'], [300, 'DE 2026/12/01 A 2026/12/31']] }, { y: 55, cols: [[40, 'BIC/SWIFT BCOMPTPL']] }, ...cab(80),
      { y: 105, cols: [[120, 'SALDO INICIAL'], [550, '55 000.00', 1]] }, ...linhasDe(118, l.slice(0, 3)), { y: 170, cols: [[120, 'A TRANSPORTAR'], [550, 'x']] }],
    [...cab(80), ...linhasDe(118, l.slice(3)), { y: 160, cols: [[120, 'SALDO FINAL'], [550, bcpV(s), 1]] }]]);
}
// Como o Montepio mostra online: mais recente primeiro, uma descrição vazia e texto com datas e valores fora da tabela
function montepioRecente({ nome = true } = {}) {
  const l = [['2026-12-30', 'TRF. 0000999', -1500, 98500], ['2026-12-30', '', -10000, 100000], ['2026-12-29', 'TRF. 0000998', 2000, 110000]]
    .map(([d, n, v, s]) => [[40, d], [172, d], [275, n || ' '], [520, pt(v), 1], [580, pt(s), 1]]);
  return pdf([[{ y: 30, cols: [[40, nome ? 'Banco Montepio' : 'Consulta']] }, { y: 45, cols: [[40, '2026-12-31 Saldo anterior do cartao'], [520, '777,00', 1]] }, { y: 60, cols: [[40, '2026-12-31'], [275, 'Limite de credito'], [520, '5.000,00', 1]] },
    { y: 95, cols: [[40, 'Data Mov.'], [172, 'Data Valor'], [300, 'Descrição'], [520, 'Importância', 1], [580, 'Saldo Cont.', 1]] }, ...linhasDe(110, l),
    { y: 300, cols: [[200, '2026-12-31 Total de juros'], [520, '12,00', 1]] }]]);
}
// Movimentos online do Millennium: cabeçalho em duas linhas, mais recente primeiro
function bcpOnline({ nome = true, ...op } = {}) {
  const l = [['30/12/2026', 'COMPRA 999 LIDL PORTO', -1500, 98500], ['30/12/2026', '', -10000, 100000], ['05/01/2026', 'TRF DE EXEMPLO', 110000, 110000]]
    .map(([d, n, v, s]) => [[20, d], [125, d], [195, n || '-'], [500, pt(v), 1], [560, pt(s), 1]]);
  return pdf([[{ y: 30, cols: [[20, nome ? 'Millennium bcp' : 'Movimentos']] }, { y: 90, cols: [[20, 'Data de']] }, { y: 95, cols: [[125, 'Data valor'], [195, 'Descrição'], [500, 'Montante', 1], [560, 'Saldo', 1]] }, { y: 100, cols: [[20, 'lançamento']] },
    ...linhasDe(115, l)]], op);
}
// Movimentos online da CGD: valores alinhados à esquerda, dois saldos, categoria e descrições em várias linhas
function cgdOnline({ nome = true } = {}) {
  const l = [['30-12-2026', '29-12-2026', ['LOJA', 'INVENTADA', 'DE TESTE'], -1415, 98585, ['COMPRAS']], ['30-12-2026', '28-12-2026', ['MOVEIS', 'EXEMPLO'], -102290, 100000, ['OUTRAS', 'DESPESAS']],
    ['23-12-2026', '23-12-2026', ['ORDENADO', 'EXEMPLO'], 150000, 202290, ['RECEITAS']], ['22-12-2026', '22-12-2026', ['CAFE'], -100, 52290, ['COMPRAS']]];
  const linhas = [];
  for (const [d, dv, n, v, s, c] of l) for (let i = 0; i < Math.max(n.length, c.length); i++)
    linhas.push({ cols: [...(i ? [] : [[10, d], [80, dv], [v < 0 ? 220 : 290, pt(Math.abs(v))], [426, pt(s), 1], [430, pt(s)]]), ...(n[i] ? [[150, n[i]]] : []), ...(c[i] ? [[500, c[i]]] : [])] });
  // Cada linha seguinte fica 11 pontos abaixo e cada movimento 30 abaixo do anterior
  let yy = 90; for (const x of linhas) { yy += x.cols.length > 4 ? 30 : 11; x.y = yy; }
  return pdf([[{ y: 30, cols: [[10, nome ? 'Caixa Geral de Depósitos' : 'Movimentos']] }, { y: 90, cols: [[10, 'Data mov.'], [80, 'Data valor'], [150, 'Descrição'], [220, 'Débito'], [290, 'Crédito'], [360, 'Saldo'], [430, 'Saldo'], [500, 'Categoria']] },
    { y: 100, cols: [[360, 'contabilístico'], [430, 'disponível']] }, ...linhas]]);
}
module.exports = { cartao, cgdOnline, bcpOnline, montepioRecente, cgd, montepio, bcp, pdf, MOV_CGD };
