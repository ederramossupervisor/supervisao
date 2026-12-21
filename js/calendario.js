// Calendário escolar vivo: marcos do ano letivo guardados em
// calendario_marcos (editáveis aqui), semeados da Portaria SEDU
// nº 293-R/2026 (Anexo VII ensino regular, Anexo IX EJA), dos feriados
// nacionais e das janelas de renovação da Resolução CEE-ES nº 9.110/2025.
// Cada marco pode virar tarefa com um toque, sem duplicar.
const Calendario = (() => {
  const ANO = 2027;
  const TIPOS = {
    letivo: 'Ano letivo', jpp: 'JPP', formacao: 'Formação (FPM)',
    conselho: 'Conselho de Classe', recuperacao: 'Recuperação/EER',
    recesso: 'Recesso', ferias: 'Férias docentes', feriado: 'Feriado',
    renovacao: 'Renovação (protocolo)'
  };
  const MODALIDADES = { regular: 'Ensino regular', eja: 'EJA', geral: 'Geral' };

  let marcos = [];
  let mes = null;          // 0–11; null = mês atual (ou janeiro, fora de 2027)
  let modalidade = 'todas';

  const periodo = m => {
    const ini = Utils.fmtData(m.data_inicio);
    if (!m.data_fim || m.data_fim === m.data_inicio) return ini;
    return `${ini} a ${Utils.fmtData(m.data_fim)}`;
  };

  const filtrados = () => marcos.filter(m => modalidade === 'todas' || m.modalidade === modalidade || m.modalidade === 'geral');

  const itemHtml = m => `
    <li class="item">
      <div class="data-bloco"><strong>${m.data_inicio.slice(8, 10)}</strong><span>${Utils.MESES_CURTOS[Number(m.data_inicio.slice(5, 7)) - 1]}</span></div>
      <div class="item-corpo" data-editar="${m.id}" role="button" tabindex="0" title="Editar marco">
        <div class="item-titulo">${Utils.esc(m.titulo)}${m.confirmado ? '' : ' <span class="chip chip-alerta">a confirmar</span>'}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(TIPOS[m.tipo] ?? m.tipo)}</span>
          <span>${Utils.esc(MODALIDADES[m.modalidade] ?? m.modalidade)}</span>
          <span>${periodo(m)}</span>
        </div>
        ${m.observacao ? `<div class="item-obs">${Utils.esc(m.observacao)}</div>` : ''}
        ${m.fonte ? `<div class="item-obs">Fonte: ${Utils.esc(m.fonte)}</div>` : ''}
      </div>
      <div class="acoes">
        <button type="button" class="btn btn-sm btn-light" data-tarefa="${m.id}" title="Criar tarefa deste marco" aria-label="Criar tarefa: ${Utils.esc(m.titulo)}"><i class="bi bi-check2-square"></i></button>
      </div>
    </li>`;

  // Tarefa a partir do marco, sem duplicar: marca [calendario:<chave>]
  // na descrição, mesmo padrão das tarefas-marco de renovação.
  const criarTarefa = async m => {
    const { data: existentes, error: e1 } = await Db.client.from('tarefas')
      .select('id').ilike('descricao', `%[calendario:${m.chave}]%`).limit(1);
    if (e1) throw e1;
    if (existentes.length) { Utils.toast('Já existe tarefa para este marco.'); return; }
    const { error } = await Db.client.from('tarefas').insert({
      titulo: `${m.titulo} (${periodo(m)})`,
      descricao: `Marco do calendário escolar ${ANO}${m.fonte ? ` — ${m.fonte}` : ''}. [calendario:${m.chave}]`,
      prazo: m.data_inicio,
      prioridade: 'normal',
      status: 'pendente'
    });
    if (error) throw error;
    Utils.toast('Tarefa criada a partir do marco.');
  };

  const formulario = (m, aoMudar) => {
    const novo = !m;
    Modal.abrir({
      titulo: novo ? 'Novo marco do calendário' : 'Editar marco do calendário',
      corpo: `
        <form id="f-marco" novalidate>
          <label class="form-label" for="fm-titulo">Título</label>
          <input id="fm-titulo" name="titulo" class="form-control mb-3" required value="${Utils.esc(m?.titulo)}">
          <div class="row g-3">
            <div class="col-12 col-sm-6">
              <label class="form-label" for="fm-tipo">Tipo</label>
              <select id="fm-tipo" name="tipo" class="form-select mb-3">
                ${Object.entries(TIPOS).map(([v, r]) => `<option value="${v}" ${m?.tipo === v ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label" for="fm-modalidade">Modalidade</label>
              <select id="fm-modalidade" name="modalidade" class="form-select mb-3">
                ${Object.entries(MODALIDADES).map(([v, r]) => `<option value="${v}" ${m?.modalidade === v ? 'selected' : ''}>${r}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="row g-3">
            <div class="col-12 col-sm-6">
              <label class="form-label" for="fm-inicio">Data inicial</label>
              <input id="fm-inicio" name="data_inicio" type="date" class="form-control mb-3" required value="${Utils.esc(m?.data_inicio ?? '')}">
            </div>
            <div class="col-12 col-sm-6">
              <label class="form-label" for="fm-fim">Data final (se período)</label>
              <input id="fm-fim" name="data_fim" type="date" class="form-control mb-3" value="${Utils.esc(m?.data_fim ?? '')}">
            </div>
          </div>
          <label class="form-label" for="fm-fonte">Fonte</label>
          <input id="fm-fonte" name="fonte" class="form-control mb-3" value="${Utils.esc(m?.fonte)}" placeholder="Ex.: Portaria SEDU nº 293-R/2026, Anexo VII">
          <label class="form-label" for="fm-obs">Observação</label>
          <textarea id="fm-obs" name="observacao" class="form-control mb-3" rows="2">${Utils.esc(m?.observacao)}</textarea>
          <label class="form-check">
            <input class="form-check-input" type="checkbox" name="confirmado" ${m?.confirmado === false ? '' : 'checked'}>
            <span class="form-check-label">Data confirmada na fonte oficial</span>
          </label>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-marco');
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe o título.', 'erro'); return false; }
        if (!form.data_inicio.value) { form.data_inicio.focus(); Utils.toast('Informe a data inicial.', 'erro'); return false; }
        const dados = {
          titulo: form.titulo.value.trim(),
          tipo: form.tipo.value,
          modalidade: form.modalidade.value,
          data_inicio: form.data_inicio.value,
          data_fim: form.data_fim.value || null,
          fonte: form.fonte.value.trim() || null,
          observacao: form.observacao.value.trim() || null,
          confirmado: form.confirmado.checked,
          ano: Number(form.data_inicio.value.slice(0, 4)),
          updated_at: new Date().toISOString()
        };
        const { error } = novo
          ? await Db.client.from('calendario_marcos').insert({ ...dados, chave: `manual-${Date.now()}` })
          : await Db.client.from('calendario_marcos').update(dados).eq('id', m.id);
        if (error) throw error;
        Utils.toast(novo ? 'Marco salvo.' : 'Marco atualizado.');
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('calendario_marcos').delete().eq('id', m.id);
        if (error) throw error;
        Utils.toast('Marco excluído.');
        aoMudar();
      }
    });
  };

  const render = async view => {
    const { data, error } = await Db.client.from('calendario_marcos')
      .select('*').eq('ano', ANO).order('data_inicio').order('titulo');
    if (error) throw error;
    marcos = data;

    const agora = new Date();
    if (mes === null) mes = agora.getFullYear() === ANO ? agora.getMonth() : 0;
    const hoje = Utils.hojeISO();
    const proximos = filtrados().filter(m => (m.data_fim ?? m.data_inicio) >= hoje).slice(0, 5);
    const doMes = filtrados().filter(m => Number(m.data_inicio.slice(5, 7)) - 1 === mes
      || (m.data_fim && Number(m.data_inicio.slice(5, 7)) - 1 < mes && Number(m.data_fim.slice(5, 7)) - 1 >= mes));

    view.innerHTML = `
      <div class="cabecalho">
        <h1>Calendário escolar ${ANO}</h1>
        <button class="btn btn-primary" id="novo-marco"><i class="bi bi-plus-lg"></i> Novo marco</button>
      </div>
      <p class="small text-secondary">Marcos da <strong>Portaria SEDU nº 293-R/2026</strong> (calendário escolar 2027 — Anexo VII, ensino regular; Anexo IX, EJA), feriados nacionais e janelas de protocolo de renovação da Resolução CEE-ES nº 9.110/2025. Toque num marco para editar; o botão de tarefa cria uma tarefa dele sem duplicar.</p>

      <div class="abas" role="tablist" aria-label="Modalidade">
        ${[['todas', 'Tudo'], ['regular', 'Ensino regular'], ['eja', 'EJA']].map(([v, r]) =>
          `<button role="tab" class="${modalidade === v ? 'ativa' : ''}" data-modalidade="${v}" aria-selected="${modalidade === v}">${r}</button>`).join('')}
      </div>

      ${proximos.length ? `<h2 class="secao">Próximos marcos</h2><ul class="lista">${proximos.map(itemHtml).join('')}</ul>` : ''}

      <div class="cal-barra">
        <button class="btn btn-sm btn-light" id="mes-anterior" aria-label="Mês anterior" ${mes === 0 ? 'disabled' : ''}><i class="bi bi-chevron-left"></i></button>
        <h2 class="cal-titulo" style="text-transform:capitalize">${Utils.MESES[mes]} de ${ANO}</h2>
        <button class="btn btn-sm btn-light" id="mes-seguinte" aria-label="Mês seguinte" ${mes === 11 ? 'disabled' : ''}><i class="bi bi-chevron-right"></i></button>
      </div>
      ${doMes.length ? `<ul class="lista">${doMes.map(itemHtml).join('')}</ul>`
        : Utils.vazio('Nenhum marco neste mês.', 'Use as setas para navegar pelos meses de 2027.')}`;

    const recarregar = () => render(view);
    view.querySelector('#novo-marco').onclick = () => formulario(null, recarregar);
    view.querySelectorAll('[data-modalidade]').forEach(b => {
      b.onclick = () => { modalidade = b.dataset.modalidade; render(view); };
    });
    view.querySelector('#mes-anterior').onclick = () => { if (mes > 0) { mes--; render(view); } };
    view.querySelector('#mes-seguinte').onclick = () => { if (mes < 11) { mes++; render(view); } };
    view.querySelectorAll('[data-editar]').forEach(el => {
      const m = marcos.find(x => x.id === el.dataset.editar);
      el.addEventListener('click', () => formulario(m, recarregar));
      el.addEventListener('keydown', e => { if (e.key === 'Enter') formulario(m, recarregar); });
    });
    view.querySelectorAll('[data-tarefa]').forEach(b => {
      b.addEventListener('click', async () => {
        b.disabled = true;
        try { await criarTarefa(marcos.find(x => x.id === b.dataset.tarefa)); }
        catch (e) { Utils.erro(e); }
        finally { b.disabled = false; }
      });
    });
  };

  return { render };
})();
