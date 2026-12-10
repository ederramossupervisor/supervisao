// Edge Function "lembretes": envia as notificações push do app Supervisão.
// - GET: devolve a chave pública (e cria as chaves na primeira vez)
// - POST { acao: "cron", segredo }: chamado a cada 15 min pelo pg_cron
// - POST { acao: "teste", token }: envia uma notificação de teste (exige login do app)
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const TZ = "America/Sao_Paulo";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});

/* ---------- datas no fuso de Brasília ---------- */
const dataLocal = (d) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const horaLocal = (d) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));
const somarDias = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const fmtDM = (iso) => iso.split("-").reverse().slice(0, 2).join("/");
const fmtHora = (t) => {
  const [h, m] = t.split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
};
const escolaCurta = (n) => String(n ?? "").replace(/^EEEFM\s+/i, "");
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ---------- chaves VAPID (criadas na primeira chamada) ---------- */
async function chaves() {
  let { data } = await db.from("push_chaves").select("*").eq("id", 1).maybeSingle();
  if (!data) {
    await db.from("push_chaves").insert({ id: 1 });
    ({ data } = await db.from("push_chaves").select("*").eq("id", 1).maybeSingle());
  }
  if (!data.public_key) {
    const k = webpush.generateVAPIDKeys();
    await db.from("push_chaves").update({ public_key: k.publicKey, private_key: k.privateKey })
      .eq("id", 1).is("public_key", null);
    ({ data } = await db.from("push_chaves").select("*").eq("id", 1).maybeSingle());
  }
  return data;
}

/* ---------- envio ---------- */
async function enviarParaTodos(payload) {
  const k = await chaves();
  webpush.setVapidDetails(k.subject, k.public_key, k.private_key);
  const { data: subs } = await db.from("push_subscriptions").select("*");
  const total = subs?.length ?? 0;
  let ok = 0, removidas = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 6 * 3600 },
      );
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {
        await db.from("push_subscriptions").delete().eq("id", s.id);
        removidas++;
      } else {
        console.error("Falha ao enviar push:", e.statusCode, e.body ?? e.message);
      }
    }
  }));
  return { total, ok, removidas };
}

/* ---------- resumo da manhã ---------- */
async function montarDiario(cfg, hoje) {
  const linhas = [];

  if (cfg.resumo_ativo) {
    const { data: visitas } = await db.from("agendamentos").select("*, escolas(nome)")
      .eq("data", hoje).eq("cancelado", false).order("hora_inicio");
    for (const v of visitas ?? []) {
      linhas.push(`Hoje: ${fmtHora(v.hora_inicio)} às ${fmtHora(v.hora_fim)}, ${escolaCurta(v.escolas?.nome)} (${v.finalidade})`);
    }
    const { data: tarefasHoje } = await db.from("tarefas").select("titulo")
      .eq("status", "pendente").eq("prazo", hoje).order("created_at");
    if (tarefasHoje?.length) {
      const nomes = tarefasHoje.slice(0, 3).map((t) => t.titulo).join("; ");
      linhas.push(`${plural(tarefasHoje.length, "tarefa vence hoje", "tarefas vencem hoje")}: ${nomes}${tarefasHoje.length > 3 ? "…" : ""}`);
    }
  }

  if (cfg.prazos_ativo) {
    const { count: atrasadas } = await db.from("tarefas").select("id", { count: "exact", head: true })
      .eq("status", "pendente").lt("prazo", hoje);
    const { count: proximas } = await db.from("tarefas").select("id", { count: "exact", head: true })
      .eq("status", "pendente").gt("prazo", hoje).lte("prazo", somarDias(hoje, cfg.prazos_dias));
    const partes = [];
    if (atrasadas) partes.push(plural(atrasadas, "atrasada", "atrasadas"));
    if (proximas) partes.push(`${plural(proximas, "vence", "vencem")} até ${fmtDM(somarDias(hoje, cfg.prazos_dias))}`);
    if (partes.length) linhas.push(`Tarefas: ${partes.join("; ")}`);
  }

  if (cfg.veiculo_ativo) {
    const { data: semVeiculo } = await db.from("agendamentos").select("data, hora_inicio, escolas(nome)")
      .eq("precisa_veiculo", true).eq("veiculo_solicitado", false).eq("cancelado", false).gte("data", hoje).lte("data", somarDias(hoje, cfg.veiculo_dias))
      .order("data").order("hora_inicio");
    if (semVeiculo?.length) {
      const lista = semVeiculo.slice(0, 4)
        .map((v) => `${escolaCurta(v.escolas?.nome)} (${fmtDM(v.data)} ${fmtHora(v.hora_inicio)})`).join("; ");
      linhas.push(`Veículo não solicitado: ${lista}${semVeiculo.length > 4 ? "…" : ""}`);
    }
  }
  return linhas;
}

