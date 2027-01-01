// Ícones desenhados para esta app: traço numa grelha de 24, com a cor de fundo de cada categoria
(() => {
  const T = {
    super: ['#f0447c', 'M3 9h18l-2 10H5L3 9zM8 9l3-5M16 9l-3-5M9 13v3M12 13v3M15 13v3'],
    casa: ['#6d3df5', 'M4 11l8-7 8 7v9H4v-9zM10 20v-6h4v6'],
    transp: ['#2b7fff', 'M5 16V9l2-4h10l2 4v7H5zM5 11h14M7 16v3M17 16v3M8 13.5h.01M16 13.5h.01'],
    rest: ['#ff7a45', 'M7 3v7a2 2 0 002 0V3M8 11v10M5 3v5a3 3 0 003 3M16 3c-2 2-2 6 0 9v9M16 3v9'],
    saude: ['#e5383b', 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11zM12 10v5M9.500 12.500h5'],
    compras: ['#0aa5a8', 'M6 8h12l1 12H5L6 8zM9 10V7a3 3 0 016 0v3'],
    lazer: ['#a63fd1', 'M4 6h16v12H4zM10 9.500v5l4.500-2.500z'],
    educ: ['#3b56c9', 'M2 9l10-5 10 5-10 5L2 9zM6 11.500V16c3 3 9 3 12 0v-4.500M21 9.500V15'],
    banco: ['#56657f', 'M3 10l9-6 9 6H3zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18'],
    creditos: ['#c2620a', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6l8-3zM9 12l2 2 4-4'],
    levant: ['#14804a', 'M3 7h18v10H3zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM6 10v4M18 10v4'],
    outd: ['#7a7f8c', 'M6 12h.01M12 12h.01M18 12h.01'],
    sal: ['#0b8f63', 'M3 8h18v12H3zM9 8V5h6v3M3 13h18M12 12v3'],
    reemb: ['#1c86c9', 'M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3'],
    juros: ['#7a8b00', 'M4 18l6-6 4 4 6-8M15 8h5v5'],
    outr: ['#4f7d6a', 'M12 5v14M5 12h14'],
    x: ['#b0762a', 'M9 9a3 3 0 115 2c-1.500 1-2 1.500-2 3M12 18h.01'],
    visa: ['#1f5fa8', 'M3 6h18v12H3zM3 10h18M7 15h4'],
    cartao: ['#4a5578', 'M3 6h18v12H3zM3 10h18M7 15h4'],
    proprias: ['#5b6b9a', 'M4 9h15l-4-4M20 15H5l4 4'],
    _: ['', 'M4 4h8l8 8-8 8-8-8V4zM8 8h.01'],
  };
  const CORES = ['#6d3df5', '#0aa5a8', '#f0447c', '#2b7fff', '#c2620a', '#14804a', '#a63fd1'];
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const categoria = id => {
    const t = T[id], n = t ? 0 : [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    return `<span class="ico" style="background:${t ? t[0] : CORES[n % CORES.length]}">${svg((t || T._)[1])}</span>`;
  };
  globalThis.Icones = { svg, categoria, mais: svg('M12 5v14M5 12h14') };
})();
