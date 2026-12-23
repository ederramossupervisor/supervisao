const Agenda = (() => {
  let aba = 'proximas';
  let modo = (() => { try { return localStorage.getItem('agenda-modo') || 'lista'; } catch (_) { return 'lista'; } })();
  let ref = Utils.hojeISO(); // data de referência das visões Dia/Semana/Mês
  const MODOS = [['lista', 'Lista'], ['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']];
  let lista = [];
  const selecionados = new Set();
  const TIPOS = ['Circuito de Gestão', 'Reunião', 'Formação', 'Outro'];
  // Agendamentos antigos (sem a coluna preenchida) contam como "precisa de veículo"
  const precisaVeiculo = a => a.precisa_veiculo !== false;
  // Compromissos sem escola (agenda pessoal) usam a finalidade como título
  const titulo = a => (a.escolas?.nome ? Utils.escolaCurta(a.escolas.nome) : (a.finalidade || 'Compromisso'));

  const carregar = async () => {
    const hoje = Utils.hojeISO();
    let q = Db.client.from('agendamentos').select('*, escolas(nome)');
    q = aba === 'proximas'
      ? q.gte('data', hoje).order('data', { ascending: true }).order('hora_inicio', { ascending: true })
      : q.lt('data', hoje).order('data', { ascending: false }).order('hora_inicio', { ascending: false }).limit(60);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  };

  // temNota: true/false mostra se a visita já tem nota; undefined não mostra nada. compacto: sem controles de veículo
  const itemHtml = (a, { selecionavel = false, marcado = false, temNota, compacto = false } = {}) => {
    const d = Utils.paraData(a.data);
    const veic = precisaVeiculo(a);
    return `
      <li class="item item-agenda ${a.cancelado ? 'item-cancelado' : ''}" data-id="${a.id}">
        ${selecionavel && !compacto && !a.cancelado && veic ? `<input class="form-check-input item-check" type="checkbox" ${marcado ? 'checked' : ''} aria-label="Incluir no e-mail de veículo">` : ''}
        <div class="data-bloco" aria-label="${Utils.fmtData(a.data)}">
          <strong>${String(d.getDate()).padStart(2, '0')}</strong>
          <span>${Utils.MESES_CURTOS[d.getMonth()]}</span>
        </div>
        <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(titulo(a))}</div>
          <div class="item-meta">
            <span><i class="bi bi-clock"></i> ${Utils.fmtHora(a.hora_inicio)} às ${Utils.fmtHora(a.hora_fim)}</span>
            ${a.escola_id ? `<span>${Utils.esc(a.finalidade)}</span>` : '<span class="chip"><i class="bi bi-person"></i> Sem escola</span>'}
            <span class="chip">${Utils.esc(a.tipo)}</span>
            ${a.data === Utils.hojeISO() ? '<span class="chip chip-destaque">Hoje</span>' : ''}
            ${a.serie_id ? '<span class="chip" title="Faz parte de um agendamento recorrente"><i class="bi bi-arrow-repeat"></i> Recorrente</span>' : ''}
            ${a.cancelado ? '<span class="chip chip-cancelado"><i class="bi bi-x-circle"></i> Cancelado</span>' : ''}
            ${temNota === true && !a.cancelado ? '<span class="chip chip-ok"><i class="bi bi-journal-check"></i> Com nota</span>' : ''}
            ${temNota === false && !a.cancelado ? '<span class="chip chip-alerta"><i class="bi bi-journal-x"></i> Sem nota</span>' : ''}
            ${!compacto && !veic && !a.cancelado ? '<span class="chip"><i class="bi bi-car-front"></i> Sem veículo</span>' : ''}
            ${!compacto && veic && a.veiculo_solicitado && !a.cancelado ? '<span class="chip chip-ok"><i class="bi bi-check2"></i> Veículo solicitado</span>' : ''}
          </div>
          ${a.observacoes ? `<div class="item-obs">${Utils.linkificar(a.observacoes)}</div>` : ''}
          ${!a.cancelado && a.data <= Utils.hojeISO() ? `<button type="button" class="btn-registro ${temNota ? 'tem-registro' : ''}" data-acao="registro"><i class="bi ${temNota ? 'bi-journal-check' : 'bi-journal-plus'}"></i> ${temNota ? 'Editar registro da visita' : 'Registrar visita'}</button>` : ''}
        </div>
        <button type="button" class="btn-nota ${temNota ? 'tem-nota' : ''}" data-acao="nota" title="Nota desta visita" aria-label="Nota desta visita"><i class="bi ${temNota ? 'bi-journal-check' : 'bi-journal-text'}"></i></button>
        ${a.cancelado ? '' : '<button type="button" class="btn-nota" data-acao="roteiro" title="Roteiro/checklist desta visita" aria-label="Roteiro desta visita"><i class="bi bi-list-check"></i></button>'}
        ${a.cancelado ? '' : '<button type="button" class="btn-nota" data-acao="tarefa" title="Criar tarefa desta visita" aria-label="Criar tarefa desta visita"><i class="bi bi-clipboard-plus"></i></button>'}
        ${compacto || a.cancelado || !veic ? '' : `<button type="button" class="btn-veiculo ${a.veiculo_solicitado ? 'ok' : 'pendente'}" data-acao="veiculo"
          title="${a.veiculo_solicitado ? 'Veículo solicitado (clique para desmarcar)' : 'Veículo ainda não solicitado (clique para marcar como solicitado)'}"
          aria-label="${a.veiculo_solicitado ? 'Veículo solicitado' : 'Veículo não solicitado'}" aria-pressed="${!!a.veiculo_solicitado}">
          <i class="bi bi-car-front-fill"></i>
        </button>`}
      </li>`;
  };

  // Liga o botão de carro (marca/desmarca veículo solicitado) nos itens de um container
  const ligarVeiculo = (container, itens, aoMudar) => {
    container.querySelectorAll('.item-agenda').forEach(li => {
      const a = itens.find(x => x.id === li.dataset.id);
      const btn = li.querySelector('[data-acao="veiculo"]');
      if (!a || !btn) return;
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        btn.disabled = true;
        try {
          const { error } = await Db.client.from('agendamentos')
            .update({ veiculo_solicitado: !a.veiculo_solicitado }).eq('id', a.id);
          if (error) throw error;
          Utils.toast(a.veiculo_solicitado ? 'Veículo desmarcado.' : 'Veículo marcado como solicitado.');
          aoMudar();
        } catch (err) { Utils.erro(err); btn.disabled = false; }
      });
    });
  };

  // Quais visitas já têm nota (no banco ou guardada no aparelho aguardando envio).
  // Devolve null quando não foi possível consultar, para não afirmar o que não se sabe.
  const comNota = async ids => {
    const conjunto = new Set();
    if (ids.length) {
      const { data, error } = await Db.client.from('notas').select('agendamento_id').in('agendamento_id', ids);
      if (error) return null;
      data.forEach(n => conjunto.add(n.agendamento_id));
    }
    (await FilaNotas.listar().catch(() => [])).forEach(p => { if (p.dados?.agendamento_id) conjunto.add(p.dados.agendamento_id); });
    return conjunto;
  };

  // Liga o botão de tarefa: abre o formulário com escola e prazo sugeridos e o que foi anotado na visita
  const ligarTarefas = (container, itens, aoMudar = () => {}) => {
    container.querySelectorAll('.item-agenda').forEach(li => {
      const a = itens.find(x => x.id === li.dataset.id);
      const btn = li.querySelector('[data-acao="tarefa"]');
      if (!a || !btn) return;
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        btn.disabled = true;
        try {
          const { data } = await Db.client.from('notas').select('id, conteudo').eq('agendamento_id', a.id).order('created_at').limit(1);
          const conteudo = (data?.[0]?.conteudo ?? '').trim();
          Tarefas.nova({
            titulo: `Providências - ${titulo(a)} - ${Utils.fmtData(a.data).slice(0, 5)}`,
            descricao: [
              conteudo ? `${conteudo.slice(0, 600)}${conteudo.length > 600 ? '…' : ''}` : '',
              `Origem: visita de ${Utils.fmtData(a.data)}${a.finalidade ? ` (${a.finalidade})` : ''}`
            ].filter(Boolean).join('\n\n'),
            escola_id: a.escola_id,
            prazo: Tarefas.prazoSugerido(a.data),
            // a tarefa fica ligada à visita e, se já existir, à nota dela
            agendamento_id: a.id,
            nota_id: data?.[0]?.id ?? null
          }, aoMudar);
        } catch (err) { Utils.erro(err); } finally { btn.disabled = false; }
      });
    });
  };

  // Liga o botão de nota (abre ou cria a nota da visita)
  const ligarNotas = (container, itens, aoMudar = () => {}) => {
    container.querySelectorAll('.item-agenda').forEach(li => {
      const a = itens.find(x => x.id === li.dataset.id);
      const btn = li.querySelector('[data-acao="nota"]');
      if (!a || !btn) return;
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        btn.disabled = true;
        // sem escola, o título da nota usa a finalidade
        try { await Notas.daVisita({ ...a, escolas: a.escolas ?? { nome: titulo(a) } }, aoMudar); } catch (err) { Utils.erro(err); } finally { btn.disabled = false; }
      });
    });
  };

  const formulario = (a, aoMudar, preset = {}) => {
    const novo = !a;
    const el = Modal.abrir({
      titulo: novo ? 'Novo agendamento' : 'Editar agendamento',
      corpo: `
        <form id="f-ag" novalidate>
          <label class="form-label" for="fa-escola">Escola <span class="text-muted">(opcional)</span></label>
          <select id="fa-escola" name="escola_id" class="form-select mb-3">${App.opcoesEscolas(a?.escola_id ?? preset.escola_id, 'Sem escola (compromisso pessoal)')}</select>
          <div class="row g-3 mb-3">
            <div class="col-12 col-sm-4">
              <label class="form-label" for="fa-data">Data</label>
              <input id="fa-data" name="data" type="date" class="form-control" required value="${a?.data ?? preset.data ?? ''}">
            </div>
            <div class="col-6 col-sm-4">
              <label class="form-label" for="fa-ini">Início</label>
              <input id="fa-ini" name="hora_inicio" type="time" class="form-control" required value="${Utils.horaInput(a?.hora_inicio)}">
            </div>
            <div class="col-6 col-sm-4">
              <label class="form-label" for="fa-fim">Fim</label>
              <input id="fa-fim" name="hora_fim" type="time" class="form-control" required value="${Utils.horaInput(a?.hora_fim)}">
            </div>
          </div>
          ${novo ? Recorrencia.camposHtml('fa') : ''}
          ${!novo && a.serie_id ? `
          <label class="form-label" for="fa-escopo"><i class="bi bi-arrow-repeat"></i> Alterações e exclusão valem para</label>
          <select id="fa-escopo" class="form-select mb-3">
            <option value="este">Somente este agendamento</option>
            <option value="seguintes">Este e os próximos da série</option>
          </select>` : ''}
          <label class="form-label" for="fa-vt">VT do Circuito</label>
          <select id="fa-vt" name="vt_id" class="form-select mb-3"><option value="${a?.vt_id ?? preset.vt_id ?? ''}">${a?.vt_id || preset.vt_id ? 'Carregando…' : 'Não é VT do Circuito'}</option></select>
          <label class="form-label" for="fa-fin">Finalidade</label>
          <input id="fa-fin" name="finalidade" class="form-control mb-3" placeholder="Ex.: Execução III" required value="${Utils.esc(a?.finalidade ?? preset.finalidade)}">
          <label class="form-label" for="fa-tipo">Tipo</label>
          <input id="fa-tipo" name="tipo" class="form-control mb-3" list="tipos-ag" value="${Utils.esc(a?.tipo ?? 'Circuito de Gestão')}">
          <datalist id="tipos-ag">${TIPOS.map(t => `<option value="${t}">`).join('')}</datalist>
          <label class="form-label" for="fa-obs">Observações</label>
          <textarea id="fa-obs" name="observacoes" class="form-control" rows="2" placeholder="Cole links aqui (ex.: https://…)">${Utils.esc(a?.observacoes)}</textarea>
          <div class="form-text" id="fa-obs-links" hidden></div>
          <div class="form-check mt-3">
            <input id="fa-precisa" name="precisa_veiculo" type="checkbox" class="form-check-input" ${!a || precisaVeiculo(a) ? 'checked' : ''}>
            <label class="form-check-label" for="fa-precisa">Precisa de veículo</label>
          </div>
          <div class="form-check mt-2 ms-4" id="fa-veic-grupo">
            <input id="fa-veic" name="veiculo_solicitado" type="checkbox" class="form-check-input" ${a?.veiculo_solicitado ? 'checked' : ''}>
            <label class="form-check-label" for="fa-veic">Veículo já solicitado</label>
          </div>
          <div class="form-check mt-2">
            <input id="fa-canc" name="cancelado" type="checkbox" class="form-check-input" ${a?.cancelado ? 'checked' : ''}>
            <label class="form-check-label" for="fa-canc">Agendamento cancelado <span class="text-muted">(fica na lista, mas não entra em avisos nem no e-mail de veículo)</span></label>
          </div>
        </form>`,
      aoSalvar: async root => {
        const f = root.querySelector('#f-ag');
        const obrigatorios = ['data', 'hora_inicio', 'hora_fim', 'finalidade'];
        const falta = obrigatorios.find(n => !f[n].value.trim());
        if (falta) { f[falta].focus(); Utils.toast('Preencha data, horário e finalidade.', 'erro'); return false; }
        if (f.hora_fim.value <= f.hora_inicio.value) { f.hora_fim.focus(); Utils.toast('O horário final deve ser depois do inicial.', 'erro'); return false; }
        const dados = {
          escola_id: f.escola_id.value || null,
          vt_id: f.vt_id.value || null,
          data: f.data.value,
          hora_inicio: f.hora_inicio.value,
          hora_fim: f.hora_fim.value,
          finalidade: f.finalidade.value.trim(),
          tipo: f.tipo.value.trim() || 'Circuito de Gestão',
          observacoes: f.observacoes.value.trim() || null,
          precisa_veiculo: f.precisa_veiculo.checked,
          veiculo_solicitado: f.precisa_veiculo.checked && f.veiculo_solicitado.checked,
          cancelado: f.cancelado.checked
        };
        if (novo) {
          const rec = Recorrencia.ler(root, 'fa');
          if (rec) {
            const { datas } = Recorrencia.datas(dados.data, rec);
            if (!datas.length) { Utils.toast('A repetição não gerou nenhuma data. Confira o término.', 'erro'); return false; }
            const serie = datas.length > 1 ? crypto.randomUUID() : null;
            const { error } = await Db.client.from('agendamentos').insert(datas.map(d => ({ ...dados, data: d, serie_id: serie })));
            if (error) throw error;
            Utils.toast(`${datas.length} agendamento${datas.length > 1 ? 's' : ''} criado${datas.length > 1 ? 's' : ''}.`);
          } else {
            const { error } = await Db.client.from('agendamentos').insert(dados);
            if (error) throw error;
            Utils.toast('Agendamento criado.');
          }
        } else if (a.serie_id && root.querySelector('#fa-escopo')?.value === 'seguintes') {
          const { data: alvo, error: e1 } = await Db.client.from('agendamentos').select('id, data').eq('serie_id', a.serie_id).gte('data', a.data);
          if (e1) throw e1;
          const delta = Math.round((Utils.paraData(dados.data) - Utils.paraData(a.data)) / 86400000);
          const { data: _data, ...resto } = dados;
          const desloca = iso => { const d = Utils.paraData(iso); d.setDate(d.getDate() + delta); return Utils.paraISO(d); };
          const res = await Promise.all(alvo.map(x => Db.client.from('agendamentos')
            .update(delta ? { ...resto, data: desloca(x.data) } : resto).eq('id', x.id)));
          const falha = res.find(r => r.error);
          if (falha) throw falha.error;
          Utils.toast(`${alvo.length} agendamentos atualizados.`);
        } else {
          const { error } = await Db.client.from('agendamentos').update(dados).eq('id', a.id);
          if (error) throw error;
          Utils.toast('Agendamento atualizado.');
        }
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const seguintes = a.serie_id && el.querySelector('#fa-escopo')?.value === 'seguintes';
        const q = Db.client.from('agendamentos').delete();
        const { error } = await (seguintes ? q.eq('serie_id', a.serie_id).gte('data', a.data) : q.eq('id', a.id));
        if (error) throw error;
        Utils.toast(seguintes ? 'Agendamentos excluídos.' : 'Agendamento excluído.');
        aoMudar();
      }
    });
    Recorrencia.ligar(el, 'fa', { form: '#f-ag', data: '#fa-data', rotulo: 'a data' });
    const obs = el.querySelector('#fa-obs');
    const obsLinks = el.querySelector('#fa-obs-links');
    const atualizarLinks = () => {
      const urls = [...new Set(Utils.links(obs.value))];
      obsLinks.hidden = !urls.length;
      obsLinks.innerHTML = urls.length
        ? urls.map(Utils.badgeLink).join(' ')
        : '';
    };
    obs.addEventListener('input', atualizarLinks);
    atualizarLinks();
    const chkPrecisa = el.querySelector('#fa-precisa');
    const grupoVeic = el.querySelector('#fa-veic-grupo');
    const atualizarVeic = () => { grupoVeic.hidden = !chkPrecisa.checked; };
    chkPrecisa.addEventListener('change', atualizarVeic);
    atualizarVeic();
    Circuito.ligarSelect(el.querySelector('#f-ag'), a?.vt_id ?? preset.vt_id);
    setTimeout(() => el.querySelector('#fa-escola')?.focus(), 300);
  };

  // ---------------------------------------------------------------- visões Dia / Semana / Mês
  const somarDias = (iso, n) => { const d = Utils.paraData(iso); d.setDate(d.getDate() + n); return Utils.paraISO(d); };
  const inicioSemana = iso => somarDias(iso, -Utils.paraData(iso).getDay()); // semana de domingo a sábado
  const primeiroDoMes = iso => `${iso.slice(0, 8)}01`;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

  const barraModos = () => `
    <div class="abas abas-modo" role="tablist" aria-label="Modo de visualização">
      ${MODOS.map(([m, r]) => `<button role="tab" class="${m === modo ? 'ativa' : ''}" data-modo="${m}" aria-selected="${m === modo}">${r}</button>`).join('')}
    </div>`;

  const ligarModos = view => {
    view.querySelectorAll('[data-modo]').forEach(b => {
      b.onclick = () => {
        modo = b.dataset.modo;
        try { localStorage.setItem('agenda-modo', modo); } catch (_) { /* sem armazenamento */ }
        if (modo === 'lista') ref = Utils.hojeISO();
        render(view);
      };
    });
  };

  // período exibido: { de, ate, titulo, passo }
  const periodo = () => {
    const d = Utils.paraData(ref);
    if (modo === 'dia') return { de: ref, ate: ref, titulo: cap(Utils.dataLonga(d)) };
    if (modo === 'semana') {
      const de = inicioSemana(ref), ate = somarDias(de, 6);
      const a = Utils.paraData(de), b = Utils.paraData(ate);
      const mes = x => Utils.MESES_CURTOS[x.getMonth()];
      return { de, ate, titulo: `${a.getDate()} ${mes(a)} – ${b.getDate()} ${mes(b)} ${b.getFullYear()}` };
    }
    const primeiro = primeiroDoMes(ref);
    const ultimo = Utils.paraISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    const de = inicioSemana(primeiro);
    const fimGrade = somarDias(inicioSemana(ultimo), 6);
    return { de, ate: fimGrade, titulo: cap(`${Utils.MESES[d.getMonth()]} de ${d.getFullYear()}`) };
  };

  const navegar = sentido => {
    if (modo === 'dia') ref = somarDias(ref, sentido);
    else if (modo === 'semana') ref = somarDias(ref, 7 * sentido);
    else { const d = Utils.paraData(primeiroDoMes(ref)); d.setMonth(d.getMonth() + sentido); ref = Utils.paraISO(d); }
  };

  const porDia = itens => {
    const m = new Map();
    itens.forEach(a => { if (!m.has(a.data)) m.set(a.data, []); m.get(a.data).push(a); });
    return m;
  };

  const eventoHtml = (a, { curto = false } = {}) => `
    <button type="button" class="cal-ev ${a.cancelado ? 'cal-ev-cancelado' : ''} ${a.escola_id ? '' : 'cal-ev-pessoal'}" data-id="${a.id}"
      title="${Utils.esc(`${Utils.fmtHora(a.hora_inicio)} às ${Utils.fmtHora(a.hora_fim)} · ${titulo(a)} · ${a.finalidade ?? ''}`)}">
      <span class="cal-ev-hora">${Utils.fmtHora(a.hora_inicio)}</span><span class="cal-ev-titulo">${Utils.esc(titulo(a))}</span>
      ${curto ? '' : `<span class="cal-ev-fin">${Utils.esc(a.finalidade)}</span>`}
    </button>`;

  // Liga o que é comum às visões de calendário: editar evento, ir para o dia, novo agendamento
  const ligarCalendario = (view, itens, recarregar) => {
    view.querySelectorAll('.cal-ev').forEach(b => {
      b.onclick = e => { e.stopPropagation(); const a = itens.find(x => x.id === b.dataset.id); if (a) formulario(a, recarregar); };
    });
    view.querySelectorAll('[data-dia]').forEach(b => {
      b.onclick = () => { ref = b.dataset.dia; modo = 'dia'; try { localStorage.setItem('agenda-modo', modo); } catch (_) { /* ok */ } render(view); };
    });
    view.querySelectorAll('[data-novo-em]').forEach(b => {
      b.onclick = e => { e.stopPropagation(); formulario(null, recarregar, { data: b.dataset.novoEm }); };
    });
  };

  const renderCalendario = async view => {
    const { de, ate, titulo: tituloPeriodo } = periodo();
    const { data: itens, error } = await Db.client.from('agendamentos').select('*, escolas(nome)')
      .gte('data', de).lte('data', ate).order('data').order('hora_inicio');
    if (error) throw error;
    lista = itens;
    const hoje = Utils.hojeISO();
    const grupos = porDia(itens);
    const recarregar = () => render(view);

    let corpo;
    if (modo === 'dia') {
      const notasSet = await comNota(itens.filter(a => a.data <= hoje && !a.cancelado).map(a => a.id)).catch(() => null);
      const temNota = a => (notasSet && a.data <= hoje && !a.cancelado ? notasSet.has(a.id) : undefined);
      corpo = itens.length
        ? `<ul class="lista">${itens.map(a => itemHtml(a, { temNota: temNota(a) })).join('')}</ul>`
        : Utils.vazio('Nada agendado neste dia.', 'Use “Novo agendamento” para marcar uma visita.');
    } else if (modo === 'semana') {
      const dias = Array.from({ length: 7 }, (_, i) => somarDias(de, i));
      corpo = `<div class="cal-semana">${dias.map(dia => {
        const d = Utils.paraData(dia);
        const evs = grupos.get(dia) ?? [];
        return `
          <section class="cal-dia ${dia === hoje ? 'cal-hoje' : ''}" aria-label="${Utils.fmtData(dia)}">
            <header>
              <button type="button" class="cal-dia-num" data-dia="${dia}" title="Abrir o dia"><span>${Utils.DIAS_CURTOS[d.getDay()]}</span> <strong>${d.getDate()}</strong></button>
              <button type="button" class="btn-discreto cal-mais" data-novo-em="${dia}" title="Novo agendamento neste dia" aria-label="Novo agendamento em ${Utils.fmtData(dia)}"><i class="bi bi-plus-lg"></i></button>
            </header>
            <div class="cal-evs">${evs.length ? evs.map(a => eventoHtml(a)).join('') : '<span class="cal-vazio">—</span>'}</div>
          </section>`;
      }).join('')}</div>`;
    } else {
      const mesRef = Utils.paraData(ref).getMonth();
      const semanas = [];
      for (let ini = de; ini <= ate; ini = somarDias(ini, 7)) semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(ini, i)));
      corpo = `
        <div class="cal-mes" role="grid">
          ${Utils.DIAS_CURTOS.map(d => `<div class="cal-mes-cab" role="columnheader">${d}</div>`).join('')}
          ${semanas.flat().map(dia => {
            const d = Utils.paraData(dia);
            const evs = grupos.get(dia) ?? [];
            const MAX = 3;
            return `
              <div class="cal-cel ${d.getMonth() !== mesRef ? 'cal-fora' : ''} ${dia === hoje ? 'cal-hoje' : ''}" role="gridcell" data-dia="${dia}" tabindex="0" aria-label="${Utils.fmtData(dia)}, ${evs.length} agendamento(s)">
                <span class="cal-cel-num">${d.getDate()}</span>
                <div class="cal-cel-evs">
                  ${evs.slice(0, MAX).map(a => eventoHtml(a, { curto: true })).join('')}
                  ${evs.length > MAX ? `<span class="cal-mais-n">+${evs.length - MAX}</span>` : ''}
                </div>
              </div>`;
          }).join('')}
        </div>`;
    }

    view.innerHTML = `
      <div class="cabecalho">
        <h1>Agenda</h1>
        <button class="btn btn-primary" id="novo-ag"><i class="bi bi-plus-lg"></i> Novo agendamento</button>
      </div>
      ${barraModos()}
      <div class="cal-barra">
        <div class="btn-group">
          <button type="button" class="btn btn-light btn-sm" id="cal-ant" aria-label="Período anterior"><i class="bi bi-chevron-left"></i></button>
          <button type="button" class="btn btn-light btn-sm" id="cal-hoje">Hoje</button>
          <button type="button" class="btn btn-light btn-sm" id="cal-prox" aria-label="Próximo período"><i class="bi bi-chevron-right"></i></button>
        </div>
        <h2 class="cal-titulo" aria-live="polite">${Utils.esc(tituloPeriodo)}</h2>
      </div>
      ${corpo}`;

    view.querySelector('#novo-ag').onclick = () => formulario(null, recarregar, { data: ref });
    ligarModos(view);
    view.querySelector('#cal-ant').onclick = () => { navegar(-1); recarregar(); };
    view.querySelector('#cal-prox').onclick = () => { navegar(1); recarregar(); };
    view.querySelector('#cal-hoje').onclick = () => { ref = hoje; recarregar(); };

    if (modo === 'dia') {
      ligarVeiculo(view, itens, recarregar);
      ligarNotas(view, itens, recarregar);
      RegistroVisita.ligarBotoes(view, itens, recarregar);
      ligarTarefas(view, itens);
      Roteiro.ligarVisitas(view, itens);
      view.querySelectorAll('.item').forEach(li => {
        const a = itens.find(x => x.id === li.dataset.id);
        const corpoItem = li.querySelector('[data-acao="editar"]');
        const abrir = () => formulario(a, recarregar);
        corpoItem.addEventListener('click', e => { if (e.target.closest('a')) return; abrir(); });
        corpoItem.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('a')) abrir(); });
      });
    } else {
      ligarCalendario(view, itens, recarregar);
      view.querySelectorAll('.cal-cel').forEach(c => c.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === c) c.click(); }));
    }
  };

  const render = async view => (modo === 'lista' ? renderLista(view) : renderCalendario(view));

  const renderLista = async view => {
    lista = await carregar();
    const proximas = aba === 'proximas';
    const idsAtuais = new Set(lista.map(a => a.id));
    [...selecionados].forEach(id => { if (!idsAtuais.has(id)) selecionados.delete(id); });

    // Visitas que já aconteceram (ou acontecem hoje) mostram se têm nota
    const hoje = Utils.hojeISO();
    const notasSet = await comNota(lista.filter(a => a.data <= hoje && !a.cancelado).map(a => a.id)).catch(() => null);
    const temNota = a => (notasSet && a.data <= hoje && !a.cancelado ? notasSet.has(a.id) : undefined);

    view.innerHTML = `
      <div class="cabecalho">
        <h1>Agenda</h1>
        <button class="btn btn-primary" id="novo-ag"><i class="bi bi-plus-lg"></i> Novo agendamento</button>
      </div>
      ${barraModos()}
      <div class="abas" role="tablist">
        <button role="tab" class="${proximas ? 'ativa' : ''}" data-aba="proximas" aria-selected="${proximas}">Próximas</button>
        <button role="tab" class="${!proximas ? 'ativa' : ''}" data-aba="anteriores" aria-selected="${!proximas}">Anteriores</button>
      </div>
      ${proximas && lista.length ? `
        <div class="barra-email">
          <button class="btn btn-sm btn-light" id="sel-pendentes">Selecionar sem veículo solicitado</button>
          <button class="btn btn-sm btn-primary" id="gerar-email" ${selecionados.size ? '' : 'disabled'}>
            <i class="bi bi-envelope"></i> Gerar e-mail de veículo <span id="qtd-sel">(${selecionados.size})</span>
          </button>
        </div>` : ''}
      ${lista.length
        ? `<ul class="lista">${lista.map(a => itemHtml(a, { selecionavel: proximas, marcado: selecionados.has(a.id), temNota: temNota(a) })).join('')}</ul>`
        : Utils.vazio(proximas ? 'Nenhuma visita agendada.' : 'Sem registros anteriores.', proximas ? 'Use “Novo agendamento” para marcar uma visita.' : '')}`;

    const recarregar = () => render(view);
    const atualizarBarra = () => {
      const b = view.querySelector('#gerar-email');
      if (!b) return;
      b.disabled = !selecionados.size;
      view.querySelector('#qtd-sel').textContent = `(${selecionados.size})`;
    };

    view.querySelector('#novo-ag').onclick = () => formulario(null, recarregar);
    ligarModos(view);
    view.querySelectorAll('.abas:not(.abas-modo) button').forEach(b => {
      b.onclick = () => { aba = b.dataset.aba; selecionados.clear(); recarregar(); };
    });

    ligarVeiculo(view, lista, recarregar);
    ligarNotas(view, lista, recarregar);
    RegistroVisita.ligarBotoes(view, lista, recarregar);
    ligarTarefas(view, lista);
    Roteiro.ligarVisitas(view, lista);

    view.querySelectorAll('.item').forEach(li => {
      const a = lista.find(x => x.id === li.dataset.id);
      const chk = li.querySelector('.item-check');
      if (chk) chk.addEventListener('change', () => {
        chk.checked ? selecionados.add(a.id) : selecionados.delete(a.id);
        atualizarBarra();
      });
      const corpo = li.querySelector('[data-acao="editar"]');
      const abrirEdicao = () => formulario(a, recarregar);
      corpo.addEventListener('click', e => { if (e.target.closest('a')) return; abrirEdicao(); });
      corpo.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('a')) abrirEdicao(); });
    });

    const btnSel = view.querySelector('#sel-pendentes');
    if (btnSel) btnSel.onclick = () => {
      selecionados.clear();
      lista.filter(a => precisaVeiculo(a) && !a.veiculo_solicitado && !a.cancelado).forEach(a => selecionados.add(a.id));
      view.querySelectorAll('.item').forEach(li => {
        const chk = li.querySelector('.item-check');
        if (chk) chk.checked = selecionados.has(li.dataset.id);
      });
      atualizarBarra();
    };

    const btnEmail = view.querySelector('#gerar-email');
    if (btnEmail) btnEmail.onclick = () => {
      const ags = lista.filter(a => selecionados.has(a.id));
      if (!ags.length) return;
      Email.abrir(ags, async ids => {
        const { error } = await Db.client.from('agendamentos').update({ veiculo_solicitado: true }).in('id', ids);
        if (error) throw error;
        selecionados.clear();
        recarregar();
      });
    };
  };

  // Abre uma visita pelo identificador (usado pelo link das tarefas)
  const abrirPorId = async (id, aoMudar = () => {}) => {
    const { data, error } = await Db.client.from('agendamentos').select('*, escolas(nome)').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) { Utils.toast('Essa visita não existe mais.', 'erro'); return; }
    formulario(data, aoMudar);
  };

  // Novo agendamento já como VT do Circuito de uma escola (painel do Circuito)
  const novaVt = ({ escolaId, vtId, finalidade }, aoMudar = () => {}) =>
    formulario(null, aoMudar, { escola_id: escolaId, vt_id: vtId, finalidade });

  return { render, itemHtml, titulo, ligarVeiculo, ligarNotas, ligarTarefas, comNota, precisaVeiculo, abrirPorId, novaVt };
})();
