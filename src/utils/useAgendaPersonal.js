import { useEffect, useState } from 'react';
import { supabase } from '../supabase';

/* Lectura y escritura de la agenda personal (tabla agenda_personal) y la
   lista del staff del club para invitar. `activo` en false no consulta nada
   (la sección está en prueba). Si la tabla no existe, `faltaMigracion`. */
const COLS = 'id, club_id, autor, tipo, titulo, fecha, hora, duracion_min, lugar, observaciones, alerta_min, repeticion, repetir_hasta, invitados, compartido, hecho';

export function useAgendaPersonal(clubId, activo) {
  const [items, setItems] = useState([]);
  const [staff, setStaff] = useState([]);
  const [faltaMigracion, setFaltaMigracion] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!activo || !clubId) return undefined;
    let vivo = true;
    (async () => {
      const [ag, pf] = await Promise.all([
        supabase.from('agenda_personal').select(COLS).eq('club_id', clubId).order('fecha', { ascending: true }),
        supabase.from('perfiles').select('id, nombre_completo, rol').eq('club_id', clubId).neq('rol', 'jugador').order('nombre_completo'),
      ]);
      if (!vivo) return;
      const noExiste = ag.error && (ag.error.code === '42P01' || ag.error.code === 'PGRST205' || /does not exist|schema cache/i.test(ag.error.message || ''));
      setFaltaMigracion(!!noExiste);
      if (ag.error && !noExiste) console.error('[agendaPersonal]', ag.error.message);
      setItems(ag.data || []);
      setStaff((pf.data || []).filter((p) => p.nombre_completo));
    })();
    return () => { vivo = false; };
  }, [clubId, activo, version]);

  const recargar = () => setVersion((v) => v + 1);

  const limpiar = (it) => ({
    tipo: it.tipo, titulo: String(it.titulo || '').trim(), fecha: it.fecha || null, hora: it.hora || null,
    duracion_min: it.tipo === 'reunion' && it.duracion_min ? Number(it.duracion_min) : null,
    lugar: it.lugar?.trim() || null, observaciones: it.observaciones?.trim() || null,
    alerta_min: it.alerta_min === '' || it.alerta_min == null ? null : Number(it.alerta_min),
    repeticion: it.fecha ? (it.repeticion || 'ninguna') : 'ninguna', repetir_hasta: it.fecha && it.repeticion !== 'ninguna' ? (it.repetir_hasta || null) : null,
    invitados: it.invitados || [], compartido: !!it.compartido, hecho: !!it.hecho,
  });

  const guardar = async (it) => {
    const fila = limpiar(it);
    const { error } = it.id
      ? await supabase.from('agenda_personal').update(fila).eq('id', it.id)
      : await supabase.from('agenda_personal').insert([{ ...fila, club_id: clubId }]);
    if (!error) recargar();
    return error;
  };
  const borrar = async (id) => {
    const { error } = await supabase.from('agenda_personal').delete().eq('id', id);
    if (!error) setItems((l) => l.filter((x) => x.id !== id));
    return error;
  };
  const alternarHecho = async (it) => {
    setItems((l) => l.map((x) => (x.id === it.id ? { ...x, hecho: !x.hecho } : x)));   // optimista
    const { error } = await supabase.from('agenda_personal').update({ hecho: !it.hecho }).eq('id', it.id);
    if (error) recargar();
    return error;
  };

  return { items, staff, faltaMigracion, guardar, borrar, alternarHecho, recargar };
}
