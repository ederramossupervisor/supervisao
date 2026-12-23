const Hoje = (() => {
  let temporizador = null; // reabre a lista quando a próxima visita de hoje terminar
  const JANELA_SEM_NOTA_DIAS = 14;   // só avisa de visitas sem nota dos últimos 14 dias
  const MAX_SEM_NOTA = 5;
  const CHAVE_BLOCO = 'hoje-bloco-aberto';

  // Notas das visitas: quais já existem, quais ficaram para trás e quantas aguardam envio.
  // Se algo falhar, a tela Hoje continua funcionando sem esses avisos.
  const situacaoNotas = async (hoje, visitasHoje) => {
    try {
      const inicio = Utils.paraISO(new Date(Date.now() - JANELA_SEM_NOTA_DIAS * 864e5));
      const { data: passadas, error } = await Db.client.from('agendamentos').select('*, escolas(nome)')
        .eq('cancelado', false).lt('data', hoje).gte('data', inicio)
        .order('data', { ascending: false }).order('hora_inicio', { ascending: false });
      if (error) throw error;
      const comNota = await Agenda.comNota([...visitasHoje, ...passadas].map(a => a.id));
      const aguardando = (await FilaNotas.listar().catch(() => [])).length;
      return {
        comNota,
        semNota: comNota ? passadas.filter(a => !comNota.has(a.id)) : [],
        aguardando
      };
    } catch (e) {
      console.error(e);
      return { comNota: null, semNota: [], aguardando: 0 };
    }
  };

  // Próximos marcos do calendário escolar (bloco próprio na Hoje).
  const proximosMarcos = async hoje => {
    try {
      const { data, error } = await Db.client.from('calendario_marcos')
        .select('titulo, data_inicio, data_fim, modalidade, confirmado')
        .order('data_inicio').order('titulo').limit(60);
      if (error) throw error;
      return data.filter(m => (m.data_fim ?? m.data_inicio) >= hoje).slice(0, 5);
    } catch (e) {
      console.error(e);
      return [];
    }
  };

  const marcoHtml = m => {
    const periodo = !m.data_fim || m.data_fim === m.data_inicio
      ? Utils.fmtData(m.data_inicio)
      : `${Utils.fmtData(m.data_inicio)} a ${Utils.fmtData(m.data_fim)}`;
    return `<a class="hoje-linha" href="#calendario">
      <span class="hoje-linha-titulo">${Utils.esc(m.titulo)}${m.confirmado ? '' : ' <span class="chip chip-alerta">a confirmar</span>'}</span>
      <span class="hoje-linha-meta">${periodo}</span>
    </a>`;
  };

  // Um bloco expansível: cabeçalho tocável (ícone, título, contador, seta)
  // e corpo que abre/fecha no lugar. Um aberto por vez.
  const blocoHtml = (id, icone, titulo, contador, corpo, { urgente = false } = {}) => `
    <section class="hoje-bloco" data-bloco="${id}">
      <button type="button" class="hoje-bloco-cab" data-bloco-cab="${id}"
        aria-expanded="false" aria-controls="hoje-bloco-${id}">
        <span class="hoje-bloco-nome"><i class="bi ${icone}"></i> ${titulo}
          ${urgente ? '<span class="chip chip-alerta">urgente</span>' : ''}</span>
        <span class="hoje-bloco-lado">
          <span class="chip${contador ? ' chip-alerta' : ''}">${contador}</span>
          <i class="bi bi-chevron-down hoje-bloco-seta" aria-hidden="true"></i>
        </span>
      </button>
      <div class="hoje-bloco-corpo" id="hoje-bloco-${id}" hidden>${corpo}</div>
    </section>`;

  // Qual bloco nasce aberto: a preferência salva manda; na primeira vez,
  // abre o urgente (ato vencido/tarefa atrasada), senão nenhum.
  const blocoInicial = urgenteId => {
    try {
      const salvo = localStorage.getItem(CHAVE_BLOCO);
      if (salvo !== null) return salvo || null;
    } catch (e) { /* sem localStorage, vale a regra do urgente */ }
    return urgenteId;
  };

  const ligarBlocos = (view, abertoInicial) => {
    const secoes = [...view.querySelectorAll('[data-bloco]')];
    const aplicar = aberto => {
      secoes.forEach(sec => {
        const esta = sec.dataset.bloco === aberto;
        sec.querySelector('.hoje-bloco-cab').setAttribute('aria-expanded', String(esta));
        sec.querySelector('.hoje-bloco-corpo').hidden = !esta;
        sec.classList.toggle('aberto', esta);
      });
    };
    aplicar(abertoInicial);
    secoes.forEach(sec => {
      sec.querySelector('.hoje-bloco-cab').addEventListener('click', () => {
        const jaAberto = sec.classList.contains('aberto');
        const aberto = jaAberto ? null : sec.dataset.bloco;
        aplicar(aberto);
        try { localStorage.setItem(CHAVE_BLOCO, aberto ?? ''); } catch (e) { /* preferência é opcional */ }
      });
    });
  };

  const render = async view => {
    const hoje = Utils.hojeISO();
    const inicioDia = new Date(`${hoje}T00:00:00`);
    const fimDia = new Date(inicioDia.getTime() + 86400000);
    const [ag, ta, le] = await Promise.all([
      Db.client.from('agendamentos').select('*, escolas(nome)')
        .eq('cancelado', false).gte('data', hoje).order('data').order('hora_inicio').limit(30),
      Db.client.from('tarefas').select('*, escolas(nome), agendamentos(data)')
        .eq('status', 'pendente')
        .order('prazo', { ascending: true, nullsFirst: false }).limit(60),
      Db.client.from('lembretes').select('*')
        .gte('data_hora', inicioDia.toISOString()).lt('data_hora', fimDia.toISOString()).order('data_hora')
    ]);
    if (ag.error) throw ag.error;
    // Visitas de hoje somem da lista depois do horário de término
    const agora = new Date();
    const agoraHM = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    ag.data = ag.data.filter(a => a.data > hoje || a.hora_fim.slice(0, 5) > agoraHM).slice(0, 6);
    if (ta.error) throw ta.error;
    const tarefasTodas = Tarefas.proximasDaSerie(ta.data);
    ta.data = tarefasTodas.slice(0, 8);
    if (le.error) throw le.error;

    const semVeiculo = ag.data.filter(a => Agenda.precisaVeiculo(a) && !a.veiculo_solicitado).length;
    const visitasHoje = ag.data.filter(a => a.data === hoje).length;
    const tarefasAtrasadas = tarefasTodas.filter(t => t.prazo && t.prazo < hoje).length;

    const [avisoCircuito, notas, avisoNotif, painel, marcos, prazosResumo] = await Promise.all([
      Circuito.aviso().catch(e => { console.error(e); return ''; }),
      situacaoNotas(hoje, ag.data.filter(a => a.data === hoje)),
      Notificacoes.aviso().catch(() => ''),
      Pendencias.dados().catch(e => { console.error(e); return { html: '', total: 0, urgente: false }; }),
      proximosMarcos(hoje),
      Prazos.resumo().catch(e => { console.error(e); return null; })
    ]);

    // Só as visitas de hoje mostram se já têm nota
    const temNota = a => (notas.comNota && a.data === hoje ? notas.comNota.has(a.id) : undefined);
    const semNota = notas.semNota.slice(0, MAX_SEM_NOTA);

    const avisoEnvio = notas.aguardando
      ? `<p><a class="texto-alerta" href="#notas"><i class="bi bi-cloud-upload"></i> ${notas.aguardando} ${notas.aguardando > 1 ? 'notas aguardam' : 'nota aguarda'} envio</a></p>`
      : '';

    const avisos = [avisoNotif, avisoCircuito, avisoEnvio].filter(Boolean);
    const totalAvisos = avisos.length + le.data.length;

    const resumo = [
      painel.total ? `${painel.total} ${painel.total > 1 ? 'pendências' : 'pendência'}` : 'sem pendências',
      visitasHoje ? `${visitasHoje} ${visitasHoje > 1 ? 'visitas hoje' : 'visita hoje'}` : 'nenhuma visita hoje',
      tarefasTodas.length ? `${tarefasTodas.length} ${tarefasTodas.length > 1 ? 'tarefas' : 'tarefa'}` : 'nenhuma tarefa'
    ].join(' · ');

    const corpoPendencias = painel.html || Utils.vazio('Nada pendente por aqui.');
    const corpoVisitas = `
      ${ag.data.length ? `<ul class="lista">${ag.data.map(a => Agenda.itemHtml(a, { temNota: temNota(a) })).join('')}</ul>` : Utils.vazio('Nenhuma visita agendada.')}
      <div class="rodape-secao">
        ${semVeiculo ? `<span class="texto-alerta"><i class="bi bi-car-front"></i> ${semVeiculo} sem veículo solicitado</span>` : '<span></span>'}
        <a href="#agenda">Ver agenda</a>
      </div>
      ${semNota.length ? `
        <h3 class="secao">Visitas sem nota <span class="contagem">${notas.semNota.length}</span></h3>
        <ul class="lista">${semNota.map(a => Agenda.itemHtml(a, { temNota: false, compacto: true })).join('')}</ul>
        <div class="rodape-secao">
          <span class="small text-secondary">${notas.semNota.length > MAX_SEM_NOTA ? `Mostrando ${MAX_SEM_NOTA} de ${notas.semNota.length}. ` : ''}Últimos ${JANELA_SEM_NOTA_DIAS} dias</span>
          <a href="#agenda">Ver agenda</a>
        </div>` : ''}`;
    const corpoTarefas = `
      <div id="hoje-tarefas">${ta.data.length ? `<ul class="lista">${ta.data.map(Tarefas.itemHtml).join('')}</ul>` : Utils.vazio('Tudo em dia.', 'Nenhuma tarefa pendente.')}</div>
      <div class="rodape-secao"><span></span><a href="#tarefas">Ver todas as tarefas</a></div>`;
    const corpoAvisos = `
      ${avisos.join('')}
      ${le.data.length ? `<h3 class="secao">Lembretes de hoje</h3><ul class="lista">${le.data.map(Lembretes.itemHtml).join('')}</ul><div class="rodape-secao"><span></span><a href="#lembretes">Ver lembretes</a></div>` : ''}
      ${totalAvisos ? '' : Utils.vazio('Nenhum aviso por aqui.')}`;
    const corpoMarcos = `
      ${marcos.length ? marcos.map(marcoHtml).join('') : Utils.vazio('Nenhum marco próximo no calendário.')}
      <div class="rodape-secao"><span></span><a href="#calendario">Ver calendário</a></div>`;

    view.innerHTML = `
      <div class="cabecalho hoje-topo">
        <h1 class="data-hoje">${Utils.dataLonga(new Date())}</h1>
        <p class="hoje-resumo">${resumo}</p>
      </div>

      <a class="hoje-prazos" href="#prazos">
        <span class="hoje-prazos-nome"><i class="bi bi-hourglass-split"></i> Central de prazos</span>
        <span class="hoje-prazos-meta">${prazosResumo
          ? `${prazosResumo.vencidos ? `<strong class="texto-alerta">${prazosResumo.vencidos} vencido${prazosResumo.vencidos > 1 ? 's' : ''}/aguardando</strong> · ` : ''}${prazosResumo.proximos30} nos próximos 30 dias`
          : 'vencidos e próximos 7/30/90 dias'} <i class="bi bi-chevron-right" aria-hidden="true"></i></span>
      </a>

      <div class="hoje-blocos">
        ${blocoHtml('pendencias', 'bi-exclamation-circle', 'Pendências', painel.total, corpoPendencias, { urgente: painel.urgente })}
        ${blocoHtml('visitas', 'bi-calendar-event', 'Visitas e agenda', ag.data.length + notas.semNota.length, corpoVisitas)}
        ${blocoHtml('tarefas', 'bi-check2-square', 'Tarefas', tarefasTodas.length, corpoTarefas, { urgente: tarefasAtrasadas > 0 })}
        ${blocoHtml('avisos', 'bi-bell', 'Avisos', totalAvisos, corpoAvisos)}
        ${blocoHtml('marcos', 'bi-calendar3', 'Próximos marcos do calendário', marcos.length, corpoMarcos)}
      </div>`;

    const urgenteId = painel.urgente ? 'pendencias' : (tarefasAtrasadas ? 'tarefas' : null);
    ligarBlocos(view, blocoInicial(urgenteId));

    const recarregar = () => render(view);
    clearTimeout(temporizador);
    const fins = ag.data.filter(a => a.data === hoje).map(a => a.hora_fim.slice(0, 5)).sort();
    if (fins.length) {
      const [h, m] = fins[0].split(':').map(Number);
      const espera = new Date(`${hoje}T00:00:00`).setHours(h, m, 5, 0) - Date.now();
      temporizador = setTimeout(() => { if (view.querySelector('.data-hoje')) recarregar(); }, Math.max(espera, 1000));
    }
    const visitas = [...ag.data, ...semNota];
    Agenda.ligarVeiculo(view, ag.data, recarregar);
    Agenda.ligarNotas(view, visitas, recarregar);
    RegistroVisita.ligarBotoes(view, visitas, recarregar);
    Agenda.ligarTarefas(view, visitas, recarregar);
    Roteiro.ligarVisitas(view, visitas);
    Tarefas.ligar(view.querySelector('#hoje-tarefas'), ta.data, recarregar);
    Pendencias.ligar(view);
  };

  return { render };
})();
