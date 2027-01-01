// Contas de poupança, tendências, alertas, saldos e investimentos, sem interface. Valores em cêntimos.
(() => {
  const L = globalThis.Logica, soma = a => a.reduce((x, y) => x + y, 0), media = a => a.length ? Math.round(soma(a) / a.length) : 0;
  const mediana = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  const OBRIGATORIAS = new Set(['casa', 'creditos', 'banco', 'saude']);
  const GRUPOS = { ess: 'Essenciais', vida: 'Estilo de vida', outros: 'Outras' };
  const GRUPO_DE = { super: 'ess', casa: 'ess', transp: 'ess', saude: 'ess', educ: 'ess', banco: 'ess', creditos: 'ess', rest: 'vida', lazer: 'vida', compras: 'vida', levant: 'outros', visa: 'outros', outd: 'outros' };

  /* Receitas que contam no mês seguinte: o ordenado entra no fim do mês e serve para o outro. regra: '' (não), '*' (todas) ou ids de
     categorias separados por vírgulas. Só muda o mês em que contam: d passa a ser o dia 1 do mês seguinte e dr guarda a data verdadeira. */
  const adia = (m, regra) => !!regra && m.t === 'r' && !m.pm && !L.neutra(m.c) && (regra === '*' || regra.split(',').includes(m.c));
  const contar = (movs, regra) => regra ? movs.map(m => adia(m, regra) ? { ...m, d: L.somaMes(m.d.slice(0, 7), 1) + '-01', dr: m.d } : m).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0) : movs;
  // Meses feitos com todas as receitas adiadas: o rendimento do mês corrente já entrou no anterior
  const adiados = new WeakSet();

  // {"2026-12": {rec, des, cats}}. Transferências entre contas próprias não contam.
  function porMes(movs, regra = '') {
    const r = {}; if (regra === '*') adiados.add(r);
    for (const m of contar(movs, regra)) {
      if (L.neutra(m.c)) continue;
      const x = r[m.d.slice(0, 7)] ??= { rec: 0, des: 0, cats: {} };
      if (m.t === 'r') x.rec += m.v; else { x.des += m.v; x.cats[m.c] = (x.cats[m.c] || 0) + m.v; }
    }
    return r;
  }
  // Meses com movimentos e já terminados
  const completos = (rm, agora) => Object.keys(rm).filter(m => m < agora).sort();
  // Com as receitas adiadas, o primeiro mês nunca as tem e não serve para saber quanto costuma entrar ou sobrar
  const comEntradas = (rm, agora) => { const v = completos(rm, agora); return adiados.has(rm) && v.length && !rm[v[0]].rec ? v.slice(1) : v; };

  /* Reparte o que falta de um objetivo anual pelos meses que restam, com mais peso nos meses em que costuma sobrar mais.
     O que se espera que sobre: o mesmo mês do ano anterior ou, sem ele, a mediana dos últimos seis meses. fixos: {"03": cêntimos}.
     Com pc (centésimos de %), o alvo é essa parte do rendimento de cada mês, somada, e o que falta reparte-se pelo rendimento. */
  function distribuir({ alvo, ano, rm, agora, fixos = {}, pc = 0 }) {
    const ult = comEntradas(rm, agora).slice(-6), base = mediana(ult.map(m => rm[m].rec - rm[m].des)), temHist = ult.length > 0;
    const meses = Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, '0'), m = `${ano}-${mm}`, antes = rm[`${ano - 1}-${mm}`], x = rm[m];
      return { m, mm, passado: m < agora, real: x ? x.rec - x.des : null, esperado: antes ? antes.rec - antes.des : temHist ? base : null, fixo: fixos[mm] ?? null, plano: 0, rend: rendimentoMes(rm, m, agora) };
    });
    if (pc) alvo = soma(meses.map(x => Math.round(x.rend.v * pc / 10000)));
    const resto = meses.filter(x => !x.passado), livres = resto.filter(x => x.fixo === null);
    const poupado = soma(meses.filter(x => x.passado).map(x => x.real || 0)), falta = Math.max(0, alvo - poupado);
    const repartir = Math.max(0, falta - soma(resto.map(x => x.fixo ?? 0)));
    for (const x of resto) if (x.fixo !== null) x.plano = x.fixo;
    if (livres.length) {
      const pesos = livres.map(x => pc ? x.rend.v : Math.max(0, x.esperado || 0)), tot = soma(pesos);
      // Euros inteiros; o que sobrar dos arredondamentos vai para os meses com mais folga
      livres.forEach((x, i) => x.plano = Math.floor(repartir * (tot ? pesos[i] / tot : 1 / livres.length) / 100) * 100);
      let sobra = repartir - soma(livres.map(x => x.plano)); const ordem = livres.map((x, i) => [pesos[i], x]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
      for (let i = 0; sobra >= 100; i = (i + 1) % ordem.length) { ordem[i].plano += 100; sobra -= 100; }
      ordem[0].plano += sobra;
    }
    return { alvo, rend: soma(meses.map(x => x.rend.v)), meses, poupado, falta, porRepartir: livres.length ? 0 : repartir, esperado: temHist ? soma(resto.map(x => Math.max(0, x.esperado || 0))) : null };
  }

  /* Evolução de cada categoria ou grupo: média dos últimos meses contra a dos anteriores. de(cat) diz a que linha pertence. */
  function tendencias(rm, agora, de, n = 12) {
    const ms = completos(rm, agora).slice(-n), linhas = new Map();
    ms.forEach((m, i) => { for (const [c, v] of Object.entries(rm[m].cats)) { const k = de(c); if (!k) continue; if (!linhas.has(k)) linhas.set(k, Array(ms.length).fill(0)); linhas.get(k)[i] += v; } });
    const r = Math.min(3, Math.floor(ms.length / 2));
    return { meses: ms, linhas: [...linhas].map(([id, vs]) => {
      const rec = media(vs.slice(-r || undefined)), ant = media(vs.slice(0, -r || undefined).slice(-6)), da = ms.length >= 4;
      return { id, vs, media: media(vs), recente: rec, antes: da ? ant : null, dif: da ? rec - ant : null, pct: da && ant ? Math.round((rec - ant) / ant * 100) : null };
    }).sort((a, b) => b.media - a.media) };
  }

  /* Sugestões calculadas dos próprios movimentos. As categorias obrigatórias ficam de fora.
     Cada categoria conta uma vez para a poupança possível (campo p, por mês). */
  function estrategias(movs, rm, agora, obrigatoria) {
    const t = tendencias(rm, agora, c => c === L.SEM || obrigatoria(c) ? '' : c), r = [], ms = t.meses; if (ms.length < 2) return r;
    // Uma compra grande num só mês não é uma tendência: têm de ter subido pelo menos dois dos últimos meses
    const subiu = t.linhas.filter(l => l.dif >= 500 && (l.pct === null || l.pct >= 10) && l.vs.slice(-3).filter(v => v > l.antes).length >= 2).sort((a, b) => b.dif - a.dif);
    for (const l of subiu.slice(0, 3)) r.push({ tipo: 'subiu', c: l.id, p: l.dif, de: l.antes, para: l.recente, pct: l.pct });
    for (const l of t.linhas.filter(l => !subiu.includes(l) && l.recente >= 3000 && l.vs.slice(-3).every(v => v > 0)).slice(0, 2)) r.push({ tipo: 'corte', c: l.id, p: Math.round(l.recente * 0.1 / 100) * 100, para: l.recente });
    const ult = ms.slice(-4), rep = new Map(), peq = new Map(), tres = ms.slice(-3);
    for (const m of movs) {
      if (m.t !== 'd' || m.c === L.SEM || L.neutra(m.c) || obrigatoria(m.c)) continue; const ym = m.d.slice(0, 7);
      if (ult.includes(ym) && !L.transferencia(m.o)) { const k = L.chave(m.o || m.n); if (k) rep.set(k, [...(rep.get(k) || []), m]); }
      if (tres.includes(ym) && m.v <= 1000) { const p = peq.get(m.c) || { q: 0, v: 0 }; p.q++; p.v += m.v; peq.set(m.c, p); }
    }
    const regulares = [...rep.values()].filter(v => { const q = new Set(v.map(m => m.d.slice(0, 7))).size, vs = v.map(m => m.v); return q >= 3 && v.length === q && Math.max(...vs) <= Math.min(...vs) * 1.1; })
      .map(v => v.reduce((a, b) => b.d > a.d ? b : a)).sort((a, b) => b.v - a.v);
    if (regulares.length) r.push({ tipo: 'regulares', p: 0, itens: regulares.slice(0, 5).map(m => ({ n: m.n, v: m.v })), ano: soma(regulares.map(m => m.v)) * 12 });
    for (const [c, p] of [...peq].filter(([, p]) => p.q / tres.length >= 8).sort((a, b) => b[1].v - a[1].v).slice(0, 1)) r.push({ tipo: 'pequenas', c, p: 0, q: Math.round(p.q / tres.length), mes: Math.round(p.v / tres.length) });
    return r;
  }

  // Rendimento de referência: média das entradas dos três últimos meses terminados, para o alerta não disparar antes de entrar o ordenado
  const rendimento = (rm, ym) => { const ms = comEntradas(rm, ym).slice(-3); return ms.length ? media(ms.map(m => rm[m].rec)) : rm[ym]?.rec || 0; };
  /* Rendimento de um mês. Enquanto não termina, vale a estimativa (o mesmo mês do ano anterior ou a média dos três últimos meses),
     a não ser que já tenha entrado mais do que isso. Devolve {v, est}: est diz se é estimativa. */
  function rendimentoMes(rm, ym, agora) {
    const real = rm[ym]?.rec || 0; if (ym < agora || (ym === agora && real && adiados.has(rm))) return { v: real, est: false };
    const e = rm[`${+ym.slice(0, 4) - 1}${ym.slice(4)}`]?.rec || (completos(rm, agora).length ? rendimento(rm, agora) : 0); return e > real ? { v: e, est: true } : { v: real, est: false };
  }
  // Objetivo mensal em euros: {v} ou {pc}, em centésimos de %
  function metaMes(o, rm, ym, agora) { const r = rendimentoMes(rm, ym, agora); return { v: o?.pc ? Math.round(r.v * o.pc / 10000) : o?.v || 0, rend: r.v, est: r.est }; }
  /* Alerta {alvo: 't' | 'c:id' | 'g:id', p: 'm'|'a', u: 'e' (euros) | 'r' (% do rendimento) | 'o' (% do orçamento anual), v}.
     v em cêntimos, ou em centésimas de ponto percentual. */
  function limiteAlerta(a, rm, ym, orcAnual) {
    if (a.u === 'e') return a.v;
    const base = a.u === 'o' ? orcAnual || 0 : rendimento(rm, ym) * (a.p === 'a' ? 12 : 1);
    return base ? Math.round(base * a.v / 10000) : null;
  }
  function avaliar(a, rm, ym, { orcAnual, grupoDe }) {
    const conta = c => a.alvo === 't' || a.alvo === 'c:' + c || (a.alvo[0] === 'g' && grupoDe(c) === a.alvo.slice(2));
    const ms = a.p === 'm' ? [ym] : Object.keys(rm).filter(m => m.startsWith(ym.slice(0, 4)) && m <= ym);
    const gasto = soma(ms.flatMap(m => Object.entries(rm[m]?.cats || {}).filter(([c]) => conta(c)).map(([, v]) => v))), limite = limiteAlerta(a, rm, ym, orcAnual), parte = limite ? gasto / limite : 0;
    return { ...a, gasto, limite, parte, estado: limite === null ? 'sem' : parte > 1 ? 'passou' : parte >= 0.8 ? 'perto' : 'ok' };
  }

  // Um movimento escrito à mão conta para a conta que o utilizador indicou (ct) até um extrato o confirmar (b).
  // Saldo por banco: o do extrato (ou o acertado à mão) mais recente, mais os movimentos desse banco que entraram depois
  function saldos(imports, mao, movs, contas = []) {
    const r = {};
    for (const i of imports) if (i.s != null && i.sd && (!r[i.b] || i.sd > r[i.b].d)) r[i.b] = { b: i.b, v: i.s, d: i.sd, de: 'extrato' };
    for (const m of mao) if (!r[m.b] || m.d >= r[m.b].d) r[m.b] = { b: m.b, v: m.v, d: m.d, de: 'mao' };
    for (const i of imports) r[i.b] ??= { b: i.b, v: null, d: '', de: '' };
    for (const i of imports) r[i.b].ext = true;
    for (const m of movs) if (!m.b && m.ct && !m.pm) r[m.ct] ??= { b: m.ct, v: null, d: '', de: '' };
    for (const b of contas) r[b] ??= { b, v: null, d: '', de: '' };
    for (const x of Object.values(r)) { x.depois = 0; if (x.v !== null) for (const m of movs) { if (m.pm) continue; const d = m.b && m.od || m.d; if ((m.b || m.ct) === x.b && d > x.d) { x.v += m.t === 'r' ? m.v : -m.v; x.depois++; if (d > (x.ate || '')) x.ate = d; } } }
    return Object.values(r).sort((a, b) => a.b.localeCompare(b.b, 'pt'));
  }

  // ---------- Investimentos ----------
  // Algumas bolsas cotam em cêntimos da moeda: Londres em pence (GBX)
  const SUB = { GBX: 'GBP', GBp: 'GBP', ZAC: 'ZAR', ILA: 'ILS' }, moeda = c => SUB[c] || c, divisor = c => SUB[c] ? 100 : 1;
  // Quantidades com até seis casas, guardadas em milionésimos
  function lerQuantidade(txt) { const s = String(txt).replace(/\s/g, '').replace(',', '.'); if (!/^\d{1,9}(\.\d{1,6})?$/.test(s)) return null; const q = Math.round(Number(s) * 1e6); return q > 0 ? q : null; }
  const lerPreco = txt => { const s = String(txt).replace(/[\s€]/g, '').replace(',', '.'); return /^\d{1,9}(\.\d{1,6})?$/.test(s) && Number(s) > 0 ? Number(s) : null; };
  // Valor em euros de uma posição, com o preço e o câmbio escritos à mão (1 EUR = p unidades da moeda). null sem câmbio.
  function valor(p, cambios) {
    const m = moeda(p.cur), f = m === 'EUR' ? { p: 1 } : cambios[m]; if (!f?.p) return { v: null, moeda: m };
    const v = Math.round(p.q / 1e6 * p.pm / divisor(p.cur) / f.p * 100);
    // Ganho face ao que investiu em euros ou, sem isso, face ao preço médio de compra (que não conta a variação do câmbio)
    const base = p.inv || (p.pc ? Math.round(v * p.pc / p.pm) : 0);
    return { v, moeda: m, dc: f.d || '', base, ganho: base ? v - base : null };
  }

  // Dividendo {n, cor, d, b, i, cur, fx}: bruto e imposto em centésimos da moeda, com o câmbio do dia em que foi pago. Devolve euros.
  function dividendo(x) { const f = divisor(x.cur) * (moeda(x.cur) === 'EUR' ? 1 : x.fx), b = Math.round(x.b / f), i = Math.round(x.i / f); return { b, i, l: b - i }; }
  /* Totais de um ano, por mês e por título. O rendimento (rend) são os dividendos líquidos dos últimos 12 meses sobre o que está investido,
     e só existe para títulos que ainda tem e de que se sabe o investimento. */
  function dividendos(divs, pos, cambios, ano, hoje) {
    const ha1 = `${+hoje.slice(0, 4) - 1}${hoje.slice(4)}`, base = {}; for (const p of pos) { const v = valor(p, cambios).base; base[p.n] = v && base[p.n] !== 0 ? (base[p.n] || 0) + v : 0; } // 0: falta o investimento numa das corretoras
    const r = { b: 0, i: 0, l: 0, meses: Array(12).fill(0), total: 0, u12: 0, titulos: {} }; let u12b = 0;
    for (const x of divs) {
      const e = dividendo(x), t = r.titulos[x.n] ??= { n: x.n, ano: 0, total: 0, u12: 0 }; r.total += e.l; t.total += e.l;
      if (x.d.startsWith(String(ano))) { r.b += e.b; r.i += e.i; r.l += e.l; r.meses[+x.d.slice(5, 7) - 1] += e.l; t.ano += e.l; }
      if (x.d > ha1 && x.d <= hoje) { r.u12 += e.l; t.u12 += e.l; if (base[x.n]) u12b += e.l; }
    }
    const pct = (v, b) => b ? Math.round(v / b * 10000) / 100 : null, tb = soma(Object.values(base));
    r.titulos = Object.values(r.titulos).map(t => ({ ...t, rend: pct(t.u12, base[t.n]) })).sort((a, b) => b.ano - a.ano || b.total - a.total); r.rend = divs.length ? pct(u12b, tb) : null; return r;
  }

  /* Mapa de calor: reparte o retângulo por blocos com área proporcional ao valor, o mais quadrados possível
     (treemap "squarified"). itens: [{v, ...}], devolve os mesmos com x, y, w, h. */
  function mapa(itens, W, H) {
    const tot = soma(itens.map(i => i.v)); if (!tot || W <= 0 || H <= 0) return [];
    const fila = itens.filter(i => i.v > 0).sort((a, b) => b.v - a.v).map(i => ({ ...i, a: i.v / tot * W * H })), r = []; let x = 0, y = 0, w = W, h = H;
    const pior = (l, lado) => { const s = soma(l.map(i => i.a)); return Math.max(...l.map(i => Math.max(lado * lado * i.a / (s * s), s * s / (lado * lado * i.a)))); };
    while (fila.length) {
      const lado = Math.min(w, h), l = [fila.shift()]; while (fila.length && pior([...l, fila[0]], lado) <= pior(l, lado)) l.push(fila.shift());
      const s = soma(l.map(i => i.a)), g = s / lado; let p = 0;
      for (const { a, ...i } of l) { const c = a / g; r.push(w >= h ? { ...i, x, y: y + p, w: g, h: c } : { ...i, x: x + p, y, w: c, h: g }); p += c; }
      if (w >= h) { x += g; w = Math.max(0, w - g); } else { y += g; h = Math.max(0, h - g); }
      if (w <= 0 || h <= 0) break;
    }
    return r;
  }

  globalThis.Planos = { adia, contar, comEntradas, OBRIGATORIAS, GRUPOS, GRUPO_DE, porMes, completos, distribuir, rendimentoMes, metaMes, tendencias, estrategias, rendimento, limiteAlerta, avaliar, saldos, moeda, lerQuantidade, lerPreco, valor, dividendo, dividendos, mapa };
})();
