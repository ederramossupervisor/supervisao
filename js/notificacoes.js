// Notificações push deste aparelho (Android e computador)
const Notificacoes = (() => {
  const urlFuncao = () => `${CONFIG.SUPABASE_URL}/functions/v1/lembretes`;

  const suportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const b64ParaBytes = b64 => {
    const base = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base), c => c.charCodeAt(0));
  };

  const registro = () => navigator.serviceWorker.ready;

  // 'nao-suportado' | 'bloqueado' | 'ativo' | 'inativo'
  const estado = async () => {
    if (!suportado()) return 'nao-suportado';
    if (Notification.permission === 'denied') return 'bloqueado';
    const sub = await (await registro()).pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'ativo' : 'inativo';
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

  const ativar = async () => {
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') throw new Error('A permissão não foi concedida.');
    const reg = await registro();
    const antiga = await reg.pushManager.getSubscription();
    if (antiga) await antiga.unsubscribe(); // garante inscrição com a chave atual
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ParaBytes(await chavePublica())
    });
    const j = sub.toJSON();
    const { error } = await Db.client.from('push_subscriptions').upsert(
      { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, dispositivo: nomeDispositivo() },
      { onConflict: 'endpoint' }
    );
    if (error) throw error;
  };

  const desativar = async () => {
    const sub = await (await registro()).pushManager.getSubscription();
    if (!sub) return;
    await Db.client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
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

  return { suportado, estado, ativar, desativar, testar };
})();
