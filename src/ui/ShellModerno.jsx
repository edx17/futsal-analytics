import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { Icono } from '../iconos';
import Marca from './Marca';
import Campanita from '../components/Campanita';
import AvisoSuscripcion from './AvisoSuscripcion';
import AvisosSuperuser from '../components/AvisosSuperuser';
import PrimeraVez from './PrimeraVez';
import SelectorRama from '../components/club/SelectorRama';
import SelectorCategoria from './SelectorCategoria';
import Personalizar from './Personalizar';
import { menuPara, seccionesPara, buscarSecciones, esActiva, INICIO, RUTAS_CON_CATEGORIA } from './navegacion';
import { cambiarInterfaz } from './interfaz';
import { VistaModerna, VistaEnPrueba } from './vista';
import { useRama, useCategoriaElegida } from '../club/useConfigClub';
import './moderna.css';
import './pantallas.css';

/* EL ARMAZÓN DE LA INTERFAZ MODERNA: barra lateral, encabezado del club y
 * navegación del celular. Envuelve las mismas rutas de siempre (children).
 * Sólo cambia la forma: rutas, permisos y datos son los de App.jsx.
 */

const ROTULO_ROL = { superuser: 'Superusuario', manager: 'Manager', admin: 'Administración', ct: 'Cuerpo técnico', tesorero: 'Tesorería', jugador: 'Jugador' };
const leerLista = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const guardarLista = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin storage */ } };
const inicialesDe = (nombre = '') => String(nombre).split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(w)).map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'VC';

/* Una sección del menú (con la estrella de favoritos). */
function ItemNav({ s, nav, conEstrella = true }) {
  const { chica, pathname, favs, alternarFav, onIr } = nav;
  const fav = favs.includes(s.id);
  return (
    <NavLink to={s.ruta} onClick={onIr} title={chica ? s.nombre : undefined}
      className={() => `m-item${esActiva(s, pathname) ? ' activo' : ''}`}>
      <Icono nombre={s.icono} size={20} />
      {!chica && <span className="m-item-texto">{s.nombre}</span>}
      {!chica && conEstrella && s.id !== 'inicio' && (
        <button type="button" className={`m-estrella${fav ? ' si' : ''}`} aria-label={fav ? `Sacar ${s.nombre} de favoritos` : `Agregar ${s.nombre} a favoritos`}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); alternarFav(s.id); }}>
          <Icono nombre="estrella" size={15} relleno={fav ? 'propio' : undefined} />
        </button>
      )}
    </NavLink>
  );
}

