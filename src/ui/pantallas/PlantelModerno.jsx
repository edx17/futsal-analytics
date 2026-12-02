import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { estaActivo, textoBaja } from '../../utils/plantelActivo';
import TutoresJugador from '../../components/TutoresJugador';

/* MI PLANTEL · interfaz moderna
 *
 * Sólo la vista: leer, guardar, la foto, la baja y los accesos al kiosco
 * siguen en pages/Plantel.jsx. Lo nuevo es a la vista: el apto físico
 * vencido o por vencer y la edad de cada jugador, en la tarjeta. */

const POSICIONES = ['Arquero', 'Cierre', 'Ala', 'Ala Pivot', 'Pivot'];
const PIERNAS = ['Diestro', 'Zurdo', 'Ambidiestro'];
const diaHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ddmmaa = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(2, 4)}` : '');

function edadDe(fechanac, hoy = diaHoy()) {
  if (!fechanac) return null;
  const [a, m, d] = String(fechanac).slice(0, 10).split('-').map(Number);
  const [ha, hm, hd] = hoy.split('-').map(Number);
  if (!a) return null;
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

/* El apto físico: vencido, vence en 30 días, al día, o sin cargar. */
function estadoApto(venc, hoy = diaHoy()) {
  if (!venc) return { id: 'sin', txt: 'Sin apto cargado' };
  const v = String(venc).slice(0, 10);
  if (v < hoy) return { id: 'vencido', txt: `Apto vencido el ${ddmmaa(v)}` };
  const dias = Math.round((new Date(`${v}T12:00:00`) - new Date(`${hoy}T12:00:00`)) / 86400000);
  if (dias <= 30) return { id: 'vence', txt: `Apto vence ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`}` };
  return { id: 'ok', txt: `Apto al día hasta el ${ddmmaa(v)}` };
}

const nombreDe = (j) => `${j.apellido ? `${j.apellido}, ` : ''}${j.nombre || ''}`;
const iniciales = (j) => `${(j.nombre || ' ')[0]}${(j.apellido || ' ')[0]}`.toUpperCase();

