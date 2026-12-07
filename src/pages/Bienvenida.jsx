import React, { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext';
import Marca from '../ui/Marca';
import { Icono } from '../iconos';
import { DIAS_TRIAL } from '../utils/planes';

/* BIENVENIDA · la primera pantalla de alguien que entró y todavía no es de
 * ningún club (por ejemplo, el que entra con Google sin haberse registrado).
 *
 * Antes veía "El club aún no está configurado. Contactá a la administración."
 * y no tenía salida. Ahora elige:
 *   · Mi club es nuevo  → crea su club y arranca la prueba al instante
 *                         (crear_club_demo; a Virtual.Club le llega el aviso).
 *   · Mi club ya la usa → le pide acceso a su club (pedir_acceso) y espera a
 *                         que el manager o la administración lo apruebe.
 *   · Soy jugador       → los jugadores entran por el kiosco con su PIN.
 */

const ROLES_CLUB = ['Entrenador / DT', 'Coordinador', 'Preparador físico', 'Dirigente / Comisión', 'Otro'];
const ROLES_PEDIDO = [['ct', 'Cuerpo técnico'], ['admin', 'Administración'], ['tesorero', 'Tesorería']];
const TAMANOS = [['dt', 'Una categoría'], ['ct', '2 o 3 categorías'], ['club', 'Todo el club']];

const iniciales = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const fechaLinda = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : '');

function Escudo({ club }) {
  return club?.escudo_url
    ? <img className="bv-escudo" src={club.escudo_url} alt="" />
    : <span className="bv-escudo bv-escudo-txt">{iniciales(club?.nombre)}</span>;
}

function Cabecera({ email, onSalir }) {
  return (
    <header className="bv-cab">
      <Marca variante={document.documentElement.getAttribute('data-fondo') === 'claro' ? 'claro' : 'oscuro'} />
      <div className="bv-cab-der">
        {email && <span className="bv-email">{email}</span>}
        <button type="button" className="m-btn m-btn-s" style={{ minHeight: 36 }} onClick={onSalir}><Icono nombre="cerrarSesion" size={15} />Salir</button>
      </div>
    </header>
  );
}

function Elegir({ nombre, onClub, onUnirse }) {
  return (
    <>
      <div className="bv-hola">
        <div className="m-rotulo">Bienvenido a Virtual.Club</div>
        <h1 className="m-titulo m-titulo-punto bv-h1">{nombre ? `Hola, ${nombre.split(' ')[0]}` : 'Hola'}</h1>
        <p className="bv-sub">Para empezar, contanos de qué club sos. Es un paso y no se repite.</p>
      </div>
      <div className="bv-caminos">
        <button type="button" className="m-card m-card-tocable bv-camino bv-camino-p" onClick={onClub}>
          <span className="bv-camino-ico"><Icono nombre="club" size={26} /></span>
          <b>Mi club es nuevo en Virtual.Club</b>
          <span>Creá tu club y probalo {DIAS_TRIAL} días gratis, con todo desbloqueado. Sin tarjeta.</span>
          <span className="bv-camino-cta">Crear mi club <Icono nombre="avanzar" size={15} /></span>
        </button>
        <button type="button" className="m-card m-card-tocable bv-camino" onClick={onUnirse}>
          <span className="bv-camino-ico"><Icono nombre="usuarios" size={26} /></span>
          <b>Mi club ya usa Virtual.Club</b>
          <span>Buscá tu club y pedí acceso. El manager o la administración de tu club te lo aprueba.</span>
          <span className="bv-camino-cta">Buscar mi club <Icono nombre="avanzar" size={15} /></span>
        </button>
      </div>
      <section className="bv-que">
        <div className="m-rotulo">Lo que vas a tener en tu club</div>
        <div className="bv-que-grilla">
          {[['citacion', 'Citación al grupo', 'Elegís a quién citar y sale el mensaje listo para WhatsApp.'],
            ['nuevoPartido', 'El partido en vivo', 'Cargás cada acción desde el celular o la tablet, con un par de toques.'],
            ['wellness', 'Wellness y enfermería', 'Cómo llega cada jugador, lesiones y altas, todo junto.'],
            ['descargar', 'Informes en PDF', 'El resumen de cada partido, explicado para el cuerpo técnico.']].map(([ico, t, d]) => (
            <div key={t} className="bv-que-item"><span className="bv-que-ico"><Icono nombre={ico} size={18} /></span><b>{t}</b><span>{d}</span></div>
          ))}
        </div>
      </section>
      <a className="m-card bv-jugador" href="/kiosco">
        <Icono nombre="celular" size={20} />
        <span><b>¿Sos jugador?</b> Los jugadores entran por el Kiosco con el PIN que les pasa su club.</span>
        <span className="bv-jugador-cta">Ir al kiosco <Icono nombre="avanzar" size={14} /></span>
      </a>
    </>
  );
}

