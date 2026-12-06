-- ════════════════════════════════════════════════════════════════════════════
--  BIENVENIDA, PEDIDOS DE ACCESO Y SUSCRIPCIÓN EN SOLO LECTURA
--
--  1. Alta de clubes desde la app: el que entra (por ejemplo con Google) y no
--     es de ningún club ve la Bienvenida y elige:
--       · crear_club_demo(): crea su club con 30 días de prueba y queda como
--         manager. Igual que el registro con mail, pero desde adentro.
--       · pedir_acceso(): pide sumarse a un club que ya usa la app; el manager
--         o la administración lo aprueba (resolver_pedido_acceso) en Mi staff.
--     buscar_clubes() le muestra los clubes por nombre (mínimo 3 letras, 8
--     resultados, sólo nombre y escudo).
--  2. clubes.contacto: quién dio de alta el club, su rol, WhatsApp y ciudad,
--     para el seguimiento de Virtual.Club.
--  3. avisos_sistema: lo que Virtual.Club tiene que saber (club nuevo, pedido
--     de acceso). Sólo lo ve el superusuario.
--  4. Suscripción vencida: 7 días de gracia (todo anda) y después SOLO
--     LECTURA: la base no deja cargar, cambiar ni borrar datos del club. La
--     suspensión a mano (suscripcion_activa = false) también es solo lectura.
--     El superusuario y los procesos del servidor no se frenan.
--     estado_suscripcion_kiosco() le dice al kiosco si tiene que mostrar
--     "suscripción pausada".
--
--  Se puede volver a correr: todo es "if not exists" / "create or replace".
--  Probar antes con 20261206120000_bienvenida_y_suscripcion_PRUEBA.sql.
-- ════════════════════════════════════════════════════════════════════════════

set client_min_messages = warning;
set lock_timeout = '5s';

begin;

-- ── 1. CONTACTO DEL CLUB ────────────────────────────────────────────────────
alter table public.clubes add column if not exists contacto jsonb;
comment on column public.clubes.contacto is
  'Quién dio de alta el club y cómo contactarlo: {nombre, rol, whatsapp, ciudad, email, origen}. Para el seguimiento de Virtual.Club.';

-- ── 2. AVISOS PARA VIRTUAL.CLUB ─────────────────────────────────────────────
create table if not exists public.avisos_sistema (
  id        bigserial primary key,
  tipo      text not null,                      -- club_nuevo · pedido_acceso
  club_id   uuid references public.clubes(id) on delete cascade,
  user_id   uuid,
  datos     jsonb not null default '{}'::jsonb,
  creado_at timestamptz not null default now(),
  visto_at  timestamptz
);
create index if not exists avisos_sistema_creado on public.avisos_sistema (creado_at desc);
alter table public.avisos_sistema enable row level security;
drop policy if exists "Superuser ALL avisos_sistema" on public.avisos_sistema;
create policy "Superuser ALL avisos_sistema" on public.avisos_sistema
  for all using (public.get_user_rol() = 'superuser') with check (public.get_user_rol() = 'superuser');

-- ── 3. PEDIDOS DE ACCESO ────────────────────────────────────────────────────
create table if not exists public.solicitudes_acceso (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  email          text,
  nombre         text,
  club_id        uuid not null references public.clubes(id) on delete cascade,
  club_nombre    text,
  club_escudo    text,
  rol            text not null default 'ct' check (rol in ('ct', 'admin', 'tesorero')),
  categoria      text,
  mensaje        text,
  estado         text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada', 'cancelada')),
  nota_respuesta text,
  resuelto_por   uuid,
  resuelto_at    timestamptz,
  created_at     timestamptz not null default now()
);
create unique index if not exists solicitudes_acceso_una_pendiente on public.solicitudes_acceso (user_id) where estado = 'pendiente';
create index if not exists solicitudes_acceso_club on public.solicitudes_acceso (club_id, estado);
alter table public.solicitudes_acceso enable row level security;

-- Leer: el que pidió, el manager/administración del club y el superusuario.
-- Escribir: sólo por las funciones de abajo.
drop policy if exists "Propio SELECT solicitudes" on public.solicitudes_acceso;
create policy "Propio SELECT solicitudes" on public.solicitudes_acceso for select using (user_id = auth.uid());
drop policy if exists "Club SELECT solicitudes" on public.solicitudes_acceso;
create policy "Club SELECT solicitudes" on public.solicitudes_acceso for select
  using (club_id::text = public.get_user_club_id() and public.get_user_rol() in ('manager', 'admin'));
drop policy if exists "Superuser ALL solicitudes" on public.solicitudes_acceso;
create policy "Superuser ALL solicitudes" on public.solicitudes_acceso for all
  using (public.get_user_rol() = 'superuser') with check (public.get_user_rol() = 'superuser');
