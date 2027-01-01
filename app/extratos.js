/* Leitura de extratos bancários em PDF. Tudo acontece no dispositivo: o ficheiro não é enviado.
   Em vez de um modelo fixo por banco, lê linhas "data [data valor] descrição valor [saldo]" e
   usa o saldo para confirmar cada valor e sinal. Formatos considerados:
   - CGD: DD-MM-AAAA, 1.234,56, colunas débito/crédito sem sinal, dois saldos, categoria e descrição em várias linhas;
     também AAAA-MM-DD com débitos com "-"
   - Banco Montepio: AAAA-MM-DD, 1.234,56, débitos com "-"
   - Millennium bcp (movimentos online): DD/MM/AAAA, 1.234,56, débitos com "-" na coluna Montante
   - Millennium bcp (extrato combinado): MM.DD, 1 234.56, colunas débito/crédito sem sinal */
(() => {
  const { norm, valida } = globalThis.Logica;
  const MESES = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
  const p2 = n => String(n).padStart(2, '0');

  // ---- PDF -> linhas de texto com posições ----
  async function linhasDoPdf(bytes, pdfjs) {
    const tarefa = pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, verbosity: 0 });
    const pdf = await tarefa.promise, linhas = [];
    try {
      for (let p = 1; p <= pdf.numPages; p++) {
        const { items } = await (await pdf.getPage(p)).getTextContent();
        const its = items.filter(i => i.str?.trim()).map(i => ({
          s: i.str, x: i.transform[4], x2: i.transform[4] + i.width, y: i.transform[5], h: Math.abs(i.transform[3]) || 8,
        })).sort((a, b) => b.y - a.y || a.x - b.x);
        let atual = null;
        for (const i of its) {
          if (!atual || Math.abs(atual.y - i.y) > Math.min(atual.h, i.h) * 0.45) linhas.push(atual = { y: i.y, h: i.h, p, itens: [] });
          atual.itens.push(i);
        }
      }
    } finally { await tarefa.destroy(); }
    return linhas.map(montar);
  }

  // Junta os pedaços de uma linha e guarda onde cada letra cai na página
  function montar(l) {
    let t = ''; const pos = [];
    for (const i of [...l.itens].sort((a, b) => a.x - b.x)) {
      if (pos.length && i.x - pos[pos.length - 1] > l.h * 0.15 && !t.endsWith(' ')) { t += ' '; pos.push(i.x); }
      for (let k = 0; k < i.s.length; k++) { t += i.s[k] === '\u00a0' ? ' ' : i.s[k]; pos.push(i.x + (i.x2 - i.x) * (k + 1) / i.s.length); }
    }
    return { ...l, t, pos };
  }

  // ---- Valores ----
  const RE_VALOR = /(?<![\d.,])([-+\u2212\u2013]\s?)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d{1,3}(?:[ ,]\d{3})+\.\d{2}|\d+\.\d{2})(?![\d.,]*\d)\s?([-+](?=\s|$)|[DC](?=\s|$))?/g;
  const cent = s => Number(s.replace(/\D/g, ''));
  // Valores no fim da linha, da esquerda para a direita
  function valoresFinais(l, desde) {
    const v = []; let m; RE_VALOR.lastIndex = desde;
    while ((m = RE_VALOR.exec(l.t))) {
      const neg = /[-\u2212\u2013]/.test(m[1] || '') || m[3] === '-' || m[3] === 'D', pos = /\+/.test(m[1] || '') || m[3] === '+' || m[3] === 'C';
      const fim = m.index + m[0].length, fimNum = m.index + (m[1] || '').length + m[2].length;
      v.push({ i: m.index, fim, c: cent(m[2]), txt: m[2], sinal: neg ? -1 : pos ? 1 : 0, x0: l.pos[m.index] , x: l.pos[fimNum - 1] });
    }
    const r = []; let fim = l.t.length;
    while (v.length) {
      const u = v.pop();
      if (/[^\s€|]/.test(l.t.slice(u.fim, fim).replace(/EUR/gi, ''))) break;
      r.unshift(u); fim = u.i;
    }
    return r;
  }

  // Colunas do cabeçalho, com o início e o fim de cada título na página
  const coluna = (l, re) => {
    const m = re.exec(norm(l.t)); if (!m) return null;
    return { x0: l.pos[m.index], x: l.pos[m.index + m[0].length - 1] };
  };
  // Os valores podem estar alinhados ao início ou ao fim do título
  const distancia = (v, c) => Math.min(Math.abs(v.x0 - c.x0), Math.abs(v.x - c.x));

  // ---- Datas ----
  const RE_CHEIA = /(\d{4})[-/.](\d{2})[-/.](\d{2})|(\d{2})[-/.](\d{2})[-/.](\d{4})/g;
  const cheia = m => { const s = m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5]}-${m[4]}`; return valida(s) ? s : null; };
  const RE_INI = /^\s*(?:(\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}[-/.]\d{2}[-/.]\d{4})(?!\d)|(\d{1,2})[-/.](\d{1,2})(?![\d.,/-])|(\d{1,2})[ \-/.]?(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\.?(?:[ \-/.](\d{4}))?(?=\s))\s*/i;
  function dataInicial(t) {
    const m = RE_INI.exec(t); if (!m) return null;
    if (m[1]) { RE_CHEIA.lastIndex = 0; const d = cheia(RE_CHEIA.exec(m[1])); return d && { d, n: m[0].length }; }
    if (m[2]) return { curta: [+m[2], +m[3]], n: m[0].length };
    const mes = MESES[m[5].toUpperCase()];
    return m[6] ? { d: `${m[6]}-${p2(mes)}-${p2(m[4])}`, n: m[0].length } : { md: [mes, +m[4]], n: m[0].length };
  }

  // Período do extrato: serve para saber o ano das datas curtas
  function periodo(linhas) {
    const todas = [];
    for (const l of linhas) {
      const ds = [...l.t.matchAll(RE_CHEIA)].map(m => ({ d: cheia(m), i: m.index, f: m.index + m[0].length })).filter(x => x.d);
      for (let i = 1; i < ds.length; i++)
        if (/^\s*(A|ATE|-|\u2013|\/)\s*$/.test(norm(l.t.slice(ds[i - 1].f, ds[i].i))) && ds[i - 1].d <= ds[i].d) return [ds[i - 1].d, ds[i].d];
      todas.push(...ds.map(x => x.d));
    }
    todas.sort(); return todas.length ? [null, todas[todas.length - 1]] : null;
  }
  const comAno = ([mes, dia], per) => {
    const a = +per[1].slice(0, 4);
    for (const ano of [a, a - 1]) { const s = `${ano}-${p2(mes)}-${p2(dia)}`; if (valida(s) && s <= per[1]) return s; }
    return null;
  };

  // ---- Banco ----
  const procura = t =>
    /ACTIVO ?BANK|ACTVPTPL/.test(t) ? 'ActivoBank' :
    /CGDIPTPL|CAIXA GERAL DE DEPOSITOS|CAIXADIRECTA|PT50 ?0035/.test(t) ? 'CGD' :
    /MPIOPTPL|BANCO MONTEPIO|CAIXA ECONOMICA MONTEPIO|MONTEPIO GERAL|NET24|PT50 ?0036/.test(t) ? 'Banco Montepio' :
    /BCOMPTPL|MILLENNIUM|MILLENIUM|BANCO COMERCIAL PORTUGUES|PT50 ?0033/.test(t) ? 'Millennium bcp' : null;
  function banco(linhas, cabecalhos) {
    // Fora das linhas de movimentos, para uma transferência "para o Montepio" não enganar
    const t = linhas.filter(l => !dataInicial(l.t)).map(l => norm(l.t));
    return procura(t.slice(0, 40).join('\n')) || procura(t.join('\n')) || (
      /EXTRATO COMBINADO/.test(t.join('\n')) || cabecalhos.some(c => /LANC.*DESCRITIVO.*DEBITO|DATA VALOR DESCRICAO MONTANTE SALDO/.test(c)) ? 'Millennium bcp' :
      cabecalhos.some(c => /DESCRICAO DEBITO CREDITO SALDO.* CATEGORIA/.test(c)) ? 'CGD' :
      cabecalhos.some(c => /IMPORTANCIA.*SALDO CONT/.test(c)) ? 'Banco Montepio' : 'Outro banco');
  }

  // Cabeçalho da tabela de movimentos: "Data Mov. | Data Valor | Descrição | Importância | Saldo Cont."
  const eCabecalho = l => {
    const n = norm(l.t);
    return n.length < 160 && /DESCRICAO|DESCRITIVO/.test(n) && /IMPORTANCIA|MONTANTE|VALOR|MOVIMENTO|DEBITO|SALDO/.test(n) && !dataInicial(l.t) && !valoresFinais(l, 0).length;
  };

  // ---- Linhas -> movimentos ----
  // Só contam as linhas das tabelas de movimentos. O resto do extrato serve apenas para saber o banco e o ano.
  function interpretar(linhas) {
    const avisos = [], cabs = linhas.filter(eCabecalho).map(l => norm(l.t)), nomeBanco = banco(linhas, cabs), per = periodo(linhas);
    let tabela = cabs.length ? null : {}, colunas = null, seccao = 0, ultimo = null, abertura = null, fecho = null;
    const rows = [], aberturas = {};
    for (const lin of linhas) {
      let l = lin;
      if (eCabecalho(l)) tabela = { cat: coluna(l, /\bCATEGORIA\b/), saldos: (norm(l.t).match(/\bSALDO\b/g) || []).length };
      else if (tabela?.cat) {
        // A categoria do banco fica à direita dos valores e não faz parte da descrição
        const itens = l.itens.filter(i => i.x < tabela.cat.x0 - l.h);
        if (!itens.length) continue;
        if (itens.length < l.itens.length) l = montar({ ...l, itens });
      }
      const n = norm(l.t);
      if (lin === l && eCabecalho(l)) { colunas = null; ultimo = null; }
      if (!tabela) continue;
      // Cabeçalho com colunas separadas de débito e crédito
      const deb = /DEBITOS?\b/.exec(n), cre = /CREDITOS?\b/.exec(n), dt = dataInicial(l.t);
      if (!dt && deb && cre && n.length < 160 && !valoresFinais(l, 0).length) {
        colunas = { d: coluna(l, /DEBITOS?\b/), c: coluna(l, /CREDITOS?\b/) }; ultimo = null; continue;
      }
      if (/SALDO\b.{0,14}\b(INICIAL|ANTERIOR)/.test(n)) {
        const v = valoresFinais(l, 0).pop();
        if (v) { abertura = v.sinal < 0 ? -v.c : v.c; aberturas[++seccao] = abertura; }
        ultimo = null; continue;
      }
      if (/SALDO\b.{0,14}\bFINAL/.test(n)) { const v = valoresFinais(l, 0).pop(); if (v) fecho = { v: v.sinal < 0 ? -v.c : v.c, seccao }; ultimo = null; continue; }
      const vs = dt && valoresFinais(l, dt.n);
      if (dt && vs.length) {
        // Uma linha com data fora da coluna de datas não é da tabela
        const x0 = l.pos[l.t.search(/\S/)]; tabela.x ??= x0;
        if (cabs.length && Math.abs(x0 - tabela.x) > l.h * 2) { ultimo = null; continue; }
        let ini = dt.n; const dv = dataInicial(l.t.slice(ini)); if (dv) ini += dv.n;
        const desc = l.t.slice(ini, vs[0].i).replace(/\s+/g, ' ').replace(/[€|]/g, '').trim();
        if (/^(SALDO|TOTAL|A TRANSPORTAR|TRANSPORTE)\b/.test(norm(desc))) { ultimo = null; continue; }
        rows.push(ultimo = { saldos: tabela.saldos || 1, dt, vs, desc, seccao, colunas, y: l.y, h: l.h, p: l.p, x: l.pos[ini], cont: 0 });
      } else if (ultimo && !dt && ultimo.cont < (tabela.cat ? 6 : 2) && !/\d[.,]\d{2}\b/.test(l.t) && l.p === ultimo.p && ultimo.y - l.y < l.h * 1.9 * (ultimo.cont + 1)
        && Math.abs(l.pos[0] - ultimo.x) < l.h * 1.2 && !/PAGINA|SALDO|IBAN|TOTAL/.test(n)) {
        ultimo.desc += ' ' + l.t.trim(); ultimo.cont++;
      } else ultimo = null;
    }
    if (!rows.length) return { banco: nomeBanco, linhas: [], avisos: ['Não encontrei movimentos neste PDF.'], fiavel: false, saldo: null, temTexto: linhas.length > 3 };

    // Datas curtas: o Millennium usa MM.DD, a maioria DD.MM. Fica a leitura que cabe no período.
    const curtas = rows.filter(r => r.dt.curta);
    let mesPrimeiro = nomeBanco === 'Millennium bcp';
    if (curtas.length && per) {
      const cabem = mp => curtas.filter(r => {
        const [a, b] = r.dt.curta, s = comAno(mp ? [a, b] : [b, a], per);
        return s && globalThis.Logica.diaNum(s) >= globalThis.Logica.diaNum(per[0] || per[1]) - (per[0] ? 5 : 45);
      }).length;
      const mp = cabem(true), dp = cabem(false);
      if (mp !== dp) mesPrimeiro = mp > dp;
    }
    let semData = 0;
    for (const r of rows) {
      const { d, curta, md } = r.dt;
      r.d = d || (per && comAno(md || (mesPrimeiro ? curta : [curta[1], curta[0]]), per));
      if (!r.d) semData++;
    }
    if (semData) avisos.push(`${semData} ${semData === 1 ? 'linha ficou' : 'linhas ficaram'} de fora por não se perceber o ano ou o dia.`);
    const ok = rows.filter(r => r.d);

    // Valor e saldo. Com dois valores, o último é o saldo.
    for (const r of ok) {
      const comSaldo = r.vs.length >= 2;
      // Com saldo contabilístico e disponível, conta o primeiro
      const ns = r.vs.length > r.saldos ? r.saldos : 1;
      const s = comSaldo ? r.vs[r.vs.length - ns] : null, v = comSaldo ? r.vs[r.vs.length - ns - 1] : r.vs[0];
      r.saldo = s && (s.sinal < 0 ? -s.c : s.c);
      r.v = v; r.c = v.c;
      // "LOJA 12 345.00" pode ser 12 345,00 ou 345,00: o saldo decide
      r.alt = v.txt.includes(' ') ? v.txt.split(' ').map((_, i, a) => cent(a.slice(i).join(''))) : [v.c];
    }
    const passo = (de, para) => para.saldo - de.saldo;
    const bate = (r, dif) => r.alt.find(c => c === Math.abs(dif));
    let asc = 0, desc = 0;
    for (let i = 1; i < ok.length; i++) {
      const a = ok[i - 1], b = ok[i]; if (a.saldo == null || b.saldo == null || a.seccao !== b.seccao) continue;
      if (bate(b, passo(a, b)) != null) asc++;
      if (bate(a, passo(b, a)) != null) desc++;
    }
    const dir = desc > asc ? -1 : 1, haNeg = ok.some(r => r.v.sinal < 0);
    let falhas = 0, duvidas = 0;
    ok.forEach((r, i) => {
      const ant = ok[i - dir];
      let antes = ant && ant.seccao === r.seccao ? ant.saldo : dir > 0 ? aberturas[r.seccao] : undefined;
      let sinal = r.v.sinal;
      if (r.saldo != null && antes != null) {
        const dif = r.saldo - antes, c = bate(r, dif);
        if (c != null && dif !== 0) { r.c = c; sinal = Math.sign(dif); r.certo = true; } else if (r.c !== 0) { falhas++; r.falha = true; }
      }
      if (!sinal && r.colunas) sinal = distancia(r.v, r.colunas.d) < distancia(r.v, r.colunas.c) ? -1 : 1;
      if (!sinal && haNeg) sinal = 1;
      if (!sinal) { sinal = -1; r.duvida = true; duvidas++; }
      r.sinal = sinal;
    });
    const semSaldo = ok.filter(r => r.saldo == null).length;
    const comSaldo = ok.filter(r => r.saldo != null);
    const ult = comSaldo.length ? comSaldo[dir > 0 ? comSaldo.length - 1 : 0] : null;
    if (!cabs.length) avisos.push('Não reconheci o cabeçalho da tabela de movimentos.');
    if (falhas) avisos.push(`Em ${falhas} ${falhas === 1 ? 'linha, o saldo não bate' : 'linhas, o saldo não bate'} certo com o valor. Pode faltar algum movimento.`);
    if (duvidas) avisos.push(`Em ${duvidas} ${duvidas === 1 ? 'linha' : 'linhas'} não se percebe se é despesa ou receita.`);
    if (fecho && ult && ult.seccao === fecho.seccao && fecho.v !== ult.saldo) avisos.push('O saldo final do extrato não coincide com o último movimento lido.');
    if (semSaldo === ok.length) avisos.push('O extrato não traz o saldo em cada linha, por isso não deu para confirmar os valores.');
    return {
      banco: nomeBanco, avisos, fiavel: !avisos.length, temTexto: true,
      saldo: ult && { v: ult.saldo, d: ult.d },
      linhas: ok.filter(r => r.c > 0).map(r => ({ d: r.d, v: r.c, t: r.sinal < 0 ? 'd' : 'r', n: /[\p{L}\p{N}]/u.test(r.desc) ? r.desc : '', duvida: !!(r.duvida || r.falha) })),
    };
  }

  // ---- Relatório partilhável: só a forma do documento ----
  const FIXAS = new Set(('DATA DATAS MOV MOVIMENTO MOVIMENTOS VALOR VALORES LANC LANCAMENTO DESCRICAO DESCRITIVO IMPORTANCIA MONTANTE DEBITO DEBITOS CREDITO CREDITOS SALDO ' +
    'INICIAL ANTERIOR FINAL CONTABILISTICO CONT DISPONIVEL TRANSPORTAR TRANSPORTE TOTAL EXTRATO EXTRACTO COMBINADO INTEGRADO CONSULTA PERIODO PAGINA EUR CONTA DE DO DA A ATE').split(' '));
  const esconder = s => s.replace(/[\p{L}\p{M}]+|\p{N}/gu, w => /^\p{N}$/u.test(w) ? '9' : FIXAS.has(norm(w)) ? w : 'A'.repeat(Math.min(w.length, 12)));
  const mascarar = linhas => linhas.slice(0, 400).map(l => `p${l.p} y${Math.round(l.y)} | ` + [...l.itens].sort((a, b) => a.x - b.x).map(i =>
    `[${Math.round(i.x)}-${Math.round(i.x2)}] ` + esconder(i.s)).join('  ')).join('\n');

  globalThis.Extratos = { interpretar, linhasDoPdf, montar, mascarar, esconder, procurarBanco: procura, ler: async (bytes, pdfjs) => { const l = await linhasDoPdf(bytes, pdfjs); return { ...interpretar(l), relatorio: () => mascarar(l) }; } };
})();
