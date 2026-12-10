const Tarefas = (() => {
  let filtroEscola = '';
  let cache = [];
  const ROTULO_PRIORIDADE = { alta: 'Alta', normal: 'Normal', baixa: 'Baixa' };

  const carregar = async () => {
    const { data, error } = await Db.client
      .from('tarefas')
      .select('*, escolas(nome)')
      .order('prazo', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  };

  const itemHtml = t => {
    const feita = t.status === 'concluida';
    const atrasada = !feita && t.prazo && t.prazo < Utils.hojeISO();
    return `
      <li class="item ${feita ? 'item-feita' : ''}" data-id="${t.id}">
        <input class="form-check-input item-check" type="checkbox" ${feita ? 'checked' : ''} aria-label="Marcar como concluída">
        <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(t.titulo)}</div>
          <div class="item-meta">
            ${t.escolas ? `<span>${Utils.esc(Utils.escolaCurta(t.escolas.nome))}</span>` : ''}
            ${t.prazo ? `<span class="${atrasada ? 'texto-alerta' : ''}"><i class="bi bi-calendar3"></i> ${atrasada ? 'Venceu em ' : ''}${Utils.fmtData(t.prazo)}</span>` : ''}
            ${t.prioridade === 'alta' && !feita ? '<span class="chip chip-alerta">Prioridade alta</span>' : ''}
          </div>
        </div>
      </li>`;
  };

  const alternar = async (id, feita) => {
    const { error } = await Db.client.from('tarefas').update({
      status: feita ? 'concluida' : 'pendente',
      concluida_em: feita ? new Date().toISOString() : null
    }).eq('id', id);
    if (error) throw error;
  };

  // Liga checkbox e clique de edição em uma lista de tarefas
  const ligar = (container, lista, aoMudar) => {
    container.querySelectorAll('.item').forEach(li => {
      const t = lista.find(x => x.id === li.dataset.id);
      if (!t) return;
      li.querySelector('.item-check').addEventListener('change', async e => {
        try { await alternar(t.id, e.target.checked); aoMudar(); } catch (err) { Utils.erro(err); e.target.checked = !e.target.checked; }
      });
      const corpo = li.querySelector('[data-acao="editar"]');
      const abrirEdicao = () => formulario(t, aoMudar);
      corpo.addEventListener('click', abrirEdicao);
      corpo.addEventListener('keydown', e => { if (e.key === 'Enter') abrirEdicao(); });
    });
  };

  const formulario = (t, aoMudar) => {
    const novo = !t;
    const el = Modal.abrir({
      titulo: novo ? 'Nova tarefa' : 'Editar tarefa',
      corpo: `
        <form id="f-tarefa" novalidate>
          <label class="form-label" for="ft-titulo">Tarefa</label>
          <input id="ft-titulo" name="titulo" class="form-control mb-3" required value="${Utils.esc(t?.titulo)}">
          <label class="form-label" for="ft-desc">Detalhes</label>
          <textarea id="ft-desc" name="descricao" class="form-control mb-3" rows="3">${Utils.esc(t?.descricao)}</textarea>
          <div class="row g-3">
            <div class="col-12 col-sm-6">
              <label class="form-label" for="ft-escola">Escola</label>
              <select id="ft-escola" name="escola_id" class="form-select">${App.opcoesEscolas(t?.escola_id, 'Nenhuma')}</select>
            </div>
            <div class="col-6 col-sm-3">
              <label class="form-label" for="ft-prazo">Prazo</label>
              <input id="ft-prazo" name="prazo" type="date" class="form-control" value="${t?.prazo ?? ''}">
            </div>
            <div class="col-6 col-sm-3">
              <label class="form-label" for="ft-prio">Prioridade</label>
              <select id="ft-prio" name="prioridade" class="form-select">
                ${Object.entries(ROTULO_PRIORIDADE).map(([v, r]) => `<option value="${v}" ${(t?.prioridade ?? 'normal') === v ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
          </div>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-tarefa');
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe a tarefa.', 'erro'); return false; }
        const dados = {
          titulo: form.titulo.value.trim(),
          descricao: form.descricao.value.trim() || null,
          escola_id: form.escola_id.value || null,
          prazo: form.prazo.value || null,
          prioridade: form.prioridade.value
        };
        const q = novo ? Db.client.from('tarefas').insert(dados) : Db.client.from('tarefas').update(dados).eq('id', t.id);
        const { error } = await q;
        if (error) throw error;
        Utils.toast(novo ? 'Tarefa criada.' : 'Tarefa atualizada.');
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('tarefas').delete().eq('id', t.id);
        if (error) throw error;
        Utils.toast('Tarefa excluída.');
        aoMudar();
      }
    });
    setTimeout(() => el.querySelector('#ft-titulo')?.focus(), 300);
  };

  const render = async view => {
    cache = await carregar();
    const lista = filtroEscola ? cache.filter(t => t.escola_id === filtroEscola) : cache;
    const pendentes = lista.filter(t => t.status === 'pendente');
    const feitas = lista.filter(t => t.status === 'concluida')
      .sort((a, b) => (b.concluida_em ?? '').localeCompare(a.concluida_em ?? ''));

    view.innerHTML = `
      <div class="cabecalho">
        <h1>Tarefas</h1>
        <button class="btn btn-primary" id="nova-tarefa"><i class="bi bi-plus-lg"></i> Nova tarefa</button>
      </div>
      <div class="filtros">
        <select id="filtro-escola" class="form-select form-select-sm" aria-label="Filtrar por escola">
          ${App.opcoesEscolas(filtroEscola, 'Todas as escolas')}
        </select>
      </div>
      <h2 class="secao">A fazer <span class="contagem">${pendentes.length}</span></h2>
      ${pendentes.length ? `<ul class="lista" id="lista-pendentes">${pendentes.map(itemHtml).join('')}</ul>` : Utils.vazio('Nenhuma tarefa pendente.', 'Use “Nova tarefa” para registrar o que precisa fazer.')}
      <details class="mt-4" ${feitas.length && !pendentes.length ? 'open' : ''}>
        <summary class="secao">Concluídas <span class="contagem">${feitas.length}</span></summary>
        ${feitas.length ? `<ul class="lista" id="lista-feitas">${feitas.map(itemHtml).join('')}</ul>` : '<p class="text-secondary">Ainda não há tarefas concluídas.</p>'}
      </details>`;

    const recarregar = () => render(view);
    view.querySelector('#nova-tarefa').onclick = () => formulario(null, recarregar);
    view.querySelector('#filtro-escola').onchange = e => { filtroEscola = e.target.value; recarregar(); };
    ligar(view, lista, recarregar);
  };

  return { render, itemHtml, ligar };
})();
