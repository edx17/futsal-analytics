-- ════════════════════════════════════════════════════════════════════════════
--  AVISOS PARA EL SUPERUSUARIO: USUARIOS NUEVOS Y CONTACTO DEL REGISTRO
--
--  1. Cada cuenta nueva (con Google o con mail) deja un aviso "usuario_nuevo"
--     en avisos_sistema, salvo que venga del registro con club (ese ya deja
--     "club_nuevo"). Lo ve el superusuario en "Avisos de Virtual.Club".
--     handle_new_user sigue creando el perfil 'jugador' sin club como siempre;
--     si el aviso falla, la cuenta se crea igual.
--  2. El registro con mail guarda en clubes.contacto también el rol, el
--     WhatsApp y la ciudad que ahora pide la pantalla (igual que la Bienvenida).
--
--  Requiere 20261206120000_bienvenida_y_suscripcion.sql (avisos_sistema).
--  Se puede volver a correr.
-- ════════════════════════════════════════════════════════════════════════════

set client_min_messages = warning;

begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, email, nombre_completo, rol)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name', 'jugador');   -- sin permisos hasta que tenga club

  if new.raw_user_meta_data -> 'vc_registro' is null and coalesce(new.email, '') <> 'kiosco@virtualstats.com' then
    begin
      insert into public.avisos_sistema (tipo, user_id, datos)
      values ('usuario_nuevo', new.id, jsonb_strip_nulls(jsonb_build_object(
        'email', new.email, 'nombre', new.raw_user_meta_data ->> 'full_name',
        'proveedor', new.raw_app_meta_data ->> 'provider')));
    exception when others then
      raise warning 'handle_new_user aviso(%): %', new.id, sqlerrm;
    end;
  end if;
  return new;
end
$$;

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
    values (left(v_nombre_club, 120), 'trial',
            case when v_reg ->> 'plan_interes' in ('dt', 'ct', 'club') then v_reg ->> 'plan_interes' end, true,
            (now() at time zone 'America/Argentina/Buenos_Aires')::date + 30, now(),
            jsonb_strip_nulls(jsonb_build_object(
              'nombre', left(nullif(trim(v_reg ->> 'nombre_completo'), ''), 120),
              'rol', left(nullif(trim(v_reg ->> 'rol'), ''), 60),
              'whatsapp', left(nullif(trim(v_reg ->> 'whatsapp'), ''), 40),
              'ciudad', left(nullif(trim(v_reg ->> 'ciudad'), ''), 80),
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

commit;
