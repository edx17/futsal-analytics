import React, { useState } from 'react';
import { supabase } from '../supabase';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { DIAS_TRIAL, planPorId } from '../utils/planes';
import { Icono } from '../iconos';
import Marca from '../ui/Marca';

/* REGISTRO CON MAIL · crea la cuenta y el club con la prueba.
 *
 * El club y el perfil los crea la base al crearse la cuenta (trigger
 * zz_vc_registrar_club), con los datos que van en vc_registro: club,
 * nombre, rol, WhatsApp, ciudad y qué va a manejar. Son los mismos datos que
 * pide la Bienvenida a quien entra con Google, así el seguimiento sale parejo.
 * Desde el navegador no se puede crear un club ni darse un rol a uno mismo.
 */

const ROLES_CLUB = ['Entrenador / DT', 'Coordinador', 'Preparador físico', 'Dirigente / Comisión', 'Otro'];
const TAMANOS = [['dt', 'Una categoría'], ['ct', '2 o 3 categorías'], ['club', 'Todo el club']];
const QUE = [
  ['citacion', 'Citación al grupo', 'El mensaje listo para WhatsApp.'],
  ['nuevoPartido', 'El partido en vivo', 'Cada acción, con un par de toques.'],
  ['wellness', 'Wellness y enfermería', 'Cómo llega cada jugador.'],
  ['descargar', 'Informes en PDF', 'Cada partido, explicado.'],
];

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default function Registro() {
  const [searchParams] = useSearchParams();
  const planInteres = planPorId(searchParams.get('plan') || 'trial');   // null si vino sin plan o con uno viejo
  const navigate = useNavigate();

  const [f, setF] = useState({
    club: '', nombre: '', apellido: '', rol: '', whatsapp: '', ciudad: '',
    tamano: planInteres ? planInteres.id : 'ct', email: '', password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendienteConfirmar, setPendienteConfirmar] = useState(false);
  const cambiar = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const conGoogle = async () => {
    setError('');
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (err) setError('No se pudo entrar con Google. Probá de nuevo.');
  };

  const registrar = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: f.email.trim(),
        password: f.password,
        options: {
          data: {
            vc_registro: {
              club: f.club.trim(),
              nombre_completo: `${f.nombre} ${f.apellido}`.trim(),
              rol: f.rol, whatsapp: f.whatsapp.trim(), ciudad: f.ciudad.trim(),
              plan_interes: f.tamano,
            },
          },
        },
      });
      if (authError) throw new Error(authError.message);
      if (!data.user) throw new Error('No se pudo crear el usuario. Intentá nuevamente.');
      // Con confirmación por mail no hay sesión todavía: el club ya quedó creado y se entra después de confirmar.
      if (!data.session) { setPendienteConfirmar(true); return; }
      navigate('/inicio', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const cabecera = (
    <header className="bv-cab">
      <button type="button" className="rg-marca" onClick={() => navigate('/')} aria-label="Volver al inicio"><Marca variante={document.documentElement.getAttribute('data-fondo') === 'claro' ? 'claro' : 'oscuro'} /></button>
      <div className="bv-cab-der">
        <span className="bv-email rg-ya">¿Ya tenés cuenta?</span>
        <button type="button" className="m-btn m-btn-s" style={{ minHeight: 36 }} onClick={() => navigate('/login')}>Iniciar sesión</button>
      </div>
    </header>
  );

  if (pendienteConfirmar) {
    return (
      <div className="bv-raiz">
        {cabecera}
        <main className="bv-cuerpo">
          <div className="m-card bv-form bv-pendiente">
            <div className="bv-estado aviso"><Icono nombre="mail" size={30} /></div>
            <div className="m-rotulo">Falta un paso</div>
            <h2 className="bv-h2">Revisá tu mail</h2>
            <p className="bv-sub">Te mandamos un link a <b>{f.email}</b> para confirmar la cuenta. Tu club <b>{f.club}</b> ya está creado: confirmá y entrá con tu mail y contraseña.</p>
            <div className="bv-botones"><button type="button" className="m-btn m-btn-p" onClick={() => navigate('/login', { replace: true })}>Ir a iniciar sesión</button></div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="bv-raiz">
      {cabecera}
      <main className="bv-cuerpo rg-cuerpo">
        <section className="rg-pitch">
          <div className="m-rotulo">Prueba gratis · {DIAS_TRIAL} días</div>
          <h1 className="m-titulo m-titulo-punto rg-h1">Creá la cuenta de tu club</h1>
          <p className="bv-sub">Todo desbloqueado, sin tarjeta y sin permanencia.{planInteres && <> Después seguís con el plan <b>{planInteres.nombre}</b>, si te sirve.</>}</p>
          <div className="rg-que">
            {QUE.map(([ico, t, d]) => (
              <div key={t} className="rg-que-item"><span className="bv-que-ico"><Icono nombre={ico} size={18} /></span><span><b>{t}</b><small>{d}</small></span></div>
            ))}
          </div>
          <div className="m-card rg-aviso">
            <Icono nombre="usuarios" size={18} />
            <span><b>¿Tu club ya usa Virtual.Club?</b> No crees otro: entrá con Google o con tu cuenta y pedile acceso a tu club desde la bienvenida.</span>
          </div>
        </section>

        <form className="m-card bv-form rg-form" onSubmit={registrar}>
          <button type="button" className="m-btn m-btn-s rg-google" onClick={conGoogle}><GoogleLogo />Seguir con Google</button>
          <div className="rg-o"><span>o con tu mail</span></div>

          <div className="bv-campos">
            <label className="bv-campo bv-ancho"><span className="m-rotulo">Nombre del club</span>
              <input className="m-input" value={f.club} onChange={cambiar('club')} placeholder="Ej: Club Social y Deportivo del Barrio" required minLength={3} /></label>
            <label className="bv-campo"><span className="m-rotulo">Tu nombre</span>
              <input className="m-input" value={f.nombre} onChange={cambiar('nombre')} placeholder="Ej: Juan" required autoComplete="given-name" /></label>
            <label className="bv-campo"><span className="m-rotulo">Tu apellido</span>
              <input className="m-input" value={f.apellido} onChange={cambiar('apellido')} placeholder="Ej: Pérez" required autoComplete="family-name" /></label>
            <label className="bv-campo"><span className="m-rotulo">Tu rol en el club</span>
              <select className="m-input" value={f.rol} onChange={cambiar('rol')} required><option value="" disabled>Elegí tu rol</option>{ROLES_CLUB.map((r) => <option key={r}>{r}</option>)}</select></label>
            <label className="bv-campo"><span className="m-rotulo">Tu WhatsApp</span>
              <input className="m-input" value={f.whatsapp} onChange={cambiar('whatsapp')} placeholder="11 5555-5555" inputMode="tel" required pattern="[\d\s\(\)\+\-]{8,}" title="Tu número de WhatsApp, con característica" autoComplete="tel" /></label>
            <label className="bv-campo bv-ancho"><span className="m-rotulo">Ciudad</span>
              <input className="m-input" value={f.ciudad} onChange={cambiar('ciudad')} placeholder="Ej: Lomas de Zamora" required autoComplete="address-level2" /></label>
            <div className="bv-campo bv-ancho"><span className="m-rotulo">¿Qué vas a manejar?</span>
              <div className="m-seg">{TAMANOS.map(([k, t]) => <button key={k} type="button" aria-pressed={f.tamano === k} onClick={() => setF((x) => ({ ...x, tamano: k }))}>{t}</button>)}</div></div>
            <label className="bv-campo bv-ancho"><span className="m-rotulo">Email de acceso</span>
              <input className="m-input" type="email" value={f.email} onChange={cambiar('email')} placeholder="tu@email.com" required autoComplete="email" /></label>
            <label className="bv-campo bv-ancho"><span className="m-rotulo">Contraseña (mínimo 6 caracteres)</span>
              <input className="m-input" type="password" value={f.password} onChange={cambiar('password')} placeholder="••••••••" minLength={6} required autoComplete="new-password" /></label>
          </div>
          <p className="bv-nota"><Icono nombre="ok" size={14} />Con tu WhatsApp te escribimos para ayudarte a arrancar. No lo ve nadie más.</p>
          {error && <p className="bv-error">{error}</p>}
          <button type="submit" className="m-btn m-btn-p bv-enviar" disabled={loading}>{loading ? 'Creando tu club…' : 'Crear mi club y empezar la prueba'}</button>
        </form>
      </main>
    </div>
  );
}