/* ---------- rotina chamada pelo agendador ---------- */
async function rodar() {
  const agora = new Date();
  const hoje = dataLocal(agora);
  const hora = horaLocal(agora);
  const { data: cfg } = await db.from("config_notificacoes").select("*").eq("id", 1).single();
  const resultado = { lembretes: 0, diario: "nao" };

  // 1) Lembretes avulsos vencidos
  if (cfg.lembretes_ativo) {
    const { data: ls } = await db.from("lembretes").select("*").is("enviado_em", null)
      .lte("data_hora", agora.toISOString()).order("data_hora");
    for (const l of ls ?? []) {
      const atrasoH = (agora.getTime() - new Date(l.data_hora).getTime()) / 3600000;
      if (atrasoH > 24) { // perdeu o horário há mais de um dia: não avisa mais
        await db.from("lembretes").update({ enviado_em: agora.toISOString() }).eq("id", l.id);
        continue;
      }
      const r = await enviarParaTodos({ title: l.titulo, body: l.descricao || "Lembrete", url: "./#lembretes", tag: `lembrete-${l.id}` });
      if (r.ok > 0) {
        await db.from("lembretes").update({ enviado_em: new Date().toISOString() }).eq("id", l.id);
        resultado.lembretes++;
      }
    }
  }

  // 2) Resumo da manhã (uma vez por dia, dentro de uma janela de 6 horas)
  const chaveDia = `diario:${hoje}`;
  const { data: jaEnviado } = await db.from("notificacoes_enviadas").select("chave").eq("chave", chaveDia).maybeSingle();
  if (!jaEnviado && hora >= cfg.resumo_hora && hora < cfg.resumo_hora + 6) {
    const linhas = await montarDiario(cfg, hoje);
    if (!linhas.length) {
      await db.from("notificacoes_enviadas").insert({ chave: chaveDia });
      resultado.diario = "vazio";
    } else {
      const r = await enviarParaTodos({ title: "Resumo do dia", body: linhas.join("\n"), url: "./#hoje", tag: chaveDia });
      if (r.ok > 0) {
        await db.from("notificacoes_enviadas").insert({ chave: chaveDia });
        resultado.diario = "enviado";
      }
    }
  }

  // limpeza de registros antigos
  await db.from("notificacoes_enviadas").delete().lt("enviada_em", new Date(agora.getTime() - 30 * 86400000).toISOString());
  return resultado;
}

/* ---------- entrada ---------- */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method === "GET") {
      const k = await chaves();
      return json({ publicKey: k.public_key });
    }
    const body = await req.json().catch(() => ({}));

    if (body.acao === "cron") {
      const k = await chaves();
      if (!body.segredo || body.segredo !== k.segredo_cron) return json({ erro: "não autorizado" }, 401);
      return json(await rodar());
    }

    if (body.acao === "teste") {
      const { data } = await db.auth.getUser(body.token ?? "");
      if (!data?.user) return json({ erro: "Sessão inválida. Entre no app novamente." }, 401);
      const r = await enviarParaTodos({
        title: "Teste de notificação",
        body: "Tudo certo! Os avisos vão chegar neste aparelho.",
        url: "./#lembretes",
        tag: "teste",
      });
      return json(r);
    }
    return json({ erro: "ação desconhecida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: String(e?.message ?? e) }, 500);
  }
});
