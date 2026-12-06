-- ════════════════════════════════════════════════════════════════════════════
--  CITACIÓN GENÉRICA Y PERMISOS DE PERFILES
--
--  1. Citación: la plantilla de fábrica pasa a ser una genérica para todos los
--     clubes (src/utils/citacion.js). El club que usaba la de antes (que en
--     realidad era su formato propio) se la queda guardada como plantilla del
--     club, con su indumentaria y su estilo de renglón: su mensaje no cambia.
--     Sólo si todavía no tiene plantilla guardada.
--  2. Perfiles: nadie puede cambiarse a sí mismo el rol, el club, las
--     categorías, el jugador vinculado ni el mail, ni desde la app ni llamando
--     a la API con su sesión. El manager y la administración siguen pudiendo
--     cambiárselos a su staff (Mi staff), y el superusuario a todos.
--     Antes, alguien del cuerpo técnico podía darse más categorías.
--  3. Se borra perfiles.password_clara: estaba pensada para guardar contraseñas
--     en texto plano. Hoy está vacía y la app no la usa.
--
--  Se puede volver a correr.
-- ════════════════════════════════════════════════════════════════════════════

set client_min_messages = warning;
set lock_timeout = '5s';

begin;

-- ── 1. LA PLANTILLA DEL CLUB FUNDADOR ───────────────────────────────────────
update public.clubes
   set citacion_config = jsonb_build_object(
         'plantilla', E'FECHA {{jornada}} - {{competicion}}🔰\n{{cruce}}\n\n📆 {{dia_semana}} {{fecha_corta}}\n🏟️ Sede: {{sede}}\n📍 Dirección: {{direccion}}\n\n🕜 Inicio: {{hora_partido}}\n🎽 *Citados {{hora_citacion}}*\n\n*Convocados:*\n\n{{convocados}}\n\n________________________\n\n *Indumentaria* :\n{{indumentaria}}\n\n\n*_No es necesario confirmar, cualquier inconveniente informan por privado._*\n\nEntrada general: {{entrada}}\n\n\n🔰 *CREER PARA CREAR* 🔰',
         'indumentaria', E' *Jugadores:* \nCAMISETA AMARILLA\nSHORT VERDE\nMEDIAS VERDES',
         'orden', 'alfabetico',
         'linea', 'espaciada',
         'minutos_antes', 90)
 where id = 'a3666c8b-fae1-4685-8d84-f53d34693b27'
   and citacion_config is null;

-- ── 2. NADIE SE DA PERMISOS A SÍ MISMO ──────────────────────────────────────
create or replace function public.proteger_columnas_perfil()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_rol text := public.get_user_rol();
  v_protegidas text[] := array['rol', 'club_id', 'categorias_asignadas', 'jugador_id', 'email'];
begin
  -- Procesos del servidor, funciones de la base y el superusuario: sin freno.
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or v_rol = 'superuser' then
    return new;
  end if;
  -- crear_club_demo (la Bienvenida) deja al usuario como manager de su club nuevo.
  if current_setting('vc.alta_club', true) = '1' then
    return new;
  end if;
  -- El manager y la administración editan a su staff (la política ya los limita a su club).
  if v_rol in ('manager', 'admin') and new.id <> auth.uid() then
    return new;
  end if;
  -- Lo que no es permiso (aceptar términos, el nombre) se puede cambiar; los permisos, no.
  if exists (select 1 from unnest(v_protegidas) c where to_jsonb(new) -> c is distinct from to_jsonb(old) -> c) then
    raise exception 'No podés cambiar tu propio rol, club o categorías. Pedíselo al manager del club.' using errcode = '42501';
  end if;
  return new;
end
$$;

-- La Bienvenida: igual que en 20261206120000, con la habilitación de arriba.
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
  perform set_config('vc.alta_club', '1', true);   -- habilita el cambio de rol/club propio (proteger_columnas_perfil)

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
  perform set_config('vc.alta_club', '', true);
  return v_club;
end
$$;

drop trigger if exists proteger_columnas_perfil on public.perfiles;
create trigger proteger_columnas_perfil before update on public.perfiles
  for each row execute function public.proteger_columnas_perfil();

-- ── 3. SIN CONTRASEÑAS EN TEXTO PLANO ───────────────────────────────────────
alter table public.perfiles drop column if exists password_clara;

commit;
