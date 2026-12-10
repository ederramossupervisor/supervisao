const Notas = (() => {
  let cache = [];
  let busca = '';
  let filtroEscola = '';

  const carregar = async () => {
    const { data, error } = await Db.client
      .from('notas')
      .select('*, escolas(nome)')
      .order('updated_at', { ascending: false });
    if (error) throw error;
    return data;
  };

  const formulario = (n, aoMudar) => {
    const novo = !n;
    let audio;
    let salvo = false;
    const el = Modal.abrir({
      titulo: novo ? 'Nova nota' : 'Editar nota',
      corpo: `
        <form id="f-nota" novalidate>
          <label class="form-label" for="fn-titulo">Título</label>
          <input id="fn-titulo" name="titulo" class="form-control mb-3" required value="${Utils.esc(n?.titulo)}">
          <label class="form-label" for="fn-escola">Escola</label>
          <select id="fn-escola" name="escola_id" class="form-select mb-3">${App.opcoesEscolas(n?.escola_id, 'Nenhuma')}</select>
          <label class="form-label" for="fn-conteudo">Anotação</label>
          <textarea id="fn-conteudo" name="conteudo" class="form-control" rows="6">${Utils.esc(n?.conteudo)}</textarea>
          <div id="fn-audios" class="mt-3"></div>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-nota');
        await audio.parar();
        // Nota só de voz não precisa de título digitado
        if (!form.titulo.value.trim() && audio.total()) {
          form.titulo.value = `Áudio de ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
        }
        if (!form.titulo.value.trim()) { form.titulo.focus(); Utils.toast('Informe um título.', 'erro'); return false; }
        if (audio.pendente()) Utils.toast('Enviando áudio…');
        const dados = {
          audios: await audio.enviar(),
          titulo: form.titulo.value.trim(),
          escola_id: form.escola_id.value || null,
          conteudo: form.conteudo.value.trim() || null
        };
        const q = novo ? Db.client.from('notas').insert(dados) : Db.client.from('notas').update(dados).eq('id', n.id);
        const { error } = await q;
        if (error) throw error;
        salvo = true;
        audio.confirmar();
        Utils.toast(novo ? 'Nota criada.' : 'Nota atualizada.');
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('notas').delete().eq('id', n.id);
        if (error) throw error;
        salvo = true;
        AudioNota.apagar(n.audios ?? []);
        Utils.toast('Nota excluída.');
        aoMudar();
      }
    });
    audio = AudioNota.montar(el.querySelector('#fn-audios'), n?.audios ?? [], texto => {
      const campo = el.querySelector('#fn-conteudo');
      campo.value = campo.value.trim() ? `${campo.value.trim()}\n\n${texto}` : texto;
      campo.scrollTop = campo.scrollHeight;
    });

    // Evita perder uma gravação ao tocar fora da janela
    const aoFechar = e => {
      if (!salvo && audio.pendente() && !confirm('Descartar o áudio que ainda não foi salvo?')) e.preventDefault();
    };
    el.addEventListener('hide.bs.modal', aoFechar);
    el.addEventListener('hidden.bs.modal', () => {
      el.removeEventListener('hide.bs.modal', aoFechar);
      audio.encerrar();
    }, { once: true });

    setTimeout(() => el.querySelector('#fn-titulo')?.focus(), 300);
  };

  const cartao = n => `
    <li class="nota" data-id="${n.id}" role="button" tabindex="0">
      <h3>${Utils.esc(n.titulo)}</h3>
      ${n.conteudo ? `<p>${Utils.esc(n.conteudo.slice(0, 220))}${n.conteudo.length > 220 ? '…' : ''}</p>` : ''}
      <div class="item-meta">
        ${n.escolas ? `<span>${Utils.esc(Utils.escolaCurta(n.escolas.nome))}</span>` : ''}
        <span>${Utils.fmtData(n.updated_at.slice(0, 10))}</span>
        ${n.audios?.length ? `<span><i class="bi bi-mic"></i> ${n.audios.length} ${n.audios.length > 1 ? 'áudios' : 'áudio'}</span>` : ''}
      </div>
    </li>`;

  const filtrar = () => {
    const termo = busca.trim().toLowerCase();
    return cache.filter(n =>
      (!filtroEscola || n.escola_id === filtroEscola) &&
      (!termo || `${n.titulo} ${n.conteudo ?? ''}`.toLowerCase().includes(termo))
    );
  };

  const render = async view => {
    cache = await carregar();
    view.innerHTML = `
      <div class="cabecalho">
        <h1>Notas</h1>
        <button class="btn btn-primary" id="nova-nota"><i class="bi bi-plus-lg"></i> Nova nota</button>
      </div>
      <div class="filtros">
        <input id="busca-nota" type="search" class="form-control form-control-sm" placeholder="Buscar nas notas" value="${Utils.esc(busca)}" aria-label="Buscar nas notas">
        <select id="filtro-escola" class="form-select form-select-sm" aria-label="Filtrar por escola">${App.opcoesEscolas(filtroEscola, 'Todas as escolas')}</select>
      </div>
      <div id="notas-lista"></div>`;

    const recarregar = () => render(view);
    const desenhar = () => {
      const lista = filtrar();
      const box = view.querySelector('#notas-lista');
      box.innerHTML = lista.length
        ? `<ul class="grade-notas">${lista.map(cartao).join('')}</ul>`
        : Utils.vazio(cache.length ? 'Nada encontrado.' : 'Nenhuma nota ainda.', cache.length ? 'Tente outro termo ou escola.' : 'Use “Nova nota” para registrar sua primeira anotação.');
      box.querySelectorAll('.nota').forEach(li => {
        const abrirNota = () => formulario(cache.find(x => x.id === li.dataset.id), recarregar);
        li.addEventListener('click', abrirNota);
        li.addEventListener('keydown', e => { if (e.key === 'Enter') abrirNota(); });
      });
    };

    view.querySelector('#nova-nota').onclick = () => formulario(null, recarregar);
    view.querySelector('#busca-nota').oninput = e => { busca = e.target.value; desenhar(); };
    view.querySelector('#filtro-escola').onchange = e => { filtroEscola = e.target.value; desenhar(); };
    desenhar();
  };

  return { render };
})();