/* ── Barra lateral ─────────────────────────────────────────────────────── */
function Lateral({ permisos, perfilId, chica = false, flotante = false, onChica, onSalir, onManual, onIr, modo }) {
  const { pathname } = useLocation();
  const grupos = useMemo(() => menuPara(permisos), [permisos]);
  const secciones = useMemo(() => seccionesPara(permisos), [permisos]);
  const [busca, setBusca] = useState('');
  const [favs, setFavs] = useState(() => leerLista(`nav_favs_${perfilId}`));
  const [recientes] = useState(() => leerLista(`nav_recientes_${perfilId}`));
  const grupoActivo = grupos.find((g) => g.items.some((i) => esActiva(i, pathname)))?.id;
  // El grupo de la sección activa está abierto, salvo que lo cierres a mano.
  const [abiertos, setAbiertos] = useState(() => new Set());
  const [cerrados, setCerrados] = useState(() => new Set());
  const estaAbierto = (id) => abiertos.has(id) || (id === grupoActivo && !cerrados.has(id));
  const alternarGrupo = (id) => {
    if (chica) { onChica(false); setAbiertos((x) => new Set([...x, id])); setCerrados((x) => { const n = new Set(x); n.delete(id); return n; }); return; }
    const abierto = estaAbierto(id);
    setAbiertos((x) => { const n = new Set(x); if (abierto) n.delete(id); else n.add(id); return n; });
    setCerrados((x) => { const n = new Set(x); if (abierto) n.add(id); else n.delete(id); return n; });
  };
  const buscador = useRef(null);
  // ⌘K / Ctrl+K: a la búsqueda.
  useEffect(() => {
    const f = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (chica) onChica?.(false); setTimeout(() => buscador.current?.focus(), 30); } };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [chica, onChica]);

  const alternarFav = (id) => setFavs((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id]; guardarLista(`nav_favs_${perfilId}`, n); return n; });
  const porId = new Map(secciones.map((s) => [s.id, s]));
  const encontrados = buscarSecciones(secciones, busca);
  const favoritos = favs.map((id) => porId.get(id)).filter(Boolean);
  const nav = { chica, pathname, favs, alternarFav, onIr };
  const ultimos = recientes.map((id) => porId.get(id)).filter((s) => s && !favs.includes(s.id)).slice(0, 4);

  return (
    <aside className={`m-lateral${chica ? ' chica' : ''}${flotante ? ' flotante' : ''}`}>
      <div className="m-lateral-cabeza">
        {!chica && <Marca variante={modo === 'claro' ? 'claro' : 'oscuro'} />}
        {onChica && (
          <button type="button" className="m-icono-btn" style={{ width: 36, height: 36, background: 'transparent', border: 'none' }}
            aria-label={flotante ? 'Dejar la barra abierta' : chica ? 'Abrir la barra' : 'Achicar la barra'} title={flotante ? 'Dejar la barra abierta' : undefined}
            onClick={() => onChica(flotante ? false : !chica)}>
            <Icono nombre={chica || flotante ? 'barraCerrada' : 'barraAbierta'} size={18} />
          </button>
        )}
      </div>

      {chica ? (
        <button type="button" className="m-icono-btn" style={{ alignSelf: 'center' }} aria-label="Buscar sección" onClick={() => { onChica(false); setTimeout(() => buscador.current?.focus(), 30); }}>
          <Icono nombre="buscar" size={18} />
        </button>
      ) : (
        <label className="m-buscar">
          <Icono nombre="buscar" size={16} />
          <input ref={buscador} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar sección…" aria-label="Buscar sección" />
          <kbd>⌘K</kbd>
        </label>
      )}

      <nav className="m-nav" aria-label="Secciones">
        {busca.trim() ? (
          encontrados.length ? encontrados.map((s) => <ItemNav nav={nav} key={s.id} s={s} />)
            : <div className="m-rotulo" style={{ padding: 10, textTransform: 'none', letterSpacing: 0 }}>No hay secciones con "{busca}".</div>
        ) : (
          <>
            <ItemNav nav={nav} s={{ ...INICIO, nombre: secciones[0].nombre }} conEstrella={false} />
            {!chica && favoritos.length > 0 && <div className="m-rotulo m-nav-seccion">Favoritos</div>}
            {!chica && favoritos.map((s) => <ItemNav nav={nav} key={`f-${s.id}`} s={s} />)}
            {!chica && ultimos.length > 0 && <div className="m-rotulo m-nav-seccion">Recientes</div>}
            {!chica && ultimos.map((s) => <ItemNav nav={nav} key={`r-${s.id}`} s={s} />)}
            {!chica && <div className="m-rotulo m-nav-seccion">Secciones</div>}
            {grupos.map((g) => (g.suelto ? <ItemNav nav={nav} key={g.id} s={g.items[0]} /> : (
              <div key={g.id}>
                <button type="button" className={`m-grupo${g.id === grupoActivo ? ' tiene-activo' : ''}`} aria-expanded={!chica && estaAbierto(g.id)} title={chica ? g.nombre : undefined}
                  onClick={() => alternarGrupo(g.id)}>
                  <Icono nombre={g.icono} size={chica ? 20 : 16} />
                  {!chica && <span>{g.nombre}</span>}
                  {!chica && <Icono nombre="grupoCerrado" size={14} className="m-flecha" />}
                </button>
                {!chica && estaAbierto(g.id) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 8 }}>
                    {g.items.map((i) => <ItemNav nav={nav} key={i.id} s={i} />)}
                  </div>
                )}
              </div>
            )))}
          </>
        )}
      </nav>

      <div className="m-lateral-pie">
        {permisos.esSuperUser && (
          <button type="button" className="m-item" onClick={() => cambiarInterfaz(false)} title={chica ? 'Volver a la interfaz de siempre' : undefined}>
            <Icono nombre="volver" size={20} />{!chica && <span className="m-item-texto">Interfaz de siempre</span>}
          </button>
        )}
        <button type="button" className="m-item" onClick={onManual} title={chica ? 'Manual de uso' : undefined}>
          <Icono nombre="manual" size={20} />{!chica && <span className="m-item-texto">Manual de uso</span>}
        </button>
        <button type="button" className="m-item m-salir" onClick={onSalir} title={chica ? 'Cerrar sesión' : undefined}>
          <Icono nombre="cerrarSesion" size={20} />{!chica && <span className="m-item-texto">Cerrar sesión</span>}
        </button>
      </div>
    </aside>
  );
}

