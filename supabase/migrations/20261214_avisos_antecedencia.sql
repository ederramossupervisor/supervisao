-- Aviso push alguns minutos antes de visitas e tarefas com horário
-- 1) Tarefas passam a ter horário opcional
alter table public.tarefas add column if not exists hora time;

-- 2) Preferências do novo aviso
alter table public.config_notificacoes
  add column if not exists antecedencia_ativo boolean not null default true,
  add column if not exists antecedencia_min integer not null default 15 check (antecedencia_min between 1 and 120);

-- 3) A checagem passa a rodar a cada 5 minutos (antes era a cada 15), para o aviso chegar perto do horário.
--    Ajusta o(s) agendamento(s) do pg_cron que chamam a função "lembretes".
do $$
declare j record;
begin
  if to_regclass('cron.job') is not null then
    for j in select jobid from cron.job where command ilike '%lembretes%' loop
      perform cron.alter_job(j.jobid, schedule := '*/5 * * * *');
    end loop;
  end if;
end $$;
