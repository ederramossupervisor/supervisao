const Modelos = (() => {
  let cache = [];
  const f = { busca: '', categoria: '' };

  const carregar = async () => {
    const { data, error } = await Db.client.from('modelos').select('*').order('categoria').order('titulo');
    if (error) throw error;
    return data;
  };

  const categorias = () => [...new Set(cache.map(m => m.categoria))].sort();

  const filtrar = () => {
    const termo = f.busca.trim().toLowerCase();
    return cache.filter(m =>
      (!f.categoria || m.categoria === f.categoria) &&
      (!termo || `${m.titulo} ${m.descricao ?? ''} ${m.nome_arquivo}`.toLowerCase().includes(termo))
    );
  };

  const itemHtml = m => `
    <li class="item" data-id="${m.id}">
      <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
        <div class="item-titulo">${Utils.esc(m.titulo)}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(m.categoria)}</span>
          <span>${Utils.esc(m.nome_arquivo)}</span>
          <span>${Drive.tamanho(m.tamanho)}</span>
        </div>
        ${m.descricao ? `<div class="ementa">${Utils.esc(m.descricao)}</div>` : ''}
      </div>
      <button class="btn btn-sm btn-primary" data-acao="baixar" aria-label="Baixar ${Utils.esc(m.titulo)}"><i class="bi bi-download"></i></button>
    </li>`;

  const formulario = (m, aoMudar) => {
    const novo = !m;
    const el = Modal.abrir({
      titulo: novo ? 'Novo modelo' : 'Editar modelo',
      corpo: `
        <form id="f-mod" novalidate>
          ${Drive.campoArquivo(novo, m?.nome_arquivo)}
          <label class="form-label" for="fm-titulo">Título</label>
          <input id="fm-titulo" name="titulo" class="form-control mb-3" required value="${Utils.esc(m?.titulo)}">
          <label class="form-label" for="fm-cat">Categoria</label>
          <input id="fm-cat" name="categoria" class="form-control mb-3" list="cats-mod" value="${Utils.esc(m?.categoria ?? '')}" placeholder="Ex.: Ofício, Ata, Relatório">
          <datalist id="cats-mod">${categorias().map(c => `<option value="${Utils.esc(c)}">`).join('')}</datalist>
          <label class="form-label" for="fm-desc">Descrição</label>
          <textarea id="fm-desc" name="descricao" class="form-control" rows="2">${Utils.esc(m?.descricao)}</textarea>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-mod');
        const arquivo = form.arquivo.files[0];
        if (novo && !arquivo) { Utils.toast('Escolha o arquivo.', 'erro'); return false; }
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe o título.', 'erro'); return false; }
        const categoria = form.categoria.value.trim() || 'Geral';
        const dados = { titulo: form.titulo.value.trim(), categoria, descricao: form.descricao.value.trim() || null };
        let enviado = null;
        if (arquivo) {
          Utils.toast('Enviando para o Drive…');
          enviado = await Drive.enviar(arquivo, ['Modelos', categoria]);
          Object.assign(dados, { drive_file_id: enviado.id, nome_arquivo: enviado.nome, mime_type: enviado.mime, tamanho: enviado.tamanho });
        }
        const { error } = novo
          ? await Db.client.from('modelos').insert(dados)
          : await Db.client.from('modelos').update(dados).eq('id', m.id);
        if (error) {
          if (enviado) Drive.excluir(enviado.id).catch(() => {});
          throw error;
        }
        if (!novo && enviado) Drive.excluir(m.drive_file_id).catch(() => {});
        Utils.toast(novo ? 'Modelo salvo.' : 'Modelo atualizado.');
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('modelos').delete().eq('id', m.id);
        if (error) throw error;
        Drive.excluir(m.drive_file_id).catch(() => Utils.toast('Registro excluído, mas o arquivo ficou no Drive.', 'erro'));
        Utils.toast('Modelo excluído.');
        aoMudar();
      }
    });
    setTimeout(() => el.querySelector('#f-arquivo')?.focus(), 300);
  };

  const render = async box => {
    cache = await carregar();
    box.innerHTML = `
      <div class="barra-aba"><button class="btn btn-primary" id="novo-mod"><i class="bi bi-plus-lg"></i> Novo modelo</button></div>
      <div class="filtros">
        <input id="fm-busca" type="search" class="form-control form-control-sm" placeholder="Buscar modelos" value="${Utils.esc(f.busca)}" aria-label="Buscar">
        <select id="fm-filtro-cat" class="form-select form-select-sm" aria-label="Categoria">
          <option value="">Todas as categorias</option>
          ${categorias().map(c => `<option value="${Utils.esc(c)}" ${c === f.categoria ? 'selected' : ''}>${Utils.esc(c)}</option>`).join('')}
        </select>
      </div>
      <div id="mod-lista"></div>`;

    const recarregar = () => render(box);
    const desenhar = () => {
      const lista = filtrar();
      const area = box.querySelector('#mod-lista');
      area.innerHTML = lista.length
        ? `<ul class="lista">${lista.map(itemHtml).join('')}</ul>`
        : Utils.vazio(cache.length ? 'Nada encontrado.' : 'Nenhum modelo ainda.', cache.length ? 'Ajuste a busca ou a categoria.' : 'Use “Novo modelo” para enviar o primeiro documento.');
      area.querySelectorAll('.item').forEach(li => {
        const m = cache.find(x => x.id === li.dataset.id);
        const corpo = li.querySelector('[data-acao="editar"]');
        const abrirEdicao = () => formulario(m, recarregar);
        corpo.addEventListener('click', abrirEdicao);
        corpo.addEventListener('keydown', e => { if (e.key === 'Enter') abrirEdicao(); });
        const bt = li.querySelector('[data-acao="baixar"]');
        bt.addEventListener('click', async () => {
          bt.disabled = true;
          try { await Drive.baixar(m.drive_file_id, m.nome_arquivo); } catch (e) { Utils.erro(e); } finally { bt.disabled = false; }
        });
      });
    };

    box.querySelector('#novo-mod').onclick = () => formulario(null, recarregar);
    box.querySelector('#fm-busca').oninput = e => { f.busca = e.target.value; desenhar(); };
    box.querySelector('#fm-filtro-cat').onchange = e => { f.categoria = e.target.value; desenhar(); };
    desenhar();
  };

  return { render };
})();
