-- ════════════════════════════════════════════════════════════════════════════
--  ARCHIVOS (storage): SOLO GENTE DE UN CLUB
--  Antes cualquier cuenta (también alguien que entra con Google y no tiene
--  club) podía subir a foto, escudos y videos, pisar archivos ajenos y listar
--  todas las fotos de jugadores. Ahora:
--    · Subir: sólo quien tiene club, o el superusuario.
--    · Modificar: sólo el que lo subió, o el superusuario.
--    · Listar foto: nadie (las imágenes se siguen viendo por su link público).
--    · Listar videos: sólo quien tiene club, o el superusuario.
--  Se puede volver a correr.
-- ════════════════════════════════════════════════════════════════════════════
set lock_timeout = '5s';
begin;

create or replace function public.tiene_club_o_super()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select club_id is not null or rol = 'superuser' from public.perfiles where id = auth.uid()), false);
$$;
revoke all on function public.tiene_club_o_super() from public, anon;
grant execute on function public.tiene_club_o_super() to authenticated;

drop policy if exists "Permitir subida de escudos" on storage.objects;
create policy "Permitir subida de escudos" on storage.objects for insert to authenticated
  with check (bucket_id = 'escudos' and public.tiene_club_o_super());
drop policy if exists "Permitir actualizar escudos" on storage.objects;
create policy "Permitir actualizar escudos" on storage.objects for update to authenticated
  using (bucket_id = 'escudos' and (owner_id = auth.uid()::text or public.get_user_rol() = 'superuser'));

drop policy if exists "Permitir subida de fotos" on storage.objects;
create policy "Permitir subida de fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'foto' and public.tiene_club_o_super());
drop policy if exists "Permitir actualizar fotos" on storage.objects;
create policy "Permitir actualizar fotos" on storage.objects for update to authenticated
  using (bucket_id = 'foto' and (owner_id = auth.uid()::text or public.get_user_rol() = 'superuser'));
drop policy if exists "Permitir ver fotos publicas" on storage.objects;

drop policy if exists "Permitir subida de videos" on storage.objects;
create policy "Permitir subida de videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'futsal_videos' and public.tiene_club_o_super());
drop policy if exists "Permitir lectura de videos" on storage.objects;
create policy "Permitir lectura de videos" on storage.objects for select to authenticated
  using (bucket_id = 'futsal_videos' and public.tiene_club_o_super());

drop policy if exists "Permitir subir videos x7brt_0" on storage.objects;
create policy "Permitir subir videos x7brt_0" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos_tareas' and public.tiene_club_o_super());
drop policy if exists "Permitir leer videos a todos x7brt_0" on storage.objects;
create policy "Permitir leer videos a todos x7brt_0" on storage.objects for select to authenticated
  using (bucket_id = 'videos_tareas' and public.tiene_club_o_super());

commit;