/* El escudo guardado del club, en forma de escudo; si no hay o no carga, las iniciales. */
export function EscudoClub({ url, nombre, chico = false, neutro = false }) {
  const [fallo, setFallo] = useState(false);
  return (
    /* Con escudo cargado se ve la imagen sola, sin forma ni fondo detrás;
       sin escudo (o si no carga), las iniciales en la forma de escudo. */
    <div className={url && !fallo ? 'm-escudo m-escudo-img' : neutro ? 'm-escudo m-escudo-rival' : 'm-escudo'} aria-hidden="true" style={chico ? { width: 40, height: 44, fontSize: 12 } : undefined}>
      {url && !fallo ? <img src={url} alt="" onError={() => setFallo(true)} /> : inicialesDe(nombre)}
    </div>
  );
}

/* ── Encabezado del club ───────────────────────────────────────────────── */
function Encabezado({ perfil, permisos, clubId, onPersonalizar, esMovil }) {
  const { pathname } = useLocation();
  const conCategoria = RUTAS_CON_CATEGORIA.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const club = perfil?.clubes || {};
  const nombre = localStorage.getItem('mi_club') || club.nombre || (permisos.esSuperUser ? 'Vista global' : '');
  const escudo = localStorage.getItem('escudo_url') || club.escudo_url || '';
  const [clubes, setClubes] = useState([]);
  const [qr, setQr] = useState(false);
  const [opciones, setOpciones] = useState(false);
  const [rama] = useRama();
  const [categoria] = useCategoriaElegida();

  useEffect(() => {
    if (!permisos.esSuperUser) return undefined;
    let vivo = true;
    supabase.from('clubes').select('id, nombre, escudo_url').order('nombre').then(({ data }) => { if (vivo) setClubes(data || []); });
    return () => { vivo = false; };
  }, [permisos.esSuperUser]);

  // Igual que el selector de club del Inicio de siempre; se recarga para que toda la app tome el club nuevo.
  const cambiarClub = (id) => {
    if (!id) ['club_id', 'mi_club', 'escudo_url'].forEach((k) => localStorage.removeItem(k));
    else {
      const c = clubes.find((x) => x.id === id); if (!c) return;
      localStorage.setItem('club_id', id); localStorage.setItem('mi_club', c.nombre);
      if (c.escudo_url) localStorage.setItem('escudo_url', c.escudo_url); else localStorage.removeItem('escudo_url');
    }
    localStorage.setItem('dash_categoria', '');
    window.location.reload();
  };

  const verQr = ['superuser', 'manager', 'admin'].includes(permisos.rolActual) && clubId;
  const linkKiosco = `${window.location.origin}/kiosco?club=${clubId}`;

  const qrModal = (
    <>
      {qr && (
        <>
          <div className="m-velo" onClick={() => setQr(false)} />
          <div role="dialog" aria-label="QR del kiosco" className="m-card" style={{ position: 'fixed', zIndex: 1011, top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 'min(92vw, 340px)', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="m-rotulo">Acceso de jugadores</div>
            <img src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(linkKiosco)}`} alt="QR del kiosco" style={{ width: 250, height: 250, alignSelf: 'center', borderRadius: 12, background: '#fff', padding: 8 }} />
            <div style={{ fontSize: 13, color: 'var(--mut)', wordBreak: 'break-all' }}>{linkKiosco}</div>
            <button type="button" className="m-btn m-btn-s" onClick={() => setQr(false)}>Cerrar</button>
          </div>
        </>
      )}
    </>
  );

  const selectorClub = permisos.esSuperUser && (
    <select className="m-input" value={clubId || ''} onChange={(e) => cambiarClub(e.target.value)} aria-label="Club" style={{ maxWidth: esMovil ? '100%' : 210 }}>
      <option value="">Vista global (todos)</option>
      {clubes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
    </select>
  );
  const campanita = (
    <>
      {permisos.esSuperUser && <AvisosSuperuser />}
      {clubId && !permisos.esJugador && <div className="m-campanita"><Campanita clubId={clubId} misCategorias={perfil?.categorias_asignadas || []} perfilId={perfil?.id} /></div>}
    </>
  );

  /* CELULAR: una sola fila (escudo, club, campanita y un botón con lo que
     está filtrado). Rama, categoría, club, QR y Personalizar van en una
     hoja que sube desde abajo: entran cómodos y no tapan la pantalla. */
  if (esMovil) {
    const resumen = [rama ? (rama === 'Masculino' ? 'Masc' : rama === 'Femenino' ? 'Fem' : rama) : null, conCategoria && clubId ? (categoria || 'Todas') : null].filter(Boolean).join(' · ');
    return (
      <header className="m-enc m-enc-movil">
        <EscudoClub url={escudo} nombre={nombre} chico />
        <div className="m-enc-movil-txt">
          <div className="m-rotulo" style={{ color: 'var(--pt)' }}>{ROTULO_ROL[permisos.rolActual] || permisos.rolActual}</div>
          <div className="m-enc-nombre">{nombre}</div>
        </div>
        {campanita}
        {(!permisos.esJugador || verQr) && (
          <button type="button" className="m-filtro-btn" aria-label={`Filtros y opciones${resumen ? `: ${resumen}` : ''}`} onClick={() => setOpciones(true)}>
            <Icono nombre="ajustes" size={18} />{resumen && <span>{resumen}</span>}
          </button>
        )}
        {opciones && (
          <>
            <div className="m-velo" onClick={() => setOpciones(false)} />
            <div className="m-hoja m-hoja-arriba" role="dialog" aria-label="Filtros y opciones">
              <div className="m-hoja-tit"><span className="m-rotulo">Filtros y opciones</span>
                <button type="button" className="m-icono-btn" aria-label="Cerrar" onClick={() => setOpciones(false)}><Icono nombre="cerrar" size={18} /></button></div>
              {!permisos.esJugador && <SelectorRama moderno style={{ width: '100%' }} />}
              {!permisos.esJugador && clubId && conCategoria && <SelectorCategoria asignadas={perfil?.categorias_asignadas || []} />}
              {selectorClub}
              <div className="m-hoja-botones">
                {verQr && <button type="button" className="m-btn m-btn-p" onClick={() => { setOpciones(false); setQr(true); }}><Icono nombre="qr" size={16} relleno="propio" />QR kiosco</button>}
                {!permisos.esJugador && <button type="button" className="m-btn m-btn-s" onClick={() => { setOpciones(false); onPersonalizar(); }}><Icono nombre="personalizar" size={16} />Personalizar</button>}
              </div>
            </div>
          </>
        )}
        {qrModal}
      </header>
    );
  }

  return (
    <header className="m-enc">
      <div className="m-enc-club">
        <EscudoClub url={escudo} nombre={nombre} />
        <div style={{ minWidth: 0 }}>
          <div className="m-rotulo" style={{ color: 'var(--pt)' }}>{ROTULO_ROL[permisos.rolActual] || permisos.rolActual}</div>
          <div className="m-enc-nombre">{nombre}</div>
        </div>
      </div>
      <div className="m-enc-acciones">
        {!permisos.esJugador && <SelectorRama moderno />}
        {!permisos.esJugador && clubId && conCategoria && <SelectorCategoria asignadas={perfil?.categorias_asignadas || []} />}
        {selectorClub}
        {campanita}
        {verQr && <button type="button" className="m-btn m-btn-p" onClick={() => setQr(true)}><Icono nombre="qr" size={16} relleno="propio" />QR kiosco</button>}
        {!permisos.esJugador && <button type="button" className="m-btn m-btn-s" onClick={onPersonalizar}><Icono nombre="personalizar" size={16} />Personalizar</button>}
      </div>
      {qrModal}
    </header>
  );
}

/* ── Navegación del celular ────────────────────────────────────────────── */
function NavMovil({ permisos, acciones, onMenu, menuAbierto }) {
  const navigate = useNavigate();
  const [mas, setMas] = useState(false);
  const clase = ({ isActive }) => (isActive ? 'activo' : '');
  const puedeAnotar = ['superuser', 'manager', 'admin', 'ct'].includes(permisos.rolActual);
  return (
    <>
      <nav className="m-navmovil" aria-label="Navegación">
        <NavLink to="/inicio" className={clase}><Icono nombre="inicio" size={22} />Inicio</NavLink>
        {permisos.puedeVerDeportivo && !permisos.esJugador
          ? <NavLink to="/microciclo" className={clase}><Icono nombre="hoy" size={22} />Hoy</NavLink>
          : <span style={{ flex: 1 }} />}
        <button type="button" className="m-mas" aria-label={mas ? 'Cerrar acciones' : 'Acciones rápidas'} onClick={() => setMas((x) => !x)}>
          <Icono nombre={mas ? 'cerrar' : 'agregar'} size={24} />
        </button>
        <NavLink to="/resumen" className={clase}><Icono nombre="analisis" size={22} />Stats</NavLink>
        <button type="button" className={menuAbierto ? 'activo' : ''} onClick={onMenu}><Icono nombre="menu" size={22} />Menú</button>
      </nav>
      {mas && (
        <>
          <div className="m-velo" onClick={() => setMas(false)} />
          <div className="m-hoja" role="dialog" aria-label="Acciones rápidas">
            <div className="m-rotulo" style={{ textAlign: 'center' }}>Acciones rápidas</div>
            {puedeAnotar && (
              <button type="button" className="m-btn m-btn-q" style={{ justifyContent: 'flex-start' }} onClick={() => { setMas(false); window.dispatchEvent(new Event('anotador:abrir')); }}>
                <Icono nombre="nota" size={18} relleno="propio" />Anotar
              </button>
            )}
            {acciones.map((a) => (
              <button key={a.id} type="button" className="m-btn m-btn-s" style={{ justifyContent: 'flex-start' }} onClick={() => { setMas(false); navigate(a.path); }}>
                <Icono nombre={a.icon} size={18} />{a.label}
              </button>
            ))}
            {!acciones.length && !puedeAnotar && <div style={{ color: 'var(--mut)', textAlign: 'center', fontSize: 14 }}>No tenés atajos activos.</div>}
          </div>
        </>
      )}
    </>
  );
}

/* ── El armazón ────────────────────────────────────────────────────────── */
export default function ShellModerno({ perfil, permisos, esMovil, esHerramienta, acciones, onSalir, onManual, tema, children }) {
  const { pathname } = useLocation();
  const clubId = localStorage.getItem('club_id') || perfil?.club_id || '';
  const perfilId = perfil?.id || 'anon';
  const [chica, setChica] = useState(() => localStorage.getItem('m_barra_chica') === '1');
  const [cajon, setCajon] = useState(false);
  const [personalizar, setPersonalizar] = useState(false);

  const cambiarChica = (v) => { setChica(v); try { localStorage.setItem('m_barra_chica', v ? '1' : '0'); } catch { /* */ } };

  // Recientes: la ruta que se visita (las secciones del menú).
  useEffect(() => {
    const seccion = seccionesPara(permisos).find((s) => s.id !== 'inicio' && esActiva(s, pathname));
    if (!seccion) return;
    const k = `nav_recientes_${perfilId}`;
    guardarLista(k, [seccion.id, ...leerLista(k).filter((x) => x !== seccion.id)].slice(0, 8));
  }, [pathname, permisos, perfilId]);

  // Las pantallas con position:fixed (creador táctico) usan estas variables para ubicarse.
  useEffect(() => {
    const raiz = document.documentElement.style;
    raiz.setProperty('--vc-barra', esMovil ? '0px' : (chica ? '76px' : '272px'));
    raiz.setProperty('--vc-barra-abajo', esMovil ? 'calc(68px + env(safe-area-inset-bottom, 0px))' : '0px');
    raiz.setProperty('--vc-seguro-abajo', esMovil ? '6px' : 'env(safe-area-inset-bottom, 12px)');
  }, [esMovil, chica]);

  /* BARRA QUE SE REPLIEGA SOLA (compu): al entrar a una pantalla desde la
     barra, queda en íconos para no molestar. Con el mouse encima se asoma
     entera, flotando sobre la pantalla (no corre el contenido), y se vuelve a
     replegar al salir. La flechita de arriba la deja abierta hasta la próxima
     vez que se entre a una pantalla. */
  const [asomada, setAsomada] = useState(false);
  const demora = useRef(null);
  const asomar = () => { if (!chica) return; clearTimeout(demora.current); demora.current = setTimeout(() => setAsomada(true), 160); };
  const esconder = () => { clearTimeout(demora.current); setAsomada(false); };
  const lateral = (enCajon) => (
    <Lateral permisos={permisos} perfilId={perfilId} chica={!enCajon && chica && !asomada} flotante={!enCajon && chica && asomada}
      onChica={enCajon ? null : (v) => { esconder(); cambiarChica(v); }}
      onSalir={onSalir} onManual={() => { setCajon(false); onManual(); }}
      onIr={() => { setCajon(false); if (!enCajon) { esconder(); cambiarChica(true); } }} modo={tema.modo} />
  );

  return (
    <div className="m-shell">
      {!esMovil && <div className={`m-lateral-hueco${chica ? ' chica' : ''}`} onMouseEnter={asomar} onMouseLeave={esconder}>{lateral(false)}</div>}
      <div className="m-principal">
        <div className="m-scroll">
          {!(esHerramienta && !esMovil) && (
            <Encabezado perfil={perfil} permisos={permisos} clubId={clubId} esMovil={esMovil} onPersonalizar={() => setPersonalizar(true)} />
          )}
          {!esHerramienta && <AvisoSuscripcion club={perfil?.clubes} rol={permisos.rolActual} esSuperUser={permisos.esSuperUser} />}
          <main className={`m-contenido${esHerramienta && !esMovil ? ' herramienta' : ''}`}><VistaModerna.Provider value><VistaEnPrueba.Provider value={!!permisos.esSuperUser}>{children}</VistaEnPrueba.Provider></VistaModerna.Provider></main>
        </div>
      </div>

      {esMovil && (
        <>
          <NavMovil permisos={permisos} acciones={acciones} onMenu={() => setCajon((x) => !x)} menuAbierto={cajon} />
          {cajon && <div className="m-velo" onClick={() => setCajon(false)} />}
          <div className={`m-cajon${cajon ? ' abierto' : ''}`} aria-hidden={!cajon}>{lateral(true)}</div>
        </>
      )}

      {!permisos.esJugador && <PrimeraVez perfil={perfil} esMovil={esMovil} />}
      {personalizar && <Personalizar perfil={perfil} permisos={permisos} clubId={clubId} tema={tema} onCerrar={() => setPersonalizar(false)} />}
    </div>
  );
}
