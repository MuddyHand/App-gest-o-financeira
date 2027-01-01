// Dados inventados para experimentar a app sem guardar nada.
globalThis.dadosExemplo = (hoje) => {
  const { somaMes, criarAdivinho } = globalThis.Logica, renda = { t: 'd', k: 'TRF RENDA CASA', o: 'TRF RENDA CASA', n: 'Renda de casa', c: 'casa', s: 1 }, g = criarAdivinho([{ id: 'e1', ...renda }]), docs = { dic: { r: { e1: renda } }, cats: { c: { _total: { l: 145000 }, super: { l: 28000 }, rest: { l: 9000 } } }, imports: { i: {} }, subs: { z: { sub1: { n: 'Renda', c: 'casa' }, sub2: { n: 'Eletricidade', c: 'casa' }, sub3: { n: 'Internet e telefone', c: 'casa' } } } };
  const base = [[1, 'd', 65000, 'TRF RENDA CASA', 'CGD'], [3, 'd', 7240, 'DD EDP COMERCIAL', 'CGD'], [4, 'd', 6418, 'COMPRA CONTINENTE LISBOA', 'CGD'], [6, 'd', 4000, 'COMPRA NAVEGANTE METRO', 'Millennium bcp'],
    [8, 'd', 1199, 'DD NETFLIX', 'Millennium bcp'], [9, 'd', 2350, 'COMPRA RESTAURANTE O PATIO', 'CGD'], [12, 'd', 8125, 'COMPRA PINGO DOCE ALVALADE', 'CGD'], [14, 'd', 3890, 'DD VODAFONE PORTUGAL', 'CGD'],
    [17, 'd', 1845, 'COMPRA FARMACIA CENTRAL', 'Banco Montepio'], [19, 'd', 5230, 'COMPRA MERCADONA', 'Banco Montepio'], [20, 'd', 4575, 'COMPRA RESTAURANTE MARISOL', 'CGD'], [22, 'd', 2700, 'COMPRA QWERTY LDA', 'Millennium bcp'], [23, 'r', 148000, 'ORDENADO EMPRESA EXEMPLO', 'CGD'], [27, 'd', 3390, 'COMPRA CONTINENTE ONLINE', 'CGD']];
  const ym = globalThis.Logica.iso(hoje).slice(0, 7);
  for (let k = 6; k >= 1; k--) {
    const mes = somaMes(ym, -k), movs = {};
    base.forEach(([dia, t, v, n, b], i) => {
      const d = `${mes}-${String(dia).padStart(2, '0')}`, x = i === 0 || i === 12 || i === 4 ? v : Math.round(v * (0.78 + ((i * 7 + k * 5) % 9) / 18));
      movs['e' + i] = { d, od: d, t, v: x, n: g(n, t).n || n, o: n, b, c: g(n, t).c, sc: { 0: 'sub1', 1: 'sub2', 7: 'sub3' }[i] || '', a: g(n, t).e ? 2 : 1, g: '' };
    });
    if (k === 3) movs.e90 = { d: mes + '-15', od: mes + '-15', t: 'd', v: 42900, n: 'COMPRA WORTEN FRIGORIFICO', o: 'COMPRA WORTEN', b: 'CGD', c: 'compras', a: 1, g: '' };
    docs['m' + mes] = { movs };
  }
  const u = somaMes(ym, -1) + '-28';
  docs.imports.i = { e1: { f: 'exemplo-cgd.pdf', b: 'CGD', q: 9, em: u, s: 184230, sd: u }, e2: { f: 'exemplo-montepio.pdf', b: 'Banco Montepio', q: 2, em: u, s: 51260, sd: u }, e3: { f: 'exemplo-bcp.pdf', b: 'Millennium bcp', q: 3, em: u, s: 32018, sd: u } };
  const ano = ym.slice(0, 4);
  docs.objs = { o: { m: { v: 0, pc: 2000 }, ['a' + ano]: { v: 0, pc: 2000 } } };
  docs.alertas = { a: { a1: { alvo: 'c:rest', p: 'm', u: 'e', v: 6000 }, a2: { alvo: 'g:vida', p: 'm', u: 'r', v: 1000 }, a3: { alvo: 't', p: 'a', u: 'o', v: 9000 } } }; docs.cats.c._total.oa = 1600000;
  const div = (k, n, cor, b, i, cur = 'EUR', fx = 1) => ({ n, cor, d: somaMes(ym, -k) + '-15', b, i, cur, fx });
  docs.inv = { d: { d1: div(1, 'Ação Exemplo', 'Corretora B', 640, 96, 'USD', 1.1), d2: div(4, 'Ação Exemplo', 'Corretora B', 620, 93, 'USD', 1.09), d3: div(2, 'Banco Imaginário', 'Corretora B', 2400, 672), d4: div(7, 'Energia de Teste', 'Corretora B', 1480, 414), d5: div(3, 'Seguros Faz de Conta', 'Corretora A', 900, 252) }, f: { USD: { p: 1.1, d: u } }, p: { i1: { n: 'ETF Mundo Exemplo', q: 12500000, cor: 'Corretora A', cur: 'EUR', pm: 104.2, pd: u, inv: 118000, cod: 'MUNDO', set: 'ETF' }, i2: { n: 'Ação Exemplo', q: 8000000, cor: 'Corretora B', cur: 'USD', pm: 55.5, pd: u, inv: 43000, cod: 'EXMP', set: 'Tecnologia' },
    ...Object.fromEntries([['Chips Inventados', 'CHIP', 'Tecnologia', 3, 210, 120], ['Nuvem Fictícia', 'NUVM', 'Tecnologia', 4, 90, 88], ['Banco Imaginário', 'BIMG', 'Finanças', 60, 7.1, 6.8], ['Seguros Faz de Conta', 'SFDC', 'Finanças', 10, 21, 23.5], ['Energia de Teste', 'ENTE', 'Energia', 40, 9.3, 9.55], ['Farmácia Modelo', 'FMOD', 'Saúde', 5, 62, 61.8], ['Loja Exemplo', 'LOJA', 'Consumo', 6, 33, 0]].map(([n, cod, set, q, pm, pc], i) => ['j' + i, { n, cod, set, q: q * 1e6, pm, pc, inv: 0, pd: u, cur: 'EUR', cor: i % 2 ? 'Corretora A' : 'Corretora B' }])) } };
  return docs;
};
