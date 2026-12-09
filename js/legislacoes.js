const Legislacoes = (() => {
  let cache = [];
  const f = { busca: '', tipo: '', ano: '', tema: '', numero: '' };
  const TIPOS = ['Lei', 'Decreto', 'Portaria', 'Resolução', 'Instrução Normativa', 'Parecer', 'Orientação', 'Ofício Circular', 'Outro'];

  const carregar = async () => {
    const { data, error } = await Db.client.from('legislacoes').select('*')
      .order('ano', { ascending: false, nullsFirst: false }).order('titulo');
    if (error) throw error;
    return data;
  };

  const valores = campo => [...new Set(cache.map(l => l[campo]).filter(v => v !== null && v !== ''))];
  const opcoes = (lista, atual, vazio) =>
    `<option value="">${vazio}</option>` + lista.map(v => `<option value="${Utils.esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('');

  const identificacao = l => `${l.tipo}${l.numero ? ` nº ${l.numero}` : ''}${l.ano ? `/${l.ano}` : ''}`;

  const filtrar = () => {
    const termo = f.busca.trim().toLowerCase();
    const num = f.numero.trim().toLowerCase();
    return cache.filter(l =>
      (!f.tipo || l.tipo === f.tipo) &&
      (!f.ano || String(l.ano) === f.ano) &&
      (!f.tema || l.tema === f.tema) &&
      (!num || (l.numero ?? '').toLowerCase().includes(num)) &&
      (!termo || `${l.titulo} ${l.ementa ?? ''} ${l.nome_arquivo}`.toLowerCase().includes(termo))
    );
  };

  const itemHtml = l => `
    <li class="item" data-id="${l.id}">
      <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
        <div class="item-titulo">${Utils.esc(l.titulo)}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(identificacao(l))}</span>
          ${l.tema ? `<span>${Utils.esc(l.tema)}</span>` : ''}
          <span>${Drive.tamanho(l.tamanho)}</span>
        </div>
        ${l.ementa ? `<div class="ementa">${Utils.esc(l.ementa)}</div>` : ''}
      </div>
      <button class="btn btn-sm btn-primary" data-acao="baixar" aria-label="Baixar ${Utils.esc(l.titulo)}"><i class="bi bi-download"></i></button>
    </li>`;

  const formulario = (l, aoMudar) => {
    const novo = !l;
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
          <label class="form-label" for="fg-ementa">Ementa</label>
          <textarea id="fg-ementa" name="ementa" class="form-control" rows="3">${Utils.esc(l?.ementa)}</textarea>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-leg');
        const arquivo = form.arquivo.files[0];
        if (novo && !arquivo) { Utils.toast('Escolha o arquivo.', 'erro'); return false; }
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe o título.', 'erro'); return false; }
        const tipo = form.tipo.value.trim() || 'Outro';
        const dados = {
          titulo: form.titulo.value.trim(), tipo,
          numero: form.numero.value.trim() || null,
          ano: form.ano.value ? Number(form.ano.value) : null,
          tema: form.tema.value.trim() || null,
          ementa: form.ementa.value.trim() || null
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
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('legislacoes').delete().eq('id', l.id);
        if (error) throw error;
        Drive.excluir(l.drive_file_id).catch(() => Utils.toast('Registro excluído, mas o arquivo ficou no Drive.', 'erro'));
        Utils.toast('Legislação excluída.');
        aoMudar();
      }
    });
    setTimeout(() => el.querySelector('#f-arquivo')?.focus(), 300);
  };

  const render = async box => {
    cache = await carregar();
    box.innerHTML = `
      <div class="barra-aba"><button class="btn btn-primary" id="nova-leg"><i class="bi bi-plus-lg"></i> Nova legislação</button></div>
      <div class="filtros">
        <input id="fl-busca" type="search" class="form-control form-control-sm" placeholder="Buscar por título ou ementa" value="${Utils.esc(f.busca)}" aria-label="Buscar">
        <input id="fl-numero" class="form-control form-control-sm" placeholder="Nº" value="${Utils.esc(f.numero)}" aria-label="Filtrar por número" style="max-width:110px">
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
        corpo.addEventListener('click', abrirEdicao);
        corpo.addEventListener('keydown', e => { if (e.key === 'Enter') abrirEdicao(); });
        const bt = li.querySelector('[data-acao="baixar"]');
        bt.addEventListener('click', async () => {
          bt.disabled = true;
          try { await Drive.baixar(l.drive_file_id, l.nome_arquivo); } catch (e) { Utils.erro(e); } finally { bt.disabled = false; }
        });
      });
    };

    box.querySelector('#nova-leg').onclick = () => formulario(null, recarregar);
    box.querySelector('#fl-busca').oninput = e => { f.busca = e.target.value; desenhar(); };
    box.querySelector('#fl-numero').oninput = e => { f.numero = e.target.value; desenhar(); };
    ['tipo', 'ano', 'tema'].forEach(k => { box.querySelector(`#fl-${k}`).onchange = e => { f[k] = e.target.value; desenhar(); }; });
    desenhar();
  };

  return { render };
})();
