import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { estaActivo, textoBaja } from '../../utils/plantelActivo';
import TutoresJugador from '../../components/TutoresJugador';
import { pasesPorEdad, temporadaSugerida } from '../../club/configClub';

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

// ─────────────────────────── PASE DE CATEGORÍA ───────────────────────────
/* Dos maneras: por edad (los que en la temporada ya no entran en su
   categoría, según el «hasta X años» de Config. de club) o a mano (tildás a
   varios y elegís adónde van). Nada cambia hasta que confirmás. */
const filaPase = { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--s2)', cursor: 'pointer' };
const tilde = { width: 18, height: 18, flex: 'none', margin: 0, accentColor: 'var(--ok)' };
function Pase({ v, onCerrar }) {
  const { jugadores, configClub, categoriasClub = [], pasarCategoria } = v;
  const activos = jugadores.filter(estaActivo);
  const [modo, setModo] = useState('edad');
  const [temporada, setTemporada] = useState(temporadaSugerida());
  const [fuera, setFuera] = useState(() => new Set());
  const [desde, setDesde] = useState('');
  const [elegidos, setElegidos] = useState(() => new Set());
  const [destino, setDestino] = useState('');
  const [guardando, setGuardando] = useState(false);
  const alternar = (set, setter, id) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); setter(n); };

  const conEdad = (configClub?.categorias || []).some((c) => c.activa && Number(c.edad_max) > 0);
  const pases = pasesPorEdad(activos, configClub, temporada);
  const aPasar = pases.filter((p) => !fuera.has(String(p.jugador.id)));
  const catsConJug = [...new Set(activos.map((j) => j.categoria).filter(Boolean))];
  const lista = activos.filter((j) => !desde || j.categoria === desde)
    .sort((a, b) => nombreDe(a).localeCompare(nombreDe(b)));
  const manos = lista.filter((j) => elegidos.has(String(j.id)));
  const destinos = [...new Set([...categoriasClub, ...catsConJug])];

  const confirmar = async () => {
    const cambios = modo === 'edad' ? aPasar.map((p) => ({ id: p.jugador.id, categoria: p.a }))
      : manos.filter((j) => j.categoria !== destino).map((j) => ({ id: j.id, categoria: destino }));
    if (!cambios.length) return;
    setGuardando(true);
    const ok = await pasarCategoria(cambios);
    setGuardando(false);
    if (ok) onCerrar();
  };
  const n = modo === 'edad' ? aPasar.length : (destino ? manos.filter((j) => j.categoria !== destino).length : 0);

  return (
    <Ventana titulo="Pasar de categoría" sub="Mi plantel" onCerrar={onCerrar} ancho={620}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" disabled={!n || guardando} onClick={confirmar}>
          <Icono nombre={guardando ? 'cargando' : 'subirFlecha'} size={15} girar={guardando} />{n ? `Pasar ${n} ${n === 1 ? 'jugador' : 'jugadores'}` : 'Pasar'}</button></>}>
      <div className="m-seg" role="group" aria-label="Cómo">
        <button type="button" aria-pressed={modo === 'edad'} onClick={() => setModo('edad')}>Por edad</button>
        <button type="button" aria-pressed={modo === 'mano'} onClick={() => setModo('mano')}>A mano</button>
      </div>
      {modo === 'edad' ? (
        !conEdad ? (
          <span className="ct-ayuda">Primero cargá hasta qué edad entra cada categoría: <b>Config. de club → Categorías</b>, el campo «hasta…» al lado de cada una (por ejemplo Cuarta: 17, Tercera: 19). Primera va sin edad.</span>
        ) : <>
          <Campo rotulo="Temporada">
            <select className="m-input" value={temporada} onChange={(e) => { setTemporada(Number(e.target.value)); setFuera(new Set()); }}>
              {[temporadaSugerida() - 1, temporadaSugerida(), temporadaSugerida() + 1].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Campo>
          <span className="ct-ayuda">La edad se cuenta como la que cumplen en {temporada}. Pasan los que ya no entran en su categoría; destildá a quien se quede.</span>
          {pases.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Nadie tiene que cambiar de categoría en {temporada}.</div> : (
            <div style={{ display: 'grid', gap: 6, maxHeight: 360, overflow: 'auto' }}>
              {pases.map((p) => {
                const id = String(p.jugador.id);
                return (
                  <label key={id} style={filaPase}>
                    <input type="checkbox" style={tilde} checked={!fuera.has(id)} onChange={() => alternar(fuera, setFuera, id)} />
                    <span style={{ flex: 1 }}><b>{nombreDe(p.jugador)}</b> <small className="mb-mut">· {p.edad} años en {temporada}</small></span>
                    <span className="pl-tag">{p.de}</span><Icono nombre="siguientePag" size={13} /><span className="pl-tag" style={{ color: 'var(--ok)' }}>{p.a}</span>
                  </label>
                );
              })}
            </div>
          )}
        </>
      ) : <>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Campo rotulo="De"><select className="m-input" value={desde} onChange={(e) => { setDesde(e.target.value); setElegidos(new Set()); }}>
            <option value="">Todas las categorías</option>{catsConJug.map((c) => <option key={c} value={c}>{c}</option>)}</select></Campo>
          <Campo rotulo="Pasar a"><select className="m-input" value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="">Elegí la categoría</option>{destinos.map((c) => <option key={c} value={c}>{c}</option>)}</select></Campo>
        </div>
        <button type="button" className="m-btn m-btn-s" style={{ alignSelf: 'flex-start', justifySelf: 'start', width: 'auto' }} onClick={() => setElegidos(manos.length === lista.length ? new Set() : new Set(lista.map((j) => String(j.id))))}>
          {manos.length === lista.length && lista.length ? 'Destildar todos' : 'Tildar todos'}</button>
        <div style={{ display: 'grid', gap: 6, maxHeight: 320, overflow: 'auto' }}>
          {lista.map((j) => {
            const id = String(j.id); const edad = edadDe(j.fechanac);
            return (
              <label key={id} style={filaPase}>
                <input type="checkbox" style={tilde} checked={elegidos.has(id)} onChange={() => alternar(elegidos, setElegidos, id)} />
                <span style={{ flex: 1 }}><b>{nombreDe(j)}</b>{edad != null && <small className="mb-mut"> · {edad} años</small>}</span>
                <span className="pl-tag">{j.categoria || 'Sin categoría'}</span>
              </label>
            );
          })}
        </div>
      </>}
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
  const [pase, setPase] = useState(false);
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
                  <button type="button" onClick={() => { setPase(true); setMenu(false); }}><Icono nombre="subirFlecha" size={15} /><span><b>Pasar de categoría</b><small>Por edad, al armar la temporada, o varios juntos a mano.</small></span></button>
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
      {pase && <Pase v={v} onCerrar={() => setPase(false)} />}
    </div>
  );
}
