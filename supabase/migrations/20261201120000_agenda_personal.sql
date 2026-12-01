-- ═══════════════════════════════════════════════════════════════════════════
--  AGENDA PERSONAL
--
--  Lo que cada uno se anota en la Agenda, además de lo del club:
--    tipo           'reunion' | 'tarea' | 'recordatorio'
--    fecha, hora    la tarea puede no tener fecha; el recordatorio, no hora
--    duracion_min   sólo para reuniones
--    alerta_min     minutos antes del aviso (null = sin aviso). Sin hora, el
--                   aviso sale a las 9 del día (o del anterior si es >= 1440)
--    repeticion     'ninguna' | 'semanal' | 'mensual', hasta repetir_hasta
--    invitados      perfiles del staff invitados (la ven y reciben el aviso)
--    compartido     la ve todo el cuerpo técnico del club
--    hecho          para tildar tareas
--  Es privado por defecto. Sólo el autor la edita o la borra.
--
--  agenda_avisos: qué avisos ya salieron (por ítem, día y persona), para que
--  el aviso al celular no se mande dos veces. Sólo lo usa la función
--  agenda-alertas con la service role (RLS sin políticas = nadie más).
--
--  Idempotente. Mismo criterio de permisos que public.notas.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.agenda_personal (
  id             uuid primary key default gen_random_uuid(),
  club_id        uuid not null references public.clubes(id) on delete cascade,
  autor          uuid not null default auth.uid(),
  tipo           text not null default 'reunion' check (tipo in ('reunion', 'tarea', 'recordatorio')),
  titulo         text not null check (length(trim(titulo)) between 1 and 200),
  fecha          date,
  hora           time,
  duracion_min   integer check (duracion_min is null or duracion_min between 1 and 1440),
  lugar          text check (lugar is null or length(lugar) <= 200),
  observaciones  text check (observaciones is null or length(observaciones) <= 4000),
  alerta_min     integer check (alerta_min is null or alerta_min between 0 and 10080),
  repeticion     text not null default 'ninguna' check (repeticion in ('ninguna', 'semanal', 'mensual')),
  repetir_hasta  date,
  invitados      uuid[] not null default '{}',
  compartido     boolean not null default false,
  hecho          boolean not null default false,
  hecho_at       timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint agenda_fecha_si_repite check (repeticion = 'ninguna' or fecha is not null)
);

create index if not exists agenda_personal_autor on public.agenda_personal (autor, fecha);
create index if not exists agenda_personal_club on public.agenda_personal (club_id, fecha);
create index if not exists agenda_personal_invitados on public.agenda_personal using gin (invitados);

alter table public.agenda_personal enable row level security;

-- Ver: lo mío, aquello a lo que me invitaron y lo compartido del cuerpo
-- técnico de mi club (el superusuario, en cualquier club).
drop policy if exists "Agenda: ver" on public.agenda_personal;
create policy "Agenda: ver" on public.agenda_personal for select to authenticated
  using (autor = auth.uid()
         or auth.uid() = any (invitados)
         or (compartido and ((select public.get_user_rol()) = 'superuser'
             or (club_id::text = (select public.get_user_club_id())
                 and (select public.get_user_rol()) in ('manager', 'admin', 'ct')))));

-- Crear: el staff en su club y a su nombre; el superusuario en cualquiera.
drop policy if exists "Agenda: crear" on public.agenda_personal;
create policy "Agenda: crear" on public.agenda_personal for insert to authenticated
  with check (autor = auth.uid() and (
    (select public.get_user_rol()) = 'superuser'
    or (club_id::text = (select public.get_user_club_id())
        and (select public.get_user_rol()) in ('manager', 'admin', 'ct'))));

drop policy if exists "Agenda: editar" on public.agenda_personal;
create policy "Agenda: editar" on public.agenda_personal for update to authenticated
  using (autor = auth.uid()) with check (autor = auth.uid());

drop policy if exists "Agenda: borrar" on public.agenda_personal;
create policy "Agenda: borrar" on public.agenda_personal for delete to authenticated
  using (autor = auth.uid());

create or replace function public._agenda_tocada()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.hecho and not coalesce(old.hecho, false) then new.hecho_at := now(); end if;
  if not new.hecho then new.hecho_at := null; end if;
  return new;
end $$;

drop trigger if exists agenda_tocada on public.agenda_personal;
create trigger agenda_tocada before update on public.agenda_personal
  for each row execute function public._agenda_tocada();

grant select, insert, update, delete on public.agenda_personal to authenticated;

create table if not exists public.agenda_avisos (
  item_id    uuid not null references public.agenda_personal(id) on delete cascade,
  fecha      date not null,
  perfil_id  uuid not null,
  enviado_at timestamptz not null default now(),
  primary key (item_id, fecha, perfil_id)
);
alter table public.agenda_avisos enable row level security;
