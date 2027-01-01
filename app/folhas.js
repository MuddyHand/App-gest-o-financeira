/* Leitura de extratos em Excel (.xlsx, .xls) e CSV. Tudo acontece no dispositivo.
   Só lê o que está guardado nas células: macros, fórmulas e ligações do ficheiro são ignoradas e nunca correm.
   Cada folha é uma lista de linhas, e cada linha uma lista de células: número, texto ou nada.
   Estrutura do ActivoBank: Data Lanc. | Data Valor | Descrição | Valor | Saldo, da mais antiga para a mais recente. */
(() => {
  const { norm, valida, iso } = globalThis.Logica;
  const MAX_BYTES = 60e6, MAX_LINHAS = 50000, MAX_COL = 60;
  const erro = (nome, txt = nome) => Object.assign(new Error(txt), { name: nome });
  const SENHA = () => erro('PasswordException');
  const por = (linhas, r, c, v) => { if (v !== null && v !== '' && r >= 0 && r < MAX_LINHAS && c >= 0 && c < MAX_COL) (linhas[r] ??= [])[c] = v; };
  const cheias = linhas => Array.from(linhas, l => Array.from(l || [], x => x ?? null));

  // ---- Texto ----
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ccedil: 'ç', Ccedil: 'Ç', atilde: 'ã', Atilde: 'Ã', otilde: 'õ', Otilde: 'Õ', aacute: 'á', Aacute: 'Á', eacute: 'é', Eacute: 'É', iacute: 'í', Iacute: 'Í', oacute: 'ó', Oacute: 'Ó', uacute: 'ú', Uacute: 'Ú', agrave: 'à', Agrave: 'À', acirc: 'â', Acirc: 'Â', ecirc: 'ê', Ecirc: 'Ê', ocirc: 'ô', Ocirc: 'Ô', euro: '€', ordm: 'º', ordf: 'ª' };
  const letra = n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
  const limpo = s => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w{1,8}));/gi, (t, h, d, n) => h ? letra(parseInt(h, 16)) : d ? letra(+d) : ENT[n] ?? t);
  function texto(b) {
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
  }

  // ---- .xlsx: um zip com XML ----
  async function abrirZip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let f = b.length - 22;
    while (f >= 0 && f > b.length - 65558 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0 || v.getUint32(f, true) !== 0x06054b50) throw erro('Zip');
    const fichas = new Map(); let p = v.getUint32(f + 16, true);
    for (let i = v.getUint16(f + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
      const nl = v.getUint16(p + 28, true), nome = texto(b.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '');
      fichas.set(nome.toLowerCase(), { m: v.getUint16(p + 10, true), t: v.getUint32(p + 20, true), o: v.getUint32(p + 42, true) });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    let gasto = 0;
    return async nome => {
      const e = fichas.get(nome.toLowerCase()); if (!e) return null;
      const ini = e.o + 30 + v.getUint16(e.o + 26, true) + v.getUint16(e.o + 28, true), dados = b.subarray(ini, ini + e.t);
      if (e.m === 0) return texto(dados); if (e.m !== 8) throw erro('Zip');
      // Um ficheiro pequeno pode abrir-se em gigabytes: pára antes disso
      const r = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), partes = [];
      for (let x; !(x = await r.read()).done;) { if ((gasto += x.value.length) > MAX_BYTES) { await r.cancel(); throw erro('Grande'); } partes.push(x.value); }
      return texto(new Uint8Array(await new Blob(partes).arrayBuffer()));
    };
  }
  const atrib = (t, n) => { const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(t); return m ? limpo(m[1] ?? m[2]) : null; };
  const elementos = (x, n) => x.matchAll(new RegExp(`<(?:\\w+:)?${n}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${n}\\s*>)`, 'g'));
  const textosDe = x => [...elementos(x.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')].map(m => limpo(m[2] || '')).join('');
  async function lerXlsx(b) {
    const ler = await abrirZip(b), livro = await ler('xl/workbook.xml'); if (!livro) throw erro('Zip');
    const rels = new Map([...elementos(await ler('xl/_rels/workbook.xml.rels') || '', 'Relationship')].map(m => [atrib(m[1], 'Id'), atrib(m[1], 'Target')]));
    const comuns = [...elementos(await ler('xl/sharedStrings.xml') || '', 'si')].map(m => textosDe(m[2] || ''));
    const d1904 = /<(?:\w+:)?workbookPr[^>]*\sdate1904\s*=\s*["'](?:1|true)/i.test(livro), folhas = [];
    for (const s of elementos(livro, 'sheet')) {
      const alvo = rels.get(/\s(?:\w+:)id\s*=\s*["']([^"']*)/.exec(s[1])?.[1]) || ''; if (!alvo || /^\w+:/.test(alvo)) continue;
      const x = await ler(alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '')); if (!x) continue;
      const linhas = []; let r = -1;
      for (const l of elementos(x, 'row')) {
        r = atrib(l[1], 'r') ? +atrib(l[1], 'r') - 1 : r + 1; let c = -1;
        for (const k of elementos(l[2] || '', 'c')) {
          const ref = /^([A-Z]+)\d+$/.exec(atrib(k[1], 'r') || ''), tipo = atrib(k[1], 't'), val = [...elementos(k[2] || '', 'v')][0]?.[2];
          c = ref ? [...ref[1]].reduce((a, y) => a * 26 + y.charCodeAt(0) - 64, 0) - 1 : c + 1;
          por(linhas, r, c, tipo === 's' ? comuns[+val] ?? null : tipo === 'inlineStr' ? textosDe(k[2] || '') : val == null || tipo === 'e' || tipo === 'b' ? null : tipo === 'str' || tipo === 'd' ? limpo(val) : Number.isFinite(+val) ? +val : limpo(val));
        }
      }
      folhas.push({ nome: atrib(s[1], 'name') || '', linhas: cheias(linhas), d1904 });
    }
    return folhas;
  }

  // ---- .xls antigo: ficheiro OLE com registos BIFF ----
  function abrirOle(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), S = 1 << v.getUint16(30, true), M = 1 << v.getUint16(32, true), FIM = 0xfffffffa;
    if (S !== 512 && S !== 4096) throw erro('Ole');
    const setor = n => (n + 1) * S, fat = [], difat = []; for (let i = 0; i < 109; i++) difat.push(v.getUint32(76 + i * 4, true));
    for (let n = v.getUint32(68, true), k = 0; n < FIM && k < 1000; k++) { const o = setor(n); for (let i = 0; i < S / 4 - 1; i++) difat.push(v.getUint32(o + i * 4, true)); n = v.getUint32(o + S - 4, true); }
    for (const n of difat) if (n < FIM) for (let i = 0; i < S / 4; i++) fat.push(v.getUint32(setor(n) + i * 4, true));
    const cadeia = (n, tab, tam, ler) => { const p = []; for (let k = 0; n < FIM; k++) { if (k > tab.length) throw erro('Ole'); p.push(ler(n)); n = tab[n] ?? FIM; } const r = new Uint8Array(p.length * tam); p.forEach((x, i) => r.set(x, i * tam)); return r; };
    const grande = n => cadeia(n, fat, S, k => b.subarray(setor(k), setor(k) + S));
    const dir = grande(v.getUint32(48, true)), dv = new DataView(dir.buffer), fichas = new Map(); let raiz = null;
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const nl = dv.getUint16(o + 64, true), e = { ini: dv.getUint32(o + 116, true), tam: dv.getUint32(o + 120, true) }; if (!nl || nl > 64) continue;
      if (dir[o + 66] === 5) raiz = e; else if (dir[o + 66] === 2) { const nome = new TextDecoder('utf-16le').decode(dir.subarray(o, o + nl - 2)); if (!fichas.has(nome)) fichas.set(nome, e); }
    }
    return { tem: n => fichas.has(n), ler: n => {
      const e = fichas.get(n); if (e.tam >= v.getUint32(56, true)) return grande(e.ini).subarray(0, e.tam);
      const mini = grande(raiz.ini), mf = grande(v.getUint32(60, true)), mv = new DataView(mf.buffer), tab = Array.from({ length: mf.length / 4 }, (_, i) => mv.getUint32(i * 4, true));
      return cadeia(e.ini, tab, M, k => mini.subarray(k * M, k * M + M)).subarray(0, e.tam);
    } };
  }
  const latim = b => new TextDecoder('windows-1252').decode(b), largo = b => new TextDecoder('utf-16le').decode(b);
  const rk = n => { const d = new DataView(new ArrayBuffer(8)); let x; if (n & 2) x = n >> 2; else { d.setInt32(4, n & ~3); d.setInt32(0, n & ~3); d.setInt32(4, 0); x = d.getFloat64(0); } return n & 1 ? x / 100 : x; };
  // Textos partilhados: um texto pode continuar no registo seguinte, que recomeça com a indicação da largura das letras
  function textosXls(blocos) {
    const r = []; let b = blocos[0], i = 0, p = 8; const total = new DataView(b.buffer, b.byteOffset).getUint32(4, true);
    const seguinte = () => { b = blocos[++i]; p = 0; return !!b; }, u8 = () => { if (p >= b.length && !seguinte()) throw erro('Xls'); return b[p++]; }, u16 = () => u8() | u8() << 8;
    const saltar = n => { while (n > 0) { if (p >= b.length && !seguinte()) return; const k = Math.min(n, b.length - p); p += k; n -= k; } };
    while (r.length < total) {
      if (p >= b.length && !seguinte()) break;
      let falta = u16(), f = u8(), t = ''; const rico = f & 8 ? u16() : 0, ext = f & 4 ? u16() | u16() << 16 : 0;
      while (falta > 0) {
        if (p >= b.length) { if (!seguinte()) break; f = b[p++]; }
        const tam = f & 1 ? 2 : 1, k = Math.min(falta, Math.floor((b.length - p) / tam)); if (k <= 0) { p = b.length; continue; }
        const q = b.subarray(p, p + k * tam); t += tam === 2 ? largo(q) : String.fromCharCode(...q); p += k * tam; falta -= k;
      }
      saltar(rico * 4 + ext); r.push(t);
    }
    return r;
  }
  function lerXls(b) {
    const ole = abrirOle(b); if (ole.tem('EncryptedPackage')) throw SENHA();
    const s = ole.ler(ole.tem('Workbook') ? 'Workbook' : ole.tem('Book') ? 'Book' : (() => { throw erro('Xls'); })()), v = new DataView(s.buffer, s.byteOffset, s.byteLength);
    const folhas = []; let comuns = [], atual = null, d1904 = false, nivel = 0, b8 = true, espera = null;
    for (let p = 0; p + 4 <= s.length;) {
      const id = v.getUint16(p, true), n = v.getUint16(p + 2, true), o = p + 4, d = s.subarray(o, o + n); p = o + n; if (d.length < n) break;
      const r = () => v.getUint16(o, true), c = () => v.getUint16(o + 2, true), num = x => Number.isFinite(x) ? x : null;
      if (id === 0x809) { nivel++; if (nivel === 1) { b8 = v.getUint16(o, true) >= 0x600; const tipo = v.getUint16(o + 2, true); atual = tipo === 0x10 ? { nome: '', linhas: [] } : null; if (atual) folhas.push(atual); } }
      else if (id === 0x0a) nivel = Math.max(0, nivel - 1);
      else if (id === 0x2f) throw SENHA();
      else if (id === 0x22) d1904 = v.getUint16(o, true) === 1;
      else if (id === 0xfc) { const blocos = [d]; while (p + 4 <= s.length && v.getUint16(p, true) === 0x3c) { const k = v.getUint16(p + 2, true); blocos.push(s.subarray(p + 4, p + 4 + k)); p += 4 + k; } comuns = textosXls(blocos); }
      else if (!atual || nivel !== 1) continue;
      else if (id === 0xfd) por(atual.linhas, r(), c(), comuns[v.getUint32(o + 6, true)] ?? null);
      else if (id === 0x204) { const k = v.getUint16(o + 6, true); por(atual.linhas, r(), c(), !b8 ? latim(d.subarray(8, 8 + k)) : d[8] & 1 ? largo(d.subarray(9, 9 + k * 2)) : latim(d.subarray(9, 9 + k))); }
      else if (id === 0x203) por(atual.linhas, r(), c(), num(v.getFloat64(o + 6, true)));
      else if (id === 0x27e) por(atual.linhas, r(), c(), rk(v.getInt32(o + 6, true)));
      else if (id === 0xbd) for (let k = 0; 4 + (k + 1) * 6 <= n - 2; k++) por(atual.linhas, r(), c() + k, rk(v.getInt32(o + 6 + k * 6, true)));
      else if (id === 0x06) { if (v.getUint16(o + 12, true) !== 0xffff) por(atual.linhas, r(), c(), num(v.getFloat64(o + 6, true))); else if (d[6] === 0) espera = [r(), c()]; }
      else if (id === 0x207 && espera) { const k = v.getUint16(o, true); por(atual.linhas, ...espera, !b8 ? latim(d.subarray(2, 2 + k)) : d[2] & 1 ? largo(d.subarray(3, 3 + k * 2)) : latim(d.subarray(3, 3 + k))); espera = null; }
    }
    return folhas.map(f => ({ ...f, linhas: cheias(f.linhas), d1904 }));
  }

  // ---- Ficheiros de texto: CSV, ou uma página HTML ou XML com nome .xls, como alguns bancos fazem ----
  function lerCsv(t, sep) {
    const r = [[]]; let c = '', asp = false; const fecha = () => { const l = r.at(-1); if (l.length < MAX_COL) l.push(c.trim() || null); c = ''; };
    for (let i = 0; i < t.length && r.length < MAX_LINHAS; i++) {
      const k = t[i]; if (asp) { if (k === '"') { if (t[i + 1] === '"') { c += k; i++; } else asp = false; } else c += k; }
      else if (k === '"' && !c.trim()) { asp = true; c = ''; } else if (k === sep) fecha(); else if (k === '\n') { fecha(); r.push([]); } else if (k !== '\r') c += k;
    }
    fecha(); return [{ nome: '', linhas: r }];
  }
  const semMarcas = s => limpo(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
  const lerHtml = t => t.replace(/<(script|style)[\s>][\s\S]*?<\/\1>/gi, '').split(/<table[\s>]/i).slice(1).map(x => ({ nome: '', linhas: x.split(/<tr[\s>]/i).slice(1, MAX_LINHAS).map(l => l.split(/<t[dh](?=[\s>])/i).slice(1, MAX_COL).map(c => semMarcas(c.slice(c.indexOf('>') + 1).split(/<\/t[dhr]\s*>/i)[0]) || null)) }));
  const lerXml2003 = t => [...elementos(t, 'Worksheet')].map(f => {
    const linhas = []; let r = -1;
    for (const l of elementos(f[2] || '', 'Row')) { r = atrib(l[1], 'Index') ? +atrib(l[1], 'Index') - 1 : r + 1; let c = -1; for (const k of elementos(l[2] || '', 'Cell')) { c = atrib(k[1], 'Index') ? +atrib(k[1], 'Index') - 1 : c + 1; const d = [...elementos(k[2] || '', 'Data')][0]; if (d) por(linhas, r, c, atrib(d[1], 'Type') === 'Number' ? +d[2] : semMarcas(d[2] || '')); } }
    return { nome: atrib(f[1], 'Name') || '', linhas: cheias(linhas) };
  });
  async function abrir(b) {
    if (b[0] === 0x50 && b[1] === 0x4b) return lerXlsx(b);
    if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return lerXls(b);
    if (b.length > MAX_BYTES) throw erro('Grande'); const t = texto(b).replace(/^\ufeff/, ''); if (/\u0000/.test(t.slice(0, 2000))) throw erro('Formato');
    if (/<(?:\w+:)?Workbook[\s>]/.test(t.slice(0, 3000))) return lerXml2003(t); if (/<table[\s>]/i.test(t)) return lerHtml(t);
    const op = [';', '\t', ',', '|'].map(s => lerCsv(t, s)); return op.find(f => tabelaDe(f[0].linhas)) || op[0];
  }

  // ---- Células ----
  const emTexto = c => c === null || c === undefined ? '' : String(c).replace(/[\s\u00a0]+/g, ' ').trim();
  // null: não é uma data. false: parece uma data, mas não existe
  function data(c, d1904) {
    if (typeof c === 'number') { const n = Math.floor(c) + (d1904 ? 1462 : 0); if (n < 20000 || n > 80000) return false; const x = new Date(1899, 11, 30); x.setDate(x.getDate() + n); return iso(x); }
    const m = /^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2}))(?:[T ]+[\d:.]+Z?)?$/.exec(emTexto(c)); if (!m) return null;
    const p = x => x.padStart(2, '0'), s = m[1] ? `${m[1]}-${p(m[2])}-${p(m[3])}` : `${m[6].length === 2 ? '20' + m[6] : m[6]}-${p(m[5])}-${p(m[4])}`; return valida(s) ? s : false;
  }
  // Cêntimos com sinal, ou null
  function valor(c) {
    if (typeof c === 'number') { const v = Math.round(c * 100); return Number.isSafeInteger(v) ? v : null; }
    let s = emTexto(c).replace(/EUR|€|\s|'/gi, '').replace(/[\u2212\u2013]/g, '-'); const neg = /^-|-$|^\(.*\)$/.test(s); s = s.replace(/^[-+(]|[-+)]$/g, '');
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const m = /[.,](\d{1,2})$/.exec(s), inteiro = (m ? s.slice(0, m.index) : s); if (!/^\d+$|^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(inteiro)) return null;
    const v = Number(inteiro.replace(/\D/g, '')) * 100 + (m ? Number(m[1].padEnd(2, '0')) : 0); return Number.isSafeInteger(v) ? neg ? -v : v : null;
  }

  // Cabeçalho da tabela: a primeira linha com data, descrição e valor
  function tabelaDe(linhas) {
    for (let i = 0; i < linhas.length; i++) {
      const h = Array.from(linhas[i], c => typeof c === 'string' ? norm(emTexto(c)) : ''), acha = (...res) => { for (const re of res) { const k = h.findIndex(x => re.test(x)); if (k >= 0) return k; } return -1; };
      const t = { i, d: acha(/^DATA.*(LANC|MOV|OPER)/, /^DATA(?!.*VALOR)/, /^DATA/), n: acha(/^DESCRI/, /^(MOVIMENTO|HISTORICO)/), v: acha(/^(VALOR|MONTANTE|IMPORTANCIA|QUANTIA)/), deb: acha(/^DEBITO/), cre: acha(/^CREDITO/), s: acha(/^SALDO CONT/, /^SALDO/) };
      if (t.d >= 0 && t.n >= 0 && (t.v >= 0 || (t.deb >= 0 && t.cre >= 0))) return { ...t, cab: h.filter(Boolean).join('|').slice(0, 200) };
    }
    return null;
  }

  // ---- Folhas -> movimentos. Só conta a tabela; o resto serve para saber o banco ----
  function interpretar(folhas) {
    let f = null, tb = null; for (const x of folhas) { const t = tabelaDe(x.linhas); if (t && (!tb || (!f.linhas.slice(tb.i + 1).some(l => data(l[tb.d], f.d1904))))) { f = x; tb = t; } }
    const vazio = { banco: null, sugestao: '', cab: '', linhas: [], avisos: [], fiavel: false, saldo: null, temTexto: true, folha: true }; if (!tb) return vazio;
    const fora = []; for (const x of folhas) { fora.push(x.nome); x.linhas.forEach((l, i) => { if (x !== f || i < tb.i || data(l[tb.d], f.d1904) === null) fora.push(l.map(emTexto).join(' ')); }); }
    const banco = globalThis.Extratos.procurarBanco(norm(fora.join('\n'))), avisos = [], ok = []; let semData = 0, semValor = 0;
    for (const l of f.linhas.slice(tb.i + 1)) {
      const d = data(l[tb.d], f.d1904); if (d === null) continue; if (!d) { semData++; continue; }
      const deb = tb.deb >= 0 ? valor(l[tb.deb]) : null, cre = tb.cre >= 0 ? valor(l[tb.cre]) : null, v = tb.v >= 0 ? valor(l[tb.v]) : deb || cre ? Math.abs(cre || 0) - Math.abs(deb || 0) : null;
      if (v === null) { semValor++; continue; } ok.push({ d, v, n: emTexto(l[tb.n]), s: tb.s >= 0 ? valor(l[tb.s]) : null });
    }
    if (!ok.length) return { ...vazio, banco, cab: tb.cab };
    if (semData) avisos.push(`${semData} ${semData === 1 ? 'linha ficou' : 'linhas ficaram'} de fora por não se perceber a data.`);
    if (semValor) avisos.push(`${semValor} ${semValor === 1 ? 'linha ficou' : 'linhas ficaram'} de fora por não se perceber o valor.`);
    // A ordem, da mais antiga para a mais recente ou ao contrário, sai dos saldos; sem eles, das datas
    const a = [0, 0]; for (let i = 1; i < ok.length; i++) { const x = ok[i - 1], y = ok[i]; if (x.s === null || y.s === null) continue; if (y.s - x.s === y.v) a[0]++; if (x.s - y.s === x.v) a[1]++; }
    if (a[0] === a[1]) a[ok[0].d <= ok.at(-1).d ? 0 : 1]++;
    if (a[1] > a[0]) ok.reverse();
    let falhas = 0; ok.forEach((x, i) => { const y = ok[i - 1]; if (y && x.s !== null && y.s !== null && x.s - y.s !== x.v) { x.falha = true; falhas++; } });
    const comS = ok.filter(x => x.s !== null), ult = comS.at(-1);
    if (falhas) avisos.push(`Em ${falhas} ${falhas === 1 ? 'linha, o saldo não bate' : 'linhas, o saldo não bate'} certo com o valor. Pode faltar algum movimento.`);
    if (!comS.length) avisos.push('O extrato não traz o saldo em cada linha, por isso não deu para confirmar os valores.');
    return { ...vazio, num: globalThis.Logica.numeroConta(fora), outra: globalThis.Logica.outraConta(fora.slice(0, 25)), banco, sugestao: /^DATA LANC[^|]*\|DATA VALOR\|DESCRICAO\|VALOR\|SALDO$/.test(tb.cab) ? 'ActivoBank' : '', cab: tb.cab, avisos, fiavel: !avisos.length, saldo: ult ? { v: ult.s, d: ult.d } : null,
      linhas: ok.filter(x => x.v).map(x => ({ d: x.d, v: Math.abs(x.v), t: x.v < 0 ? 'd' : 'r', n: /[\p{L}\p{N}]/u.test(x.n) ? x.n : '', duvida: !!x.falha })) };
  }

  const relatorio = folhas => folhas.map((f, i) => `Folha ${i + 1}\n` + f.linhas.slice(0, 200).map((l, r) => `l${r + 1} | ` + l.map((c, k) => c === null ? '' : `[${k + 1}${typeof c === 'number' ? ' número' : ''}] ${globalThis.Extratos.esconder(emTexto(c))}`).filter(Boolean).join('  ')).join('\n')).join('\n\n');
  async function ler(b) { const f = await abrir(b); return { ...interpretar(f), relatorio: () => relatorio(f) }; }
  // Um PDF com outro nome continua a ser um PDF
  const ePdf = b => latim(b.subarray(0, 1024)).includes('%PDF-');
  globalThis.Folhas = { ler, abrir, interpretar, valor, data, ePdf };
})();
