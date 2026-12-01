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
--  El CRON_SECRET NO hay que pegarlo: se copia solo del cron del
--  smart-service que ya existe (tablon-push-*), que lo tiene guardado en su
--  comando. Si ese cron no existe, frena y lo dice.
--  Idempotente: si el job ya existía, se reemplaza.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net  with schema extensions;

select cron.unschedule(jobname) from cron.job where jobname = 'agenda-alertas';

do $cron$
declare
  destino text := 'https://xwjskbhmwdeadgepsbns.supabase.co/functions/v1/agenda-alertas';
  secreto_cron text;
begin
  -- El mismo secreto que manda el cron del smart-service en x-cron-secret.
  select substring(command from 'x-cron-secret": "([^"]+)"') into secreto_cron
    from cron.job where jobname like 'tablon-push-%' and command like '%x-cron-secret%'
    order by jobname limit 1;
  if secreto_cron is null then
    raise exception 'No encontré el cron del smart-service (tablon-push-*) para copiar el CRON_SECRET. Revisá: select jobname, command from cron.job;';
  end if;
  perform cron.schedule('agenda-alertas', '*/5 * * * *', format($job$
    select net.http_post(
      url                  := %L,
      headers              := %L::jsonb,
      body                 := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$, destino, jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secreto_cron)::text));
  raise notice 'Listo: agenda-alertas programado cada 5 minutos con el mismo CRON_SECRET del smart-service.';
end
$cron$;

-- Para ver que corre y qué contesta:
--   select j.jobname, d.status, d.start_time from cron.job_run_details d join cron.job j using (jobid)
--    where j.jobname = 'agenda-alertas' order by d.start_time desc limit 5;
--   select status_code, timed_out, content, created from net._http_response order by created desc limit 5;
