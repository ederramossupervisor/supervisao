const Circuito = (() => {
  let aba = 'painel', etapaSel = null, escopo = 'minhas';
  // Foco do painel: as três escolas acompanhadas (mesmo destaque da
  // página Escolas); as demais vinculadas entram pelo alternador.
  const DESTAQUE = ['EEEFM Pedra Azul', 'EEEFM Fioravante Caliman', 'EEEFM Alto Rio Possmoser'];
  const DIAS_ENCERRANDO = 14;   // mesmo critério do aviso da tela Hoje

  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const db = t => Db.client.from(t);
  const carregar = async () => ok(await db('cronograma_etapas').select('*, cronograma_vts(*)').order('ano').order('ordem'))
    .map(e => ({ ...e, vts: e.cronograma_vts.sort((a, b) => a.ordem - b.ordem).map(v => ({ ...v, numero: v.ordem, tema: v.tematica })) }));
  const escolasAtivas = async () => ok(await db('escolas').select('*').eq('ativa', true).order('nome'));

  const aplica = (vt, esc) => !esc || vt.publico === 'todas' ||
    (vt.publico === 'tempo_integral' ? esc.tempo_integral : esc.prioritaria);

  // Etapa em andamento na data; fora dos períodos, a próxima (ou a última)
  const etapaDa = (etapas, data) =>
    etapas.find(e => data >= e.inicio && data <= e.fim) || etapas.find(e => e.inicio > data) || etapas.at(-1);

  // Preenche o <select> de VT do formulário da agenda
  const ligarSelect = async (form, atual) => {
    const sel = form.vt_id;
    try {
      const [etapas, escolas] = await Promise.all([carregar(), escolasAtivas()]);
      const montar = () => {
        const valor = sel.value;
        const data = form.data.value || Utils.hojeISO();
        const esc = escolas.find(e => e.id === form.escola_id.value);
        const doAno = etapas.filter(e => e.ano === Number(data.slice(0, 4)) || e.vts.some(v => v.id === atual));
        const sugerida = etapaDa(doAno, data);
        sel.innerHTML = '<option value="">Não é VT do Circuito</option>' +
          [sugerida, ...doAno.filter(e => e !== sugerida)].filter(Boolean).map(e =>
            `<optgroup label="${Utils.esc(e.nome)}${e === sugerida ? ' (pela data)' : ''}">${e.vts
              .filter(v => v.id === atual || aplica(v, esc))
              .map(v => `<option value="${v.id}">${Utils.esc(e.nome)} · VT ${v.numero} ${Utils.esc(v.tema)}</option>`).join('')}</optgroup>`).join('');
        sel.value = valor;
        if (sel.selectedIndex < 0) sel.value = '';
      };
      montar();
      form.data.addEventListener('change', montar);
      form.escola_id.addEventListener('change', montar);
    } catch (e) { Utils.erro(e); }
  };

  const visitasDe = async etapa => ok(await db('agendamentos').select('id, escola_id, vt_id, data')
    .eq('cancelado', false).in('vt_id', etapa.vts.map(v => v.id)).order('data'));

  const situacao = (etapa, vt, esc, visitas) => {
    if (!aplica(vt, esc)) return { chip: '', texto: '—' };
    const hoje = Utils.hojeISO();
    const vs = visitas.filter(v => v.vt_id === vt.id && v.escola_id === esc.id);
    const feita = vs.find(v => v.data < hoje);
    const marcada = vs.find(v => v.data >= hoje);
    const dm = d => Utils.fmtData(d).slice(0, 5);
    if (feita) return { chip: 'chip-ok', texto: `✓ ${dm(feita.data)}`, feita: true, estado: 'feita', visitaId: feita.id };
    if (marcada) return { chip: 'chip-tipo', texto: `Agendada ${dm(marcada.data)}`, estado: 'agendada', visitaId: marcada.id };
    return etapa.fim < hoje
      ? { chip: 'chip-cancelado', texto: 'Não feita', estado: 'nao-feita' }
      : { chip: 'chip-alerta', texto: 'Pendente', estado: 'pendente' };
  };

  // Aviso da tela Hoje: etapa atual terminando em até 14 dias com VTs não realizadas
  const aviso = async () => {
    const hoje = Utils.hojeISO();
    const [etapas, escolas] = await Promise.all([carregar(), escolasAtivas()]);
    const et = etapas.find(e => hoje >= e.inicio && hoje <= e.fim);
    if (!et) return '';
    const dias = Math.round((Utils.paraData(et.fim) - Utils.paraData(hoje)) / 864e5);
    if (dias > DIAS_ENCERRANDO) return '';
    const visitas = await visitasDe(et);
    const faltam = escolas.flatMap(s => et.vts.filter(v => aplica(v, s) && !situacao(et, v, s, visitas).feita)).length;
    return faltam ? `<p><a class="texto-alerta" href="#circuito"><i class="bi bi-flag"></i> ${Utils.esc(et.nome)} termina em ${dias} dia(s): ${faltam} VT(s) não realizadas</a></p>` : '';
  };

  const diasAte = iso => Math.round((Utils.paraData(iso) - Utils.paraData(Utils.hojeISO())) / 864e5);

  // Painel do Circuito (Etapa 7): quadro único com as etapas do ano, os
  // contadores da etapa exibida e, por escola, as VTs aplicáveis com
  // situação e prazo. Fonte única: cronograma_etapas/cronograma_vts +
  // agendamentos com vt_id (os mesmos dados do aviso da Hoje). Não há
  // prazo próprio por escola nem por VT no banco: o prazo é o fim da
  // etapa, igual para todas — o painel diz isso em vez de inventar data.
  const painel = async (el, etapas, escolas, view) => {
    const hoje = Utils.hojeISO();
    const et = etapas.find(e => e.id === etapaSel) || etapaDa(etapas, hoje);
    const atual = hoje >= et.inicio && hoje <= et.fim;
    const encerrada = et.fim < hoje;
    const diasFim = diasAte(et.fim);
    const encerrando = atual && diasFim <= DIAS_ENCERRANDO;
    const visitas = await visitasDe(et);

    const minhas = DESTAQUE.map(n => escolas.find(e => e.nome === n)).filter(Boolean);
    const foco = minhas.length ? minhas : escolas;
    const exibidas = escopo === 'todas' ? escolas : foco;

    // Situação de cada escola na etapa exibida
    const porEscola = exibidas.map(esc => {
      const vts = et.vts.filter(v => aplica(v, esc))
        .map(v => ({ v, ...situacao(et, v, esc, visitas) }));
      const feitas = vts.filter(x => x.estado === 'feita').length;
      const agendadas = vts.filter(x => x.estado === 'agendada').length;
      const faltantes = vts.filter(x => x.estado === 'pendente' || x.estado === 'nao-feita').length;
      // Atrasada: VT não feita em etapa encerrada, ou pendente sem
      // agendamento com a etapa encerrando (≤14 dias, critério do aviso).
      const atrasada = vts.some(x => x.estado === 'nao-feita') ||
        (encerrando && vts.some(x => x.estado === 'pendente'));
      return { esc, vts, feitas, agendadas, faltantes, atrasada };
    });
    const totalVts = porEscola.reduce((n, x) => n + x.vts.length, 0);
    const totalFeitas = porEscola.reduce((n, x) => n + x.feitas, 0);
    const totalAgendadas = porEscola.reduce((n, x) => n + x.agendadas, 0);
    const totalFaltantes = porEscola.reduce((n, x) => n + x.faltantes, 0);
    const naoRealizadas = totalVts - totalFeitas;   // inclui agendadas, como o aviso da Hoje
    const atrasadas = porEscola.filter(x => x.atrasada).length;
    const emDia = porEscola.length - atrasadas;

    const prazoTexto = encerrada
      ? `encerrou em ${Utils.fmtData(et.fim)}`
      : atual
        ? (diasFim === 0 ? 'termina hoje' : `termina em ${diasFim} dia${diasFim > 1 ? 's' : ''} (${Utils.fmtData(et.fim)})`)
        : `começa em ${Utils.fmtData(et.inicio)}`;

    const etapasDoAno = etapas.filter(e => e.ano === et.ano);
    const estadoEtapa = e => {
      const d = diasAte(e.fim);
      if (hoje > e.fim) return ['Encerrada', ''];
      if (hoje < e.inicio) return ['Próxima', ''];
      return d <= DIAS_ENCERRANDO ? [`Encerrando · ${d}d`, ' circ-etapa-encerrando'] : ['Atual', ''];
    };

    el.innerHTML = `
      <div class="circ-resumo" aria-label="Resumo da etapa exibida">
        <div class="circ-contador${encerrando ? ' circ-contador-alerta' : ''}">
          <span class="circ-contador-rotulo">${atual ? 'Etapa atual' : encerrada ? 'Etapa encerrada' : 'Próxima etapa'}</span>
          <strong>${Utils.esc(et.nome)}</strong>
          <span class="circ-contador-meta">${Utils.fmtData(et.inicio)} a ${Utils.fmtData(et.fim)} · ${prazoTexto}</span>
        </div>
        <div class="circ-contador">
          <span class="circ-contador-rotulo">Escolas em dia</span>
          <strong>${emDia}</strong>
          <span class="circ-contador-meta">de ${porEscola.length} exibida${porEscola.length > 1 ? 's' : ''}</span>
        </div>
        <div class="circ-contador${atrasadas ? ' circ-contador-alerta' : ''}">
          <span class="circ-contador-rotulo">Escolas atrasadas</span>
          <strong>${atrasadas}</strong>
          <span class="circ-contador-meta">${encerrada ? 'com VT não feita' : encerrando ? 'pendente sem agendamento' : 'nenhuma em risco agora'}</span>
        </div>
        <div class="circ-contador${totalFaltantes && (encerrando || encerrada) ? ' circ-contador-alerta' : ''}">
          <span class="circ-contador-rotulo">VTs faltantes</span>
          <strong>${totalFaltantes}</strong>
          <span class="circ-contador-meta">${totalFeitas} de ${totalVts} realizadas${totalAgendadas ? ` · ${totalAgendadas} agendada${totalAgendadas > 1 ? 's' : ''}` : ''}</span>
        </div>
      </div>

      ${encerrando && naoRealizadas ? `<p class="circ-alerta" role="alert"><i class="bi bi-flag"></i> <strong>${Utils.esc(et.nome)} ${prazoTexto}:</strong> ${naoRealizadas} VT(s) ainda não realizadas nas escolas exibidas (${totalFaltantes} sem agendamento).</p>` : ''}
      ${encerrada && totalFaltantes ? `<p class="circ-alerta" role="alert"><i class="bi bi-flag"></i> <strong>${Utils.esc(et.nome)} ${prazoTexto}</strong> com ${totalFaltantes} VT(s) não feitas nas escolas exibidas.</p>` : ''}

      <div class="circ-etapas" role="group" aria-label="Etapas de ${et.ano}">
        ${etapasDoAno.map(e => { const [rotulo, classe] = estadoEtapa(e); return `
          <button type="button" class="circ-etapa${e === et ? ' ativa' : ''}${classe}" data-etapa="${e.id}"
            aria-pressed="${e === et}" aria-label="${Utils.esc(e.nome)}, ${Utils.fmtData(e.inicio)} a ${Utils.fmtData(e.fim)}, ${rotulo}">
            <span class="circ-etapa-nome">${Utils.esc(e.nome)}</span>
            <span class="circ-etapa-meta">${Utils.fmtData(e.inicio).slice(0, 5)}–${Utils.fmtData(e.fim).slice(0, 5)} · ${rotulo}</span>
          </button>`; }).join('')}
      </div>

      <div class="filtros circ-filtros">
        <select id="c-etapa" class="form-select" aria-label="Etapa (todos os anos)">${etapas.map(e =>
          `<option value="${e.id}" ${e === et ? 'selected' : ''}>${e.ano} · ${Utils.esc(e.nome)}</option>`).join('')}</select>
        ${escolas.length > foco.length ? `
        <div class="circ-escopo" role="group" aria-label="Quais escolas exibir">
          <button type="button" data-escopo="minhas" class="${escopo === 'minhas' ? 'ativa' : ''}" aria-pressed="${escopo === 'minhas'}">Minhas três (${foco.length})</button>
          <button type="button" data-escopo="todas" class="${escopo === 'todas' ? 'ativa' : ''}" aria-pressed="${escopo === 'todas'}">Todas as vinculadas (${escolas.length})</button>
        </div>` : ''}
      </div>
      <p class="small text-secondary">O prazo é o fim da etapa (${Utils.fmtData(et.fim)}), igual para todas as escolas — não há prazo próprio por escola ou por VT cadastrado. Toque numa VT para abrir a visita na agenda ou agendar a que falta; no nome da escola, para abrir a página dela.${escolas.length > foco.length ? ' As demais escolas da regional só aparecem se estiverem vinculadas ao seu usuário.' : ''}</p>

      <div class="circ-escolas">
        ${porEscola.map(({ esc, vts, feitas, faltantes, atrasada }) => `
        <section class="circ-escola${atrasada ? ' circ-escola-atrasada' : ''}" aria-label="${Utils.esc(esc.nome)}">
          <button type="button" class="circ-escola-cab" data-escola="${esc.id}"
            aria-label="Abrir a página de ${Utils.esc(esc.nome)}">
            <span class="circ-escola-nome">${Utils.esc(Utils.escolaCurta(esc.nome))}</span>
            <span class="circ-escola-meta">
              ${atrasada ? '<span class="chip chip-alerta">Atrasada</span>' : '<span class="chip chip-ok">Em dia</span>'}
              <span>${feitas} de ${vts.length} VT${vts.length === 1 ? '' : 's'} realizada${feitas === 1 ? '' : 's'}${faltantes ? ` · ${faltantes} faltante${faltantes > 1 ? 's' : ''}` : ''}</span>
              <span>Prazo: ${Utils.fmtData(et.fim)}${atual ? ` (${diasFim === 0 ? 'hoje' : `em ${diasFim}d`})` : ''}</span>
              <i class="bi bi-chevron-right" aria-hidden="true"></i>
            </span>
          </button>
          ${vts.length ? `<ul class="circ-vts">${vts.map(x => `
            <li>
              <button type="button" class="circ-vt circ-vt-${x.estado}" data-vt="${x.v.id}" data-escola-vt="${esc.id}"
                ${x.visitaId ? `data-visita="${x.visitaId}"` : ''}
                aria-label="VT ${x.v.numero}, ${Utils.esc(x.v.tema)}, em ${Utils.esc(Utils.escolaCurta(esc.nome))}: ${x.texto}. ${x.visitaId ? 'Abrir a visita na agenda.' : 'Agendar esta VT.'}">
                <span class="circ-vt-nome"><strong>VT ${x.v.numero}</strong> ${Utils.esc(x.v.tema)}</span>
                <span class="chip ${x.chip}">${x.texto}</span>
              </button>
              <button type="button" class="circ-guia" data-guia="${x.v.id}"
                aria-label="O que fazer na VT ${x.v.numero}: ${Utils.esc(x.v.tema)}" title="O que fazer nesta VT">
                <i class="bi bi-info-circle" aria-hidden="true"></i>
              </button>
            </li>`).join('')}</ul>`
          : '<p class="small text-secondary circ-sem-vt">Nenhuma VT desta etapa se aplica a esta escola.</p>'}
        </section>`).join('')}
      </div>`;

    const redesenhar = () => render(view);
    el.querySelectorAll('[data-etapa]').forEach(b => b.onclick = () => { etapaSel = b.dataset.etapa; redesenhar(); });
    el.querySelector('#c-etapa').onchange = e => { etapaSel = e.target.value; redesenhar(); };
    el.querySelectorAll('[data-escopo]').forEach(b => b.onclick = () => { escopo = b.dataset.escopo; redesenhar(); });
    el.querySelectorAll('[data-escola]').forEach(b => b.onclick = () => Escolas.abrir(b.dataset.escola));
    el.querySelectorAll('[data-guia]').forEach(b => b.onclick = () => {
      const v = et.vts.find(x => x.id === b.dataset.guia);
      Roteiro.guiaDaVt(et.nome, v.tema);
    });
    el.querySelectorAll('.circ-vt').forEach(b => b.onclick = () => {
      if (b.dataset.visita) { Agenda.abrirPorId(b.dataset.visita, redesenhar).catch(Utils.erro); return; }
      const v = et.vts.find(x => x.id === b.dataset.vt);
      Agenda.novaVt({ escolaId: b.dataset.escolaVt, vtId: v.id, finalidade: `${et.nome} · VT ${v.numero} — ${v.tema}` }, redesenhar);
    });
  };

  const ajustes = (el, etapas, escolas, view) => {
    const ano = Math.max(...etapas.map(e => e.ano));
    const adm = Conta.ehAdmin();
    const bloq = adm ? '' : 'disabled';
    el.innerHTML = `
      <h2 class="secao">Escolas</h2>
      ${escolas.map(s => `<p><strong>${Utils.esc(Utils.escolaCurta(s.nome))}</strong><br>${[['tempo_integral', 'Tempo integral'], ['prioritaria', 'Prioritária']]
        .map(([c, r]) => `<label class="me-3"><input type="checkbox" class="form-check-input" data-escola="${s.id}" data-campo="${c}" ${s[c] ? 'checked' : ''}> ${r}</label>`).join('')}</p>`).join('')}
      <h2 class="secao">Datas das etapas</h2>
      ${etapas.map(e => `<div class="mb-2" data-etapa="${e.id}"><strong>${e.ano} · ${Utils.esc(e.nome)}</strong>
        <div class="d-flex gap-2"><input type="date" class="form-control" name="inicio" aria-label="Início" value="${e.inicio}" ${bloq}>
        <input type="date" class="form-control" name="fim" aria-label="Fim" value="${e.fim}" ${bloq}></div></div>`).join('')}
      ${adm ? `<button class="btn btn-light" id="c-novo">Criar ${ano + 1} a partir de ${ano}</button>` : '<p class="small text-secondary">As datas das etapas são definidas pela administração.</p>'}`;

    el.onchange = async ev => {
      const t = ev.target;
      try {
        if (t.dataset.escola) ok(await db('escolas').update({ [t.dataset.campo]: t.checked }).eq('id', t.dataset.escola));
        else {
          const box = t.closest('[data-etapa]');
          const [inicio, fim] = ['inicio', 'fim'].map(n => box.querySelector(`[name="${n}"]`).value);
          if (!inicio || !fim || fim < inicio) return Utils.toast('Confira as datas da etapa.', 'erro');
          ok(await db('cronograma_etapas').update({ inicio, fim }).eq('id', box.dataset.etapa));
        }
        Utils.toast('Salvo.');
      } catch (e) { Utils.erro(e); }
    };

    if (adm) el.querySelector('#c-novo').onclick = async ev => {
      ev.target.disabled = true;
      const mais1 = d => `${ano + 1}${d.slice(4)}`.replace('-02-29', '-02-28');
      try {
        const base = etapas.filter(e => e.ano === ano);
        const novas = ok(await db('cronograma_etapas').insert(base.map(e =>
          ({ ano: ano + 1, ordem: e.ordem, nome: e.nome, inicio: mais1(e.inicio), fim: mais1(e.fim) }))).select());
        ok(await db('cronograma_vts').insert(base.flatMap(e => e.vts.map(({ ordem, tematica, publico }) =>
          ({ etapa_id: novas.find(n => n.ordem === e.ordem).id, ordem, tematica, publico })))));
        Utils.toast(`${ano + 1} criado. Ajuste as datas.`);
        render(view);
      } catch (e) { Utils.erro(e); ev.target.disabled = false; }
    };
  };

  const render = async view => {
    const [etapas, escolas] = await Promise.all([carregar(), escolasAtivas()]);
    if (!etapas.length) { view.innerHTML = Utils.vazio('Cronograma vazio.', 'Nenhuma etapa cadastrada no Supabase.'); return; }
    view.innerHTML = `<div class="cabecalho"><h1>Circuito de Gestão</h1></div>
      <div class="abas">${[['painel', 'Acompanhamento'], ['ajustes', 'Cronograma e escolas']].map(([id, r]) =>
        `<button class="${aba === id ? 'ativa' : ''}" data-aba="${id}">${r}</button>`).join('')}</div><div id="c-corpo"></div>`;
    view.querySelectorAll('.abas button').forEach(b => b.onclick = () => { aba = b.dataset.aba; render(view); });
    await (aba === 'painel' ? painel : ajustes)(view.querySelector('#c-corpo'), etapas, escolas, view);
  };

  return { render, ligarSelect, aviso };
})();
