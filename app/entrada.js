/* Ecrã de entrada: criar a palavra-passe, entrar, recuperar e mudar. A cifra é feita fora da página (cofre.js). */
(() => {
  const d = globalThis.disco, $ = id => document.getElementById(id), ecra = $('entrada');
  const logo = document.querySelector('.marca svg').outerHTML;
  const campo = (id, nome, auto, extra = '') => `<label>${nome}<input id="${id}" type="password" autocomplete="${auto}" maxlength="200" ${extra}></label>`;
  const ver = '<label class="visto"><input type="checkbox" id="e-ver"><span>Mostrar o que escrevo</span></label>';
  const REGRA = 'Pelo menos 10 caracteres. Uma frase de quatro ou cinco palavras é fácil de lembrar e difícil de adivinhar.';
  const ERROS = { errada: 'Não está certa. Tenta outra vez.', fraca: 'É demasiado simples. Usa pelo menos 10 caracteres variados.', cancelado: 'Pedido cancelado.', falhou: 'O Windows Hello não respondeu. Entra com a palavra-passe.', sem: 'O Windows Hello não está disponível. Entra com a palavra-passe.' };
  let ocupado = false;

  /* Mostra um formulário. enviar() devolve um erro para mostrar, ou nada se acabou. */
  function mostrar({ titulo, texto = '', campos, botao, outros = '', enviar, aoClicar }) {
    ecra.innerHTML = `<form class="cartao" novalidate>${logo}<h1>${titulo}</h1>${texto}${campos}<p class="erro" role="alert"></p><div class="acoes"><button class="forte">${botao}</button>${outros}</div></form>`;
    document.body.dataset.fechado = ''; ecra.hidden = false;
    const f = ecra.firstChild, erro = t => f.querySelector('.erro').textContent = t || '';
    const fazer = async g => {
      if (ocupado) return; ocupado = true; erro(''); f.classList.add('espera');
      try { erro(await g()); } catch (e) { erro(/ENOSPC/.test(e?.message) ? 'O disco está cheio. Não alterei nada.' : 'Não consegui. Tenta outra vez.'); } finally { ocupado = false; f.classList.remove('espera'); }
    };
    f.onsubmit = e => { e.preventDefault(); fazer(enviar); };
    f.onclick = e => { const b = e.target.closest('button[data-e]'); if (b) aoClicar(b.dataset.e, fazer); };
    if ($('e-ver')) $('e-ver').onchange = e => f.querySelectorAll('input[id^=e-s]').forEach(i => i.type = e.target.checked ? 'text' : 'password');
    f.querySelector('input')?.focus();
  }
  function fechar() { ecra.hidden = true; ecra.innerHTML = ''; delete document.body.dataset.fechado; }
  const novas = `${campo('e-s1', 'Nova palavra-passe', 'new-password')}${campo('e-s2', 'Repete a palavra-passe', 'new-password')}${ver}<p class="nota">${REGRA}</p>`;
  const conferir = () => { const s = $('e-s1').value; return [...s].length < 10 ? ERROS.fraca : s !== $('e-s2').value ? 'As duas palavras-passe não são iguais.' : ''; };

  // O código só aparece uma vez. Pedir o último grupo confirma que ficou mesmo guardado.
  const mostrarCodigo = (r, fim) => mostrar({
    titulo: 'Guarda este código', botao: 'Continuar',
    texto: `<p>Se te esqueceres da palavra-passe, é a única forma de voltares a entrar. Escreve-o num papel e guarda-o fora deste computador. Não volta a aparecer.</p><p class="codigo" id="e-cod">${r.codigo}</p>${r.porCifrar ? '<p class="erro">Não consegui apagar um ficheiro antigo sem cifra. Volto a tentar na próxima entrada.</p>' : ''}`,
    campos: '<label>Escreve os últimos 5 caracteres do código<input id="e-fim" autocomplete="off" maxlength="5"></label>',
    enviar: () => { if ($('e-fim').value.trim().toUpperCase() !== r.codigo.slice(-5)) return 'Não corresponde ao fim do código.'; fechar(); fim(); },
  });
  function criar(antigos, fim) {
    mostrar({
      titulo: 'Cria a tua palavra-passe', botao: 'Criar palavra-passe', campos: novas,
      texto: `<p>Só com ela se abrem os teus dados, que ficam cifrados neste computador. ${antigos ? 'Os movimentos que já tens mantêm-se.' : 'Ninguém a pode recuperar por ti.'}</p>`,
      enviar: async () => { const m = conferir(); if (m) return m; const r = await d.criar($('e-s1').value); if (r.erro) return ERROS[r.erro]; mostrarCodigo(r, fim); },
    });
  }
  function entrar(hello, fim) {
    mostrar({
      titulo: 'Gestão financeira', botao: 'Entrar', campos: campo('e-s', 'Palavra-passe', 'current-password') + ver,
      outros: `${hello ? '<button type="button" data-e="hello">Usar impressão digital</button>' : ''}<button type="button" class="link" data-e="esqueci">Esqueci-me da palavra-passe</button>`,
      enviar: async () => { const r = await d.abrir($('e-s').value); if (r.erro) { $('e-s').select(); return ERROS[r.erro]; } fechar(); fim(); },
      aoClicar: (q, fazer) => q === 'esqueci' ? recuperar(hello, fim) : fazer(async () => { const r = await d.helloAbrir(); if (r.erro) return ERROS[r.erro]; fechar(); fim(); }),
    });
  }
  function recuperar(hello, fim) {
    mostrar({
      titulo: 'Entrar com o código', botao: 'Mudar e entrar', texto: '<p>Escreve o código de recuperação e escolhe uma palavra-passe nova. Vais receber também um código novo.</p>',
      campos: '<label>Código de recuperação<input id="e-c" autocomplete="off" maxlength="60"></label>' + novas, outros: '<button type="button" class="link" data-e="voltar">Voltar</button>',
      enviar: async () => { const m = conferir(); if (m) return m; const r = await d.recuperar($('e-c').value, $('e-s1').value); if (r.erro) return r.erro === 'errada' ? 'O código não está certo.' : ERROS[r.erro]; mostrarCodigo(r, fim); },
      aoClicar: () => entrar(hello, fim),
    });
  }
  function mudar(fim) {
    mostrar({
      titulo: 'Mudar palavra-passe', botao: 'Mudar', texto: '<p>Recebes também um código de recuperação novo e o antigo deixa de servir. Para mudar só o código, repete a palavra-passe que já tens. As cópias de segurança que já fizeste continuam a abrir com a palavra-passe antiga.</p>',
      campos: campo('e-s', 'Palavra-passe atual', 'current-password') + novas, outros: '<button type="button" class="link" data-e="voltar">Cancelar</button>',
      enviar: async () => { const m = conferir(); if (m) return m; const r = await d.mudar($('e-s').value, $('e-s1').value); if (r.erro) return r.erro === 'errada' ? 'A palavra-passe atual não está certa.' : ERROS[r.erro]; mostrarCodigo(r, fim); },
      aoClicar: fechar,
    });
  }
  /* Abre uma cópia de segurança cifrada. Só pede a palavra-passe se for diferente da atual. Devolve os dados, ou null se desistir. */
  async function copia(texto) {
    const r = await d.abrirCopia(texto); if (r.docs) return r.docs; if (r.erro !== 'senha') throw new Error('formato');
    return new Promise(ok => mostrar({
      titulo: 'Palavra-passe da cópia', botao: 'Abrir cópia', texto: '<p>Esta cópia foi feita com outra palavra-passe. Escreve a que usavas nessa altura, ou o código de recuperação de então.</p>',
      campos: campo('e-s', 'Palavra-passe ou código', 'off') + ver, outros: '<button type="button" class="link" data-e="voltar">Cancelar</button>',
      enviar: async () => { const x = await d.abrirCopia(texto, $('e-s').value); if (!x.docs) return ERROS.errada; fechar(); ok(x.docs); },
      aoClicar: () => { fechar(); ok(null); },
    }));
  }
  async function iniciar(fim) {
    const e = await d.estado();
    if (e.fase === 'criar') criar(e.antigos, fim); else if (e.fase === 'fechado') entrar(e.hello, fim); else { fechar(); fim(); }
  }
  if (d) { let ultimo = 0; for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(ev, () => { const a = Date.now(); if (a - ultimo > 5000) { ultimo = a; d.atividade(); } }, { passive: true, capture: true }); }
  globalThis.Entrada = { iniciar, mudar, copia };
})();
