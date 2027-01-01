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
        const pag = await pdf.getPage(p); let { items } = await pag.getTextContent(); items = items.filter(i => i.str?.trim());
        // Página quase sem texto: pode estar em campos de formulário ou em notas por cima dela
        if (items.length < 5) for (const a of await pag.getAnnotations().catch(() => [])) {
          const t = typeof a.fieldValue === 'string' && a.fieldValue || a.contentsObj?.str || '', [x, y, x2, y2] = a.rect, ls = a.subtype === 'Widget' || a.subtype === 'FreeText' ? t.split(/\r\n|\r|\n/) : [], h = (y2 - y) / (ls.length || 1);
          ls.forEach((s, k) => { if (s.trim()) items.push({ str: s, width: x2 - x, transform: [h * 0.8, 0, 0, h * 0.8, x, y2 - h * (k + 0.8)] }); });
        }
        // Texto deitado ou ao contrário: roda as coordenadas conforme o sentido da maioria
        const votos = [0, 0, 0, 0], sentido = ([a, b]) => Math.abs(a) >= Math.abs(b) ? a >= 0 ? 0 : 2 : b > 0 ? 1 : 3; items.forEach(i => votos[sentido(i.transform)] += i.str.length);
        const g = votos.indexOf(Math.max(...votos)), roda = (x, y) => [[x, y], [y, -x], [-x, -y], [-y, x]][g];
        const its = items.filter(i => sentido(i.transform) === g).map(i => {
          const [x, y] = roda(i.transform[4], i.transform[5]); return { s: i.str, x, x2: x + i.width, y, h: Math.hypot(i.transform[2], i.transform[3]) || 8 };
        }).sort((a, b) => b.y - a.y || a.x - b.x);
        let atual = null;
        for (const i of its) {
          if (!atual || Math.abs(atual.y - i.y) > Math.min(atual.h, i.h) * 0.45) linhas.push(atual = { y: i.y, h: i.h, p, itens: [] });
          atual.itens.push(i);
        }
      }
    } finally { await tarefa.destroy(); }
    return linhas.map(montar);
  }

  /* Dados técnicos de um PDF que não se conseguiu ler, sem nada do que lá está escrito: programa que o criou, e por página o tamanho,
     a rotação, as letras, as imagens, os desenhos, os tipos de letra e as anotações. */
  const OPS = { setFont: 37, showText: 44, imagens: [83, 84, 85, 86, 87, 88, 89], constructPath: 91 }; // Códigos do pdf.js 4.10.38, que vem na app
  async function tecnico(bytes, pdfjs) {
    const tarefa = pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true, verbosity: 0 }), r = [];
    try {
      const pdf = await tarefa.promise, { info } = await pdf.getMetadata().catch(() => ({ info: {} })), limpa = s => String(s || 'não diz').replace(/\S*@\S*|[\\/]\S*|\d{5,}/g, '…').slice(0, 80);
      r.push(`PDF ${info.PDFFormatVersion || ''}, ${pdf.numPages} páginas. Programa: ${limpa(info.Creator)}. Gerado por: ${limpa(info.Producer)}. Formulário: ${info.IsXFAPresent ? 'XFA' : info.IsAcroFormPresent ? 'sim' : 'não'}.`);
      for (let p = 1; p <= Math.min(pdf.numPages, 5); p++) {
        const pag = await pdf.getPage(p), { items } = await pag.getTextContent(), ops = await pag.getOperatorList(), an = await pag.getAnnotations().catch(() => []), n = (...v) => ops.fnArray.filter(f => v.includes(f)).length, v = pag.getViewport({ scale: 1 }), t = items.map(i => i.str).join('');
        const fontes = [...new Set(ops.fnArray.flatMap((f, i) => f === OPS.setFont ? [ops.argsArray[i][0]] : []))].map(f => { try { const x = pag.commonObjs.get(f); return `${limpa(x.name)} (${x.type || '?'})`; } catch { return '?'; } });
        r.push(`Página ${p}: ${Math.round(v.width)}x${Math.round(v.height)}, rotação ${pag.rotate}. Letras: ${t.replace(/\s/g, '').length}, estranhas: ${(t.match(/[\u0000-\u001f\ue000-\uf8ff\ufffd]/g) || []).length}, pedaços: ${items.length}. Imagens: ${n(...OPS.imagens)}. Desenhos: ${n(OPS.constructPath)}. Textos: ${n(OPS.showText)}. Tipos de letra: ${fontes.join(', ') || 'nenhum'}. Anotações: ${[...new Set(an.map(a => a.subtype))].join(', ') || 'nenhuma'}.`);
      }
    } catch (e) { r.push(`Erro ao analisar: ${e?.name || '?'}`); } finally { await tarefa.destroy(); }
    return r.join('\n');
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
    const resto = linhas.filter(l => !dataInicial(l.t)).map(l => l.t), deConta = { num: globalThis.Logica.numeroConta(resto), outra: globalThis.Logica.outraConta(resto.slice(0, 25)) };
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
      ...deConta, banco: nomeBanco, avisos, fiavel: !avisos.length, temTexto: true,
      saldo: ult && { v: ult.saldo, d: ult.d },
      linhas: ok.filter(r => r.c > 0).map(r => ({ d: r.d, v: r.c, t: r.sinal < 0 ? 'd' : 'r', n: /[\p{L}\p{N}]/u.test(r.desc) ? r.desc : '', duvida: !!(r.duvida || r.falha) })),
    };
  }

  /* ---- Extrato do cartão de crédito (Banco Montepio) ----
     Data Mov. | Data Valor | Descrição | País | Moeda Original | Taxa Câmbio | Débito EUR(+) | Crédito EUR(-), com o cabeçalho em
     várias alturas, datas DD/MM sem ano e letras muito espaçadas. Por isso lê letra a letra, pela posição, e não conta com os espaços.
     Débito é compra; crédito é pagamento ou reembolso. Só contam as colunas em euros. */
  const letras = l => [...l.itens].sort((a, b) => a.x - b.x).flatMap((i, k) => [...i.s].map((s, n, t) => ({ s: s === '\u00a0' ? ' ' : s, k, x: i.x + (i.x2 - i.x) * n / t.length, x2: i.x + (i.x2 - i.x) * (n + 1) / t.length }))), semEspacos = ls => ls.filter(c => c.s.trim());
  const procuraPalavra = (ls, re) => { const c = semEspacos(ls), m = re.exec(c.map(x => norm(x.s)[0] || x.s).join('')); return m && { x: c[m.index].x, x2: c[m.index + m[0].length - 1].x2 }; };
  /* Letras todas à mesma distância, com folga entre elas: o leitor de PDF vê espaços onde não há ("LI SBOA"). Se as larguras
     seguirem mesmo um passo fixo, largura = passo x letras - c, dá para saber quantos espaços cabem em cada pedaço. */
  function passoFixo(itens, descricoes) {
    const todos = itens.map(i => ({ s: i.s.trim(), n: i.s.trim().length, w: i.x2 - i.x, h: i.h })).filter(i => i.n > 1), v = todos.filter(i => !/\s/.test(i.s)); if (v.length < 4) return null;
    const reta = v => { const mn = v.reduce((a, i) => a + i.n, 0) / v.length, mw = v.reduce((a, i) => a + i.w, 0) / v.length, q = v.reduce((a, i) => a + (i.n - mn) ** 2, 0), p = v.reduce((a, i) => a + (i.n - mn) * (i.w - mw), 0) / q; return { p, c: p * mn - mw }; };
    let r = reta(v); const serve = () => r.p > v[0].h * 0.3 && r.p < v[0].h * 1.3 && v.every(i => Math.abs(r.p * i.n - r.c - i.w) < r.p * 0.5); if (!serve()) return null;
    // Os inícios dos pedaços de uma descrição estão a um número certo de letras uns dos outros: isso afina o passo
    const d = descricoes.flatMap(l => l.slice(1).map((x, i) => x.x - l[i].x)); let melhor = Infinity; const p0 = r.p;
    if (d.length) for (let p = p0 * 0.9; p <= p0 * 1.1; p += p0 * 0.001) { const e = d.reduce((a, x) => a + Math.abs(x / p - Math.round(x / p)), 0); if (e < melhor - 1e-6) { melhor = e; r = { p, c: v.reduce((a, i) => a + p * i.n - i.w, 0) / v.length }; } }
    return serve() ? r : null;
  }
  function juntarPalavras(itens, passo) {
    let t = '', a = null;
    for (const i of itens.filter(x => x.s.trim())) {
      const x = { ...i, s: i.s.replace(/\u00a0/g, ' ').trim() };
      if (passo) {
        const cabem = Math.round((x.x2 - x.x + passo.c) / passo.p); let sobra = x.s.length - cabem;
        // Saem primeiro os espaços junto de letras estreitas
        for (const re of [/([Iil1jtf.,:;'!|()/-]) (?=\S)/, / (?=[Iil1jtf.,:;'!|()/-])/, / /]) while (sobra > 0 && re.test(x.s)) { x.s = x.s.replace(re, (_, k) => typeof k === 'string' ? k : ''); sobra--; }
        x.fim = x.x + Math.max(cabem, 1) * passo.p;
      }
      t += (a && (passo ? x.x - a.fim > passo.p * 0.5 : x.x - a.x2 > x.h * 0.15) ? ' ' : '') + x.s; a = x;
    }
    const partes = t.split(/ {2,}/), soltas = t.split(' ').filter(Boolean); // "U B E R   E A T S"
    return (partes.length > 1 && soltas.filter(p => p.length === 1).length > soltas.length * 0.7 ? partes.map(p => p.replace(/ /g, '')).join(' ') : t).replace(/\s+/g, ' ').trim();
  }
  // Uma linha inteira pode vir num só pedaço: separa-a onde há dois espaços ou mais, e logo a seguir às datas
  function pedacos(ls, inicio) {
    const r = []; let a = null, vazio = 0;
    for (const x of ls) { if (!x.s.trim()) { vazio++; continue; } const nova = !a || a.k !== x.k || vazio > 1 || (a.x2 <= inicio && x.x >= inicio - 0.5); if (nova) r.push(a = { s: x.s, x: x.x, x2: x.x2, k: x.k }); else { a.s += ' '.repeat(vazio) + x.s; a.x2 = x.x2; } vazio = 0; }
    return r;
  }
  // pago: {d} do pagamento na conta, para saber o ano. Devolve null se não for um extrato de cartão
  function interpretarCartao(linhas, pago) {
    const INI = /^\d{2}[/.-] ?\d{2}/;
    let col = null; const rows = []; let semData = 0, semValor = 0, achou = false;
    for (let n = 0; n < linhas.length; n++) {
      const l = linhas[n], ls = letras(l), deb = procuraPalavra(ls, /DEBITO/), cre = procuraPalavra(ls, /CREDITO/);
      if (deb && cre) {
        const perto = linhas.filter(x => x.p === l.p && Math.abs(x.y - l.y) < l.h * 3).map(letras), acha = re => perto.map(x => procuraPalavra(x, re)).find(Boolean);
        const desc = acha(/DESCRICAO/), pais = acha(/PAIS/), moeda = acha(/MOEDA/), taxa = acha(/TAXA|CAMBIO/), centro = a => (a.x + a.x2) / 2;
        if (desc && pais && moeda && desc.x < pais.x && pais.x < moeda.x && moeda.x < deb.x && deb.x < cre.x) { achou = true; col = { pais: pais.x - l.h * 0.5, zonas: [['m', moeda], ['t', taxa], ['d', deb], ['c', cre]].filter(z => z[1]).map(([k, z]) => [k, centro(z)]) }; }
        continue;
      }
      if (!col) continue;
      const c = semEspacos(ls), m = /^(\d{2})[/.-](\d{2})(?:(\d{2})[/.-](\d{2}))?/.exec(c.map(x => x.s).join('')); if (!m) continue;
      const inicio = c[m[0].length - 1].x2;
      // Cada valor vai para a coluna mais próxima do seu centro
      const grupos = []; for (const x of c) if (x.x > col.pais) { const g = grupos.at(-1); if (g && x.x - g.x2 < l.h) { g.s += x.s; g.x2 = x.x2; } else grupos.push({ s: x.s, x: x.x, x2: x.x2 }); }
      const zona = k => grupos.filter(g => col.zonas.reduce((a, z) => Math.abs(z[1] - (g.x + g.x2) / 2) < Math.abs(a[1] - (g.x + g.x2) / 2) ? z : a)[0] === k).map(g => g.s).filter(x => /\d/.test(x)).join('');
      const num = s => { const k = /^([-+\u2212]?)(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})([-+]?)$/.exec(s); return k ? (k[1] && k[1] !== '+' || k[4] === '-' ? -1 : 1) * Number(k[2].replace(/\./g, '') + k[3]) : null; };
      const sd = zona('d'), sc = zona('c'), vd = num(sd), vc = num(sc); if (!sd && !sc) continue;
      if ((sd && vd === null) || (sc && vc === null)) { semValor++; continue; }
      const d = pago && comAno([+m[2], +m[1]], [null, pago.d]); if (pago && !d) { semData++; continue; }
      const v = (vd || 0) - (vc || 0); if (!v) continue;
      rows.push({ d, v: Math.abs(v), t: v > 0 ? 'd' : 'r', ped: pedacos(ls, inicio).filter(x => x.x >= inicio - 0.5 && x.x < col.pais).map(x => ({ ...x, h: l.h })), duvida: false });
    }
    if (!achou) return null;
    const passo = passoFixo(linhas.filter(l => INI.test(l.t.trim())).flatMap(l => l.itens), rows.map(r => r.ped)); for (const r of rows) { r.n = juntarPalavras(r.ped, passo); delete r.ped; }
    const avisos = [], fora = (n, o) => n && avisos.push(`${n} ${n === 1 ? 'linha ficou' : 'linhas ficaram'} de fora por não se perceber ${o}.`); fora(semData, 'a data'); fora(semValor, 'o valor');
    return { cartao: true, banco: 'Banco Montepio', linhas: rows, avisos, fiavel: !avisos.length, saldo: null, temTexto: true };
  }

  // ---- Relatório partilhável: só a forma do documento ----
  const FIXAS = new Set(('DATA DATAS MOV MOVIMENTO MOVIMENTOS VALOR VALORES LANC LANCAMENTO DESCRICAO DESCRITIVO IMPORTANCIA MONTANTE DEBITO DEBITOS CREDITO CREDITOS SALDO ' +
    'INICIAL ANTERIOR FINAL CONTABILISTICO CONT DISPONIVEL TRANSPORTAR TRANSPORTE TOTAL EXTRATO EXTRACTO COMBINADO INTEGRADO CONSULTA PERIODO PAGINA EUR CONTA DE DO DA A ATE PAIS MOEDA ORIGINAL TAXA CAMBIO DETALHE').split(' '));
  const esconder = s => s.replace(/[\p{L}\p{M}]+|\p{N}/gu, w => /^\p{N}$/u.test(w) ? '9' : FIXAS.has(norm(w)) ? w : 'A'.repeat(Math.min(w.length, 12)));
  const mascarar = linhas => linhas.slice(0, 400).map(l => `p${l.p} y${Math.round(l.y)} | ` + [...l.itens].sort((a, b) => a.x - b.x).map(i =>
    `[${Math.round(i.x)}-${Math.round(i.x2)}] ` + esconder(i.s)).join('  ')).join('\n');

  globalThis.Extratos = { interpretar, linhasDoPdf, montar, mascarar, esconder, procurarBanco: procura, interpretarCartao, ler: async (bytes, pdfjs, pago) => {
    const copia = bytes.slice(), l = await linhasDoPdf(bytes, pdfjs), r = interpretarCartao(l, pago) || interpretar(l), t = r.linhas.length ? '' : await tecnico(copia, pdfjs) + '\n\n';
    return { ...r, relatorio: () => t + mascarar(l) };
  } };
})();
