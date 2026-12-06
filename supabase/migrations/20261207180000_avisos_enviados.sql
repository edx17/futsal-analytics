-- ════════════════════════════════════════════════════════════════════════════
--  AVISOS DE SUSCRIPCIÓN: QUÉ YA SE MANDÓ
--  smart-service manda los push de altas, pagos y vencimientos una sola vez:
--    · avisos_sistema.push_at      → ya se avisó a Virtual.Club.
--    · suscripcion_pagos.avisado_at → ya se le avisó al club que se confirmó.
--  Los avisos y pagos que ya existen se marcan como avisados, para que al
--  desplegar no salga una tanda de push viejos. Se puede volver a correr.
-- ════════════════════════════════════════════════════════════════════════════
set lock_timeout = '5s';
begin;
alter table public.avisos_sistema add column if not exists push_at timestamptz;
alter table public.suscripcion_pagos add column if not exists avisado_at timestamptz;
update public.avisos_sistema set push_at = now() where push_at is null;
update public.suscripcion_pagos set avisado_at = now() where avisado_at is null;

-- panel_altas: partidos.fecha es texto ('AAAA-MM-DD'); compararla con current_date fallaba.
create or replace function public.panel_altas()
returns table (id uuid, nombre text, plan_actual text, suscripcion_activa boolean, fecha_vencimiento date,
               fecha_creacion timestamptz, socio_fundador boolean, contacto jsonb, staff int, jugadores int,
               partidos int, ultimo_partido date, eventos_14d int, ultimo_ingreso timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.get_user_rol() is distinct from 'superuser' then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  return query
    select c.id, c.nombre, c.plan_actual, c.suscripcion_activa, c.fecha_vencimiento, c.fecha_creacion, c.socio_fundador, c.contacto,
           (select count(*)::int from public.perfiles p where p.club_id = c.id),
           (select count(*)::int from public.jugadores j where j.club_id = c.id and j.activo is not false),
           (select count(*)::int from public.partidos x where x.club_id = c.id),
           (select nullif(max(left(x.fecha::text, 10)), '')::date from public.partidos x
             where x.club_id = c.id and left(x.fecha::text, 10) <= to_char(current_date, 'YYYY-MM-DD')),
           (select count(*)::int from public.eventos e where e.club_id = c.id and e.created_at > now() - interval '14 days'),
           (select max(u.last_sign_in_at) from public.perfiles p join auth.users u on u.id = p.id where p.club_id = c.id)
      from public.clubes c
     order by c.fecha_creacion desc nulls last;
end
$$;
commit;
