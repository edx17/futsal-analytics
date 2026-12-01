import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { ejerciciosConocidos } from './rutinaFisica';

/* Rutinas físicas guardadas en el Banco y los nombres de ejercicios que el
   club ya usó (en sesiones y rutinas), para autocompletar. Si falla, la
   pantalla sigue igual: sin sugerencias y sin rutinas para cargar. */
async function traer(clubId) {
  const [ses, tar] = await Promise.all([
    supabase.from('sesiones').select('detalle_fisico').eq('club_id', clubId).eq('bloque_fisico', true),
    supabase.from('tareas').select('id, titulo, editor_data, duracion_estimada, intensidad_rpe, categoria_recomendada, objetivo_principal').eq('club_id', clubId).eq('categoria_ejercicio', 'Físico'),
  ]);
  if (ses.error) console.error('[ejerciciosFisicos] sesiones:', ses.error.message);
  if (tar.error) console.error('[ejerciciosFisicos] tareas:', tar.error.message);
  const rutinas = (tar.data || []).filter((t) => t.editor_data?.tipo === 'rutina_fisica');
  return { rutinas, nombres: ejerciciosConocidos({ sesiones: ses.data || [], rutinas }) };
}

export function useEjerciciosFisicos(clubId) {
  const [estado, setEstado] = useState({ rutinas: [], nombres: [] });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!clubId) return undefined;
    let vivo = true;
    traer(clubId).then((r) => { if (vivo) setEstado(r); }).catch((e) => console.error('[ejerciciosFisicos]', e?.message || e));
    return () => { vivo = false; };
  }, [clubId, version]);
  return { ...estado, recargar: () => setVersion((v) => v + 1) };
}
