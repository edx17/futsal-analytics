-- ═══════════════════════════════════════════════════════════════════════════
--  TAREAS DEL BANCO EN EL LIBRO TÁCTICO
--
--  Una tarea del banco (casi siempre de ABP o de Salida de presión) se puede
--  sumar al Libro Táctico sin cambiar su naturaleza: sigue en el banco y en
--  el microciclo como siempre, y además aparece en el libro.
--  Las tareas creadas con naturaleza «Libro Táctico» siguen yendo solas.
--  Aditivo: sin esta columna, el libro funciona como antes.
-- ═══════════════════════════════════════════════════════════════════════════
alter table public.tareas add column if not exists en_libro boolean not null default false;
