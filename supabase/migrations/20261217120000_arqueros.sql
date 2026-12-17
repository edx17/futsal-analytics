-- ═══════════════════════════════════════════════════════════════════════════
--  ARQUEROS · tareas y sesiones de arqueros
--
--  Sin tablas nuevas: todo se cuelga de lo que ya existe, con las mismas
--  reglas de acceso (RLS) que ya tienen `tareas` y `sesiones`.
--
--  tareas.arquero    → la ficha de una tarea de naturaleza 'Arqueros':
--                      temas, zonas del arco, pecheras colgadas, elementos
--                      del área, materiales y dosificación.
--  sesiones.arqueros → lo propio de una sesión de tipo 'Arqueros': hora,
--                      lugar, arqueros, bloques (tarea, momento, minutos),
--                      si va en paralelo al equipo y el registro de la
--                      cancha (limpia / rebote / gol por arquero).
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.tareas   add column if not exists arquero  jsonb;
alter table public.sesiones add column if not exists arqueros jsonb;

comment on column public.tareas.arquero is
  'Ficha de la tarea de arqueros (categoria_ejercicio = Arqueros). Ver src/arqueros/modelo.js.';
comment on column public.sesiones.arqueros is
  'Sesión de arqueros (tipo_sesion = Arqueros): hora, lugar, arqueros, bloques, paralelo y registro. Ver src/arqueros/modelo.js.';
