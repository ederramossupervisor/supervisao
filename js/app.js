const App = (() => {
  const ROTAS = {
    hoje:    { rotulo: 'Hoje',    icone: 'bi-house-door',    modulo: Hoje },
    tarefas: { rotulo: 'Tarefas', icone: 'bi-check2-square', modulo: Tarefas },
    agenda:  { rotulo: 'Agenda',  icone: 'bi-calendar-event', modulo: Agenda },
    notas:   { rotulo: 'Notas',   icone: 'bi-journal-text',  modulo: Notas },
    biblioteca: { rotulo: 'Biblioteca', icone: 'bi-folder2-open', modulo: Biblioteca },
    pareceres: { rotulo: 'Pareceres', icone: 'bi-file-earmark-text', modulo: Pareceres },
    circuito: { rotulo: 'Circuito', icone: 'bi-flag', modulo: Circuito, nav: false },
    lembretes: { rotulo: 'Lembretes', icone: 'bi-bell', modulo: Lembretes, nav: false }
  };

  let escolas = [];
  let logado = false;

  const carregarEscolas = async () => {
    const { data, error } = await Db.client.from('escolas').select('*').eq('ativa', true).order('nome');
    if (error) throw error;
    escolas = data;
  };

  // <option> das escolas; "vazio" é o texto da opção sem valor
  const opcoesEscolas = (selecionada, vazio = 'Todas', obrigatorio = false) =>
    `<option value="">${Utils.esc(vazio)}</option>` +
    escolas.map(e => `<option value="${e.id}" ${e.id === selecionada ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('');

  const desenharNav = () => {
    document.getElementById('nav').innerHTML = Object.entries(ROTAS).filter(([, r]) => r.nav !== false).map(([id, r]) =>
      `<a href="#${id}" data-rota="${id}"><i class="bi ${r.icone}"></i><span>${r.rotulo}</span></a>`).join('');
  };

  const render = async () => {
    const pedido = location.hash.slice(1);
    const id = ROTAS[pedido] ? pedido : 'hoje';
    document.querySelectorAll('#nav a').forEach(a => {
      const ativa = a.dataset.rota === id;
      a.classList.toggle('ativa', ativa);
      ativa ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
    const view = document.getElementById('view');
    view.innerHTML = '<div class="carregando">Carregando…</div>';
    try {
      await ROTAS[id].modulo.render(view);
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="vazio">
        <p class="vazio-titulo">Não foi possível carregar.</p>
        <p>${Utils.esc(e.message)}</p>
        <button class="btn btn-light" id="tentar">Tentar de novo</button></div>`;
      view.querySelector('#tentar').onclick = render;
    }
  };

  const mostrar = app => {
    document.getElementById('app-view').hidden = !app;
    document.getElementById('login-view').hidden = app;
  };

  const aplicarSessao = async s => {
    if (s && !logado) {
      logado = true;
      mostrar(true);
      desenharNav();
      try { await carregarEscolas(); } catch (e) { Utils.erro(e); }
      render();
    } else if (!s) {
      logado = false;
      mostrar(false);
    }
  };

  const ligarLogin = () => {
    const form = document.getElementById('login-form');
    const msg = document.getElementById('login-erro');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      msg.hidden = true;
      const btn = document.getElementById('login-btn');
      btn.disabled = true;
      try {
        await Auth.entrar(form['login-email'].value.trim(), form['login-senha'].value);
      } catch (err) {
        msg.textContent = /invalid/i.test(err.message) ? 'E-mail ou senha incorretos.' : err.message;
        msg.hidden = false;
      } finally { btn.disabled = false; }
    });
    document.getElementById('btn-sair').addEventListener('click', () => Auth.sair());
  };

  const iniciar = async () => {
    Modal.init();
    ['dragover', 'drop'].forEach(tipo => window.addEventListener(tipo, e => {
      if (e.defaultPrevented || ![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    }));
    ligarLogin();
    window.addEventListener('hashchange', () => { if (logado) render(); });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);

    await aplicarSessao(await Auth.sessao());
    // setTimeout evita chamar o Supabase dentro do próprio callback de autenticação
    Auth.aoMudar(s => setTimeout(() => aplicarSessao(s), 0));
  };

  return { iniciar, opcoesEscolas };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
