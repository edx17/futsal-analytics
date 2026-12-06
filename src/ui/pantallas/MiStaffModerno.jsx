import React from 'react';
import { Icono } from '../../iconos';

/* MI STAFF · interfaz moderna
 *
 * Sólo la vista: leer y guardar los accesos siguen en pages/MiStaff.jsx.
 * Lo nuevo: cuántas personas del cuerpo técnico ven cada categoría (y cuál
 * no tiene a nadie), y el staff separado entre dirección (ve todo) y cuerpo
 * técnico (ve lo que se le asigna). */

const DIRECCION = ['superuser', 'manager', 'admin'];
const ROL = { superuser: 'Superusuario', manager: 'Manager', admin: 'Admin', ct: 'Cuerpo técnico' };
const iniciales = (txt = '') => { const p = txt.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p[1]?.[0] || p[0]?.[1] || '')).toUpperCase() || '?'; };
const catsDe = (u) => (Array.isArray(u.categorias_asignadas) ? u.categorias_asignadas : []);

function Persona({ u, categorias, onEditar }) {
  const direccion = DIRECCION.includes(u.rol);
  const cats = catsDe(u);
  return (
    <article className="m-card ms-persona">
      <header className="ms-cab">
        <span className="pl-avatar">{iniciales(u.nombre_completo)}</span>
        <div className="ms-nom"><b>{u.nombre_completo || 'Sin nombre'}</b><small>{ROL[u.rol] || u.rol}</small></div>
        {!direccion && <button type="button" className="m-btn m-btn-s ms-editar" onClick={() => onEditar(u)}><Icono nombre="editar" size={15} />Accesos</button>}
      </header>
      {direccion
        ? <div className="ms-accesos"><span className="dc-estado ok"><Icono nombre="listo" size={12} />Todas las categorías</span></div>
        : (
          <div className="ms-accesos">
            {categorias.map((c) => <span key={c} className={cats.includes(c) ? 'ms-cat si' : 'ms-cat'}>{cats.includes(c) && <Icono nombre="listo" size={12} />}{c}</span>)}
            {cats.filter((c) => !categorias.includes(c)).map((c) => <span key={c} className="ms-cat si">{c}</span>)}
            {cats.length === 0 && <span className="dc-estado susp">Sin categorías: no ve ningún plantel</span>}
          </div>
        )}
    </article>
  );
}

export default function MiStaffModerno({ v }) {
  const { pedidos, staff, categorias, abrirModalEdicion, modalAbierto, setModalAbierto, usuarioEditando, categoriasSeleccionadas, toggleCategoria, guardarCambios, guardando, categoriasModal } = v;
  const direccion = staff.filter((u) => DIRECCION.includes(u.rol));
  const ct = staff.filter((u) => !DIRECCION.includes(u.rol));
  const cobertura = categorias.map((c) => ({ c, n: ct.filter((u) => catsDe(u).includes(c)).length }));

  return (
    <div className="ms">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · quién ve qué</div>
          <h1 className="m-titulo m-titulo-punto">Mi staff</h1>
        </div>
      </div>

      {pedidos}

      <section className="m-card fs-sec">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="plantel" size={15} />Cuerpo técnico por categoría</span></div>
        {cobertura.length === 0
          ? <div className="mb-vacio"><Icono nombre="info" size={16} />Todavía no hay jugadores cargados: las categorías salen del plantel.</div>
          : (
            <div className="ms-cobertura">
              {cobertura.map(({ c, n }) => (
                <div key={c} className={n ? 'ms-cob' : 'ms-cob vacia'}>
                  <small>{c}</small>
                  <b>{n}</b>
                  <span>{n === 0 ? 'Nadie del CT la ve' : n === 1 ? 'persona del CT' : 'personas del CT'}</span>
                </div>
              ))}
            </div>
          )}
        <small className="ct-ayuda">La dirección (manager y admin) ve todas las categorías siempre.</small>
      </section>

      <section className="ms-grupo">
        <h2 className="m-rotulo">Cuerpo técnico · {ct.length}</h2>
        {ct.length === 0
          ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay cuerpo técnico con usuario en el club.</div>
          : <div className="ms-grilla">{ct.map((u) => <Persona key={u.id} u={u} categorias={categorias} onEditar={abrirModalEdicion} />)}</div>}
      </section>

      <section className="ms-grupo">
        <h2 className="m-rotulo">Dirección · {direccion.length}</h2>
        <div className="ms-grilla">{direccion.map((u) => <Persona key={u.id} u={u} categorias={categorias} onEditar={abrirModalEdicion} />)}</div>
      </section>

      {modalAbierto && (
        <div className="tn-modal-fondo" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setModalAbierto(false)}>
          <div className="tn-modal" style={{ maxWidth: 440 }}>
            <div className="tn-modal-cab">
              <div><div className="m-rotulo">Accesos</div><h2>{usuarioEditando?.nombre_completo}</h2></div>
              <button type="button" className="tn-ico" aria-label="Cerrar" onClick={() => setModalAbierto(false)}><Icono nombre="cerrar" size={16} /></button>
            </div>
            <div className="tn-modal-cuerpo">
              <small className="ct-ayuda">Ve el plantel, los partidos y los datos de las categorías que elijas.</small>
              <div className="bt-chips ms-chips">
                {categoriasModal.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={categoriasSeleccionadas.includes(c)} onClick={() => toggleCategoria(c)}>{c}</button>)}
              </div>
            </div>
            <div className="tn-modal-pie">
              <button type="button" className="m-btn m-btn-s" onClick={() => setModalAbierto(false)}>Cancelar</button>
              <button type="button" className="m-btn m-btn-p" onClick={guardarCambios} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
