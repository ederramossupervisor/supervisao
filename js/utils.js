const Utils = (() => {
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const paraISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hojeISO = () => paraISO(new Date());
  const paraData = iso => new Date(`${iso}T12:00:00`);

  const fmtData = iso => (iso ? iso.split('-').reverse().join('/') : '');
  const fmtHora = t => {
    if (!t) return '';
    const [h, m] = t.split(':');
    return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
  };
  const horaInput = t => (t ? t.slice(0, 5) : '');

  const escolaCurta = nome => String(nome ?? '').replace(/^EEEFM\s+/i, '');

  const dataRelativa = iso => {
    if (iso === hojeISO()) return 'Hoje';
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    if (iso === paraISO(amanha)) return 'Amanhã';
    const d = paraData(iso);
    return `${DIAS_CURTOS[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  };

  const dataLonga = d => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;

  const toast = (msg, tipo = 'ok') => {
    const t = document.createElement('div');
    t.className = `toast-msg toast-${tipo}`;
    t.textContent = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), 3500);
  };
  const erro = e => {
    console.error(e);
    toast(e?.message || 'Algo deu errado.', 'erro');
  };

  const vazio = (titulo, texto = '') =>
    `<div class="vazio"><p class="vazio-titulo">${esc(titulo)}</p>${texto ? `<p>${esc(texto)}</p>` : ''}</div>`;

  return {
    DIAS_CURTOS, MESES_CURTOS, esc, hojeISO, paraISO, paraData, fmtData, fmtHora, horaInput,
    escolaCurta, dataRelativa, dataLonga, toast, erro, vazio
  };
})();

const Modal = (() => {
  let el, inst;

  const init = () => {
    el = document.getElementById('modal');
    inst = new bootstrap.Modal(el);
  };

  const abrir = ({ titulo, corpo, rotuloSalvar = 'Salvar', aoSalvar, aoExcluir, rodape }) => {
    el.querySelector('.modal-title').textContent = titulo;
    el.querySelector('.modal-body').innerHTML = corpo;
    const f = el.querySelector('.modal-footer');
    f.innerHTML = rodape ?? `
      ${aoExcluir ? '<button type="button" class="btn btn-outline-danger me-auto" id="modal-excluir">Excluir</button>' : ''}
      <button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button>
      <button type="button" class="btn btn-primary" id="modal-salvar">${rotuloSalvar}</button>`;

    const btnSalvar = f.querySelector('#modal-salvar');
    if (aoSalvar && btnSalvar) {
      btnSalvar.onclick = async () => {
        btnSalvar.disabled = true;
        try {
          if ((await aoSalvar(el)) !== false) inst.hide();
        } catch (e) { Utils.erro(e); } finally { btnSalvar.disabled = false; }
      };
    }
    const btnExcluir = f.querySelector('#modal-excluir');
    if (aoExcluir && btnExcluir) {
      btnExcluir.onclick = async () => {
        if (!confirm('Excluir este item? Essa ação não pode ser desfeita.')) return;
        try { await aoExcluir(); inst.hide(); } catch (e) { Utils.erro(e); }
      };
    }
    inst.show();
    return el;
  };

  const fechar = () => inst.hide();
  return { init, abrir, fechar };
})();
