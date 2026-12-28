-- ═══════════════════════════════════════════════════════════════════════════
--  CALENDARIO DE LA TEMPORADA (Microciclo)
--
--  1. calendario_periodos: Pretemporada, Temporada, Post temporada y
--     Vacaciones de cada categoría, con sus fechas y los días de la semana
--     que se entrena (patrón). En el mes del Microciclo cada período se ve
--     con su color y los días de entrenamiento quedan marcados aunque todavía
--     no tengan sesión armada.
--
--  2. calendario_marcas: lo que se marca en un día puntual:
--       · entreno          → un día de entrenamiento fuera del patrón
--       · sin_entreno      → un día del patrón que no se entrena (feriado)
--       · posible_partido  → un amistoso o partido sin rival confirmado
--       · inicio_temporada → el primer partido oficial, sin rival todavía
--     No son partidos: no tocan estadísticas ni fixture. Cuando se carga el
--     partido real ese día, el Microciclo deja de mostrar la marca.
--
--  Es aditivo: si no se corre, el Microciclo funciona igual que antes.
--  club_id es text, como en `sesiones` y `temas_semana`.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.calendario_periodos (
  id uuid primary key default gen_random_uuid(),
  club_id text not null,
  categoria text not null,
  tipo text not null check (tipo in ('pretemporada', 'temporada', 'postemporada', 'vacaciones')),
  desde date not null,
  hasta date not null,
  -- Días que se entrena: 1 = lunes … 7 = domingo.
  dias smallint[] not null default '{}',
  created_at timestamptz not null default now(),
  check (hasta >= desde),
  check (dias <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])
);

create index if not exists calendario_periodos_club
  on public.calendario_periodos (club_id, categoria, desde);

create table if not exists public.calendario_marcas (
  id uuid primary key default gen_random_uuid(),
  club_id text not null,
  categoria text not null,
  fecha date not null,
  tipo text not null check (tipo in ('entreno', 'sin_entreno', 'posible_partido', 'inicio_temporada')),
  nota text,
  created_at timestamptz not null default now()
);

-- Una marca de cada tipo por día y categoría.
create unique index if not exists calendario_marcas_unica
  on public.calendario_marcas (club_id, categoria, fecha, tipo);

create index if not exists calendario_marcas_club_fecha
  on public.calendario_marcas (club_id, fecha);

-- ── RLS: las mismas tres políticas que temas_semana ─────────────────────────
do $rls$
declare
  t text;
begin
  foreach t in array array['calendario_periodos', 'calendario_marcas'] loop
    execute format('alter table public.%I enable row level security', t);

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'Staff SELECT ' || t) then
      execute format('create policy %I on public.%I for select using (club_id = get_user_club_id())', 'Staff SELECT ' || t, t);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'CT/Admin ALL ' || t) then
      execute format($p$create policy %I on public.%I for all
        using ((get_user_rol() = any (array['ct'::text, 'admin'::text, 'manager'::text])) and club_id = get_user_club_id())
        with check ((get_user_rol() = any (array['ct'::text, 'admin'::text, 'manager'::text])) and club_id = get_user_club_id())$p$,
        'CT/Admin ALL ' || t, t);
    end if;

    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'Superuser ALL ' || t) then
      execute format('create policy %I on public.%I for all using (get_user_rol() = %L)', 'Superuser ALL ' || t, t, 'superuser');
    end if;
  end loop;
end
$rls$;
