-- ════════════════════════════════════════════════════════════════════════════
--  DISCIPLINA: EL CORTE DEL CLUB Y LOS REINICIOS DE LA ACUMULACIÓN
--
--  1. disciplina_config: cada cuántas amarillas se gana una fecha (5 si el
--     club no eligió otro). Lo usan Disciplina, el Inicio, la Citación y el
--     kiosco, con la misma cuenta (src/analytics/disciplina.js).
--  2. disciplina_reinicios: cuándo el staff reinició la acumulación de
--     amarillas a mano (de una categoría o de todas), por ejemplo al empezar
--     el Clausura. El 1° de enero se reinicia sola; esto es lo de más.
--     Lo que quedó sin cumplir al cerrar un período se resuelve en
--     disciplina_sanciones con tipo 'arrastre' (las fechas siguen pendientes)
--     o 'anulada' (cero fechas, queda el registro). Esa tabla no tiene check
--     sobre tipo, así que no hay que tocarla.
--  3. kiosco_disciplina(token): el corte y los reinicios del club del
--     jugador, para que el kiosco cuente igual que el staff. Va aparte de
--     kiosco_ficha a propósito: no se toca la ficha.
--
--  Permisos: los mismos que disciplina_sanciones (leen todos los del club;
--  escriben CT, admin y manager del club, y el superusuario).
--  Idempotente: se puede correr más de una vez.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. EL CORTE ───────────────────────────────────────────────────────────
create table if not exists public.disciplina_config (
  club_id          uuid primary key,
  umbral_amarillas integer not null default 5 check (umbral_amarillas between 2 and 20),
  updated_at       timestamptz not null default now()
);

alter table public.disciplina_config enable row level security;

drop policy if exists "Staff SELECT disciplina_config" on public.disciplina_config;
create policy "Staff SELECT disciplina_config" on public.disciplina_config
  for select using ((club_id)::text = get_user_club_id() or get_user_rol() = 'superuser');

drop policy if exists "CT/Admin ALL disciplina_config" on public.disciplina_config;
create policy "CT/Admin ALL disciplina_config" on public.disciplina_config
  for all using (get_user_rol() = any (array['ct', 'admin', 'manager']) and (club_id)::text = get_user_club_id())
  with check (get_user_rol() = any (array['ct', 'admin', 'manager']) and (club_id)::text = get_user_club_id());

drop policy if exists "Superuser ALL disciplina_config" on public.disciplina_config;
create policy "Superuser ALL disciplina_config" on public.disciplina_config
  for all using (get_user_rol() = 'superuser') with check (get_user_rol() = 'superuser');

-- ── 2. LOS REINICIOS ──────────────────────────────────────────────────────
create table if not exists public.disciplina_reinicios (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null,
  categoria  text,                 -- null = todas las categorías
  desde      date not null,        -- desde este día la cuenta vuelve a cero
  motivo     text,
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists disciplina_reinicios_club on public.disciplina_reinicios (club_id, desde);

alter table public.disciplina_reinicios enable row level security;

drop policy if exists "Staff SELECT disciplina_reinicios" on public.disciplina_reinicios;
create policy "Staff SELECT disciplina_reinicios" on public.disciplina_reinicios
  for select using ((club_id)::text = get_user_club_id() or get_user_rol() = 'superuser');

drop policy if exists "CT/Admin ALL disciplina_reinicios" on public.disciplina_reinicios;
create policy "CT/Admin ALL disciplina_reinicios" on public.disciplina_reinicios
  for all using (get_user_rol() = any (array['ct', 'admin', 'manager']) and (club_id)::text = get_user_club_id())
  with check (get_user_rol() = any (array['ct', 'admin', 'manager']) and (club_id)::text = get_user_club_id());

drop policy if exists "Superuser ALL disciplina_reinicios" on public.disciplina_reinicios;
create policy "Superuser ALL disciplina_reinicios" on public.disciplina_reinicios
  for all using (get_user_rol() = 'superuser') with check (get_user_rol() = 'superuser');

-- ── 3. LO QUE NECESITA EL KIOSCO ──────────────────────────────────────────
create or replace function public.kiosco_disciplina(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s        public.kiosco_sesiones;
  v_umbral integer := 5;
  v_rein   jsonb := '[]'::jsonb;
begin
  select * into s from public.kiosco_sesiones
   where token = p_token and expira_at > now();
  if not found then
    raise exception 'kiosco: sesión vencida o inexistente' using errcode = '28000';
  end if;

  select coalesce(c.umbral_amarillas, 5) into v_umbral
    from public.disciplina_config c where c.club_id::text = s.club_id;
  v_umbral := coalesce(v_umbral, 5);

  select coalesce(jsonb_agg(jsonb_build_object('categoria', r.categoria, 'desde', r.desde) order by r.desde), '[]'::jsonb)
    into v_rein
    from public.disciplina_reinicios r where r.club_id::text = s.club_id;

  return jsonb_build_object('umbral', v_umbral, 'reinicios', v_rein);
end
$$;

revoke all on function public.kiosco_disciplina(uuid) from public;
grant execute on function public.kiosco_disciplina(uuid) to anon, authenticated;
