// Página de cada escola: reúne atos e vencimentos, pareceres, documentos
// gerados, registros do E-Docs, visitas, tarefas e renovações, com resumo
// de alertas e linha do tempo cronológica. As três escolas acompanhadas
// pelo supervisor vêm em destaque; as demais ficam na lista completa.
const Escolas = (() => {
  const DESTAQUE = ['EEEFM Pedra Azul', 'EEEFM Fioravante Caliman', 'EEEFM Alto Rio Possmoser'];
  let selecionada = null;

  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // documentos_gerados e renovacoes guardam o nome da escola em texto;
  // o casamento é pelo nome curto, sem acento nem sigla inicial.
  const mesmoNome = (a, b) => {
    const x = dobrar(Utils.escolaCurta(a)), y = dobrar(Utils.escolaCurta(b));
    return x && y && (x === y || x.includes(y) || y.includes(x));
  };

  const carregarTudo = async escola => {
    const [atos, pareceres, edocs, visitas, tarefas, gerados, renovacoes, notas] = await Promise.all([
      Db.client.from('atos_autorizativos').select('*').order('ano', { ascending: false, nullsFirst: false }),
      Db.client.from('pareceres').select('id, titulo, tema, data_documento, nome_arquivo').eq('escola_id', escola.id).order('data_documento', { ascending: false, nullsFirst: false }),
      Db.client.from('edocs').select('*').eq('escola_id', escola.id).order('created_at', { ascending: false }),
      Db.client.from('agendamentos').select('*').eq('escola_id', escola.id).eq('cancelado', false).order('data', { ascending: false }),
      Db.client.from('tarefas').select('*').eq('escola_id', escola.id).order('prazo', { ascending: true, nullsFirst: false }),
      Db.client.from('documentos_gerados').select('*').order('gerado_em', { ascending: false }),
      Db.client.from('renovacoes').select('*').order('created_at', { ascending: false }),
      Db.client.from('notas').select('id, titulo, conteudo, agendamento_id, fotos, created_at, updated_at').eq('escola_id', escola.id).order('created_at', { ascending: false })
    ]);
    for (const r of [atos, pareceres, edocs, visitas, tarefas, gerados, renovacoes, notas]) if (r.error) throw r.error;
    return {
      atos: atos.data.filter(a => a.escola_id === escola.id || mesmoNome(a.escola, escola.nome)),
      pareceres: pareceres.data,
      edocs: edocs.data,
      visitas: visitas.data,
      tarefas: tarefas.data,
      gerados: gerados.data.filter(g => mesmoNome(g.escola_nome, escola.nome)),
      renovacoes: renovacoes.data.filter(r => mesmoNome(r.escola, escola.nome)),
      notas: notas.data
    };
  };

  const linhaTempo = d => {
    const eventos = [];
    const add = (data, icone, titulo, meta = '', extra = {}) => { if (data) eventos.push({ data: String(data).slice(0, 10), icone, titulo, meta, ...extra }); };
    const visitaPorId = new Map((d.visitas || []).map(v => [v.id, v]));
    (d.notas || []).forEach(n => {
      const campos = RegistroVisita.analisarConteudo(n.conteudo);
      const meta = [
        campos.prazo ? `Prazo combinado: ${Utils.fmtData(campos.prazo)}` : '',
        campos.nc ? 'Não conformidade marcada' : '',
        n.fotos?.length ? `${n.fotos.length} foto${n.fotos.length > 1 ? 's' : ''}` : ''
      ].filter(Boolean).join(' · ');
      add(visitaPorId.get(n.agendamento_id)?.data ?? n.created_at, 'bi-journal-check',
        `Registro da visita — ${n.titulo}`, meta,
        { notaId: n.id, agendamentoId: n.agendamento_id });
    });
    d.visitas.forEach(v => add(v.data, 'bi-calendar-event', `Visita${v.finalidade ? ` — ${v.finalidade}` : ''}`, v.hora_inicio ? Utils.fmtHora(v.hora_inicio) : ''));
    d.pareceres.forEach(p => add(p.data_documento, 'bi-file-earmark-text', `Parecer — ${p.tema}`, p.titulo));
    d.gerados.forEach(g => add(g.gerado_em, 'bi-file-earmark-arrow-up', `Documento gerado — ${g.tipo}`,
      g.status_edocs === 'encontrado' ? `E-Docs ${g.codigo_edocs ?? ''}` : g.status_edocs === 'aguardando' ? 'aguardando E-Docs' : ''));
    d.edocs.forEach(e => add(e.created_at, 'bi-archive', `E-Docs — ${e.tipo}`, e.numero));
    d.tarefas.filter(t => t.status !== 'pendente' && t.concluida_em)
      .forEach(t => add(t.concluida_em, 'bi-check2-square', `Tarefa concluída — ${t.titulo}`));
    d.atos.forEach(a => {
      const venc = Renovacoes.vencimentoDe(a);
      if (venc) add(Utils.paraISO(venc.data), 'bi-award', `Vencimento de ato — ${a.modalidade ?? a.ato}`, a.ato);
    });
    return eventos.sort((x, y) => y.data.localeCompare(x.data));
  };

  const detalhe = async (view, escola) => {
    const d = await carregarTudo(escola);
    const hoje = Utils.hojeISO();
    const atosAlerta = d.atos
      .filter(a => !Renovacoes.ehSuperado(a, d.atos))
      .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
      .filter(x => x.venc)
      .map(x => ({ ...x, dias: Renovacoes.diasAte(x.venc.data) }))
      .filter(x => x.dias <= 365)
      .sort((x, y) => x.dias - y.dias);
    const tarefasPendentes = d.tarefas.filter(t => t.status === 'pendente');
    const aguardando = d.gerados.filter(g => g.status_edocs === 'aguardando');
    const proximasVisitas = d.visitas.filter(v => v.data >= hoje).sort((x, y) => x.data.localeCompare(y.data));
    const eventos = linhaTempo(d);

    const resumo = [
      atosAlerta.length ? `<span class="chip chip-alerta">${atosAlerta.length} ato${atosAlerta.length > 1 ? 's' : ''} vencido/vencendo</span>` : '',
      d.renovacoes.length ? `<span class="chip chip-tipo">${d.renovacoes.length} renovação${d.renovacoes.length > 1 ? 'ões' : ''} em fluxo</span>` : '',
      aguardando.length ? `<span class="chip chip-alerta">${aguardando.length} documento${aguardando.length > 1 ? 's' : ''} aguardando E-Docs</span>` : '',
      tarefasPendentes.length ? `<span class="chip">${tarefasPendentes.length} tarefa${tarefasPendentes.length > 1 ? 's' : ''} pendente${tarefasPendentes.length > 1 ? 's' : ''}</span>` : '',
      proximasVisitas.length ? `<span class="chip chip-ok">Próxima visita: ${Utils.dataRelativa(proximasVisitas[0].data)}</span>` : ''
    ].filter(Boolean).join(' ');

    const secao = (titulo, total, corpo) => total
      ? `<h2 class="secao">${titulo} <span class="contagem">${total}</span></h2>${corpo}` : '';

    view.querySelector('#escola-detalhe').innerHTML = `
      <div class="cartao">
        <h2 class="secao" style="margin-top:0">${Utils.esc(escola.nome)}</h2>
        <div class="item-meta">${resumo || '<span class="chip chip-ok">Sem alertas</span>'}</div>
        <div class="escola-acoes">
          <button type="button" class="btn btn-primary ficha-btn" id="escola-registro"><i class="bi bi-journal-plus"></i> Registrar visita</button>
          <button type="button" class="btn btn-light ficha-btn" id="escola-ficha"><i class="bi bi-file-earmark-pdf"></i> Ficha da escola (PDF)</button>
        </div>
        ${atosAlerta.map(({ a, venc, dias }) => `<div class="item-obs ${dias < 0 ? 'texto-alerta' : ''}"><i class="bi bi-exclamation-triangle"></i> ${Utils.esc(a.modalidade ?? a.ato)}: ${dias < 0 ? `vencido há ${-dias} dias` : `vence em ${dias} dias`} (${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ', estimado' : ''}); protocolar renovação em ${Renovacoes.janelaIdeal(venc.data).rotulo}.</div>`).join('')}
      </div>

      ${secao('Atos autorizativos', d.atos.length, `<ul class="lista">${d.atos.map(a => {
        const venc = Renovacoes.vencimentoDe(a);
        const sup = Renovacoes.superadoPor(a, d.atos);
        const vencSup = sup ? Renovacoes.vencimentoDe(sup) : null;
        return `<li class="item"><div class="item-corpo">
          <div class="item-titulo">${Utils.esc(a.ato)}</div>
          <div class="item-meta">${a.natureza ? `<span>${Utils.esc(a.natureza)}</span>` : ''}${a.modalidade ? `<span>${Utils.esc(a.modalidade)}</span>` : ''}${venc ? `<span>Vencimento: ${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ' (estimado)' : ''}</span>` : ''}${sup ? '<span class="chip chip-historica" title="Ato histórico, já renovado por ato posterior vigente">Superado</span>' : ''}</div>
          ${sup ? `<div class="item-obs">Superado por ${Utils.esc(sup.ato)}${vencSup ? `, vigente até ${Utils.fmtData(Utils.paraISO(vencSup.data))}` : ''}.</div>` : ''}
          ${a.alerta && !sup ? `<div class="item-obs texto-alerta">${Utils.esc(a.alerta)}</div>` : ''}
        </div>${a.link_oficial ? `<a class="btn btn-sm btn-primary" href="${Utils.esc(a.link_oficial)}" target="_blank" rel="noopener" aria-label="Abrir link oficial"><i class="bi bi-box-arrow-up-right"></i></a>` : ''}</li>`;
      }).join('')}</ul>`)}

      ${secao('Renovações', d.renovacoes.length, `<ul class="lista">${d.renovacoes.map(r => {
        const etapas = Array.isArray(r.etapas) ? r.etapas : [];
        const feitas = etapas.filter(e => e.status === 'concluida' || e.status === 'feita').length;
        return `<li class="item"><div class="item-corpo" data-abrir-biblioteca="renovacoes" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(r.titulo)}</div>
          <div class="item-meta"><span class="chip">${Utils.esc(Renovacoes.rotuloStatus(r.status))}</span><span>${feitas} de ${etapas.length} etapas</span>${r.janela_protocolo ? `<span>Protocolo: ${Utils.esc(r.janela_protocolo)}</span>` : ''}${r.codigo_edocs ? `<span>E-Docs ${Utils.esc(r.codigo_edocs)}</span>` : ''}</div>
        </div></li>`;
      }).join('')}</ul>`)}

      ${secao('Tarefas pendentes', tarefasPendentes.length, `<ul class="lista">${tarefasPendentes.slice(0, 10).map(t => `
        <li class="item"><div class="item-corpo" data-ir="#tarefas" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(t.titulo)}</div>
          <div class="item-meta">${t.prazo ? `<span class="${t.prazo < hoje ? 'texto-alerta' : ''}">Prazo: ${Utils.fmtData(t.prazo)}</span>` : '<span>Sem prazo</span>'}</div>
        </div></li>`).join('')}</ul>`)}

      ${secao('Linha do tempo', eventos.length, `<ul class="lista">${eventos.slice(0, 40).map(e => `
        <li class="item">
          <div class="data-bloco"><strong>${e.data.slice(8, 10)}</strong><span>${Utils.MESES_CURTOS[Number(e.data.slice(5, 7)) - 1]}/${e.data.slice(2, 4)}</span></div>
          <div class="item-corpo" ${e.notaId ? `data-registro-nota="${e.notaId}" data-registro-visita="${e.agendamentoId ?? ''}" role="button" tabindex="0" title="Abrir o registro desta visita"` : ''}>
            <div class="item-titulo"><i class="bi ${e.icone}"></i> ${Utils.esc(e.titulo)}</div>
            ${e.meta ? `<div class="item-meta"><span>${Utils.esc(e.meta)}</span></div>` : ''}
          </div>
        </li>`).join('')}</ul>
        ${eventos.length > 40 ? `<p class="small text-secondary">Mostrando os 40 eventos mais recentes de ${eventos.length}.</p>` : ''}`)}

      ${!d.atos.length && !eventos.length && !tarefasPendentes.length
        ? Utils.vazio('Nada registrado para esta escola ainda.', 'Atos, pareceres, visitas e tarefas dela aparecem aqui quando existirem.') : ''}`;

    view.querySelector('#escola-ficha').onclick = () => FichaEscola.abrir(escola, d);
    view.querySelector('#escola-registro').onclick = async e => {
      e.currentTarget.disabled = true;
      try {
        await RegistroVisita.abrir({ escola, aoMudar: () => detalhe(view, escola) });
      } catch (err) { Utils.erro(err); } finally { e.currentTarget.disabled = false; }
    };
    view.querySelectorAll('[data-registro-nota]').forEach(el => {
      const abrirRegistro = async () => {
        try {
          if (el.dataset.registroVisita) {
            await RegistroVisita.abrir({ escola, agendamentoId: el.dataset.registroVisita, aoMudar: () => detalhe(view, escola) });
          } else {
            await Notas.abrirPorId(el.dataset.registroNota, () => detalhe(view, escola));
          }
        } catch (err) { Utils.erro(err); }
      };
      el.addEventListener('click', abrirRegistro);
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter') abrirRegistro(); });
    });
    view.querySelectorAll('[data-abrir-biblioteca]').forEach(el => {
      el.addEventListener('click', () => Biblioteca.abrir(el.dataset.abrirBiblioteca));
    });
    view.querySelectorAll('[data-ir]').forEach(el => {
      el.addEventListener('click', () => { location.hash = el.dataset.ir; });
    });
  };

  const render = async view => {
    const { data: escolas, error } = await Db.client.from('escolas').select('*').eq('ativa', true).order('nome');
    if (error) throw error;
    const destaque = DESTAQUE.map(nome => escolas.find(e => e.nome === nome)).filter(Boolean);
    const outras = escolas.filter(e => !DESTAQUE.includes(e.nome));
    if (!selecionada || !escolas.some(e => e.id === selecionada)) selecionada = (destaque[0] ?? escolas[0])?.id;

    const botao = e => `<button type="button" class="btn btn-sm ${e.id === selecionada ? 'btn-primary' : 'btn-light'}" data-escola="${e.id}">${Utils.esc(Utils.escolaCurta(e.nome))}</button>`;

    view.innerHTML = `
      <div class="cabecalho"><h1>Escolas</h1></div>
      <p class="small text-secondary">Suas três escolas acompanhadas em destaque; as demais da regional na lista.</p>
      <div class="filtros" role="group" aria-label="Escolas acompanhadas">${destaque.map(botao).join('')}</div>
      <div class="filtros">
        <select id="escola-outras" class="form-select form-select-sm" aria-label="Outras escolas">
          <option value="">Outras escolas da regional…</option>
          ${outras.map(e => `<option value="${e.id}" ${e.id === selecionada ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('')}
        </select>
      </div>
      <div id="escola-detalhe"><div class="carregando">Carregando…</div></div>`;

    view.querySelectorAll('[data-escola]').forEach(b => {
      b.onclick = () => { selecionada = b.dataset.escola; render(view); };
    });
    view.querySelector('#escola-outras').onchange = e => {
      if (e.target.value) { selecionada = e.target.value; render(view); }
    };

    const escola = escolas.find(e => e.id === selecionada);
    if (escola) await detalhe(view, escola);
  };

  // Abre a página já numa escola (usado pelo painel do Circuito)
  const abrir = id => {
    if (id) selecionada = id;
    if (location.hash === '#escolas') App.recarregar();
    else location.hash = '#escolas';
  };

  return { render, abrir };
})();
