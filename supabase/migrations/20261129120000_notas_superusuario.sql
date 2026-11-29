-- ═══════════════════════════════════════════════════════════════════════════
--  ANOTADOR: EL SUPERUSUARIO PUEDE ANOTAR EN CUALQUIER CLUB
--
--  La política de alta pedía que el club de la nota fuera el del perfil
--  (get_user_club_id()). El superusuario no tiene club en su perfil (mira el
--  club que elige en la app), así que toda nota suya daba
--  "new row violates row-level security policy for table notas".
--
--  Ahora: el superusuario anota en cualquier club (siempre como autor él
--  mismo); el resto del cuerpo técnico, igual que antes, sólo en su club.
--  También ve las notas compartidas del club que esté mirando.
--  Idempotente. Depende de 20261114120000_notas.sql.
-- ═══════════════════════════════════════════════════════════════════════════

drop policy if exists "Notas: crear" on public.notas;
create policy "Notas: crear" on public.notas for insert to authenticated
  with check (autor = auth.uid() and (
    (select public.get_user_rol()) = 'superuser'
    or (club_id::text = (select public.get_user_club_id())
        and (select public.get_user_rol()) in ('manager', 'admin', 'ct'))));

drop policy if exists "Notas: ver" on public.notas;
create policy "Notas: ver" on public.notas for select to authenticated
  using (autor = auth.uid()
         or (compartida and ((select public.get_user_rol()) = 'superuser'
             or (club_id::text = (select public.get_user_club_id())
                 and (select public.get_user_rol()) in ('manager', 'admin', 'ct')))));
