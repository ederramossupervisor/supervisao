const Legislacoes = (() => {
  let cache = [];
  const f = { busca: '', tipo: '', ano: '', tema: '', numero: '', vigencia: '' };
  const TIPOS = ['Lei', 'Decreto', 'Portaria', 'Resolução', 'Instrução Normativa', 'Parecer', 'Orientação', 'Ofício Circular', 'Outro'];

  // Vínculos entre legislações. Lê-se: origem [ativo] destino; no sentido contrário, destino [passivo] origem.
  const RELACOES = {
    revoga:         { ativo: 'Revoga',          passivo: 'Revogada por' },
    revoga_parcial: { ativo: 'Revoga em parte', passivo: 'Revogada em parte por' },
    altera:         { ativo: 'Altera',          passivo: 'Alterada por' },
    retifica:       { ativo: 'Retifica',         passivo: 'Retificado por' },
    regulamenta:    { ativo: 'Regulamenta',     passivo: 'Regulamentada por' },
    complementa:    { ativo: 'Complementa',     passivo: 'Complementada por' },
    prorroga:       { ativo: 'Prorroga',        passivo: 'Prorrogada por' },
    ver_tambem:     { ativo: 'Ver também',      passivo: 'Ver também' }
  };
  const ORDEM_REL = Object.keys(RELACOES);
  let vinculos = [];
  let vinculosOk = true;

  const carregar = async () => {
    const { data, error } = await Db.client.from('legislacoes').select('*')
      .order('ano', { ascending: false, nullsFirst: false }).order('titulo');
    if (error) throw error;
    // Se a tabela de vínculos ainda não existe, o resto da tela continua funcionando
    const r = await Db.client.from('legislacao_vinculos').select('*');
    vinculosOk = !r.error;
    if (r.error) console.warn('legislacao_vinculos:', r.error.message);
    vinculos = r.data ?? [];
    return data;
  };

  const valores = campo => [...new Set(cache.map(l => l[campo]).filter(v => v !== null && v !== ''))];
  const opcoes = (lista, atual, vazio) =>
    `<option value="">${vazio}</option>` + lista.map(v => `<option value="${Utils.esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('');

  const identificacao = l => `${l.tipo}${l.numero ? ` nº ${l.numero}` : ''}${l.ano ? `/${l.ano}` : ''}`;

  // Histórica = não vigente, mantida na Biblioteca só para consulta da época
  const ehHistorica = l => l.vigencia === 'historica';
  const seloHistorica = l => ehHistorica(l)
    ? '<span class="chip chip-historica" title="Legislação histórica: não está mais em vigor">Histórica</span>' : '';

  const porId = id => cache.find(x => x.id === id);

  // Todos os vínculos de uma legislação, nos dois sentidos, já com o rótulo certo para ler
  const vinculosDe = id => vinculos
    .filter(v => v.origem_id === id || v.destino_id === id)
    .map(v => {
      const sai = v.origem_id === id;
      const outra = porId(sai ? v.destino_id : v.origem_id);
      const rel = RELACOES[v.relacao];
      return outra && rel ? { v, outra, sai, rotulo: sai ? rel.ativo : rel.passivo } : null;
    })
    .filter(Boolean)
    .sort((a, b) => ORDEM_REL.indexOf(a.v.relacao) - ORDEM_REL.indexOf(b.v.relacao) || Number(b.sai) - Number(a.sai));

  // Situação da legislação, a partir do que outras fizeram com ela
  const situacao = id => {
    const recebidas = vinculos.filter(v => v.destino_id === id).map(v => v.relacao);
    if (recebidas.includes('revoga')) return { texto: 'Revogada', classe: 'chip-alerta' };
    if (recebidas.includes('revoga_parcial')) return { texto: 'Revogada em parte', classe: 'chip-alerta' };
    if (recebidas.includes('altera')) return { texto: 'Alterada', classe: '' };
    return null;
  };

  const filtrar = () => {
    const termo = f.busca.trim().toLowerCase();
    const num = f.numero.trim().toLowerCase();
    return cache.filter(l =>
      (!f.vigencia || (l.vigencia ?? 'vigente') === f.vigencia) &&
      (!f.tipo || l.tipo === f.tipo) &&
      (!f.ano || String(l.ano) === f.ano) &&
      (!f.tema || l.tema === f.tema) &&
      (!num || (l.numero ?? '').toLowerCase().includes(num)) &&
      (!termo || `${l.titulo} ${l.ementa ?? ''} ${l.nome_arquivo ?? ''} ${ehHistorica(l) ? 'histórica historica não vigente' : 'vigente'}`.toLowerCase().includes(termo))
    );
  };

  const rotuloLink = l => /ioes\.dio\.es\.gov\.br/.test(l.link_oficial || '') ? 'Abrir no Diário Oficial' : 'Abrir texto oficial';
  const botaoLink = l => `<div class="acoes">${l.link_oficial ? `<a class="btn btn-sm btn-primary" href="${Utils.esc(l.link_oficial)}" target="_blank" rel="noopener" aria-label="${rotuloLink(l)}: ${Utils.esc(l.titulo)}" title="${rotuloLink(l)}"><i class="bi bi-box-arrow-up-right"></i> ${rotuloLink(l)}</a>` : ''}${Utils.botaoCompartilharHtml(l.titulo)}</div>`;
  const compartilharDe = l => ({ texto: [ehHistorica(l) ? 'Histórica (não vigente)' : null, identificacao(l), l.tema, l.ementa].filter(Boolean).join(' — ') });
  const itemHtml = l => {
    const sit = situacao(l.id);
    const n = vinculosDe(l.id).length;
    return `
    <li class="item" data-id="${l.id}">
      <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
        <div class="item-titulo">${Utils.esc(l.titulo)}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(identificacao(l))}</span>
          ${seloHistorica(l)}
          ${sit ? `<span class="chip ${sit.classe}">${sit.texto}</span>` : ''}
          ${l.tema ? `<span>${Utils.esc(l.tema)}</span>` : ''}
          ${l.tamanho ? `<span>${Drive.tamanho(l.tamanho)}</span>` : ''}
          ${n ? `<button type="button" class="chip chip-tipo border-0" data-acao="vinculos" aria-label="Ver vínculos de ${Utils.esc(l.titulo)}"><i class="bi bi-diagram-3"></i> ${n} vínculo${n > 1 ? 's' : ''}</button>` : ''}
        </div>
        ${l.ementa ? `<div class="ementa">${Utils.esc(l.ementa)}</div>` : ''}
      </div>
      ${l.drive_file_id ? Drive.botoesHtml(l.titulo) : botaoLink(l)}
    </li>`;
  };

  // Janela só de leitura com tudo que está ligado a esta legislação
  const verVinculos = (l, aoMudar) => {
    const itens = vinculosDe(l.id);
    const el = Modal.abrir({
      titulo: `Vínculos: ${identificacao(l)}`,
      corpo: `
        <p class="small text-secondary mb-2">${Utils.esc(l.titulo)} ${seloHistorica(l)}</p>
        ${itens.length ? `<ul class="lista" id="vinc-lista">${itens.map((it, i) => `
          <li class="item" data-i="${i}">
            <div class="item-corpo">
              <div class="small text-secondary">${Utils.esc(it.rotulo)}</div>
              <div class="item-titulo">${Utils.esc(it.outra.titulo)}</div>
              <div class="item-meta"><span class="chip chip-tipo">${Utils.esc(identificacao(it.outra))}</span>${seloHistorica(it.outra)}</div>
            </div>
            ${it.outra.drive_file_id ? Drive.botoesHtml(it.outra.titulo) : botaoLink(it.outra)}
          </li>`).join('')}</ul>` : Utils.vazio('Sem vínculos.', 'Use “Editar vínculos” para ligar esta legislação a outras.')}`,
      rodape: `
        <button type="button" class="btn btn-light me-auto" id="vinc-editar">Editar vínculos</button>
        <button type="button" class="btn btn-primary" data-bs-dismiss="modal">Fechar</button>`
    });
    el.querySelectorAll('#vinc-lista .item').forEach(li => {
      const outra = itens[Number(li.dataset.i)].outra;
      Drive.ligarBotoes(li, outra, compartilharDe(outra));
    });
    el.querySelector('#vinc-editar').onclick = () => formulario(l, aoMudar);
  };

  const formulario = (l, aoMudar) => {
    const novo = !l;
    let mudou = false;

    // texto mostrado na lista de busca → id da legislação
    const alvos = new Map();
    if (!novo) {
      cache.filter(x => x.id !== l.id).forEach(x => {
        let r = `${identificacao(x)} – ${x.titulo}`;
        if (alvos.has(r)) r += ` (${x.id.slice(0, 4)})`;
        alvos.set(r, x.id);
      });
    }

    const secaoVinculos = () => {
      if (novo) return '<hr><p class="small text-secondary mb-0">Salve a legislação primeiro. Depois você poderá vinculá-la a outras (revoga, altera, ver também…).</p>';
      if (!vinculosOk) return '<hr><p class="small texto-alerta mb-0">A tabela de vínculos ainda não existe no Supabase. Rode a migração <code>20261210_legislacao_vinculos.sql</code>.</p>';
      const itens = vinculosDe(l.id);
      return `
        <hr class="my-3">
        <h3 class="h6">Vínculos com outras legislações</h3>
        <ul class="list-unstyled mb-3">
          ${itens.length ? itens.map(it => `
            <li class="d-flex align-items-start gap-2 py-1">
              <div class="flex-grow-1">
                <span class="chip chip-tipo">${Utils.esc(it.rotulo)}</span>
                <strong>${Utils.esc(identificacao(it.outra))}</strong>
                <span class="small text-secondary">${Utils.esc(it.outra.titulo)}</span>
              </div>
              <button type="button" class="btn btn-sm btn-light" data-remover="${it.v.id}" aria-label="Remover vínculo com ${Utils.esc(it.outra.titulo)}"><i class="bi bi-x-lg"></i></button>
            </li>`).join('') : '<li class="small text-secondary">Nenhum vínculo ainda.</li>'}
        </ul>
        <div class="row g-2">
          <div class="col-12 col-sm-4">
            <select id="vinc-rel" class="form-select form-select-sm" aria-label="Relação">
              ${ORDEM_REL.map(k => `<option value="${k}">${RELACOES[k].ativo}</option>`).join('')}
            </select>
          </div>
          <div class="col-12 col-sm-8">
            <input id="vinc-alvo" list="vinc-opcoes" class="form-control form-control-sm" placeholder="Digite para buscar a outra legislação" aria-label="Outra legislação" autocomplete="off">
            <datalist id="vinc-opcoes">${[...alvos.keys()].map(r => `<option value="${Utils.esc(r)}">`).join('')}</datalist>
          </div>
        </div>
        <p class="small text-secondary mt-1 mb-2">Leia assim: “esta legislação” + relação + “a escolhida”. Ex.: esta <em>revoga</em> a escolhida.</p>
        <button type="button" class="btn btn-sm btn-primary" id="vinc-add"><i class="bi bi-link-45deg"></i> Vincular</button>`;
    };

    const el = Modal.abrir({
      titulo: novo ? 'Nova legislação' : 'Editar legislação',
      corpo: `
        <form id="f-leg" novalidate>
          ${Drive.campoArquivo(novo, l?.nome_arquivo)}
          <label class="form-label" for="fg-titulo">Título</label>
          <input id="fg-titulo" name="titulo" class="form-control mb-3" required value="${Utils.esc(l?.titulo)}">
          <div class="row g-3 mb-3">
            <div class="col-12 col-sm-5">
              <label class="form-label" for="fg-tipo">Tipo</label>
              <input id="fg-tipo" name="tipo" class="form-control" list="tipos-leg" value="${Utils.esc(l?.tipo ?? '')}" placeholder="Ex.: Portaria">
              <datalist id="tipos-leg">${TIPOS.map(t => `<option value="${t}">`).join('')}</datalist>
            </div>
            <div class="col-6 col-sm-4">
              <label class="form-label" for="fg-num">Número</label>
              <input id="fg-num" name="numero" class="form-control" value="${Utils.esc(l?.numero)}" placeholder="Ex.: 293-R">
            </div>
            <div class="col-6 col-sm-3">
              <label class="form-label" for="fg-ano">Ano</label>
              <input id="fg-ano" name="ano" type="number" min="1900" max="2100" class="form-control" value="${l?.ano ?? ''}">
            </div>
          </div>
          <label class="form-label" for="fg-tema">Tema</label>
          <input id="fg-tema" name="tema" class="form-control mb-3" list="temas-leg" value="${Utils.esc(l?.tema)}" placeholder="Ex.: Calendário escolar">
          <datalist id="temas-leg">${valores('tema').map(t => `<option value="${Utils.esc(t)}">`).join('')}</datalist>
          <label class="form-label" for="fg-vigencia">Vigência</label>
          <select id="fg-vigencia" name="vigencia" class="form-select mb-1">
            <option value="vigente" ${(l?.vigencia ?? 'vigente') === 'vigente' ? 'selected' : ''}>Vigente</option>
            <option value="historica" ${l?.vigencia === 'historica' ? 'selected' : ''}>Histórica (não vigente)</option>
          </select>
          <p class="small text-secondary mb-3">Histórica continua na Biblioteca, com selo, só para consulta da legislação da época.</p>
          <label class="form-label" for="fg-link">Link oficial (opcional)</label>
          <input id="fg-link" name="link_oficial" type="url" class="form-control mb-3" value="${Utils.esc(l?.link_oficial)}" placeholder="https://…">
          <label class="form-label" for="fg-ementa">Ementa</label>
          <textarea id="fg-ementa" name="ementa" class="form-control" rows="3">${Utils.esc(l?.ementa)}</textarea>
        </form>
        <div id="vinc-area"></div>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-leg');
        const arquivo = form.arquivo.files[0];
        if (novo && !arquivo && !form.link_oficial.value.trim()) { Utils.toast('Escolha o arquivo ou informe o link oficial.', 'erro'); return false; }
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe o título.', 'erro'); return false; }
        const tipo = form.tipo.value.trim() || 'Outro';
        const dados = {
          titulo: form.titulo.value.trim(), tipo,
          numero: form.numero.value.trim() || null,
          ano: form.ano.value ? Number(form.ano.value) : null,
          tema: form.tema.value.trim() || null,
          ementa: form.ementa.value.trim() || null,
          link_oficial: form.link_oficial.value.trim() || null,
          vigencia: form.vigencia.value === 'historica' ? 'historica' : 'vigente'
        };
        let enviado = null;
        if (arquivo) {
          Utils.toast('Enviando para o Drive…');
          enviado = await Drive.enviar(arquivo, ['Legislações', tipo]);
          Object.assign(dados, { drive_file_id: enviado.id, nome_arquivo: enviado.nome, mime_type: enviado.mime, tamanho: enviado.tamanho });
        }
        const { error } = novo
          ? await Db.client.from('legislacoes').insert(dados)
          : await Db.client.from('legislacoes').update(dados).eq('id', l.id);
        if (error) {
          if (enviado) Drive.excluir(enviado.id).catch(() => {});
          throw error;
        }
        if (!novo && enviado) Drive.excluir(l.drive_file_id).catch(() => {});
        Utils.toast(novo ? 'Legislação salva.' : 'Legislação atualizada.');
        mudou = false;
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('legislacoes').delete().eq('id', l.id);
        if (error) throw error;
        if (l.drive_file_id) Drive.excluir(l.drive_file_id).catch(() => Utils.toast('Registro excluído, mas o arquivo ficou no Drive.', 'erro'));
        Utils.toast('Legislação excluída.');
        mudou = false;
        aoMudar();
      }
    });

    // Vínculos são gravados na hora (não dependem do botão Salvar)
    const area = el.querySelector('#vinc-area');
    const desenharVinculos = () => { area.innerHTML = secaoVinculos(); };
    desenharVinculos();
    area.onclick = async e => {
      const remover = e.target.closest('[data-remover]');
      const adicionar = e.target.closest('#vinc-add');
      try {
        if (remover) {
          const { error } = await Db.client.from('legislacao_vinculos').delete().eq('id', remover.dataset.remover);
          if (error) throw error;
          vinculos = vinculos.filter(v => v.id !== remover.dataset.remover);
          mudou = true;
          desenharVinculos();
        } else if (adicionar) {
          const rel = area.querySelector('#vinc-rel').value;
          const campo = area.querySelector('#vinc-alvo');
          const destino = alvos.get(campo.value.trim());
          if (!destino) { campo.focus(); Utils.toast('Escolha uma legislação da lista.', 'erro'); return; }
          const repetido = vinculos.some(v =>
            (v.origem_id === l.id && v.destino_id === destino && v.relacao === rel) ||
            (rel === 'ver_tambem' && v.relacao === 'ver_tambem' && v.origem_id === destino && v.destino_id === l.id));
          if (repetido) { Utils.toast('Esse vínculo já existe.', 'erro'); return; }
          adicionar.disabled = true;
          const { data, error } = await Db.client.from('legislacao_vinculos')
            .insert({ origem_id: l.id, destino_id: destino, relacao: rel }).select().single();
          if (error) { adicionar.disabled = false; throw error; }
          vinculos.push(data);
          mudou = true;
          desenharVinculos();
        }
      } catch (err) { Utils.erro(err); }
    };
    el.addEventListener('hidden.bs.modal', () => { if (mudou) aoMudar(); }, { once: true });

    Utils.arrastarNaJanela(el, arquivos => Utils.receberArquivo(el, arquivos[0]));

    setTimeout(() => el.querySelector('#f-arquivo')?.focus(), 300);
  };

  const render = async box => {
    cache = await carregar();
    box.innerHTML = `
      <div class="barra-aba">
        <button class="btn btn-light" id="lote-leg"><i class="bi bi-files"></i> Importar em lote</button>
        <button class="btn btn-primary" id="nova-leg"><i class="bi bi-plus-lg"></i> Nova legislação</button>
      </div>
      <div class="filtros">
        <input id="fl-busca" type="search" class="form-control form-control-sm" placeholder="Buscar por título ou ementa" value="${Utils.esc(f.busca)}" aria-label="Buscar">
        <input id="fl-numero" class="form-control form-control-sm" placeholder="Nº" value="${Utils.esc(f.numero)}" aria-label="Filtrar por número" style="max-width:110px">
        <select id="fl-vigencia" class="form-select form-select-sm" aria-label="Vigência">
          <option value="" ${!f.vigencia ? 'selected' : ''}>Todas</option>
          <option value="vigente" ${f.vigencia === 'vigente' ? 'selected' : ''}>Vigentes (${cache.filter(l => !ehHistorica(l)).length})</option>
          <option value="historica" ${f.vigencia === 'historica' ? 'selected' : ''}>Históricas (${cache.filter(ehHistorica).length})</option>
        </select>
        <select id="fl-tipo" class="form-select form-select-sm" aria-label="Tipo">${opcoes(valores('tipo').sort(), f.tipo, 'Todos os tipos')}</select>
        <select id="fl-ano" class="form-select form-select-sm" aria-label="Ano">${opcoes(valores('ano').sort((a, b) => b - a), f.ano, 'Todos os anos')}</select>
        <select id="fl-tema" class="form-select form-select-sm" aria-label="Tema">${opcoes(valores('tema').sort(), f.tema, 'Todos os temas')}</select>
      </div>
      <p class="small text-secondary" id="leg-contagem"></p>
      <div id="leg-lista"></div>`;

    const recarregar = () => render(box);
    const desenhar = () => {
      const lista = filtrar();
      box.querySelector('#leg-contagem').textContent = cache.length ? `${lista.length} de ${cache.length}` : '';
      const area = box.querySelector('#leg-lista');
      area.innerHTML = lista.length
        ? `<ul class="lista">${lista.map(itemHtml).join('')}</ul>`
        : Utils.vazio(cache.length ? 'Nada encontrado.' : 'Nenhuma legislação ainda.', cache.length ? 'Ajuste os filtros ou a busca.' : 'Use “Nova legislação” para enviar o primeiro arquivo.');
      area.querySelectorAll('.item').forEach(li => {
        const l = cache.find(x => x.id === li.dataset.id);
        const corpo = li.querySelector('[data-acao="editar"]');
        const abrirEdicao = () => formulario(l, recarregar);
        corpo.addEventListener('click', e => {
          if (e.target.closest('[data-acao="vinculos"]')) verVinculos(l, recarregar);
          else abrirEdicao();
        });
        corpo.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === corpo) abrirEdicao(); });
        Drive.ligarBotoes(li, l, compartilharDe(l));
      });
    };

    box.querySelector('#nova-leg').onclick = () => formulario(null, recarregar);
    box.querySelector('#lote-leg').onclick = () => Lote.abrir(recarregar);
    box.querySelector('#fl-busca').oninput = e => { f.busca = e.target.value; desenhar(); };
    box.querySelector('#fl-numero').oninput = e => { f.numero = e.target.value; desenhar(); };
    ['vigencia', 'tipo', 'ano', 'tema'].forEach(k => { box.querySelector(`#fl-${k}`).onchange = e => { f[k] = e.target.value; desenhar(); }; });
    desenhar();

    // Arrastar arquivos para a tela abre a importação em lote já com eles
    Utils.arrastar(document.getElementById('view'),
      arquivos => Lote.abrir(recarregar, arquivos),
      () => box.isConnected && location.hash === '#biblioteca');
  };

  return { render, existentes: () => cache, buscar: termo => { f.busca = termo; f.tipo = ''; f.ano = ''; f.tema = ''; f.numero = ''; f.vigencia = ''; } };
})();