function ClubNuevo({ nombre, onVolver, onCreado }) {
  const [f, setF] = useState({ club: '', nombre: nombre || '', rol: '', whatsapp: '', ciudad: '', tamano: 'ct' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const cambiar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const enviar = async (e) => {
    e.preventDefault();
    if (f.club.trim().length < 3) return setError('Escribí el nombre del club.');
    setEnviando(true); setError('');
    const { error: err } = await supabase.rpc('crear_club_demo', {
      p_club: f.club.trim(), p_nombre: f.nombre.trim(), p_rol: f.rol, p_whatsapp: f.whatsapp.trim(), p_ciudad: f.ciudad.trim(), p_plan_interes: f.tamano,
    });
    setEnviando(false);
    if (err) return setError(err.message?.includes('YA_TIENE_CLUB') ? 'Tu usuario ya es de un club. Volvé a entrar.' : 'No se pudo crear el club. Probá de nuevo en un rato.');
    onCreado();
  };
  return (
    <form className="m-card bv-form" onSubmit={enviar}>
      <button type="button" className="bv-volver" onClick={onVolver}><Icono nombre="volver" size={15} />Volver</button>
      <div className="m-rotulo">Club nuevo · prueba de {DIAS_TRIAL} días</div>
      <h2 className="bv-h2">Creá tu club</h2>
      <p className="bv-sub">Vas a quedar como manager: después sumás a tu cuerpo técnico y a los jugadores.</p>
      <div className="bv-campos">
        <label className="bv-campo bv-ancho"><span className="m-rotulo">Nombre del club</span>
          <input className="m-input" value={f.club} onChange={cambiar('club')} placeholder="Ej: Club Social y Deportivo del Barrio" autoFocus required minLength={3} /></label>
        <label className="bv-campo"><span className="m-rotulo">Tu nombre</span>
          <input className="m-input" value={f.nombre} onChange={cambiar('nombre')} placeholder="Nombre y apellido" required pattern=".*\S\s+\S.*" title="Tu nombre y tu apellido" /></label>
        <label className="bv-campo"><span className="m-rotulo">Tu rol en el club</span>
          <select className="m-input" value={f.rol} onChange={cambiar('rol')} required><option value="" disabled>Elegí tu rol</option>{ROLES_CLUB.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label className="bv-campo"><span className="m-rotulo">Tu WhatsApp</span>
          <input className="m-input" value={f.whatsapp} onChange={cambiar('whatsapp')} placeholder="11 5555-5555" inputMode="tel" required pattern="[\d\s\(\)\+\-]{8,}" title="Tu número de WhatsApp, con característica" /></label>
        <label className="bv-campo"><span className="m-rotulo">Ciudad</span>
          <input className="m-input" value={f.ciudad} onChange={cambiar('ciudad')} placeholder="Ej: Lomas de Zamora" required /></label>
        <div className="bv-campo bv-ancho"><span className="m-rotulo">¿Qué vas a manejar?</span>
          <div className="m-seg">{TAMANOS.map(([k, t]) => <button key={k} type="button" aria-pressed={f.tamano === k} onClick={() => setF((x) => ({ ...x, tamano: k }))}>{t}</button>)}</div></div>
      </div>
      <p className="bv-nota"><Icono nombre="ok" size={14} />Con tu WhatsApp te escribimos para ayudarte a arrancar. No lo ve nadie más.</p>
      {error && <p className="bv-error">{error}</p>}
      <button type="submit" className="m-btn m-btn-p bv-enviar" disabled={enviando}>{enviando ? 'Creando…' : `Crear mi club y empezar la prueba`}</button>
    </form>
  );
}

function Unirse({ onVolver, onPedido }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [elegido, setElegido] = useState(null);
  const [f, setF] = useState({ rol: 'ct', categoria: '', mensaje: '' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const t = q.trim();
    if (t.length < 3) return undefined;
    let vivo = true;
    const id = setTimeout(async () => {
      const { data } = await supabase.rpc('buscar_clubes', { p_q: t });
      if (vivo) setRes(data || []);
    }, 250);
    return () => { vivo = false; clearTimeout(id); };
  }, [q]);
  const lista = q.trim().length < 3 ? null : res;
  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true); setError('');
    const { error: err } = await supabase.rpc('pedir_acceso', { p_club_id: elegido.id, p_rol: f.rol, p_categoria: f.categoria.trim(), p_mensaje: f.mensaje.trim() });
    setEnviando(false);
    if (err) return setError('No se pudo mandar el pedido. Probá de nuevo en un rato.');
    onPedido();
  };
  return (
    <form className="m-card bv-form" onSubmit={enviar}>
      <button type="button" className="bv-volver" onClick={elegido ? () => setElegido(null) : onVolver}><Icono nombre="volver" size={15} />Volver</button>
      <div className="m-rotulo">Club que ya usa Virtual.Club</div>
      <h2 className="bv-h2">{elegido ? 'Pedí acceso' : 'Buscá tu club'}</h2>
      {!elegido ? (
        <>
          <label className="m-buscar bv-buscar"><Icono nombre="buscar" size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribí al menos 3 letras del nombre" autoFocus /></label>
          <div className="bv-resultados">
            {lista === null && <p className="bv-sub">Por ejemplo, "Social" o "Juventud".</p>}
            {lista && lista.length === 0 && <p className="bv-sub">No encontramos un club con ese nombre. Si tu club todavía no usa Virtual.Club, volvé y elegí <b>Mi club es nuevo</b>.</p>}
            {lista && lista.map((c) => (
              <button type="button" key={c.id} className="bv-resultado" onClick={() => setElegido(c)}>
                <Escudo club={c} /><b>{c.nombre}</b><Icono nombre="avanzar" size={15} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="bv-elegido"><Escudo club={elegido} /><b>{elegido.nombre}</b></div>
          <div className="bv-campos">
            <div className="bv-campo bv-ancho"><span className="m-rotulo">¿Qué hacés en el club?</span>
              <div className="m-seg">{ROLES_PEDIDO.map(([k, t]) => <button key={k} type="button" aria-pressed={f.rol === k} onClick={() => setF((x) => ({ ...x, rol: k }))}>{t}</button>)}</div></div>
            <label className="bv-campo"><span className="m-rotulo">Categoría (si sos del cuerpo técnico)</span>
              <input className="m-input" value={f.categoria} onChange={(e) => setF((x) => ({ ...x, categoria: e.target.value }))} placeholder="Ej: Tercera" /></label>
            <label className="bv-campo"><span className="m-rotulo">Mensaje para el club (opcional)</span>
              <input className="m-input" value={f.mensaje} onChange={(e) => setF((x) => ({ ...x, mensaje: e.target.value }))} placeholder="Ej: Soy el PF de Tercera, me pasó el link Martín" /></label>
          </div>
          <p className="bv-nota"><Icono nombre="ok" size={14} />Le llega al manager y a la administración del club. Cuando te aprueben, entrás directo.</p>
          {error && <p className="bv-error">{error}</p>}
          <button type="submit" className="m-btn m-btn-p bv-enviar" disabled={enviando}>{enviando ? 'Mandando…' : 'Pedir acceso'}</button>
        </>
      )}
    </form>
  );
}

function Pendiente({ pedido, onRevisar, onCancelar }) {
  const rechazado = pedido.estado === 'rechazada';
  return (
    <div className="m-card bv-form bv-pendiente">
      <div className={`bv-estado ${rechazado ? 'mal' : 'aviso'}`}><Icono nombre={rechazado ? 'prohibido' : 'reloj'} size={30} /></div>
      <div className="m-rotulo">{rechazado ? 'Pedido no aprobado' : 'Pedido enviado'}</div>
      <h2 className="bv-h2">{rechazado ? `${pedido.club_nombre} no aprobó tu pedido` : `Esperando a ${pedido.club_nombre}`}</h2>
      <div className="bv-elegido"><Escudo club={{ nombre: pedido.club_nombre, escudo_url: pedido.club_escudo }} />
        <span><b>{pedido.club_nombre}</b><small>Pediste acceso como {ROLES_PEDIDO.find(([k]) => k === pedido.rol)?.[1] || 'staff'}{pedido.categoria ? ` · ${pedido.categoria}` : ''} el {fechaLinda(pedido.created_at)}</small></span></div>
      {rechazado
        ? <p className="bv-sub">{pedido.nota_respuesta ? `El club te dejó esta nota: "${pedido.nota_respuesta}". ` : ''}Si fue un error, hablá con alguien del club y volvé a pedirlo.</p>
        : <p className="bv-sub">Ya le avisamos al manager y a la administración del club. Cuando te aprueben vas a entrar directo a tu club. Si es urgente, avisale a alguien del club que tiene un pedido tuyo en <b>Mi staff</b>.</p>}
      <div className="bv-botones">
        {!rechazado && <button type="button" className="m-btn m-btn-p" onClick={onRevisar}><Icono nombre="actualizar" size={15} />Ya me aprobaron, entrar</button>}
        <button type="button" className="m-btn m-btn-s" onClick={onCancelar}>{rechazado ? 'Pedir de nuevo' : 'Cancelar el pedido'}</button>
      </div>
    </div>
  );
}

export default function Bienvenida() {
  const { perfil, user, logout, recargarPerfil } = useAuth();
  const [paso, setPaso] = useState('cargando');
  const [pedido, setPedido] = useState(null);

  const consultar = (id) => supabase.from('solicitudes_acceso')
    .select('id, club_id, club_nombre, club_escudo, rol, categoria, estado, nota_respuesta, created_at')
    .eq('user_id', id).in('estado', ['pendiente', 'rechazada']).order('created_at', { ascending: false }).limit(1)
    .then(({ data }) => data?.[0] || null);
  const mostrar = (p) => { setPedido(p); setPaso(p ? 'pendiente' : 'elegir'); };
  const uid = perfil?.id || user?.id;   // la cuenta puede no tener perfil todavía
  const leerPedido = () => consultar(uid).then(mostrar);
  useEffect(() => {
    if (!uid) return undefined;
    let vivo = true;
    consultar(uid).then((p) => { if (vivo) mostrar(p); });
    return () => { vivo = false; };
  }, [uid]);

  const cancelar = async () => {
    if (pedido) await supabase.rpc('cancelar_pedido_acceso', { p_id: pedido.id });
    setPedido(null); setPaso('unirse');
  };
  const entrar = async () => { if (recargarPerfil) await recargarPerfil(); else window.location.reload(); };

  const nombre = perfil?.nombre_completo || user?.user_metadata?.full_name || '';
  return (
    <div className="bv-raiz">
      <Cabecera email={perfil?.email || user?.email} onSalir={logout} />
      <main className="bv-cuerpo">
        {paso === 'cargando' && <div className="bv-sub" style={{ textAlign: 'center', padding: 40 }}>Cargando…</div>}
        {paso === 'elegir' && <Elegir nombre={nombre} onClub={() => setPaso('club')} onUnirse={() => setPaso('unirse')} />}
        {paso === 'club' && <ClubNuevo nombre={nombre} onVolver={() => setPaso('elegir')} onCreado={entrar} />}
        {paso === 'unirse' && <Unirse onVolver={() => setPaso('elegir')} onPedido={leerPedido} />}
        {paso === 'pendiente' && pedido && <Pendiente pedido={pedido} onRevisar={entrar} onCancelar={cancelar} />}
      </main>
    </div>
  );
}
