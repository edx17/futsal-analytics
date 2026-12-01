import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { BotonesNuevo, PanelPendientes, EditorItem } from './AgendaPersonal';

/* AGENDA · interfaz moderna
 * Sólo la vista: la lectura de las cinco fuentes, el armado
 * (analytics/agenda.js), los filtros y la placa de cumpleaños siguen en
 * pages/Agenda.jsx. */

const REL = { HOY: 'Hoy', MAÑANA: 'Mañana', AYER: 'Ayer' };
const relTexto = (r) => (r ? (REL[r] || r.charAt(0) + r.slice(1).toLowerCase()) : null);
const DOW = { DOM: 'Domingo', LUN: 'Lunes', MAR: 'Martes', MIÉ: 'Miércoles', JUE: 'Jueves', VIE: 'Viernes', SÁB: 'Sábado' };

export default function AgendaModerno({ v }) {
  const {
    fallaron, RANGOS, dias, elegirRango, desplazamiento, moverVentana, volverAHoy, rotuloVentana,
    categorias, categoria, setCategoria, TIPOS, ORDEN_TIPOS, conteo, ocultos, alternarTipo,
    grupos, agenda, hoy, partesDeDia, rotuloRelativo, irA, abrirPlaca, personal,
  } = v;
  const total = agenda.length;
  /* Agenda personal (en prueba): `personal` viene sólo para el superusuario. */
  const [editando, setEditando] = useState(null);
  const nuevo = (tipo) => setEditando({ tipo, fecha: tipo === 'tarea' ? null : hoy });

  return (
    <div className="ag">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación</div>
          <h1 className="m-titulo m-titulo-punto">Agenda</h1>
          <p className="ag-bajada">Partidos, entrenamientos, aptos, cuotas, altas y cumpleaños. Todo junto.{personal ? ' Y lo tuyo: reuniones, tareas y recordatorios.' : ''}</p>
        </div>
        {personal && !personal.faltaMigracion && <BotonesNuevo onNuevo={nuevo} />}
      </div>
      {personal?.faltaMigracion && (
        <div className="m-aviso" style={{ marginBottom: 16 }}><Icono nombre="aviso" size={16} />La agenda personal necesita la migración 20261201120000_agenda_personal.sql en Supabase.</div>
      )}

      {fallaron.length > 0 && (
        <div className="m-aviso" style={{ marginBottom: 16 }}><Icono nombre="aviso" size={16} />No se pudo leer: {fallaron.join(', ')}. Lo demás se muestra igual.</div>
      )}

      <div className="m-card ag-controles">
        <div className="ag-fila">
          <div className="m-seg" role="group" aria-label="Rango">
            {RANGOS.map((r) => <button key={r.id} type="button" aria-pressed={dias === r.id} onClick={() => elegirRango(r.id)}>{r.rotulo.charAt(0) + r.rotulo.slice(1).toLowerCase()}</button>)}
          </div>
          <div className="ag-ventana">
            <button type="button" className="m-icono-btn" aria-label="Tramo anterior" onClick={() => moverVentana(-1)}><Icono nombre="anteriorPag" size={16} /></button>
            <span>{rotuloVentana}</span>
            <button type="button" className="m-icono-btn" aria-label="Tramo siguiente" onClick={() => moverVentana(1)}><Icono nombre="siguientePag" size={16} /></button>
            {desplazamiento !== 0 && <button type="button" className="m-btn m-btn-s" onClick={volverAHoy}>Hoy</button>}
          </div>
          {categorias.length > 1 && (
            <select className="m-input ag-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoría">
              <option value="Todas">Todas las categorías</option>
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
        <div className="ag-tipos" role="group" aria-label="Qué mostrar">
          {ORDEN_TIPOS.map((t) => {
            const def = TIPOS[t];
            const activo = !ocultos.has(t);
            return (
              <button key={t} type="button" className="ag-tipo" aria-pressed={activo} style={{ '--tipo': def.color }} onClick={() => alternarTipo(t)}
                title={activo ? `Ocultar ${def.rotulo.toLowerCase()}` : `Mostrar ${def.rotulo.toLowerCase()}`}>
                <Icono nombre={def.ico} size={15} relleno="propio" />{def.rotulo}<b>{conteo[t] || 0}</b>
              </button>
            );
          })}
          {personal && !personal.faltaMigracion && (
            <>
              <span className="ag-tipos-sep">Mi agenda</span>
              {personal.ORDEN_PERSONALES.map((t) => {
                const def = TIPOS[t];
                const activo = !ocultos.has(t);
                return (
                  <button key={t} type="button" className="ag-tipo" aria-pressed={activo} style={{ '--tipo': def.color }} onClick={() => alternarTipo(t)}>
                    <Icono nombre={def.ico} size={15} relleno="propio" />{def.rotulo}<b>{conteo[t] || 0}</b>
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>

      <div className={personal && !personal.faltaMigracion ? 'ap-cuerpo' : undefined}>
      {personal && !personal.faltaMigracion && (
        <PanelPendientes pendientes={personal.pendientes} yo={personal.yo} alternarHecho={personal.alternarHecho} abrir={setEditando} agregarRapido={personal.agregarRapido} />
      )}
      <div className="ap-dias">

      {grupos.length === 0 ? (
        <div className="mb-vacio" style={{ marginTop: 16 }}><Icono nombre="calendario" size={18} />{total === 0 ? 'No hay nada agendado en este tramo.' : 'Todo lo de este tramo está oculto por los filtros de arriba.'}</div>
      ) : (
        <div className="ag-dias">
          {grupos.map(({ fecha, eventos }) => {
            const p = partesDeDia(fecha);
            const rel = relTexto(rotuloRelativo(fecha, hoy));
            const esHoy = fecha === hoy;
            return (
              <section key={fecha} className={esHoy ? 'ag-dia hoy' : 'ag-dia'}>
                <div className="ag-fecha">
                  <span className="m-numero">{p.dia}</span>
                  <span className="ag-fecha-txt"><strong>{DOW[p.dow] || p.dow}</strong><small>{p.mes} {p.anio}</small></span>
                  {rel && <span className={esHoy ? 'mb-pastilla ok' : 'mb-pastilla'}>{rel}</span>}
                </div>
                <div className="ag-eventos">
                  {eventos.map((e) => {
                    const def = TIPOS[e.tipo];
                    return (
                      <div key={e.id} className={e.personal ? 'ag-evento ap-evento' : 'ag-evento'} style={{ '--tipo': def.color }}>
                        <button type="button" className="ag-evento-btn" onClick={() => (e.personal ? setEditando(e.item) : irA(e.ruta))}>
                          <span className="ag-ico"><Icono nombre={def.ico} size={18} relleno="propio" /></span>
                          <span className="ag-hora m-numero">{e.hora || '—'}</span>
                          <span className="ag-txt"><strong>{e.titulo}</strong>{e.sub && <small>{e.sub}</small>}</span>
                          {e.categoria && <span className="mb-pastilla">{e.categoria}</span>}
                        </button>
                        {e.tipo === 'cumple' && (
                          <button type="button" className="m-btn m-btn-s ag-placa" onClick={() => abrirPlaca(e)}><Icono nombre="imagen" size={14} />Placa</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
      </div>
      </div>
      {editando && personal && (
        <EditorItem inicial={editando} yo={personal.yo} staff={personal.staff} onCerrar={() => setEditando(null)} guardar={personal.guardar} borrar={personal.borrar} />
      )}
    </div>
  );
}
