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

  return { datas, MAX };
})();
