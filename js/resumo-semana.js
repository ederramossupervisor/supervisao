// Resumo da semana automático: texto pronto, gerado sob demanda a
// partir do que já existe nas outras telas (Agenda, Tarefas, Gerados,
// Renovações, Demandas e Central de prazos) — nada é duplicado no
// banco e nada é enviado automaticamente: o texto nasce editável na
// tela para o supervisor revisar, copiar ou compartilhar.
//
// Recorte: segunda a domingo da semana escolhida (atual ou anterior).
// "Processos que andaram" usa a data de atualização do registro
// (updated_at): o banco não guarda histórico de mudança de status,
// então o texto mostra a situação atual, sem inventar a anterior.
// Demanda sigilosa entra só como contagem genérica — a consulta nem
// busca assunto, escola ou descrição dela. Ato superado fica fora
// dos vencimentos porque eles vêm da Central de prazos (Prazos),
// que já aplica essa regra.
const ResumoSemana = (() => {
  let deslocamento = 0;   // 0 = semana atual, -1 = semana anterior
  let dados = null;
  let falhas = [];

  const somarDias = (iso, n) => {
    const d = Utils.paraData(iso);
    d.setDate(d.getDate() + n);
    return Utils.paraISO(d);
  };
  const diasEntre = (de, ate) => Math.round((Utils.paraData(ate) - Utils.paraData(de)) / 864e5);
  // timestamptz (UTC) -> data local ISO
  const dataLocal = ts => {
    if (!ts) return null;
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : Utils.paraISO(d);
  };
  const naSemana = (iso, semana) => !!iso && iso >= semana.de && iso <= semana.ate;

  // Segunda a domingo da semana de `referencia` (deslocada em semanas)
  const semanaDe = (referencia, desloc = 0) => {
    const d = Utils.paraData(referencia);
    const desdeSegunda = (d.getDay() + 6) % 7;
    const de = somarDias(referencia, -desdeSegunda + desloc * 7);
    return { de, ate: somarDias(de, 6) };
  };

  const rotuloPeriodo = semana => {
    const a = Utils.paraData(semana.de);
    const b = Utils.paraData(semana.ate);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      return `${a.getDate()} a ${b.getDate()} de ${Utils.MESES[b.getMonth()]} de ${b.getFullYear()}`;
    }
    if (a.getFullYear() === b.getFullYear()) {
      return `${a.getDate()} de ${Utils.MESES[a.getMonth()]} a ${b.getDate()} de ${Utils.MESES[b.getMonth()]} de ${b.getFullYear()}`;
    }
    return `${a.getDate()} de ${Utils.MESES[a.getMonth()]} de ${a.getFullYear()} a ${b.getDate()} de ${Utils.MESES[b.getMonth()]} de ${b.getFullYear()}`;
  };

  const diaCurto = iso => `${Utils.DIAS_CURTOS[Utils.paraData(iso).getDay()]} ${Utils.fmtData(iso).slice(0, 5)}`;
  const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

  // ---------- Coleta (cada fonte falha sozinha) ----------
  const fonte = async (nome, fn, vazio) => {
    try { return await fn(); }
    catch (e) { console.error(nome, e); falhas.push(nome); return vazio; }
  };

  const coletar = async semana => {
    falhas = [];
    const prox = { de: somarDias(semana.de, 7), ate: somarDias(semana.ate, 7) };

    const visitas = await fonte('visitas', async () => {
      const { data, error } = await Db.client.from('agendamentos')
        .select('*, escolas(nome)')
        .gte('data', semana.de).lte('data', prox.ate)
        .order('data', { ascending: true }).order('hora_inicio', { ascending: true });
      if (error) throw error;
      const daSemana = data.filter(a => naSemana(a.data, semana));
      const passadas = daSemana.filter(a => !a.cancelado && a.data < Utils.hojeISO());
      let comNota = null;
      if (passadas.length && typeof Agenda !== 'undefined' && Agenda.comNota) {
        try { comNota = await Agenda.comNota(passadas.map(a => a.id)); } catch (_) { comNota = null; }
      }
      return {
        daSemana,
        semanaSeguinte: data.filter(a => naSemana(a.data, prox) && !a.cancelado),
        comNota
      };
    }, { daSemana: [], semanaSeguinte: [], comNota: null });

    const tarefas = await fonte('tarefas', async () => {
      const { data, error } = await Db.client.from('tarefas')
        .select('*, escolas(nome)')
        .order('prazo', { ascending: true, nullsFirst: false });
      if (error) throw error;
      const pendentesBrutas = data.filter(t => t.status === 'pendente');
      const pendentes = typeof Tarefas !== 'undefined' && Tarefas.proximasDaSerie
        ? Tarefas.proximasDaSerie(pendentesBrutas) : pendentesBrutas;
      return {
        concluidas: data.filter(t => t.status === 'concluida' && naSemana(dataLocal(t.concluida_em), semana)),
        vencidas: pendentes.filter(t => t.prazo && t.prazo < Utils.hojeISO()),
        semanaSeguinte: pendentes.filter(t => naSemana(t.prazo, prox))
      };
    }, { concluidas: [], vencidas: [], semanaSeguinte: [] });

    const documentos = await fonte('documentos gerados', async () => {
      const { data, error } = await Db.client.from('documentos_gerados')
        .select('tipo, escola_nome, gerado_em, status_edocs')
        .order('gerado_em', { ascending: false });
      if (error) throw error;
      return {
        daSemana: data.filter(g => naSemana(dataLocal(g.gerado_em), semana)),
        aguardandoTotal: data.filter(g => g.status_edocs === 'aguardando').length
      };
    }, { daSemana: [], aguardandoTotal: 0 });

    const processos = await fonte('renovações', async () => {
      const { data, error } = await Db.client.from('renovacoes').select('*');
      if (error) throw error;
      return data
        .filter(r => naSemana(dataLocal(r.updated_at), semana) || naSemana(dataLocal(r.created_at), semana))
        .map(r => ({ ...r, abertaNaSemana: naSemana(dataLocal(r.created_at), semana) }))
        .sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)));
    }, []);

    const demandas = await fonte('demandas', async () => {
      const abertas = ['recebida', 'em_analise', 'aguardando_escola', 'aguardando_sedu'];
      // Sigilosas: a consulta busca só situação e datas — assunto,
      // escola e descrição nem saem do banco para esta tela.
      const [normais, sigilosas] = await Promise.all([
        Db.client.from('demandas_especificas')
          .select('assunto, escola, situacao, updated_at, data_resposta')
          .neq('sigilo', 'sigiloso'),
        Db.client.from('demandas_especificas')
          .select('situacao, updated_at')
          .eq('sigilo', 'sigiloso')
      ]);
      if (normais.error) throw normais.error;
      if (sigilosas.error) throw sigilosas.error;
      return {
        movimentadas: normais.data
          .filter(d => naSemana(dataLocal(d.updated_at), semana))
          .sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at))),
        sigilosasMovimentadas: sigilosas.data.filter(d => naSemana(dataLocal(d.updated_at), semana)).length,
        sigilosasAbertas: sigilosas.data.filter(d => abertas.includes(d.situacao)).length
      };
    }, { movimentadas: [], sigilosasMovimentadas: 0, sigilosasAbertas: 0 });

    // Vencimentos vêm da Central de prazos: ato superado fora e
    // demanda sigilosa só como item genérico, pela mesma regra de lá.
    const prazos = await fonte('vencimentos', async () => {
      const itens = await Prazos.coletar();
      const tipos = ['ato', 'renovacao', 'demanda', 'calendario', 'notificacao'];
      const hoje = Utils.hojeISO();
      const doResumo = itens.filter(i => tipos.includes(i.tipo));
      return {
        proximos30: doResumo.filter(i => { const d = diasEntre(hoje, i.data); return d >= 0 && d <= 30; }),
        vencidos: doResumo.filter(i => i.data < hoje)
      };
    }, { proximos30: [], vencidos: [] });

    return { visitas, tarefas, documentos, processos, demandas, prazos, prox };
  };

  // ---------- Texto ----------
  const MAX_ITENS = 12;
  const lista = (linhas, max = MAX_ITENS) => {
    const visiveis = linhas.slice(0, max).map(l => `• ${l}`);
    if (linhas.length > max) visiveis.push(`• … e mais ${linhas.length - max}.`);
    return visiveis;
  };

  const linhaVisita = (a, comNota) => {
    const titulo = typeof Agenda !== 'undefined' && Agenda.titulo
      ? Agenda.titulo(a) : (a.escolas?.nome ? Utils.escolaCurta(a.escolas.nome) : (a.finalidade || 'Compromisso'));
    const partes = [`${diaCurto(a.data)}${a.hora_inicio ? `, ${Utils.fmtHora(a.hora_inicio)}` : ''} — ${titulo}`];
    if (a.escolas?.nome && a.finalidade) partes.push(a.finalidade);
    if (a.tipo && a.tipo !== 'Outro' && a.tipo !== a.finalidade) partes.push(a.tipo);
    if (comNota && a.data < Utils.hojeISO() && !comNota.has(a.id)) partes.push('sem registro/nota');
    return partes.join(' · ');
  };

  const linhaTarefa = t =>
    `${t.titulo}${t.escolas?.nome ? ` (${Utils.escolaCurta(t.escolas.nome)})` : ''}${t.prazo ? ` — prazo ${Utils.fmtData(t.prazo)}` : ''}${t.prioridade === 'alta' ? ' · prioridade alta' : ''}`;

  const SITUACAO_DEMANDA = {
    recebida: 'recebida', em_analise: 'em análise', aguardando_escola: 'aguardando a escola',
    aguardando_sedu: 'aguardando a SEDU', respondida: 'respondida', concluida: 'concluída',
    arquivada: 'arquivada'
  };

  const linhaPrazo = i => {
    const d = diasEntre(Utils.hojeISO(), i.data);
    const quando = d < 0 ? `vencido há ${-d} ${-d === 1 ? 'dia' : 'dias'}`
      : d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`;
    return `${Utils.fmtData(i.data)} (${quando}) — ${i.titulo}${i.detalhe ? ` · ${i.detalhe}` : ''}`;
  };

  // Sigilosas dos prazos viram uma contagem só, sem data nem detalhe.
  const separarSigilosas = itens => ({
    normais: itens.filter(i => !i.sigilosa),
    sigilosas: itens.filter(i => i.sigilosa).length
  });

  const montarTexto = (d, semana) => {
    const hoje = Utils.hojeISO();
    const linhas = [
      `RESUMO DA SEMANA — ${rotuloPeriodo(semana)} (segunda a domingo)`,
      `Gerado em ${Utils.fmtData(hoje)} pelo Supervisão, para revisão.`,
      ''
    ];

    const visitas = d.visitas.daSemana.filter(a => !a.cancelado);
    const canceladas = d.visitas.daSemana.filter(a => a.cancelado);
    const realizadas = visitas.filter(a => a.data < hoje);
    const deHoje = visitas.filter(a => a.data === hoje);
    const agendadas = visitas.filter(a => a.data > hoje);
    const concluidas = d.tarefas.concluidas;
    const docs = d.documentos.daSemana;
    const andaram = d.processos.length + d.demandas.movimentadas.length + d.demandas.sigilosasMovimentadas;
    const semanaVazia = !visitas.length && !concluidas.length && !docs.length && !andaram;

    if (semanaVazia) {
      linhas.push('Semana sem atividade registrada no sistema: nenhuma visita, tarefa concluída, documento gerado ou processo movimentado no período.');
      linhas.push('');
    } else {
      // Visitas
      const contagens = [
        realizadas.length ? plural(realizadas.length, 'realizada', 'realizadas') : '',
        deHoje.length ? `${deHoje.length} hoje` : '',
        agendadas.length ? plural(agendadas.length, 'agendada', 'agendadas') : '',
        canceladas.length ? plural(canceladas.length, 'cancelada', 'canceladas') : ''
      ].filter(Boolean).join(', ');
      linhas.push(`VISITAS${contagens ? ` (${contagens})` : ''}`);
      linhas.push(...(visitas.length
        ? lista(visitas.map(a => linhaVisita(a, d.visitas.comNota)))
        : ['• Nenhuma visita na semana.']));
      linhas.push('');

      // Tarefas
      linhas.push('TAREFAS');
      linhas.push(`Concluídas na semana (${concluidas.length}):`);
      linhas.push(...(concluidas.length ? lista(concluidas.map(linhaTarefa)) : ['• Nenhuma.']));
      linhas.push(`Vencidas e ainda pendentes (${d.tarefas.vencidas.length}):`);
      linhas.push(...(d.tarefas.vencidas.length ? lista(d.tarefas.vencidas.map(linhaTarefa)) : ['• Nenhuma.']));
      linhas.push('');

      // Documentos
      linhas.push(`DOCUMENTOS GERADOS NA SEMANA (${docs.length})`);
      const rotuloTipo = typeof Gerados !== 'undefined' && Gerados.rotuloTipo
        ? Gerados.rotuloTipo : (t => t || 'Documento');
      linhas.push(...(docs.length ? lista(docs.map(g =>
        `${rotuloTipo(g.tipo)}${g.escola_nome ? ` — ${Utils.escolaCurta(g.escola_nome)}` : ''} (${Utils.fmtData(dataLocal(g.gerado_em))})` +
        (g.status_edocs === 'aguardando' ? ' · aguardando E-Docs'
          : g.status_edocs === 'encontrado' ? ' · localizado no E-Docs' : '')
      )) : ['• Nenhum documento gerado na semana.']));
      linhas.push(`Aguardando E-Docs no total: ${d.documentos.aguardandoTotal}.`);
      linhas.push('');

      // Processos e demandas que andaram
      linhas.push('PROCESSOS E DEMANDAS QUE ANDARAM NA SEMANA');
      const linhasProcessos = d.processos.map(r => {
        const etapas = Array.isArray(r.etapas) ? r.etapas : [];
        const feitas = etapas.filter(e => e.status === 'concluida' || e.status === 'feita').length;
        return `${r.titulo} — ${r.abertaNaSemana ? 'aberto' : 'atualizado'} em ${Utils.fmtData(dataLocal(r.updated_at))}; ` +
          `situação atual: ${Renovacoes.rotuloStatus(r.status)}` +
          (etapas.length ? ` (${feitas}/${etapas.length} etapas concluídas)` : '');
      });
      const linhasDemandas = d.demandas.movimentadas.map(x =>
        `Demanda: ${x.assunto || 'sem assunto'}${x.escola ? ` (${Utils.escolaCurta(x.escola)})` : ''} — ` +
        `situação atual: ${SITUACAO_DEMANDA[x.situacao] || x.situacao}` +
        (x.data_resposta && naSemana(x.data_resposta, semana) ? `, respondida em ${Utils.fmtData(x.data_resposta)}` : ''));
      linhas.push(...(linhasProcessos.length || linhasDemandas.length
        ? lista([...linhasProcessos, ...linhasDemandas])
        : ['• Nenhum processo ou demanda movimentado na semana.']));
      if (d.demandas.sigilosasMovimentadas) {
        linhas.push(`• ${plural(d.demandas.sigilosasMovimentadas, 'demanda sigilosa movimentada', 'demandas sigilosas movimentadas')} na semana (detalhes só em Regulação → Demandas).`);
      }
      linhas.push('Obs.: o sistema não guarda histórico de mudança de status; "andaram" é o registro atualizado na semana, com a situação atual.');
      linhas.push('');
    }

    // Vencimentos próximos (da Central de prazos, a partir de hoje)
    const prox30 = separarSigilosas(d.prazos.proximos30);
    const vencidos = separarSigilosas(d.prazos.vencidos);
    linhas.push('VENCIMENTOS E PRAZOS — PRÓXIMOS 30 DIAS');
    linhas.push(...(prox30.normais.length ? lista(prox30.normais.map(linhaPrazo)) : ['• Nenhum vencimento nos próximos 30 dias.']));
    if (prox30.sigilosas) {
      linhas.push(`• ${plural(prox30.sigilosas, 'demanda sigilosa', 'demandas sigilosas')} com prazo nos próximos 30 dias (contagem genérica).`);
    }
    if (vencidos.normais.length || vencidos.sigilosas) {
      linhas.push(`Vencidos aguardando providência (${vencidos.normais.length + vencidos.sigilosas}):`);
      linhas.push(...lista(vencidos.normais.map(linhaPrazo), 8));
      if (vencidos.sigilosas) {
        linhas.push(`• ${plural(vencidos.sigilosas, 'demanda sigilosa', 'demandas sigilosas')} com prazo vencido (contagem genérica).`);
      }
    }
    linhas.push('');

    // Prioridades da semana seguinte
    linhas.push(`PRIORIDADES DA SEMANA QUE VEM (${rotuloPeriodo(d.prox)})`);
    const prioridades = [];
    if (d.visitas.semanaSeguinte.length) {
      prioridades.push(`Visitas agendadas (${d.visitas.semanaSeguinte.length}): ` +
        d.visitas.semanaSeguinte.slice(0, 5).map(a => linhaVisita(a, null)).join('; ') +
        (d.visitas.semanaSeguinte.length > 5 ? `; e mais ${d.visitas.semanaSeguinte.length - 5}` : ''));
    }
    if (d.tarefas.semanaSeguinte.length) {
      prioridades.push(`Tarefas com prazo na semana (${d.tarefas.semanaSeguinte.length}): ` +
        d.tarefas.semanaSeguinte.slice(0, 5).map(linhaTarefa).join('; ') +
        (d.tarefas.semanaSeguinte.length > 5 ? `; e mais ${d.tarefas.semanaSeguinte.length - 5}` : ''));
    }
    if (d.tarefas.vencidas.length) {
      prioridades.push(d.tarefas.vencidas.length === 1
        ? 'Dar vazão à tarefa vencida.'
        : `Dar vazão às ${d.tarefas.vencidas.length} tarefas vencidas.`);
    }
    if (d.documentos.aguardandoTotal) {
      prioridades.push(`Conferir no E-Docs ${plural(d.documentos.aguardandoTotal, 'documento aguardando localização', 'documentos aguardando localização')}.`);
    }
    const maisProximo = prox30.normais[0];
    if (maisProximo) prioridades.push(`Vencimento mais próximo: ${linhaPrazo(maisProximo)}.`);
    linhas.push(...(prioridades.length ? lista(prioridades) : ['• Sem visitas agendadas nem prazos imediatos registrados.']));

    return linhas.join('\n');
  };

  // ---------- Tela ----------
  const render = async view => {
    const semana = semanaDe(Utils.hojeISO(), deslocamento);
    dados = await coletar(semana);
    desenhar(view, semana);
  };

  const desenhar = (view, semana) => {
    const hoje = Utils.hojeISO();
    const visitas = dados.visitas.daSemana.filter(a => !a.cancelado);
    const realizadas = visitas.filter(a => a.data < hoje).length;
    const agendadas = visitas.filter(a => a.data >= hoje).length;
    const venc30 = dados.prazos.proximos30.length + dados.prazos.vencidos.length;

    view.innerHTML = `
      <div class="cabecalho"><h1>Resumo da semana</h1></div>
      <p class="small text-secondary">Texto pronto com visitas, tarefas, documentos gerados, processos que andaram, vencimentos dos próximos 30 dias e prioridades da semana que vem — de segunda a domingo. Ele nasce aqui para você revisar e editar; nada é enviado automaticamente. Demanda sigilosa entra só como contagem.</p>
      ${falhas.length ? `<p class="aviso-offline">Não foi possível carregar: ${Utils.esc(falhas.join(', '))}. O restante está atualizado.</p>` : ''}
      <div class="prazos-janela" role="group" aria-label="Semana do resumo">
        <button type="button" data-semana="-1" class="${deslocamento === -1 ? 'ativa' : ''}" aria-pressed="${deslocamento === -1}">Semana anterior</button>
        <button type="button" data-semana="0" class="${deslocamento === 0 ? 'ativa' : ''}" aria-pressed="${deslocamento === 0}">Esta semana</button>
      </div>
      <p class="small text-secondary prazos-legenda">${Utils.esc(rotuloPeriodo(semana))} (segunda a domingo)</p>
      <div class="circ-resumo">
        <div class="circ-contador"><strong>${realizadas}</strong><span class="circ-contador-rotulo">Visitas realizadas</span><span class="circ-contador-meta">${agendadas} agendada${agendadas === 1 ? '' : 's'} na semana</span></div>
        <div class="circ-contador${dados.tarefas.vencidas.length ? ' circ-contador-alerta' : ''}"><strong>${dados.tarefas.concluidas.length}</strong><span class="circ-contador-rotulo">Tarefas concluídas</span><span class="circ-contador-meta">${dados.tarefas.vencidas.length} vencida${dados.tarefas.vencidas.length === 1 ? '' : 's'} pendente${dados.tarefas.vencidas.length === 1 ? '' : 's'}</span></div>
        <div class="circ-contador${dados.documentos.aguardandoTotal ? ' circ-contador-alerta' : ''}"><strong>${dados.documentos.daSemana.length}</strong><span class="circ-contador-rotulo">Documentos gerados</span><span class="circ-contador-meta">${dados.documentos.aguardandoTotal} aguardando E-Docs</span></div>
        <div class="circ-contador${dados.prazos.vencidos.length ? ' circ-contador-alerta' : ''}"><strong>${venc30}</strong><span class="circ-contador-rotulo">Vencimentos e prazos</span><span class="circ-contador-meta">${dados.prazos.vencidos.length} vencido${dados.prazos.vencidos.length === 1 ? '' : 's'} · próximos 30 dias</span></div>
      </div>
      <label class="form-label" for="resumo-texto">Texto do resumo (editável antes de copiar)</label>
      <textarea id="resumo-texto" class="form-control resumo-texto" rows="18">${Utils.esc(montarTexto(dados, semana))}</textarea>
      <div class="resumo-acoes">
        <button type="button" class="btn btn-primary" id="resumo-copiar"><i class="bi bi-clipboard"></i> Copiar</button>
        <button type="button" class="btn btn-outline-primary" id="resumo-compartilhar"><i class="bi bi-share"></i> Compartilhar</button>
        <button type="button" class="btn btn-light" id="resumo-regenerar"><i class="bi bi-arrow-clockwise"></i> Gerar de novo</button>
      </div>
      <p class="small text-secondary mt-3">“Processos que andaram” usa a data de atualização do registro, porque o sistema não guarda histórico de mudança de status — o texto mostra a situação atual. O aviso de segunda-feira já existe em <a href="#lembretes">Mais → Lembretes</a> (“Resumo da semana, nas segundas-feiras”); ele só avisa, quem gera e envia o texto é você, aqui.</p>`;

    const texto = () => view.querySelector('#resumo-texto').value;
    view.querySelectorAll('[data-semana]').forEach(b => {
      b.onclick = () => { deslocamento = +b.dataset.semana; render(view); };
    });
    view.querySelector('#resumo-copiar').onclick = () =>
      Utils.copiar(texto(), 'Resumo copiado.');
    view.querySelector('#resumo-compartilhar').onclick = () =>
      Utils.compartilhar({ titulo: `Resumo da semana — ${rotuloPeriodo(semana)}`, texto: texto() });
    view.querySelector('#resumo-regenerar').onclick = () => render(view);
  };

  return { render, montarTexto, semanaDe, rotuloPeriodo };
})();
