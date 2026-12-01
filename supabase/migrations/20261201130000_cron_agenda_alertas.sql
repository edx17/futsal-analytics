-- ════════════════════════════════════════════════════════════════════════════
--  Cron de la agenda personal: avisos al celular cada 5 minutos
--
--  Invoca la función agenda-alertas, que manda los avisos de reuniones,
--  tareas y recordatorios que tocaban en los últimos minutos (ver la
--  función). Antes de correr esto:
--    1. supabase functions deploy agenda-alertas
--       (usa los mismos secretos que smart-service: VAPID_* y CRON_SECRET)
--    2. Haber corrido 20261201120000_agenda_personal.sql
--
--  ⚠️ ESTE ARCHIVO TIENE UN PLACEHOLDER A PROPÓSITO, igual que el cron del
--  smart-service: pegalo en el SQL Editor reemplazando el CRON_SECRET y NO
--  subas la versión completada a git.
--  Idempotente: si el job ya existía, se reemplaza.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net  with schema extensions;

select cron.unschedule(jobname) from cron.job where jobname = 'agenda-alertas';

do $cron$
declare
  destino text := 'https://xwjskbhmwdeadgepsbns.supabase.co/functions/v1/agenda-alertas';
  -- ↓↓↓ REEMPLAZAR ANTES DE CORRER ↓↓↓
  secreto_cron text := 'REEMPLAZAR_CRON_SECRET';  -- el mismo CRON_SECRET del smart-service
  -- ↑↑↑ REEMPLAZAR ANTES DE CORRER ↑↑↑
begin
  if secreto_cron = 'REEMPLAZAR_CRON_SECRET' then
    raise exception 'Falta reemplazar el CRON_SECRET antes de correr esto';
  end if;
  perform cron.schedule('agenda-alertas', '*/5 * * * *', format($job$
    select net.http_post(
      url                  := %L,
      headers              := %L::jsonb,
      body                 := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$, destino, jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secreto_cron)::text));
end
$cron$;

-- Para ver que corre y qué contesta:
--   select j.jobname, d.status, d.start_time from cron.job_run_details d join cron.job j using (jobid)
--    where j.jobname = 'agenda-alertas' order by d.start_time desc limit 5;
--   select status_code, timed_out, content, created from net._http_response order by created desc limit 5;
