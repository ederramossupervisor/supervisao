// Notificações push deste aparelho (Android e computador)
const Notificacoes = (() => {
  const urlFuncao = () => `${CONFIG.SUPABASE_URL}/functions/v1/lembretes`;

  const suportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const b64ParaBytes = b64 => {
    const base = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base), c => c.charCodeAt(0));
  };

  const registro = () => navigator.serviceWorker.ready;

  const QUER = 'notif-quer';   // o usuário ativou e não desativou de propósito
  const quer = () => {
    try { return localStorage.getItem(QUER) === '1'; } catch (_) { return false; }
  };

  // 'nao-suportado' | 'bloqueado' | 'sem-permissao' | 'ativo' | 'inativo'
  // Estado cru, sem tentar recuperar a inscrição.
  const estado = async () => {
    if (!suportado()) return 'nao-suportado';
    if (Notification.permission === 'denied') return 'bloqueado';
    if (Notification.permission !== 'granted') return 'sem-permissao';
    const sub = await (await registro()).pushManager.getSubscription();
    return sub ? 'ativo' : 'inativo';
  };

  const chavePublica = async () => {
    const r = await fetch(urlFuncao());
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.publicKey) throw new Error(j.erro || 'Não foi possível obter a chave das notificações.');
    return j.publicKey;
  };

  const nomeDispositivo = () => {
    const ua = navigator.userAgent;
    const so = /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Aparelho';
    const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox/i.test(ua) ? 'Firefox' : /Chrome/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Navegador';
    return `${so} / ${nav}`;
  };

  const guardar = async sub => {
    const j = sub.toJSON();
    const { error } = await Db.client.from('push_subscriptions').upsert(
      { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, dispositivo: nomeDispositivo() },
      { onConflict: 'endpoint' }
    );
    if (error) throw error;
  };

  // Resultado da última sincronização/recuperação, para as telas não declararem
  // "desativadas" enquanto a recuperação ainda está rodando, nem esconderem o
  // motivo quando ela falha de verdade.
  let sincPendente = null;    // promessa em andamento
  let sincResultado = null;   // { estado, erro } da última concluída
  let sincConcluidaEm = 0;
  const SINC_VALIDADE_MS = 30000;  // não repetir a recuperação a cada desenho de tela

  const registrarResultado = r => {
    sincResultado = r;
    sincConcluidaEm = Date.now();
    return r;
  };

  const ativar = async () => {
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') throw new Error('A permissão não foi concedida.');
    const reg = await registro();
    const antiga = await reg.pushManager.getSubscription();
    if (antiga) {
      // garante inscrição com a chave atual e não deixa a antiga sobrando no banco
      await Db.client.from('push_subscriptions').delete().eq('endpoint', antiga.endpoint);
      await antiga.unsubscribe();
    }
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ParaBytes(await chavePublica())
    });
    await guardar(sub);
    try { localStorage.setItem(QUER, '1'); } catch (_) {}
    registrarResultado({ estado: 'ativo', erro: null });
  };

  const desativar = async () => {
    try { localStorage.removeItem(QUER); } catch (_) {}
    const sub = await (await registro()).pushManager.getSubscription();
    if (sub) {
      await Db.client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
    registrarResultado({ estado: 'inativo', erro: null });
  };

  const resumoErro = e => {
    const msg = (e && (e.message || e.name)) || 'erro desconhecido';
    return String(msg).slice(0, 140);
  };

  // Uma tentativa de sincronizar: devolve ao banco a inscrição existente ou
  // refaz a que o navegador/Android descartou (só sem perguntar se a permissão
  // continua concedida e o usuário não desativou de propósito).
  const tentarSincronizar = async () => {
    if (!suportado()) return { estado: 'nao-suportado', erro: null };
    if (Notification.permission === 'denied') return { estado: 'bloqueado', erro: null };
    if (Notification.permission !== 'granted') return { estado: 'sem-permissao', erro: null };
    const reg = await registro();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      if (!quer()) return { estado: 'inativo', erro: null };
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ParaBytes(await chavePublica())
      });
    }
    await guardar(sub);
    return { estado: 'ativo', erro: null };
  };

  // Sincroniza com novas tentativas em caso de falha passageira (rede, chave,
  // gravação no banco). Nunca rejeita: o resultado traz estado e, se persistir
  // a falha, o motivo resumido para a tela Lembretes mostrar.
  const sincronizar = () => {
    if (sincPendente) return sincPendente;
    if (sincResultado && Date.now() - sincConcluidaEm < SINC_VALIDADE_MS) {
      return Promise.resolve(sincResultado);
    }
    const esperas = [600, 1500];
    sincPendente = (async () => {
      let ultimoErro = null;
      for (let tentativa = 0; tentativa <= esperas.length; tentativa++) {
        try {
          return registrarResultado(await tentarSincronizar());
        } catch (e) {
          ultimoErro = e;
          console.error(e);
          if (tentativa < esperas.length) {
            await new Promise(r => setTimeout(r, esperas[tentativa]));
          }
        }
      }
      return registrarResultado({ estado: 'inativo', erro: resumoErro(ultimoErro) });
    })().finally(() => { sincPendente = null; });
    return sincPendente;
  };

  // Estado para desenhar as telas: aguarda a recuperação terminar (com limite,
  // para não travar a abertura) antes de declarar qualquer coisa. Se estourar
  // o limite, devolve 'verificando' e a recuperação segue em segundo plano.
  const estadoAposSincronizar = async (limiteMs = 6000) => {
    let estourou = false;
    const resultado = await Promise.race([
      sincronizar(),
      new Promise(r => setTimeout(() => { estourou = true; r(null); }, limiteMs))
    ]);
    if (estourou || !resultado) return { estado: 'verificando', erro: null, pendente: true };
    return { ...resultado, pendente: false };
  };

  // Aviso na tela Hoje quando o aparelho tinha notificações e perdeu.
  // Só aparece depois que a recuperação automática realmente não conseguiu.
  const aviso = async (limiteMs = 6000) => {
    if (!suportado() || !quer()) return '';
    const { estado: est, pendente } = await estadoAposSincronizar(limiteMs);
    if (pendente || est === 'ativo' || est === 'nao-suportado') return '';
    const texto = est === 'bloqueado'
      ? 'As notificações deste aparelho estão bloqueadas no navegador. Toque para ver como liberar.'
      : est === 'sem-permissao'
        ? 'A permissão de notificações deste aparelho não está concedida. Toque para reativar.'
        : 'Não consegui reativar as notificações deste aparelho automaticamente. Toque para tentar.';
    return `<p><a class="texto-alerta" href="#lembretes"><i class="bi bi-bell-slash"></i> ${texto}</a></p>`;
  };

  const testar = async () => {
    const { data } = await Db.client.auth.getSession();
    const r = await fetch(urlFuncao(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'teste', token: data.session?.access_token })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Falha ao enviar o teste.');
    if (!j.total) throw new Error('Nenhum aparelho está com as notificações ativadas.');
    if (!j.ok) throw new Error('O envio falhou. Desative e ative as notificações de novo.');
    return j;
  };

  return { suportado, estado, estadoAposSincronizar, ativar, desativar, testar, sincronizar, aviso };
})();
