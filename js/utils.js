const Utils = (() => {
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Texto com links clicáveis: escapa o texto e transforma http(s)://… e www.… em <a>
  const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
  const separarLinks = texto => {
    const partes = [];
    let ultimo = 0;
    String(texto ?? '').replace(URL_RE, (m, pos, todo) => {
      let url = m;
      // pontuação colada no fim do link não faz parte dele
      while (/[.,;:!?)\]}]$/.test(url) && !(url.endsWith(')') && url.includes('('))) url = url.slice(0, -1);
      if (pos > ultimo) partes.push({ texto: todo.slice(ultimo, pos) });
      partes.push({ texto: url, url: /^www\./i.test(url) ? `https://${url}` : url });
      ultimo = pos + url.length;
      return m;
    });
    const todo = String(texto ?? '');
    if (ultimo < todo.length) partes.push({ texto: todo.slice(ultimo) });
    return partes;
  };
  // Rótulo curto do link: só o domínio (sem https:// nem www.)
  const rotuloLink = url => {
    try { return new URL(url).hostname.replace(/^www\./i, ''); } catch (_) { return url; }
  };
  const badgeLink = url =>
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="chip chip-link" title="${esc(url)}"><i class="bi bi-link-45deg"></i>${esc(rotuloLink(url))}</a>`;
  const linkificar = texto => separarLinks(texto).map(p => p.url ? badgeLink(p.url) : esc(p.texto)).join('');
  const links = texto => separarLinks(texto).filter(p => p.url).map(p => p.url);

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

  const escolaCurta = nome => String(nome ?? '').replace(/^(EEEFM|EEEM|CEEFMTI|EE)\s+/i, '');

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

  const copiar = async (texto, mensagem = 'Copiado.') => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch (_) {
      const t = document.createElement('textarea');
      t.value = texto;
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      if (!ok) { toast('Não foi possível copiar.', 'erro'); return false; }
    }
    toast(mensagem);
    return true;
  };

  // Compartilhar um item da Biblioteca: no celular abre a folha nativa
  // (WhatsApp, e-mail…); sem Web Share API, copia título + link.
  // Só envia o link que já existe — não mexe em permissão de arquivo nenhum.
  const compartilhar = async ({ titulo, texto, url } = {}) => {
    const link = /^https?:\/\//i.test(url || '') ? url : '';
    const linhas = [titulo, texto, link].map(s => String(s ?? '').trim()).filter(Boolean);
    const completo = [...new Set(linhas)].join('\n');
    if (navigator.share) {
      const dados = { title: titulo || 'Supervisão', text: texto || titulo || '' };
      if (link) dados.url = link;
      if (!navigator.canShare || navigator.canShare(dados)) {
        try { await navigator.share(dados); return true; }
        catch (e) { if (e?.name === 'AbortError') return false; }
      }
    }
    return copiar(completo, link ? 'Link copiado.' : 'Copiado.');
  };

  const botaoCompartilharHtml = titulo =>
    `<button type="button" class="btn btn-sm btn-light" data-acao="compartilhar" aria-label="Compartilhar ${esc(titulo)}" title="Compartilhar"><i class="bi bi-share"></i></button>`;

  const ligarCompartilhar = (raiz, dados) => {
    const bt = raiz.querySelector('[data-acao="compartilhar"]');
    if (!bt) return;
    bt.addEventListener('click', e => {
      e.stopPropagation();
      compartilhar(typeof dados === 'function' ? dados() : dados);
    });
  };

  const vazio = (titulo, texto = '') =>
    `<div class="vazio"><p class="vazio-titulo">${esc(titulo)}</p>${texto ? `<p>${esc(texto)}</p>` : ''}</div>`;

  const temArquivos = e => [...(e.dataTransfer?.types ?? [])].includes('Files');

  // Área que aceita arquivos arrastados. Atribuição direta, para não acumular handlers.
  // ativo() diz se a área ainda está na tela (o elemento pode ser reaproveitado).
  const arrastar = (alvo, aoSoltar, ativo = () => true) => {
    alvo.ondragover = e => {
      if (!ativo() || !temArquivos(e)) return;
      e.preventDefault();
      alvo.classList.add('arrastando');
    };
    alvo.ondragleave = e => {
      if (!e.relatedTarget || !alvo.contains(e.relatedTarget)) alvo.classList.remove('arrastando');
    };
    alvo.ondrop = e => {
      alvo.classList.remove('arrastando');
      if (!ativo() || !temArquivos(e)) return;
      e.preventDefault();
      const arquivos = [...e.dataTransfer.files];
      if (arquivos.length) aoSoltar(arquivos);
    };
  };

  // O mesmo, dentro da janela aberta; desliga quando ela fecha
  const arrastarNaJanela = (el, aoSoltar) => {
    const corpo = el.querySelector('.modal-body');
    arrastar(corpo, aoSoltar);
    el.addEventListener('hidden.bs.modal', () => {
      corpo.ondragover = corpo.ondragleave = corpo.ondrop = null;
      corpo.classList.remove('arrastando');
    }, { once: true });
  };

  // Coloca o arquivo arrastado no campo "Arquivo" do formulário e sugere o título
  const receberArquivo = (el, arquivo) => {
    const dt = new DataTransfer();
    dt.items.add(arquivo);
    el.querySelector('#f-arquivo').files = dt.files;
    const titulo = el.querySelector('[name="titulo"]');
    if (!titulo.value.trim()) titulo.value = arquivo.name.replace(/\.[^.]+$/, '');
    toast(`Arquivo escolhido: ${arquivo.name}`);
  };

  return {
    arrastar, arrastarNaJanela, receberArquivo,
    DIAS_CURTOS, MESES_CURTOS, MESES, DIAS, esc, linkificar, badgeLink, links, hojeISO, paraISO, paraData, fmtData, fmtHora, horaInput,
    escolaCurta, dataRelativa, dataLonga, toast, erro, vazio, copiar,
    compartilhar, botaoCompartilharHtml, ligarCompartilhar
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