revoke insert, update, delete on public.solicitudes_acceso from anon, authenticated;
grant select on public.solicitudes_acceso to authenticated;

-- ── 4. FUNCIONES DE LA BIENVENIDA ───────────────────────────────────────────

-- ¿Este usuario todavía no es de ningún club? (y no es superusuario)
create or replace function public.vc_usuario_sin_club()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and not exists (
    select 1 from public.perfiles p where p.id = auth.uid() and (p.club_id is not null or p.rol = 'superuser'));
$$;

create or replace function public.buscar_clubes(p_q text)
returns table (id uuid, nombre text, escudo_url text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_q text := lower(trim(coalesce(p_q, '')));
begin
  if auth.uid() is null or length(v_q) < 3 then
    return;
  end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select c.id, c.nombre, c.escudo_url
      from public.clubes c
     where lower(c.nombre) like '%' || v_q || '%'
     order by (lower(c.nombre) like v_q || '%') desc, c.nombre
     limit 8;
end
$$;

create or replace function public.crear_club_demo(
  p_club text, p_nombre text default null, p_rol text default null, p_whatsapp text default null,
  p_ciudad text default null, p_plan_interes text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_club  uuid;
  v_nom   text := left(nullif(trim(p_club), ''), 120);
begin
  if v_uid is null then raise exception 'SIN_SESION'; end if;
  if not public.vc_usuario_sin_club() then raise exception 'YA_TIENE_CLUB'; end if;
  if v_nom is null or length(v_nom) < 3 then raise exception 'FALTA_NOMBRE'; end if;
  select email into v_email from auth.users where id = v_uid;

  insert into public.clubes (nombre, plan_actual, plan_interes, suscripcion_activa, fecha_vencimiento, fecha_creacion, contacto)
  values (v_nom, 'trial',
          case when p_plan_interes in ('dt', 'ct', 'club') then p_plan_interes end,
          true, (now() at time zone 'America/Argentina/Buenos_Aires')::date + 30, now(),
          jsonb_strip_nulls(jsonb_build_object(
            'nombre', left(nullif(trim(p_nombre), ''), 120), 'rol', left(nullif(trim(p_rol), ''), 60),
            'whatsapp', left(nullif(trim(p_whatsapp), ''), 40), 'ciudad', left(nullif(trim(p_ciudad), ''), 80),
            'email', v_email, 'origen', 'bienvenida')))
  returning id into v_club;

  insert into public.perfiles (id, club_id, rol, nombre_completo, email)
  values (v_uid, v_club, 'manager', left(nullif(trim(p_nombre), ''), 120), v_email)
  on conflict (id) do update
    set club_id = excluded.club_id, rol = 'manager',
        nombre_completo = coalesce(excluded.nombre_completo, perfiles.nombre_completo),
        email = coalesce(perfiles.email, excluded.email);

  update public.solicitudes_acceso set estado = 'cancelada' where user_id = v_uid and estado = 'pendiente';
  insert into public.avisos_sistema (tipo, club_id, user_id, datos)
  values ('club_nuevo', v_club, v_uid, jsonb_build_object('club', v_nom, 'email', v_email, 'origen', 'bienvenida'));
  return v_club;
end
$$;

create or replace function public.pedir_acceso(p_club_id uuid, p_rol text default 'ct', p_categoria text default null, p_mensaje text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_id   uuid;
  v_club record;
  v_email text;
  v_nombre text;
begin
  if v_uid is null then raise exception 'SIN_SESION'; end if;
  if not public.vc_usuario_sin_club() then raise exception 'YA_TIENE_CLUB'; end if;
  select id, nombre, escudo_url into v_club from public.clubes where id = p_club_id;
  if v_club.id is null then raise exception 'CLUB_INEXISTENTE'; end if;
  select u.email, coalesce(p.nombre_completo, u.raw_user_meta_data ->> 'full_name')
    into v_email, v_nombre
    from auth.users u left join public.perfiles p on p.id = u.id where u.id = v_uid;

  update public.solicitudes_acceso set estado = 'cancelada' where user_id = v_uid and estado in ('pendiente', 'rechazada');
  insert into public.solicitudes_acceso (user_id, email, nombre, club_id, club_nombre, club_escudo, rol, categoria, mensaje)
  values (v_uid, v_email, left(v_nombre, 120), v_club.id, v_club.nombre, v_club.escudo_url,
          case when p_rol in ('ct', 'admin', 'tesorero') then p_rol else 'ct' end,
          left(nullif(trim(p_categoria), ''), 60), left(nullif(trim(p_mensaje), ''), 300))
  returning id into v_id;
  insert into public.avisos_sistema (tipo, club_id, user_id, datos)
  values ('pedido_acceso', v_club.id, v_uid, jsonb_build_object('club', v_club.nombre, 'email', v_email));
  return v_id;
end
$$;

create or replace function public.cancelar_pedido_acceso(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.solicitudes_acceso set estado = 'cancelada'
   where id = p_id and user_id = auth.uid() and estado in ('pendiente', 'rechazada');
$$;

create or replace function public.resolver_pedido_acceso(
  p_id uuid, p_aprobar boolean, p_rol text default 'ct', p_categorias text[] default '{}', p_nota text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_ped public.solicitudes_acceso;
  v_rol_yo text := public.get_user_rol();
  v_rol text := case when p_rol in ('ct', 'admin', 'tesorero') then p_rol else 'ct' end;
begin
  select * into v_ped from public.solicitudes_acceso where id = p_id and estado = 'pendiente' for update;
  if v_ped.id is null then raise exception 'PEDIDO_INEXISTENTE'; end if;
  if not (v_rol_yo = 'superuser' or (v_rol_yo in ('manager', 'admin') and v_ped.club_id::text = public.get_user_club_id())) then
    raise exception 'SIN_PERMISO' using errcode = '42501';
  end if;

  if not p_aprobar then
    update public.solicitudes_acceso
       set estado = 'rechazada', nota_respuesta = left(nullif(trim(p_nota), ''), 300), resuelto_por = auth.uid(), resuelto_at = now()
     where id = p_id;
    return false;
  end if;

  -- Sólo si sigue sin club: no se le saca a nadie de otro club.
  insert into public.perfiles (id, club_id, rol, nombre_completo, email, categorias_asignadas)
  values (v_ped.user_id, v_ped.club_id, v_rol, v_ped.nombre, v_ped.email, case when v_rol = 'ct' then coalesce(p_categorias, '{}') else '{}' end)
  on conflict (id) do update
    set club_id = excluded.club_id, rol = excluded.rol, categorias_asignadas = excluded.categorias_asignadas,
        nombre_completo = coalesce(perfiles.nombre_completo, excluded.nombre_completo)
    where perfiles.club_id is null and perfiles.rol is distinct from 'superuser';
  if not found then
    update public.solicitudes_acceso set estado = 'cancelada', resuelto_por = auth.uid(), resuelto_at = now() where id = p_id;
    raise exception 'YA_TIENE_CLUB';
  end if;

  update public.solicitudes_acceso
     set estado = 'aprobada', rol = v_rol, resuelto_por = auth.uid(), resuelto_at = now()
   where id = p_id;
  return true;
end
$$;

revoke all on function public.vc_usuario_sin_club() from public, anon;
revoke all on function public.buscar_clubes(text) from public, anon;
revoke all on function public.crear_club_demo(text, text, text, text, text, text) from public, anon;
revoke all on function public.pedir_acceso(uuid, text, text, text) from public, anon;
revoke all on function public.cancelar_pedido_acceso(uuid) from public, anon;
revoke all on function public.resolver_pedido_acceso(uuid, boolean, text, text[], text) from public, anon;
grant execute on function public.vc_usuario_sin_club() to authenticated;
grant execute on function public.buscar_clubes(text) to authenticated;
grant execute on function public.crear_club_demo(text, text, text, text, text, text) to authenticated;
grant execute on function public.pedir_acceso(uuid, text, text, text) to authenticated;
grant execute on function public.cancelar_pedido_acceso(uuid) to authenticated;
grant execute on function public.resolver_pedido_acceso(uuid, boolean, text, text[], text) to authenticated;

-- El registro con mail (trigger zz_vc_registrar_club) también avisa a Virtual.Club y guarda el contacto.
create or replace function public.registrar_club_nuevo()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_reg  jsonb := new.raw_user_meta_data -> 'vc_registro';
  v_club uuid;
  v_nombre_club text;
begin
  if v_reg is null or jsonb_typeof(v_reg) <> 'object' then
    return new;
  end if;
  v_nombre_club := nullif(trim(v_reg ->> 'club'), '');
  if v_nombre_club is null then
    return new;
  end if;

  begin
    insert into public.clubes (nombre, plan_actual, plan_interes, suscripcion_activa, fecha_vencimiento, fecha_creacion, contacto)
    values (left(v_nombre_club, 120), 'trial', nullif(v_reg ->> 'plan_interes', ''), true,
            (now() at time zone 'America/Argentina/Buenos_Aires')::date + 30, now(),
            jsonb_strip_nulls(jsonb_build_object('nombre', left(nullif(trim(v_reg ->> 'nombre_completo'), ''), 120),
                                                 'email', new.email, 'origen', 'registro')))
    returning id into v_club;

    insert into public.perfiles (id, club_id, rol, nombre_completo, email)
    values (new.id, v_club, 'manager', left(nullif(trim(v_reg ->> 'nombre_completo'), ''), 120), new.email)
    on conflict (id) do update
      set club_id = excluded.club_id, rol = excluded.rol,
          nombre_completo = coalesce(excluded.nombre_completo, perfiles.nombre_completo),
          email = coalesce(perfiles.email, excluded.email)
      where perfiles.club_id is null;

    insert into public.avisos_sistema (tipo, club_id, user_id, datos)
    values ('club_nuevo', v_club, new.id, jsonb_build_object('club', left(v_nombre_club, 120), 'email', new.email, 'origen', 'registro'));
  exception when others then
    raise warning 'registrar_club_nuevo(%): %', new.id, sqlerrm;
  end;
  return new;
end
$$;

-- ── 5. SUSCRIPCIÓN: GRACIA Y SOLO LECTURA ───────────────────────────────────
-- Misma regla que src/utils/planes.js (estadoSuscripcion): vence al terminar
-- el día de Argentina; 7 días de gracia; después, solo lectura. Sin fecha:
-- nunca. Suspendida a mano: solo lectura.
create or replace function public.club_solo_lectura(p_club text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select c.suscripcion_activa = false
        or (c.fecha_vencimiento is not null
            and (now() at time zone 'America/Argentina/Buenos_Aires')::date > c.fecha_vencimiento + 7)
      from public.clubes c where c.id::text = p_club), false);
$$;
grant execute on function public.club_solo_lectura(text) to authenticated;

create or replace function public.estado_suscripcion_kiosco(p_club_id text)
returns table (nombre text, plan_actual text, suscripcion_activa boolean, fecha_vencimiento date)
language sql stable security definer set search_path = public as $$
  select c.nombre, c.plan_actual, c.suscripcion_activa, c.fecha_vencimiento from public.clubes c where c.id::text = p_club_id;
$$;
revoke all on function public.estado_suscripcion_kiosco(text) from public;
grant execute on function public.estado_suscripcion_kiosco(text) to anon, authenticated;

create or replace function public.vc_frenar_solo_lectura()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_club text := coalesce(to_jsonb(coalesce(new, old)) ->> 'club_id', '');
begin
  -- Procesos del servidor (cron, funciones con service role) y el superusuario no se frenan.
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.get_user_rol() = 'superuser' then
    return coalesce(new, old);
  end if;
  if v_club <> '' and public.club_solo_lectura(v_club) then
    raise exception 'SOLO_LECTURA: la suscripción del club venció. Se puede ver y exportar, pero para volver a cargar hay que renovar desde Mi suscripción.'
      using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end
$$;

commit;

-- Un trigger por tabla (lock_timeout corto: si corta, volver a correr el archivo).
-- Los datos del club; quedan afuera los juegos, las notificaciones y las sesiones.
do $$
declare
  t text;
  tablas text[] := array[
    'agenda_personal', 'asistencias', 'disciplina_config', 'disciplina_reinicios', 'disciplina_sanciones', 'eventos',
    'jugador_solicitudes_cambio', 'jugadores', 'lesiones', 'notas', 'novedades', 'partidos',
    'pruebas_candidatos', 'pruebas_cierres', 'pruebas_config', 'pruebas_entregas', 'pruebas_evaluaciones', 'pruebas_sesiones',
    'rendimiento', 'reporte_disenos', 'reporte_plantillas', 'reporte_posiciones', 'reporte_posiciones_grupo',
    'reportes_devoluciones', 'reportes_staff', 'rivales', 'rivales_alias', 'secuencias_pase', 'sesiones',
    'snapshots_posicionales', 'sponsors', 'sponsors_pagos', 'stints_cancha', 'tareas', 'temas_semana',
    'tesoreria_cajas', 'tesoreria_config', 'tesoreria_contadores', 'tesoreria_deudas', 'tesoreria_egresos',
    'tesoreria_empleados', 'tesoreria_ingresos_extra', 'tesoreria_pagos', 'tesoreria_tarifas',
    'torneos', 'transferencias', 'tutores', 'video_analisis', 'video_clips', 'video_config', 'video_playlists', 'wellness'];
begin
  foreach t in array tablas loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'club_id') then
      execute format('drop trigger if exists vc_solo_lectura on public.%I', t);
      execute format('create trigger vc_solo_lectura before insert or update or delete on public.%I for each row execute function public.vc_frenar_solo_lectura()', t);
    end if;
  end loop;
end
$$;
