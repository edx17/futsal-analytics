import React, { useState } from 'react';
import { Icono } from '../iconos';
import SelectorRama from '../components/club/SelectorRama';
import SelectorCategoria from './SelectorCategoria';
import { useTablero, modulosDelRol, tableroDelRol, alternarModulo, moverModulo, TAMANOS, FIJOS_ARRIBA } from './tablero';
import { leerTema, guardarTableroDelRol, leerDensidad, cambiarDensidad } from './interfaz';

/* PERSONALIZAR → QUÉ MOSTRAR
 *
 * Lo de cada uno (en su dispositivo): qué bloques del Centro de mando ve, en
 * qué orden y de qué tamaño, la franja de hoy, la rama y la categoría con
 * las que arranca y la densidad. El manager y el superusuario, además,
 * definen el tablero con el que arranca cada rol del club (en la base).
 */

const ROLES_DEL_CLUB = [['ct', 'Cuerpo técnico'], ['manager', 'Manager'], ['admin', 'Administración'], ['tesorero', 'Tesorería']];

function Interruptor({ prendido, onCambio, etiqueta }) {
  return (
    <button type="button" role="switch" aria-checked={prendido} aria-label={etiqueta} className="m-switch" onClick={() => onCambio(!prendido)}>
      <span />
    </button>
  );
}

/* Una lista de bloques que se prenden, se ordenan (arrastrando o con las
   flechas) y, si se pasa `tamanos`, se agrandan o achican. */
function ListaBloques({ permitidos: todos, orden: ordenTodo, onAlternar, onMoverA, tamanos, onTamano }) {
  const [arrastrado, setArrastrado] = useState(null);
  /* El próximo partido va fijo arriba: no entra en la lista que se ordena.
     Los índices que se mandan a onMoverA son los del orden completo. */
  const permitidos = todos.filter((m) => !FIJOS_ARRIBA.includes(m.id));
  const orden = ordenTodo.filter((id) => !FIJOS_ARRIBA.includes(id));
  const real = (i) => ordenTodo.indexOf(orden[i]);
  const mover = (a, b) => onMoverA(real(a), real(b));
  const activos = orden.map((id) => permitidos.find((m) => m.id === id)).filter(Boolean);
  const apagados = permitidos.filter((m) => !orden.includes(m.id));
  return (
    <div className="m-bloques">
      {activos.map((m, i) => (
        <div key={m.id} className={arrastrado === i ? 'm-bloque-fila arrastrando' : 'm-bloque-fila'} draggable
          onDragStart={() => setArrastrado(i)} onDragEnd={() => setArrastrado(null)}
          onDragOver={(e) => e.preventDefault()} onDrop={() => { if (arrastrado != null) mover(arrastrado, i); setArrastrado(null); }}>
          <span className="m-agarre" aria-hidden="true"><Icono nombre="arrastrar" size={16} /></span>
          <span className="m-bloque-nombre">{m.titulo}</span>
          {tamanos && (
            <div className="m-seg m-seg-chico" aria-label={`Tamaño de ${m.titulo}`}>
              {TAMANOS.map(([n, t]) => (
                <button key={t} type="button" aria-pressed={(tamanos[m.id] || m.span || 1) === n} onClick={() => onTamano(m.id, n)}>{t}</button>
              ))}
            </div>
          )}
          <span className="m-moverse">
            <button type="button" className="m-mover" aria-label={`Subir ${m.titulo}`} disabled={i === 0} onClick={() => mover(i, i - 1)}><Icono nombre="contraer" size={12} /></button>
            <button type="button" className="m-mover" aria-label={`Bajar ${m.titulo}`} disabled={i === activos.length - 1} onClick={() => mover(i, i + 1)}><Icono nombre="expandir" size={12} /></button>
          </span>
          <Interruptor prendido onCambio={() => onAlternar(m.id)} etiqueta={`Mostrar ${m.titulo}`} />
        </div>
      ))}
      {apagados.map((m) => (
        <div key={m.id} className="m-bloque-fila apagado">
          <span className="m-agarre" aria-hidden="true" />
          <span className="m-bloque-nombre">{m.titulo}</span>
          <Interruptor prendido={false} onCambio={() => onAlternar(m.id)} etiqueta={`Mostrar ${m.titulo}`} />
        </div>
      ))}
    </div>
  );
}

