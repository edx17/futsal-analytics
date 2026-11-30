-- PERSONALIZAR: la identidad del club en la interfaz moderna.
--
-- clubes.tema guarda lo que el club eligió en Personalizar:
--   { "p": "#RRGGBB", "q": "#RRGGBB", "a": "#RRGGBB",          -- primario, secundario, acento
--     "fondo": "oscuro" | "claro" | "auto",
--     "tableros": { "<rol>": ["m_triage", ...] } }             -- tablero inicial de cada rol
-- Lo escriben el manager, admin y tesorería de su club y el superusuario: son
-- las políticas de UPDATE que clubes ya tiene, no hace falta otra. Lo leen
-- todos los del club con la política de SELECT de siempre.
-- La marca (VIRTUAL.CLUB / VirtualFutsal) no se guarda acá ni se toca.

alter table public.clubes add column if not exists tema jsonb;

alter table public.clubes drop constraint if exists clubes_tema_objeto;
alter table public.clubes add constraint clubes_tema_objeto
  check (tema is null or jsonb_typeof(tema) = 'object');

comment on column public.clubes.tema is
  'Personalizar (interfaz moderna): colores p/q/a, fondo y tablero inicial por rol. Lo edita el manager.';

notify pgrst, 'reload schema';
