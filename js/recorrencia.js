// Gera as datas de um agendamento recorrente (diário, semanal, quinzenal, mensal, semestral, anual ou personalizado)
const Recorrencia = (() => {
  const MAX = 200; // limite de agendamentos criados de uma vez
  const DIA = 86400000;
  const PRESETS = {
    diaria: { n: 1, un: 'dia' }, semanal: { n: 1, un: 'semana' }, quinzenal: { n: 2, un: 'semana' },
    mensal: { n: 1, un: 'mes' }, semestral: { n: 6, un: 'mes' }, anual: { n: 1, un: 'ano' }
  };

  const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  // Soma meses a partir da data inicial; dia 31 em mês curto vira o último dia do mês (sem "derivar")
  const somaMeses = (ini, meses) => {
    const [y, m, d] = ini.split('-').map(Number);
    const total = (m - 1) + meses;
    const ay = y + Math.floor(total / 12);
    const am = ((total % 12) + 12) % 12;
    const ultimo = new Date(Date.UTC(ay, am + 1, 0)).getUTCDate();
    return iso(Date.UTC(ay, am, Math.min(d, ultimo)));
  };

  function* candidatas(inicio, { n, un }, dias) {
    const base = utc(inicio);
    if (un === 'dia') for (let k = 0; ; k++) yield iso(base + k * n * DIA);
    else if (un === 'mes') for (let k = 0; ; k++) yield somaMeses(inicio, k * n);
    else if (un === 'ano') for (let k = 0; ; k++) yield somaMeses(inicio, k * n * 12);
    else {
      // semanas: dias marcados, a cada n semanas (semanas contadas de segunda a domingo)
      const dow0 = new Date(base).getUTCDay();
      const marcados = new Set(dias?.length ? dias : [dow0]);
      const segunda = base - ((dow0 + 6) % 7) * DIA;
      for (let k = 0; k < 366 * 30; k++) {
        const ms = base + k * DIA;
        const semana = Math.floor((ms - segunda) / (7 * DIA));
        if (semana % n === 0 && marcados.has(new Date(ms).getUTCDay())) yield iso(ms);
      }
    }
  }

  // regra: { freq, n, un, dias:[0-6], fim: { tipo: 'n', n } | { tipo: 'data', data } }
  const datas = (inicio, r) => {
    const cfg = PRESETS[r.freq] ?? { n: Math.min(99, Math.max(1, Number(r.n) || 1)), un: r.un };
    const porData = r.fim?.tipo === 'data';
    if (porData && !r.fim.data) return { datas: [], truncado: false };
    const limite = porData ? utc(r.fim.data) : Infinity;
    const maxN = porData ? MAX : Math.min(MAX, Math.max(1, Number(r.fim?.n) || 1));
    const out = [];
    let truncado = false;
    for (const d of candidatas(inicio, cfg, r.dias)) {
      if (utc(d) > limite) break;
      if (out.length >= maxN) { truncado = porData; break; }
      out.push(d);
    }
    return { datas: out, truncado };
  };


  // ---- Campos do formulário (compartilhados por Agenda e Tarefas). p = prefixo dos ids ("fa", "ft")
  const camposHtml = p => `
    <label class="form-label" for="${p}-rep">Repetir</label>
    <select id="${p}-rep" class="form-select mb-3">
      <option value="">Não repete</option>
      <option value="diaria">Diariamente</option>
      <option value="semanal">Semanalmente</option>
      <option value="quinzenal">Quinzenalmente</option>
      <option value="mensal">Mensalmente</option>
      <option value="semestral">Semestralmente</option>
      <option value="anual">Anualmente</option>
      <option value="personalizada">Personalizado…</option>
    </select>
    <div id="${p}-rep-opcoes" class="rep-opcoes mb-3" hidden>
      <div id="${p}-rep-custom" hidden>
        <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
          <span>A cada</span>
          <input id="${p}-rep-n" type="number" min="1" max="99" value="1" class="form-control form-control-sm rep-num" aria-label="Intervalo">
          <select id="${p}-rep-un" class="form-select form-select-sm rep-sel" aria-label="Unidade">
            <option value="dia">dia(s)</option><option value="semana">semana(s)</option><option value="mes">mês(es)</option><option value="ano">ano(s)</option>
          </select>
        </div>
        <div id="${p}-rep-dias" class="rep-dias mb-2" hidden>
          ${Utils.DIAS_CURTOS.map((d, i) => `<label class="rep-dia"><input type="checkbox" value="${i}"><span>${d}</span></label>`).join('')}
        </div>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <span>Termina</span>
        <select id="${p}-rep-fim" class="form-select form-select-sm rep-sel" aria-label="Como termina">
          <option value="n">após</option><option value="data">em</option>
        </select>
        <span id="${p}-rep-qtd-grupo" class="d-inline-flex align-items-center gap-2">
          <input id="${p}-rep-qtd" type="number" min="2" max="${MAX}" value="10" class="form-control form-control-sm rep-num" aria-label="Número de ocorrências"> ocorrências
        </span>
        <input id="${p}-rep-ate" type="date" class="form-control form-control-sm rep-sel" aria-label="Data final" hidden>
      </div>
      <div class="form-text" id="${p}-rep-resumo"></div>
    </div>`;

  // Lê a regra de repetição do formulário (null = não repete)
  const ler = (root, p) => {
    const freq = root.querySelector(`#${p}-rep`)?.value;
    if (!freq) return null;
    const fim = root.querySelector(`#${p}-rep-fim`).value === 'data'
      ? { tipo: 'data', data: root.querySelector(`#${p}-rep-ate`).value }
      : { tipo: 'n', n: Number(root.querySelector(`#${p}-rep-qtd`).value) };
    const regra = { freq, fim };
    if (freq === 'personalizada') {
      regra.n = Number(root.querySelector(`#${p}-rep-n`).value);
      regra.un = root.querySelector(`#${p}-rep-un`).value;
      regra.dias = regra.un === 'semana' ? [...root.querySelectorAll(`#${p}-rep-dias input:checked`)].map(c => Number(c.value)) : [];
    }
    return regra;
  };

  // Liga as opções (mostra/esconde) e o resumo "serão criados N". dataSel = campo da data da primeira ocorrência
  const ligar = (root, p, { form, data, rotulo }) => {
    const sel = root.querySelector(`#${p}-rep`);
    if (!sel) return;
    const q = id => root.querySelector(`#${p}-${id}`);
    const atualizar = () => {
      const freq = sel.value;
      q('rep-opcoes').hidden = !freq;
      q('rep-custom').hidden = freq !== 'personalizada';
      q('rep-dias').hidden = !(freq === 'personalizada' && q('rep-un').value === 'semana');
      const porData = q('rep-fim').value === 'data';
      q('rep-qtd-grupo').hidden = porData;
      q('rep-ate').hidden = !porData;
      if (!freq) return;
      const resumo = q('rep-resumo');
      const inicio = root.querySelector(data).value;
      if (!inicio) { resumo.textContent = `Informe ${rotulo} para ver as repetições.`; return; }
      const { datas: ds, truncado } = datas(inicio, ler(root, p));
      resumo.textContent = !ds.length
        ? (porData ? 'Informe uma data final igual ou depois da data inicial.' : 'Nenhuma data gerada.')
        : `Serão criados ${ds.length} registros: de ${Utils.fmtData(ds[0])} até ${Utils.fmtData(ds[ds.length - 1])}.${truncado ? ` (limite de ${MAX} por vez)` : ''}`;
    };
    const f = root.querySelector(form);
    f.addEventListener('input', atualizar);
    f.addEventListener('change', atualizar);
    atualizar();
  };

  return { datas, MAX, camposHtml, ler, ligar };
})();