/* El tablero con el que arranca cada rol del club. */
function TablerosDelClub({ clubId }) {
  const [rol, setRol] = useState('ct');
  const [estado, setEstado] = useState(null);
  const tableros = leerTema(clubId).tableros || {};
  const propio = Array.isArray(tableros[rol]) && tableros[rol].length > 0;
  const orden = tableroDelRol(rol, tableros);
  const guardar = async (ids) => {
    setEstado('guardando');
    const r = await guardarTableroDelRol(clubId, rol, ids);
    if (!r.pisado) setEstado(r.ok ? 'ok' : 'error');
  };
  return (
    <section className="m-panel-seccion">
      <div className="m-rotulo">Tablero de cada rol del club</div>
      <div style={{ fontSize: 13, color: 'var(--mut)' }}>Con esto arranca cada uno de ese rol hasta que acomode el suyo. Se guarda para todo el club.</div>
      <div className="m-seg" style={{ flexWrap: 'wrap' }}>
        {ROLES_DEL_CLUB.map(([r, t]) => <button key={r} type="button" aria-pressed={rol === r} onClick={() => { setRol(r); setEstado(null); }}>{t}</button>)}
      </div>
      <ListaBloques permitidos={modulosDelRol(rol)} orden={orden}
        onAlternar={(id) => guardar(alternarModulo(orden, id))} onMoverA={(a, b) => guardar(moverModulo(orden, a, b))} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {propio && <button type="button" className="m-btn m-btn-fantasma" onClick={() => guardar(null)}>Volver al de la app</button>}
        {estado === 'guardando' && <span className="m-estado-guardado">Guardando…</span>}
        {estado === 'ok' && <span className="m-estado-guardado" style={{ color: 'var(--okt)' }}><Icono nombre="ok" size={14} />Guardado para el club</span>}
        {estado === 'error' && <span className="m-estado-guardado" style={{ color: 'var(--alertat)' }}><Icono nombre="error" size={14} />No se pudo guardar en la base</span>}
      </div>
    </section>
  );
}

export default function QueMostrar({ perfil, permisos, clubId, puedeEditar }) {
  const rol = permisos.rolActual;
  const t = useTablero({ perfilId: perfil?.id, rol, clubId });
  const densidad = leerDensidad();
  return (
    <>
      <section className="m-panel-seccion">
        <div className="m-rotulo">Tu Centro de mando</div>
        <div className="m-bloque-fila">
          <span className="m-agarre" aria-hidden="true" />
          <span className="m-bloque-nombre">Franja de hoy <small>arriba de los bloques</small></span>
          <Interruptor prendido={t.franja} onCambio={t.cambiarFranja} etiqueta="Mostrar la franja de hoy" />
        </div>
        {t.permitidos.some((m) => m.id === 'm_proximo') && (
          <div className="m-bloque-fila">
            <span className="m-agarre" aria-hidden="true" />
            <span className="m-bloque-nombre">Próximo partido <small>fijo arriba de todo</small></span>
            <Interruptor prendido={t.hero} onCambio={t.cambiarHero} etiqueta="Mostrar el próximo partido" />
          </div>
        )}
        <ListaBloques permitidos={t.permitidos} orden={t.orden} onAlternar={t.alternar} onMoverA={t.moverA} tamanos={t.tamanos} onTamano={t.cambiarTamano} />
        <div style={{ fontSize: 13, color: 'var(--mut)' }}>Arrastrá o usá las flechas para ordenar. S, M y L es el ancho del bloque. Se guarda en este dispositivo.</div>
        {t.personalizado && <button type="button" className="m-btn m-btn-fantasma" onClick={t.volverAlDelRol}>Volver al tablero de mi rol</button>}
      </section>

      {!permisos.esJugador && clubId && (
        <section className="m-panel-seccion">
          <div className="m-rotulo">Rama y categoría</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <SelectorRama moderno />
            <SelectorCategoria asignadas={perfil?.categorias_asignadas || []} />
          </div>
          <div style={{ fontSize: 13, color: 'var(--mut)' }}>Son las mismas del encabezado: la app arranca con las últimas que elegiste.</div>
        </section>
      )}

      <section className="m-panel-seccion">
        <div className="m-rotulo">Densidad</div>
        <div className="m-seg">
          {[['comoda', 'Cómoda'], ['compacta', 'Compacta']].map(([v, txt]) => (
            <button key={v} type="button" style={{ flex: 1 }} aria-pressed={densidad === v} onClick={() => cambiarDensidad(v)}>{txt}</button>
          ))}
        </div>
      </section>

      {puedeEditar && clubId && <TablerosDelClub clubId={clubId} />}
    </>
  );
}
