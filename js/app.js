const App = (() => {
  const ROTAS = {
    hoje:    { rotulo: 'Hoje',    icone: 'bi-house-door',    modulo: Hoje },
    prazos:  { rotulo: 'Prazos',  icone: 'bi-hourglass-split', modulo: Prazos },
    tarefas: { rotulo: 'Tarefas', icone: 'bi-check2-square', modulo: Tarefas },
    agenda:  { rotulo: 'Agenda',  icone: 'bi-calendar-event', modulo: Agenda },
    notas:   { rotulo: 'Notas',   icone: 'bi-journal-text',  modulo: Notas },
    biblioteca: { rotulo: 'Biblioteca', icone: 'bi-folder2-open', modulo: Biblioteca },
    escolas: { rotulo: 'Escolas', icone: 'bi-buildings', modulo: Escolas },
    calendario: { rotulo: 'Calendário', icone: 'bi-calendar3', modulo: Calendario },
    pareceres: { rotulo: 'Pareceres', icone: 'bi-file-earmark-text', modulo: Pareceres },
    gerador: { rotulo: 'Gerador', icone: 'bi-file-earmark-plus', modulo: Gerador },
    protocolo: { rotulo: 'Protocolo', icone: 'bi-clipboard2-check', modulo: Protocolo },
    gestao: { rotulo: 'Gestão à Vista', icone: 'bi-clipboard-data', modulo: GestaoVista },
    regulacao: { rotulo: 'Regulação', icone: 'bi-clipboard-check', modulo: Regulacao },
    circuito: { rotulo: 'Circuito de Gestão', icone: 'bi-flag', modulo: Circuito },
    resumo: { rotulo: 'Resumo da semana', icone: 'bi-journal-check', modulo: ResumoSemana },
    conta: { rotulo: 'Conta', icone: 'bi-person-circle', modulo: Conta, nav: false },
    roteiro: { rotulo: 'Roteiro', icone: 'bi-list-check', modulo: Roteiro, nav: false },
    lembretes: { rotulo: 'Lembretes', icone: 'bi-bell', modulo: Lembretes, nav: false },
    cadeja: { rotulo: 'CadEJA', icone: 'bi-mortarboard', modulo: Cadeja, nav: false },
    busca: { rotulo: 'Buscar', icone: 'bi-search', modulo: Busca, nav: false }
  };

  let escolas = [];
  let logado = false;

  // Guarda a lista no aparelho para os formulários funcionarem sem internet
  const carregarEscolas = async () => {
    const { data, error } = await Db.client.from('escolas').select('*').eq('ativa', true).order('nome');
    if (error) {
      let guardadas = null;
      try { guardadas = JSON.parse(localStorage.getItem('escolas-lista')); } catch (_) {}
      if (!guardadas) throw error;
      escolas = guardadas;
      return;
    }
    escolas = data;
    try { localStorage.setItem('escolas-lista', JSON.stringify(data)); } catch (_) {}
  };

  const nomeEscola = id => escolas.find(e => e.id === id)?.nome ?? '';

  // <option> das escolas; "vazio" é o texto da opção sem valor
  const opcoesEscolas = (selecionada, vazio = 'Todas', obrigatorio = false) =>
    `<option value="">${Utils.esc(vazio)}</option>` +
    escolas.map(e => `<option value="${e.id}" ${e.id === selecionada ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('');

  // No celular a barra inferior mostra só os principais; o resto vai para o menu "Mais".
  // No computador a lateral mostra todos os itens de navegação, como antes.
  const PRINCIPAIS = ['hoje', 'escolas', 'calendario', 'biblioteca'];
  const NO_MAIS = ['prazos', 'resumo', 'gerador', 'gestao', 'regulacao', 'protocolo', 'tarefas', 'agenda', 'notas', 'pareceres', 'busca', 'cadeja', 'roteiro', 'circuito', 'lembretes', 'conta'];

  const desenharNav = () => {
    document.getElementById('nav').innerHTML =
      Object.entries(ROTAS).filter(([, r]) => r.nav !== false).map(([id, r]) =>
        `<a href="#${id}" data-rota="${id}" class="${PRINCIPAIS.includes(id) ? 'nav-principal' : 'nav-secundario'}"><i class="bi ${r.icone}"></i><span>${r.rotulo}</span></a>`).join('') +
      `<button type="button" id="nav-mais" class="nav-mais" data-bs-toggle="offcanvas" data-bs-target="#menu-mais" aria-controls="menu-mais" aria-haspopup="true">
         <i class="bi bi-three-dots"></i><span>Mais</span></button>`;
    document.getElementById('menu-mais-itens').innerHTML = NO_MAIS.map(id => {
      const r = ROTAS[id];
      // Sem data-bs-dismiss: o Bootstrap cancela o clique de links com esse
      // atributo (preventDefault) e o item fecharia a folha sem navegar.
      return `<a href="#${id}" data-rota="${id}"><i class="bi ${r.icone}"></i><span>${r.rotulo}</span></a>`;
    }).join('');
    // Fecha a folha ao escolher um item, sem impedir a navegação pelo hash
    document.querySelectorAll('#menu-mais-itens a').forEach(a =>
      a.addEventListener('click', () =>
        bootstrap.Offcanvas.getOrCreateInstance(document.getElementById('menu-mais')).hide()));
  };

  const render = async () => {
    const pedido = location.hash.slice(1);
    const id = ROTAS[pedido] ? pedido : 'hoje';
    document.querySelectorAll('#nav a, #menu-mais-itens a').forEach(a => {
      const ativa = a.dataset.rota === id;
      a.classList.toggle('ativa', ativa);
      ativa ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
    // Tela aberta dentro do "Mais": o botão Mais fica marcado como ativo
    document.getElementById('nav-mais')?.classList.toggle('ativa', NO_MAIS.includes(id));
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

  // Notas guardadas sem internet: envia quando a conexão voltar
  const enviarPendentes = async () => {
    if (!logado) return;
    const n = await FilaNotas.sincronizar().catch(() => 0);
    if (!n) return;
    Utils.toast(`${n} ${n > 1 ? 'notas enviadas' : 'nota enviada'}.`);
    if (location.hash === '#notas') render();
  };

  const mostrar = app => {
    document.getElementById('app-view').hidden = !app;
    document.getElementById('login-view').hidden = app;
    document.getElementById('onboarding-view').hidden = true;
  };

  const aplicarSessao = async s => {
    if (s && !logado) {
      logado = true;
      // convidado: define a senha e escolhe as escolas antes de entrar
      try { await Conta.garantir(); } catch (e) { Utils.erro(e); }
      mostrar(true);
      desenharNav();
      try { await carregarEscolas(); } catch (e) { Utils.erro(e); }
      // Recupera a inscrição de notificações antes de desenhar: Hoje e
      // Lembretes aguardam essa sincronização (com limite) para não
      // mostrarem "desativadas" enquanto ela ainda está rodando.
      Notificacoes.sincronizar();
      render();
      enviarPendentes();
    } else if (!s) {
      logado = false;
      Conta.limpar();
      try { localStorage.removeItem('escolas-lista'); } catch (_) {}   // a lista é de cada supervisor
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
    window.addEventListener('online', enviarPendentes);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);

    await aplicarSessao(await Auth.sessao());
    // setTimeout evita chamar o Supabase dentro do próprio callback de autenticação
    Auth.aoMudar(s => setTimeout(() => aplicarSessao(s), 0));
  };

  return { iniciar, opcoesEscolas, nomeEscola, recarregar: render, recarregarEscolas: carregarEscolas };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
