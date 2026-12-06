-- ════════════════════════════════════════════════════════════════════════════
--  PAGOS DE SUSCRIPCIÓN, PANEL DE ALTAS Y RECORRIDO DE PRIMERA VEZ
--
--  1. suscripcion_pagos: cada pago de un club. Virtual.Club lo registra
--     (registrar_pago) y el vencimiento nuevo se calcula solo: si todavía está
--     vigente se suma a lo que le queda, si venció arranca de hoy. El club
--     puede informar un pago con su comprobante (informar_pago): queda
--     "informado" hasta que Virtual.Club lo confirma o lo rechaza.
--  2. Bucket privado "comprobantes": cada club sube y ve sólo los suyos
--     (carpeta = id del club); el superusuario ve todos.
--  3. panel_altas(): por club, días de prueba, jugadores, partidos, última
--     actividad e último ingreso del staff. Sólo superusuario.
--  4. perfiles.recorridos_vistos: las secciones cuyo recorrido de primera vez
--     ya vio (o saltó) cada usuario, para que no vuelva a salir.
--
--  Requiere 20261206120000 (avisos_sistema). Se puede volver a correr.
-- ════════════════════════════════════════════════════════════════════════════

set client_min_messages = warning;
set lock_timeout = '5s';

begin;

-- ── 1. PAGOS ────────────────────────────────────────────────────────────────
create table if not exists public.suscripcion_pagos (
  id          bigserial primary key,
  club_id     uuid not null references public.clubes(id) on delete cascade,
  estado      text not null default 'confirmado' check (estado in ('informado', 'confirmado', 'rechazado')),
  fecha       date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  monto       numeric(12, 2),
  moneda      text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  medio       text check (medio in ('transferencia', 'mercadopago', 'efectivo', 'otro')),
  plan        text,
  ciclo       text check (ciclo in ('mensual', 'anual')),
  meses       int check (meses between 1 and 36),
  desde       date,
  hasta       date,
  comprobante text,        -- ruta en el bucket "comprobantes"
  nota        text,
  cargado_por uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists suscripcion_pagos_club on public.suscripcion_pagos (club_id, created_at desc);
alter table public.suscripcion_pagos enable row level security;
drop policy if exists "Superuser ALL pagos" on public.suscripcion_pagos;
create policy "Superuser ALL pagos" on public.suscripcion_pagos for all
  using (public.get_user_rol() = 'superuser') with check (public.get_user_rol() = 'superuser');
drop policy if exists "Club SELECT pagos" on public.suscripcion_pagos;
create policy "Club SELECT pagos" on public.suscripcion_pagos for select
  using (club_id::text = public.get_user_club_id() and public.get_user_rol() in ('manager', 'admin', 'tesorero'));
revoke insert, update, delete on public.suscripcion_pagos from anon, authenticated;
grant select on public.suscripcion_pagos to authenticated;

-- El club informa que pagó (con comprobante).
create or replace function public.informar_pago(
  p_monto numeric, p_moneda text default 'ARS', p_medio text default 'transferencia', p_plan text default null,
  p_ciclo text default 'mensual', p_comprobante text default null, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_club text := public.get_user_club_id();
  v_id bigint;
begin
  if public.get_user_rol() not in ('manager', 'admin', 'tesorero') or v_club is null then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;
  if p_comprobante is not null and split_part(p_comprobante, '/', 1) <> v_club then
    raise exception 'COMPROBANTE_AJENO';
  end if;
  insert into public.suscripcion_pagos (club_id, estado, monto, moneda, medio, plan, ciclo, comprobante, nota)
  values (v_club::uuid, 'informado', p_monto,
          case when p_moneda in ('ARS', 'USD') then p_moneda else 'ARS' end,
          case when p_medio in ('transferencia', 'mercadopago', 'efectivo', 'otro') then p_medio else 'otro' end,
          left(p_plan, 20), case when p_ciclo = 'anual' then 'anual' else 'mensual' end,
          left(p_comprobante, 300), left(nullif(trim(p_nota), ''), 300))
  returning id into v_id;
  insert into public.avisos_sistema (tipo, club_id, user_id, datos)
  select 'pago_informado', c.id, auth.uid(), jsonb_build_object('club', c.nombre, 'monto', p_monto, 'moneda', p_moneda, 'pago', v_id)
    from public.clubes c where c.id::text = v_club;
  return v_id;
end
$$;

-- Virtual.Club registra (o confirma uno informado) y extiende el vencimiento.
create or replace function public.registrar_pago(
  p_club uuid, p_monto numeric, p_moneda text default 'ARS', p_medio text default 'transferencia',
  p_plan text default null, p_ciclo text default 'mensual', p_meses int default 1, p_nota text default null,
  p_informado bigint default null)
returns date
language plpgsql security definer set search_path = public as $$
declare
  v_hoy   date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_vence date;
  v_desde date;
  v_hasta date;
begin
  if public.get_user_rol() is distinct from 'superuser' then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  if p_meses is null or p_meses < 1 or p_meses > 36 then raise exception 'MESES_INVALIDOS'; end if;
  select fecha_vencimiento into v_vence from public.clubes where id = p_club for update;
  if not found then raise exception 'CLUB_INEXISTENTE'; end if;
  -- Igual que renovar() en src/utils/planes.js: si sigue vigente, se suma a lo que le queda.
  v_desde := greatest(coalesce(v_vence, v_hoy), v_hoy);
  v_hasta := (v_desde + make_interval(months => p_meses))::date;

  if p_informado is not null then
    update public.suscripcion_pagos
       set estado = 'confirmado', monto = coalesce(p_monto, monto), moneda = coalesce(p_moneda, moneda), medio = coalesce(p_medio, medio),
           plan = coalesce(p_plan, plan), ciclo = coalesce(p_ciclo, ciclo), meses = p_meses, desde = v_desde, hasta = v_hasta,
           nota = coalesce(nullif(trim(p_nota), ''), nota)
     where id = p_informado and club_id = p_club and estado = 'informado';
    if not found then raise exception 'PAGO_INEXISTENTE'; end if;
  else
    insert into public.suscripcion_pagos (club_id, estado, monto, moneda, medio, plan, ciclo, meses, desde, hasta, nota)
    values (p_club, 'confirmado', p_monto, coalesce(p_moneda, 'ARS'), p_medio, p_plan, coalesce(p_ciclo, 'mensual'), p_meses, v_desde, v_hasta,
            left(nullif(trim(p_nota), ''), 300));
  end if;

  update public.clubes
     set fecha_vencimiento = v_hasta, suscripcion_activa = true,
         plan_actual = case when p_plan in ('dt', 'ct', 'club') then p_plan else plan_actual end
   where id = p_club;
  return v_hasta;
end
$$;

create or replace function public.rechazar_pago(p_id bigint, p_nota text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.get_user_rol() is distinct from 'superuser' then raise exception 'SIN_PERMISO' using errcode = '42501'; end if;
  update public.suscripcion_pagos set estado = 'rechazado', nota = coalesce(nullif(trim(p_nota), ''), nota)
   where id = p_id and estado = 'informado';
end
$$;

revoke all on function public.informar_pago(numeric, text, text, text, text, text, text) from public, anon;
revoke all on function public.registrar_pago(uuid, numeric, text, text, text, text, int, text, bigint) from public, anon;
revoke all on function public.rechazar_pago(bigint, text) from public, anon;
grant execute on function public.informar_pago(numeric, text, text, text, text, text, text) to authenticated;
grant execute on function public.registrar_pago(uuid, numeric, text, text, text, text, int, text, bigint) to authenticated;
grant execute on function public.rechazar_pago(bigint, text) to authenticated;

-- ── 2. COMPROBANTES (privado) ───────────────────────────────────────────────
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false)
on conflict (id) do update set public = false;

drop policy if exists "Comprobantes subir club" on storage.objects;
create policy "Comprobantes subir club" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes'
              and (storage.foldername(name))[1] = public.get_user_club_id()
              and public.get_user_rol() in ('manager', 'admin', 'tesorero'));
drop policy if exists "Comprobantes ver" on storage.objects;
create policy "Comprobantes ver" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes'
         and (public.get_user_rol() = 'superuser'
              or ((storage.foldername(name))[1] = public.get_user_club_id()
                  and public.get_user_rol() in ('manager', 'admin', 'tesorero'))));

-- ── 3. PANEL DE ALTAS ───────────────────────────────────────────────────────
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
           (select max(x.fecha)::date from public.partidos x where x.club_id = c.id and x.fecha <= current_date),
           (select count(*)::int from public.eventos e where e.club_id = c.id and e.created_at > now() - interval '14 days'),
           (select max(u.last_sign_in_at) from public.perfiles p join auth.users u on u.id = p.id where p.club_id = c.id)
      from public.clubes c
     order by c.fecha_creacion desc nulls last;
end
$$;
revoke all on function public.panel_altas() from public, anon;
grant execute on function public.panel_altas() to authenticated;

-- ── 4. RECORRIDO DE PRIMERA VEZ ─────────────────────────────────────────────
alter table public.perfiles add column if not exists recorridos_vistos text[] not null default '{}';

commit;