function Avatar({ j, grande }) {
  return <span className={grande ? 'pl-avatar grande' : 'pl-avatar'}>{j.foto ? <img src={j.foto} alt="" loading="lazy" /> : iniciales(j)}</span>;
}

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Ventana({ titulo, sub, onCerrar, ancho = 560, pie, children, cabeza }) {
  return (
    <div className="tn-modal-fondo" onClick={onCerrar}>
      <div className="tn-modal" role="dialog" aria-label={titulo} style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          {cabeza || <div>{sub && <div className="m-rotulo">{sub}</div>}<h2>{titulo}</h2></div>}
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

// ─────────────────────────── FICHA ───────────────────────────
function Ficha({ v }) {
  const { jugadorSeleccionado: j, setJugadorSeleccionado, enviarPorWhatsApp, copiarPinIndividual, abrirEdicion, clubId, misCategorias, fetchJugadores, abrirBaja, reactivarJugador, eliminarJugador } = v;
  const cerrar = () => setJugadorSeleccionado(null);
  const apto = estadoApto(j.vencimiento_apto);
  const edad = edadDe(j.fechanac);
  const fila = (k, val, clase) => <div className={clase ? `pl-dato ${clase}` : 'pl-dato'}><dt>{k}</dt><dd>{val || '—'}</dd></div>;
  return (
    <Ventana titulo={nombreDe(j)} onCerrar={cerrar} ancho={640}
      cabeza={(
        <div className="pl-ficha-cab">
          <Avatar j={j} grande />
          <span className="pl-ficha-dorsal">{j.dorsal ?? '–'}</span>
          <div><h2>{nombreDe(j)}</h2><div className="m-rotulo">{[j.apodo && `"${j.apodo}"`, j.posicion, j.categoria].filter(Boolean).join(' · ')}</div></div>
        </div>
      )}
      pie={<>
        {estaActivo(j)
          ? <button type="button" className="m-btn m-btn-s" onClick={() => { cerrar(); abrirBaja(j); }}><Icono nombre="pausa" size={15} />Dar de baja</button>
          : <button type="button" className="m-btn m-btn-s" onClick={() => { reactivarJugador(j.id); cerrar(); }}><Icono nombre="deshacer" size={15} />Reincorporar</button>}
        <button type="button" className="m-btn m-btn-p" onClick={() => { abrirEdicion(j); cerrar(); }}><Icono nombre="editar" size={15} />Editar ficha</button>
      </>}>
      {!estaActivo(j) && <div className="m-aviso"><Icono nombre="pausa" size={15} />{textoBaja(j)}{j.motivo_baja ? ` · ${j.motivo_baja}` : ''}</div>}
      <div className={`pl-apto ${apto.id}`}><Icono nombre={apto.id === 'ok' ? 'listo' : 'aviso'} size={15} />{apto.txt}</div>
      <div className="pl-secciones">
        <section><span className="m-rotulo">En cancha</span><dl>{fila('Pierna', j.pierna)}{fila('Peso', j.peso && `${j.peso} kg`)}{fila('Altura', j.altura && `${j.altura} cm`)}{fila('Talle de ropa', j.talla_ropa)}{fila('Calzado', j.talla_calzado)}</dl></section>
        <section><span className="m-rotulo">Personales y médicos</span><dl>{fila('Nacimiento', j.fechanac && `${ddmmaa(j.fechanac)}${edad != null ? ` · ${edad} años` : ''}`)}{fila('DNI', j.dni)}{fila('Teléfono', j.contacto)}{fila('Emergencia', j.contacto_emergencia, 'alerta')}{fila('Grupo sanguíneo', j.grupo_sanguineo, 'alerta')}{fila('Obra social', j.obra_social)}</dl></section>
      </div>
      <TutoresJugador jugador={j} clubId={clubId} puedeEditar={misCategorias.length === 0 || misCategorias.includes(j.categoria)} onCambioPermisos={fetchJugadores} />
      <section className="pl-kiosco">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="celular" size={15} />Acceso al kiosco</span><span className="pl-pin">PIN <b>{j.pin_kiosco || '—'}</b></span></div>
        <div className="pl-kiosco-acc">
          <button type="button" className="m-btn m-btn-s pl-wa" onClick={() => enviarPorWhatsApp(j)}><Icono nombre="whatsapp" size={15} />Mandar por WhatsApp</button>
          <button type="button" className="m-btn m-btn-s" onClick={() => copiarPinIndividual(j)}><Icono nombre="copiar" size={15} />Copiar el mensaje</button>
        </div>
        <span className="ct-ayuda">Código del club: <code>{clubId}</code></span>
      </section>
      <button type="button" className="pl-eliminar" onClick={() => { eliminarJugador(j.id); }}><Icono nombre="borrar" size={14} />Eliminar definitivamente (borra su historial)</button>
    </Ventana>
  );
}

// ─────────────────────────── ALTA / EDICIÓN ───────────────────────────
function Formulario({ v }) {
  const { formData: f, setFormData, setMostrarModalAlta, handleSubirFoto, subiendoFoto, opcionesCategoria, categoriaLibre, setCategoriaLibre, OTRA, handleGuardarJugador } = v;
  const set = (k) => (e) => setFormData({ ...f, [k]: e.target.value });
  const cerrar = () => setMostrarModalAlta(false);
  return (
    <Ventana titulo={f.id ? `${f.apellido || ''}${f.apellido && f.nombre ? ', ' : ''}${f.nombre || ''}` : 'Nuevo jugador'} sub={f.id ? 'Editar ficha' : 'Mi plantel'} ancho={760} onCerrar={cerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={handleGuardarJugador} disabled={subiendoFoto}><Icono nombre="guardar" size={15} />{subiendoFoto ? 'Subiendo la foto…' : f.id ? 'Guardar cambios' : 'Dar de alta'}</button></>}>
      <div className="pl-foto-fila">
        <Avatar j={f} grande />
        <label className="m-btn m-btn-s"><Icono nombre="camara" size={15} />{f.foto ? 'Cambiar la foto' : 'Subir una foto'}
          <input type="file" accept="image/*" hidden onChange={handleSubirFoto} disabled={subiendoFoto} />
        </label>
        {subiendoFoto && <span className="mb-mut">Subiendo…</span>}
      </div>
      <span className="m-rotulo">Identificación</span>
      <div className="pl-campos">
        <Campo rotulo="Nombre"><input className="m-input" value={f.nombre || ''} onChange={set('nombre')} placeholder="Ej: Lionel" /></Campo>
        <Campo rotulo="Apellido"><input className="m-input" value={f.apellido || ''} onChange={set('apellido')} placeholder="Ej: Messi" /></Campo>
        <Campo rotulo="Apodo (opcional)"><input className="m-input" value={f.apodo || ''} onChange={set('apodo')} placeholder="Ej: Pulga" /></Campo>
        <Campo rotulo="Dorsal" clase="pl-chico"><input type="number" className="m-input" value={f.dorsal ?? ''} onChange={set('dorsal')} /></Campo>
        <Campo rotulo="Posición"><select className="m-input" value={f.posicion || 'Ala'} onChange={set('posicion')}>{POSICIONES.map((x) => <option key={x}>{x}</option>)}</select></Campo>
        <Campo rotulo="Categoría">
          <select className="m-input" value={categoriaLibre ? OTRA : f.categoria} onChange={(e) => { if (e.target.value === OTRA) { setCategoriaLibre(true); setFormData({ ...f, categoria: '' }); } else { setCategoriaLibre(false); setFormData({ ...f, categoria: e.target.value }); } }}>
            {opcionesCategoria.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={OTRA}>+ Otra categoría…</option>
          </select>
          {categoriaLibre && <input className="m-input" autoFocus value={f.categoria} onChange={set('categoria')} placeholder="Nombre de la categoría nueva" />}
        </Campo>
        <Campo rotulo="Pierna hábil"><select className="m-input" value={f.pierna || 'Diestro'} onChange={set('pierna')}>{PIERNAS.map((x) => <option key={x}>{x}</option>)}</select></Campo>
      </div>
      <span className="m-rotulo">Ficha médica y física</span>
      <div className="pl-campos">
        <Campo rotulo="Nacimiento"><input type="date" className="m-input" value={f.fechanac || ''} onChange={set('fechanac')} /></Campo>
        <Campo rotulo="DNI"><input type="number" className="m-input" value={f.dni || ''} onChange={set('dni')} placeholder="Sin puntos" /></Campo>
        <Campo rotulo="Peso (kg)"><input type="number" step="0.1" className="m-input" value={f.peso || ''} onChange={set('peso')} /></Campo>
        <Campo rotulo="Altura (cm)"><input type="number" className="m-input" value={f.altura || ''} onChange={set('altura')} /></Campo>
        <Campo rotulo="Grupo sanguíneo"><input className="m-input" value={f.grupo_sanguineo || ''} onChange={set('grupo_sanguineo')} placeholder="Ej: 0+" /></Campo>
        <Campo rotulo="Obra social"><input className="m-input" value={f.obra_social || ''} onChange={set('obra_social')} placeholder="Ej: OSDE" /></Campo>
        <Campo rotulo="Vence el apto físico"><input type="date" className="m-input" value={f.vencimiento_apto || ''} onChange={set('vencimiento_apto')} /></Campo>
      </div>
      <span className="m-rotulo">Contacto e indumentaria</span>
      <div className="pl-campos">
        <Campo rotulo="Teléfono"><input type="tel" className="m-input" value={f.contacto || ''} onChange={set('contacto')} placeholder="Ej: 11 5555-5555" /></Campo>
        <Campo rotulo="Contacto de emergencia"><input className="m-input" value={f.contacto_emergencia || ''} onChange={set('contacto_emergencia')} placeholder="Nombre y teléfono" /></Campo>
        <Campo rotulo="Talle de ropa"><input className="m-input" value={f.talla_ropa || ''} onChange={set('talla_ropa')} placeholder="M / L / XL" /></Campo>
        <Campo rotulo="Calzado"><input type="number" className="m-input" value={f.talla_calzado || ''} onChange={set('talla_calzado')} /></Campo>
      </div>
      {!f.id && <span className="ct-ayuda">Al darlo de alta se genera su PIN para el kiosco.</span>}
    </Ventana>
  );
}

function Baja({ v }) {
  const { jugadores, bajaEnCurso, setBajaEnCurso, motivoBaja, setMotivoBaja, confirmarBaja } = v;
  const j = jugadores.find((x) => x.id === bajaEnCurso);
  if (!j) return null;
  const cerrar = () => setBajaEnCurso(null);
  return (
    <Ventana titulo={`Dar de baja a ${nombreDe(j)}`} sub="Mi plantel" onCerrar={cerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={() => confirmarBaja(j.id)}><Icono nombre="pausa" size={15} />Confirmar baja</button></>}>
      <span className="ct-ayuda">Sale del plantel y de las listas del día a día (lista, convocatorias, wellness). Sus goles, minutos y tarjetas siguen contando en los resúmenes. Se puede reincorporar cuando quieras.</span>
      <Campo rotulo="Motivo (opcional)"><input className="m-input" autoFocus maxLength={120} value={motivoBaja} onChange={(e) => setMotivoBaja(e.target.value)} placeholder="Ej: se fue a otro club / dejó de venir" onKeyDown={(e) => { if (e.key === 'Enter') confirmarBaja(j.id); }} /></Campo>
    </Ventana>
  );
}

// ─────────────────────────── PANTALLA ───────────────────────────
const ORDENES = [['dorsal', 'Dorsal'], ['nombre', 'Apellido'], ['posicion', 'Posición'], ['categoria', 'Categoría']];

export default function PlantelModerno({ v }) {
  const {
    jugadores, jugadoresOrdenados, busqueda, setBusqueda, categoriasExistentes, filtroCategoria, setFiltroCategoria, verBajas, setVerBajas,
    cantidadBajas, abrirNuevo, setJugadorSeleccionado, jugadorSeleccionado, enviarPorWhatsApp, copiarPinIndividual, copiarTodosLosPINs,
    copiarTodosSeparados, puedeAdministrar, bajarPlanilla, bajandoPlanilla, setMostrarPlanilla, solicitudes, setVerSolicitudes, bajaEnCurso,
    mostrarModalAlta, ordenColumna, ordenAscendente, manejarOrden,
  } = v;
  const [menu, setMenu] = useState(false);
  const activos = jugadores.filter(estaActivo);
  const cuenta = (c) => (c === 'Todas' ? activos.length : activos.filter((j) => j.categoria === c).length);
  const aptosMal = jugadoresOrdenados.filter((j) => ['vencido', 'vence'].includes(estadoApto(j.vencimiento_apto).id)).length;

  return (
    <div className="pl">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · {activos.length} jugadores{cantidadBajas ? ` · ${cantidadBajas} de baja` : ''}</div>
          <h1 className="m-titulo m-titulo-punto">{verBajas ? 'Dados de baja' : 'Mi plantel'}</h1>
        </div>
        <div className="cf-cab-acciones">
          <div className="pl-menu-ancla">
            <button type="button" className="m-btn m-btn-s" aria-expanded={menu} onClick={() => setMenu((x) => !x)}><Icono nombre="celular" size={16} />Kiosco y planilla<Icono nombre="expandir" size={13} /></button>
            {menu && (
              <div className="pl-menu" onMouseLeave={() => setMenu(false)}>
                <button type="button" onClick={() => { copiarTodosSeparados(); setMenu(false); }}><Icono nombre="whatsapp" size={15} /><span><b>Mensajes para cada jugador</b><small>Un mensaje de acceso por jugador, para mandarle a cada uno el suyo.</small></span></button>
                <button type="button" onClick={() => { copiarTodosLosPINs(); setMenu(false); }}><Icono nombre="lista" size={15} /><span><b>Lista de PINes (staff)</b><small>Todos los PINes juntos. No la reenvíes a los jugadores.</small></span></button>
                {puedeAdministrar && <>
                  <button type="button" disabled={bajandoPlanilla} onClick={() => { bajarPlanilla(); setMenu(false); }}><Icono nombre="descargar" size={15} /><span><b>{bajandoPlanilla ? 'Generando…' : 'Bajar la planilla'}</b><small>El plantel activo en Excel.</small></span></button>
                  <button type="button" onClick={() => { setMostrarPlanilla(true); setMenu(false); }}><Icono nombre="subir" size={15} /><span><b>Subir una planilla</b><small>Alta o actualización de muchos jugadores juntos.</small></span></button>
                </>}
              </div>
            )}
          </div>
          <button type="button" className="m-btn m-btn-p" onClick={abrirNuevo}><Icono nombre="agregar" size={16} />Nuevo jugador</button>
        </div>
      </div>

      {puedeAdministrar && solicitudes.length > 0 && (
        <button type="button" className="m-card pl-solicitudes" onClick={() => setVerSolicitudes(true)}>
          <Icono nombre="nota" size={18} /><span><b>{solicitudes.length} {solicitudes.length === 1 ? 'jugador pidió' : 'jugadores pidieron'} corregir sus datos</b><small>Desde "Mis datos" del kiosco.</small></span><span className="pl-revisar">Revisar<Icono nombre="siguientePag" size={14} /></span>
        </button>
      )}

      <div className="m-card pl-barra">
        <div className="pl-busqueda">
          <Icono nombre="buscar" size={16} />
          <input type="search" className="m-input" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre, apellido o apodo" aria-label="Buscar jugador" />
          <select className="m-input pl-orden" aria-label="Ordenar" value={ordenColumna} onChange={(e) => manejarOrden(e.target.value)}>
            {ORDENES.map(([k, t]) => <option key={k} value={k}>Por {t.toLowerCase()}</option>)}
          </select>
          <button type="button" className="tn-ico" aria-label={ordenAscendente ? 'Orden ascendente' : 'Orden descendente'} onClick={() => manejarOrden(ordenColumna)}><Icono nombre={ordenAscendente ? 'contraer' : 'expandir'} size={16} /></button>
        </div>
        <div className="bt-chips" role="group" aria-label="Categoría">
          {categoriasExistentes.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={filtroCategoria === c} onClick={() => setFiltroCategoria(c)}>{c}<small>{cuenta(c)}</small></button>)}
          {(cantidadBajas > 0 || verBajas) && <button type="button" className={verBajas ? 'mc-chip pl-chip-bajas activo' : 'mc-chip pl-chip-bajas'} aria-pressed={verBajas} onClick={() => setVerBajas((x) => !x)}><Icono nombre={verBajas ? 'volver' : 'pausa'} size={13} />{verBajas ? 'Volver al plantel' : 'Dados de baja'}<small>{cantidadBajas}</small></button>}
        </div>
      </div>

      {!verBajas && aptosMal > 0 && <span className="ct-ayuda pl-aviso-apto"><Icono nombre="aviso" size={13} /> {aptosMal} {aptosMal === 1 ? 'jugador tiene' : 'jugadores tienen'} el apto vencido o por vencer en los próximos 30 días.</span>}

      {jugadoresOrdenados.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />{busqueda ? `Nadie coincide con "${busqueda}".` : verBajas ? 'No hay jugadores dados de baja.' : 'No hay jugadores en esta categoría.'}</div> : (
        <div className="pl-grilla">
          {jugadoresOrdenados.map((j) => {
            const apto = estadoApto(j.vencimiento_apto);
            const edad = edadDe(j.fechanac);
            return (
              <div key={j.id} className={estaActivo(j) ? 'pl-carta' : 'pl-carta baja'}>
                <button type="button" className="pl-carta-btn" onClick={() => setJugadorSeleccionado(j)}>
                  <span className="pl-carta-cab"><Avatar j={j} /><span className="pl-dorsal">{j.dorsal ?? '–'}</span></span>
                  <b className="pl-nombre">{j.apellido || j.nombre}</b>
                  <span className="pl-sub">{[j.apellido && j.nombre, j.apodo && `"${j.apodo}"`].filter(Boolean).join(' ')}</span>
                  <span className="pl-tags">
                    {j.posicion && <span className="pl-tag">{j.posicion}</span>}
                    {filtroCategoria === 'Todas' && j.categoria && <span className="pl-tag">{j.categoria}</span>}
                    {edad != null && <span className="pl-tag">{edad} años</span>}
                  </span>
                  {!estaActivo(j) ? <span className="pl-apto vence chico"><Icono nombre="pausa" size={12} />{textoBaja(j)}</span>
                    : apto.id !== 'ok' && <span className={`pl-apto ${apto.id} chico`}><Icono nombre="aviso" size={12} />{apto.id === 'sin' ? 'Sin apto' : apto.id === 'vencido' ? 'Apto vencido' : apto.txt}</span>}
                </button>
                <span className="pl-carta-acc">
                  <button type="button" className="tn-ico pl-wa-ico" aria-label={`Mandar el acceso a ${j.nombre} por WhatsApp`} title="Mandar el acceso al kiosco por WhatsApp" onClick={() => enviarPorWhatsApp(j)}><Icono nombre="whatsapp" size={16} /></button>
                  <button type="button" className="tn-ico" aria-label={`Copiar el acceso de ${j.nombre}`} title="Copiar el mensaje de acceso" onClick={() => copiarPinIndividual(j)}><Icono nombre="copiar" size={16} /></button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {jugadorSeleccionado && <Ficha v={v} />}
      {mostrarModalAlta && <Formulario v={v} />}
      {bajaEnCurso && <Baja v={v} />}
    </div>
  );
}
