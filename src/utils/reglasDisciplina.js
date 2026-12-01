import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { UMBRAL_DEFAULT, normalizarUmbral } from '../analytics/disciplina';

/* LAS REGLAS DE DISCIPLINA DEL CLUB: el corte de amarillas y los reinicios
 * de la acumulación (migración 20261202120000). La cuenta en sí está en
 * analytics/disciplina.js. Sin la migración, sigue con el corte de 5 y sin
 * reinicios, y avisa con `faltaMigracion`. */

const esFaltaTabla = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));

export async function leerReglasDisciplina(clubId) {
  const base = { umbral: UMBRAL_DEFAULT, reinicios: [], faltaMigracion: false };
  if (!clubId) return base;
  try {
    const [c, r] = await Promise.all([
      supabase.from('disciplina_config').select('umbral_amarillas').eq('club_id', clubId).maybeSingle(),
      supabase.from('disciplina_reinicios').select('*').eq('club_id', clubId).order('desde', { ascending: true }),
    ]);
    if (esFaltaTabla(c.error) || esFaltaTabla(r.error)) return { ...base, faltaMigracion: true };
    return {
      umbral: normalizarUmbral(c.data?.umbral_amarillas),
      reinicios: Array.isArray(r.data) ? r.data : [],
      faltaMigracion: false,
    };
  } catch {
    return base;
  }
}

export function useReglasDisciplina(clubId) {
  const [reglas, setReglas] = useState({ umbral: UMBRAL_DEFAULT, reinicios: [], faltaMigracion: false, cargadas: false });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let vivo = true;
    leerReglasDisciplina(clubId).then((r) => { if (vivo) setReglas({ ...r, cargadas: true }); });
    return () => { vivo = false; };
  }, [clubId, version]);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { ...reglas, recargar };
}
