import React, { useState } from 'react';
import { Icono } from '../../iconos';

/* EMPLEADOS · interfaz moderna
 *
 * Sólo la vista: leer y guardar siguen en pages/Empleados.jsx y la ficha en
 * components/FichaEmpleado.jsx.
 * Lo nuevo: cuánto suma por mes el personal activo; filtro (staff, viáticos,
 * bajas) y búsqueda que filtran todo, números incluidos; y los datos
 * personales y bancarios tapados hasta que se piden (la pantalla se mira con
 * gente alrededor). */

const FILTROS = [['activos', 'Activos'], ['staff', 'Staff'], ['viaticos', 'Viáticos'], ['bajas', 'Bajas']];
const plata = (n) => `$${(Number(n) || 0).toLocaleString('es-AR')}`;
const ddmmaa = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(2, 4)}` : null);
const iniciales = (txt = '') => { const p = txt.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p[1]?.[0] || p[0]?.[1] || '')).toUpperCase() || '?'; };
const activo = (e) => !e.estado || e.estado === 'Activo';

function Empleado({ e, puedeEditar, onEditar }) {
  const [ver, setVer] = useState(false);
  const viatico = e.jugador_id != null;
  const hayDatos = e.dni || e.telefono || e.direccion || e.banco || e.alias || e.cbu;
  return (
    <article className={activo(e) ? 'm-card em-ficha' : 'm-card em-ficha baja'}>
      <header className="ms-cab">
        <span className="pl-avatar">{iniciales(e.nombre_completo)}</span>
        <div className="ms-nom"><b>{e.nombre_completo}</b><small>{e.rol || 'Sin rol'}</small></div>
        {puedeEditar && <button type="button" className="tn-ico" aria-label="Editar la ficha" onClick={() => onEditar(e)}><Icono nombre="editar" size={15} /></button>}
      </header>
      <div className="en-chips">
        <span className={viatico ? 'pl-tag em-viatico' : 'pl-tag'}>{viatico ? 'Viático · jugador' : 'Staff'}</span>
        {!activo(e) && <span className="dc-estado susp">Baja</span>}
        {e.fecha_ingreso && <span className="pl-tag">Desde {ddmmaa(e.fecha_ingreso)}</span>}
      </div>
      <div className="em-monto"><small>{viatico ? 'Viático mensual' : 'Sueldo mensual'}</small><b>{plata(e.sueldo_base)}</b></div>
      {hayDatos && (
        <>
          <button type="button" className="en-mas em-ver" aria-expanded={ver} onClick={() => setVer((x) => !x)}>
            <Icono nombre={ver ? 'ocultar' : 'ver'} size={14} />{ver ? 'Ocultar datos' : 'Ver datos personales y bancarios'}
          </button>
          {ver && (
            <dl className="em-datos">
              {e.dni && <><dt>DNI</dt><dd>{e.dni}</dd></>}
              {e.telefono && <><dt>Teléfono</dt><dd>{e.telefono}</dd></>}
              {e.direccion && <><dt>Dirección</dt><dd>{e.direccion}</dd></>}
              {e.banco && <><dt>Banco</dt><dd>{e.banco}</dd></>}
              {e.alias && <><dt>Alias</dt><dd className="em-mono">{e.alias}</dd></>}
              {e.cbu && <><dt>CBU</dt><dd className="em-mono">{e.cbu}</dd></>}
            </dl>
          )}
        </>
      )}
    </article>
  );
}

export default function EmpleadosModerno({ v }) {
  const { empleados, puedeEditar, nuevo, editar } = v;
  const [filtro, setFiltro] = useState('activos');
  const [busca, setBusca] = useState('');

  const q = busca.trim().toLowerCase();
  const visibles = empleados
    .filter((e) => (filtro === 'bajas' ? !activo(e) : activo(e)))
    .filter((e) => (filtro === 'staff' ? e.jugador_id == null : filtro === 'viaticos' ? e.jugador_id != null : true))
    .filter((e) => !q || `${e.nombre_completo} ${e.rol}`.toLowerCase().includes(q));
  const staff = visibles.filter((e) => e.jugador_id == null);
  const viaticos = visibles.filter((e) => e.jugador_id != null);
  const total = visibles.reduce((s, e) => s + (Number(e.sueldo_base) || 0), 0);

  return (
    <div className="em">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · personal y viáticos</div>
          <h1 className="m-titulo m-titulo-punto">Empleados</h1>
        </div>
        {puedeEditar && <button type="button" className="m-btn m-btn-p" onClick={nuevo}><Icono nombre="agregar" size={15} />Nueva ficha</button>}
      </div>

      {empleados.length === 0 ? (
        <div className="m-card fs-sec em-vacio">
          <Icono nombre="empleados" size={28} />
          <b>Todavía no hay personal cargado</b>
          <span>Cargá al staff que cobra un sueldo y a los jugadores que cobran viático: después se pagan desde Tesorería con su recibo.</span>
          {puedeEditar && <button type="button" className="m-btn m-btn-p" onClick={nuevo}><Icono nombre="agregar" size={15} />Cargar la primera ficha</button>}
        </div>
      ) : (
        <>
          <div className="en-kpis">
            <div className="m-card"><small>{filtro === 'bajas' ? 'De baja' : 'Personas'}</small><b>{visibles.length}</b></div>
            <div className="m-card"><small>Staff</small><b>{staff.length}</b></div>
            <div className="m-card"><small>Viáticos</small><b>{viaticos.length}</b></div>
            <div className="m-card"><small>{filtro === 'bajas' ? 'Cobraban por mes' : 'Por mes'}</small><b>{plata(total)}</b></div>
          </div>

          <div className="m-card fs-barra">
            <div className="fs-barra-fila">
              <div className="m-seg" role="group" aria-label="Qué personal">
                {FILTROS.map(([k, t]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
              </div>
              <label className="em-busca"><Icono nombre="buscar" size={15} /><input className="m-input" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nombre o rol" /></label>
            </div>
          </div>

          {visibles.length === 0
            ? <div className="mb-vacio"><Icono nombre="info" size={16} />Nadie coincide con el filtro.</div>
            : <div className="ms-grilla">{visibles.map((e) => <Empleado key={e.id} e={e} puedeEditar={puedeEditar} onEditar={editar} />)}</div>}
        </>
      )}
    </div>
  );
}
