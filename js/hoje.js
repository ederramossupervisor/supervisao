const Hoje = (() => {
  const render = async view => {
    const hoje = Utils.hojeISO();
    const inicioDia = new Date(`${hoje}T00:00:00`);
    const fimDia = new Date(inicioDia.getTime() + 86400000);
    const [ag, ta, le] = await Promise.all([
      Db.client.from('agendamentos').select('*, escolas(nome)')
        .eq('cancelado', false).gte('data', hoje).order('data').order('hora_inicio').limit(6),
      Db.client.from('tarefas').select('*, escolas(nome)')
        .eq('status', 'pendente')
        .order('prazo', { ascending: true, nullsFirst: false }).limit(8),
      Db.client.from('lembretes').select('*')
        .gte('data_hora', inicioDia.toISOString()).lt('data_hora', fimDia.toISOString()).order('data_hora')
    ]);
    if (ag.error) throw ag.error;
    if (ta.error) throw ta.error;
    if (le.error) throw le.error;

    const semVeiculo = ag.data.filter(a => Agenda.precisaVeiculo(a) && !a.veiculo_solicitado).length;

    const avisoCircuito = await Circuito.aviso().catch(e => { console.error(e); return ''; });

    view.innerHTML = `
      <div class="cabecalho">
        <h1 class="data-hoje">${Utils.dataLonga(new Date())}</h1>
      </div>

      ${avisoCircuito}

      <h2 class="secao">Próximas visitas</h2>
      ${ag.data.length ? `<ul class="lista">${ag.data.map(a => Agenda.itemHtml(a)).join('')}</ul>` : Utils.vazio('Nenhuma visita agendada.')}
      <div class="rodape-secao">
        ${semVeiculo ? `<span class="texto-alerta"><i class="bi bi-car-front"></i> ${semVeiculo} sem veículo solicitado</span>` : '<span></span>'}
        <a href="#agenda">Ver agenda</a>
      </div>

      ${le.data.length ? `<h2 class="secao">Lembretes de hoje</h2><ul class="lista">${le.data.map(Lembretes.itemHtml).join('')}</ul><div class="rodape-secao"><span></span><a href="#lembretes">Ver lembretes</a></div>` : ''}

      <h2 class="secao">Tarefas pendentes</h2>
      <div id="hoje-tarefas">${ta.data.length ? `<ul class="lista">${ta.data.map(Tarefas.itemHtml).join('')}</ul>` : Utils.vazio('Tudo em dia.', 'Nenhuma tarefa pendente.')}</div>
      <div class="rodape-secao"><span></span><a href="#tarefas">Ver todas as tarefas</a></div>`;

    Agenda.ligarVeiculo(view, ag.data, () => render(view));
    Agenda.ligarNotas(view, ag.data);
    Tarefas.ligar(view.querySelector('#hoje-tarefas'), ta.data, () => render(view));
  };

  return { render };
})();
