const Biblioteca = (() => {
  const ABAS = {
    links:       { rotulo: 'Links',        modulo: Links },
    edocs:       { rotulo: 'E-Docs',       modulo: Edocs },
    gerados:     { rotulo: 'Gerados',      modulo: Gerados },
    legislacoes: { rotulo: 'Legislações',  modulo: Legislacoes },
    atos:        { rotulo: 'Atos das escolas', modulo: Atos },
    renovacoes:  { rotulo: 'Renovações',   modulo: Renovacoes },
    modelos:     { rotulo: 'Modelos',      modulo: Modelos }
  };
  let aba = 'links';

  const render = async view => {
    view.innerHTML = `
      <div class="cabecalho"><h1>Biblioteca</h1></div>
      <div class="abas" role="tablist">
        ${Object.entries(ABAS).map(([id, a]) =>
          `<button role="tab" class="${id === aba ? 'ativa' : ''}" data-aba="${id}" aria-selected="${id === aba}">${a.rotulo}</button>`).join('')}
      </div>
      <div id="aba-conteudo"><div class="carregando">Carregando…</div></div>`;

    view.querySelectorAll('.abas button').forEach(b => {
      b.onclick = () => { aba = b.dataset.aba; render(view); };
    });
    await ABAS[aba].modulo.render(view.querySelector('#aba-conteudo'));
  };

  // Abre a Biblioteca já numa aba (usado pelo painel de pendências e pela busca)
  const abrir = nome => {
    if (ABAS[nome]) aba = nome;
    if (location.hash === '#biblioteca') App.recarregar();
    else location.hash = '#biblioteca';
  };

  return { render, abrir };
})();
