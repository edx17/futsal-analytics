import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { TIPOS_PERSONALES, ORDEN_PERSONALES, ALERTAS, REPETICIONES, itemVacio } from '../../utils/agendaPersonal';

/* AGENDA PERSONAL · interfaz moderna (en prueba)
 * El panel de pendientes y el editor de reuniones, tareas y recordatorios.
 * Leer y guardar: utils/useAgendaPersonal. Las cuentas: utils/agendaPersonal. */

const ddmm = (f) => (f ? `${String(f).slice(8, 10)}/${String(f).slice(5, 7)}` : '');
const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

export function BotonesNuevo({ onNuevo }) {
  return (
    <div className="ap-nuevo">
      <button type="button" className="m-btn m-btn-p" onClick={() => onNuevo('reunion')}><Icono nombre="agregar" size={16} />Reunión</button>
      <button type="button" className="m-btn m-btn-s" onClick={() => onNuevo('tarea')}><Icono nombre="listo" size={16} />Tarea</button>
      <button type="button" className="m-btn m-btn-s" onClick={() => onNuevo('recordatorio')}><Icono nombre="campana" size={16} />Recordatorio</button>
    </div>
  );
}

export function PanelPendientes({ pendientes, yo, alternarHecho, abrir, agregarRapido }) {
  const [texto, setTexto] = useState('');
  const enviar = async (e) => { e.preventDefault(); if (!texto.trim()) return; if (await agregarRapido(texto.trim())) setTexto(''); };
  return (
    <section className="m-card ap-pendientes">
      <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="listo" size={15} />Mis pendientes</span><span className="mb-mut">{pendientes.length}</span></div>
      <form className="ap-rapido" onSubmit={enviar}>
        <input className="m-input" placeholder="Anotar una tarea y Enter…" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Nueva tarea" />
        <button type="submit" className="tn-ico" aria-label="Agregar tarea" disabled={!texto.trim()}><Icono nombre="agregar" size={18} /></button>
      </form>
      {pendientes.length === 0 ? <span className="mb-mut">No tenés tareas pendientes.</span> : (
        <ul className="ap-lista">
          {pendientes.map((t) => (
            <li key={t.id} className={t.vencida ? 'ap-tarea vencida' : 'ap-tarea'}>
              <button type="button" role="checkbox" aria-checked={false} className="ap-check" aria-label={`Marcar "${t.titulo}" como hecha`} disabled={t.autor !== yo} onClick={() => alternarHecho(t)}><Icono nombre="listo" size={13} /></button>
              <button type="button" className="ap-tarea-txt" onClick={() => abrir(t)}>
                <b>{t.titulo}</b>
                <small>{t.fecha ? `${t.vencida ? 'Vencida · ' : t.esHoy ? 'Hoy · ' : ''}${ddmm(t.fecha)}${t.hora ? ` · ${String(t.hora).slice(0, 5)}` : ''}` : 'Sin fecha'}{t.autor !== yo ? ' · Te invitaron' : ''}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EditorItem({ inicial, yo, staff, onCerrar, guardar, borrar }) {
  const [it, setIt] = useState(() => ({ ...itemVacio(inicial.tipo, inicial.fecha), ...inicial, hora: inicial.hora ? String(inicial.hora).slice(0, 5) : inicial.hora }));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const soloLectura = !!it.id && it.autor && it.autor !== yo;
  const set = (k, val) => setIt((x) => ({ ...x, [k]: val }));
  const cambiarTipo = (t) => setIt((x) => ({ ...x, tipo: t, duracion_min: t === 'reunion' ? (x.duracion_min || 60) : null, hora: t === 'recordatorio' && !x.id ? null : x.hora }));
  const def = TIPOS_PERSONALES[it.tipo];
  const otros = staff.filter((p) => p.id !== yo);
  const autor = staff.find((p) => p.id === it.autor);

  const onGuardar = async () => {
    if (!it.titulo.trim()) { setError('Ponele un título.'); return; }
    if (it.tipo !== 'tarea' && !it.fecha) { setError('Elegí la fecha.'); return; }
    setGuardando(true); setError(null);
    const e = await guardar(it);
    setGuardando(false);
    if (e) setError(e.message || 'No se pudo guardar.'); else onCerrar();
  };
  const onBorrar = async () => {
    if (!window.confirm(`¿Borrar "${it.titulo}"?${it.repeticion !== 'ninguna' ? ' Se borran todas las repeticiones.' : ''}`)) return;
    const e = await borrar(it.id); if (e) setError(e.message); else onCerrar();
  };

  return (
    <div className="tn-modal-fondo" onClick={soloLectura ? onCerrar : undefined}>
      <div className="tn-modal ap-editor" role="dialog" aria-label={def.uno} style={{ maxWidth: 620, '--tipo': def.color }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Mi agenda{soloLectura && autor ? ` · te invitó ${autor.nombre_completo}` : ''}</div><h2>{it.id ? (soloLectura ? it.titulo : `Editar ${def.uno.toLowerCase()}`) : `Nueva ${def.uno.toLowerCase()}`}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          {soloLectura ? (
            <div className="ap-lectura">
              <span className={`ap-tipo-pill`}><Icono nombre={def.ico} size={14} />{def.uno}</span>
              <p><b>{it.fecha ? ddmm(it.fecha) : 'Sin fecha'}</b>{it.hora ? ` · ${it.hora}` : ''}{it.duracion_min ? ` · ${it.duracion_min} min` : ''}{it.lugar ? ` · ${it.lugar}` : ''}</p>
              {it.observaciones && <p className="mcm-texto">{it.observaciones}</p>}
              <span className="ct-ayuda">Sólo {autor?.nombre_completo || 'quien la creó'} la puede cambiar.</span>
            </div>
          ) : (
            <>
              <div className="m-seg ap-tipos" role="group" aria-label="Tipo">
                {ORDEN_PERSONALES.map((t) => <button key={t} type="button" aria-pressed={it.tipo === t} style={{ '--tipo': TIPOS_PERSONALES[t].color }} onClick={() => cambiarTipo(t)}><Icono nombre={TIPOS_PERSONALES[t].ico} size={15} />{TIPOS_PERSONALES[t].uno}</button>)}
              </div>
              <Campo rotulo="Título"><input className="m-input" autoFocus value={it.titulo} onChange={(e) => set('titulo', e.target.value)}
                placeholder={it.tipo === 'reunion' ? 'Ej: Reunión de staff' : it.tipo === 'tarea' ? 'Ej: Mandar la lista de buena fe' : 'Ej: Pedir pelotas nuevas'} /></Campo>
              <div className="ap-campos">
                <Campo rotulo={it.tipo === 'tarea' ? 'Fecha (opcional)' : 'Fecha'}><input type="date" className="m-input" value={it.fecha || ''} onChange={(e) => set('fecha', e.target.value || null)} /></Campo>
                <Campo rotulo="Hora (opcional)"><input type="time" className="m-input" value={it.hora || ''} onChange={(e) => set('hora', e.target.value || null)} /></Campo>
                {it.tipo === 'reunion' && <Campo rotulo="Duración (min)"><input type="number" min="5" step="5" className="m-input" value={it.duracion_min || ''} onChange={(e) => set('duracion_min', e.target.value)} /></Campo>}
              </div>
              {it.tipo === 'reunion' && <Campo rotulo="Lugar o link"><input className="m-input" value={it.lugar || ''} onChange={(e) => set('lugar', e.target.value)} placeholder="Ej: Vestuario · o el link de la videollamada" /></Campo>}
              <div className="ap-campos">
                <Campo rotulo="Aviso">
                  <select className="m-input" value={it.alerta_min ?? ''} onChange={(e) => set('alerta_min', e.target.value === '' ? null : Number(e.target.value))} disabled={!it.fecha}>
                    {ALERTAS.map(([m, t]) => <option key={t} value={m ?? ''}>{t}</option>)}
                  </select>
                </Campo>
                <Campo rotulo="Repetir">
                  <select className="m-input" value={it.repeticion} onChange={(e) => set('repeticion', e.target.value)} disabled={!it.fecha}>
                    {REPETICIONES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                </Campo>
                {it.repeticion !== 'ninguna' && it.fecha && <Campo rotulo="Hasta (opcional)"><input type="date" className="m-input" min={it.fecha} value={it.repetir_hasta || ''} onChange={(e) => set('repetir_hasta', e.target.value || null)} /></Campo>}
              </div>
              {it.alerta_min != null && it.fecha && <span className="ct-ayuda"><Icono nombre="campana" size={13} /> Te avisa en la campanita y en el celular (si activaste las notificaciones){it.hora ? '' : ', a las 9 de la mañana'}.</span>}
              {otros.length > 0 && (
                <div className="np-campo">
                  <span className="m-rotulo">Invitar del staff ({(it.invitados || []).length})</span>
                  <div className="ap-invitados">
                    {otros.map((p) => {
                      const sel = (it.invitados || []).includes(p.id);
                      return <button key={p.id} type="button" className="mc-chip" aria-pressed={sel} onClick={() => set('invitados', sel ? it.invitados.filter((x) => x !== p.id) : [...(it.invitados || []), p.id])}>{sel && <Icono nombre="listo" size={13} />}{p.nombre_completo}<small>{p.rol}</small></button>;
                    })}
                  </div>
                  <span className="ct-ayuda">A los invitados les aparece en su agenda y en la campanita, y les llega el aviso.</span>
                </div>
              )}
              <div className="mcm-switch-fila"><span>Compartir con el cuerpo técnico<small className="ap-sub">Si no, lo ves sólo vos (y los invitados).</small></span>
                <button type="button" role="switch" aria-checked={!!it.compartido} aria-label="Compartir con el cuerpo técnico" className="m-switch" onClick={() => set('compartido', !it.compartido)}><span /></button></div>
              <Campo rotulo="Observaciones"><textarea className="m-input mcm-area" value={it.observaciones || ''} onChange={(e) => set('observaciones', e.target.value)} placeholder="Temas a tratar, qué llevar, a quién llamar…" /></Campo>
              {error && <div className="m-aviso"><Icono nombre="aviso" size={15} />{error}</div>}
            </>
          )}
        </div>
        {!soloLectura && (
          <div className="tn-modal-pie">
            {it.id ? <button type="button" className="m-btn m-btn-s mcm-borrar" onClick={onBorrar}><Icono nombre="borrar" size={15} />Borrar</button>
              : <button type="button" className="m-btn m-btn-s" onClick={onCerrar}>Cancelar</button>}
            <button type="button" className="m-btn m-btn-p" onClick={onGuardar} disabled={guardando}><Icono nombre="guardar" size={15} />{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        )}
      </div>
    </div>
  );
}
