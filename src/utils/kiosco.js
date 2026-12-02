/* Todo lo que el kiosco necesita saber de "quién entró", en un solo lugar.

   El kiosco es una sesión compartida del club: lo que identifica al jugador
   es el token que devuelve kiosco_abrir_sesion() al validar el PIN (ver la
   migración 20260924120000). El token es lo único que queda guardado; el PIN
   no se guarda nunca. */
import { supabase } from '../supabase';

const LS_TOKEN = 'kiosco_token';

export const RUTA_KIOSCO = '/kiosco';

export const esModoKiosco = () => {
  try { return localStorage.getItem('kiosco_mode') === 'true'; } catch { return false; }
};

export const tokenKiosco = () => {
  try { return localStorage.getItem(LS_TOKEN); } catch { return null; }
};

export const guardarTokenKiosco = (token) => {
  try {
    if (token) localStorage.setItem(LS_TOKEN, token);
    else localStorage.removeItem(LS_TOKEN);
  } catch { /* sin storage no hay sesión persistente, y está bien */ }
};

/* De dónde leer el plantel. En el kiosco, la vista jugadores_kiosco
   (migración 20260929120000): los compañeros sin datos personales y sólo del
   club del token; la tabla jugadores le muestra al kiosco nada más que su
   propia fila. Fuera del kiosco, la tabla de siempre. Sólo para leer. */
export const tablaJugadores = () => (esModoKiosco() ? 'jugadores_kiosco' : 'jugadores');

/* Volver: en el kiosco siempre al menú del jugador. Un navigate(-1) desde un
   link directo o una recarga saca al jugador de la app o lo deja en una
   pantalla del staff. */
export const volverDesde = (navigate) => {
  if (esModoKiosco()) navigate(RUTA_KIOSCO);
  else navigate(-1);
};

/* Valida el PIN y abre la sesión del jugador.
     { token }             PIN bueno
     { pinIncorrecto }     PIN malo
     { bloqueado }         5 PIN malos seguidos: hay que esperar unos minutos
     { noDisponible }      la base todavía no tiene la función
     { error }             cualquier otra cosa */
export async function abrirSesionKiosco(jugadorId, clubId, pin) {
  const { data, error } = await supabase.rpc('kiosco_abrir_sesion', {
    p_jugador_id: String(jugadorId), p_club_id: String(clubId), p_pin: String(pin),
  });
  if (error) {
    if (error.code === 'P0429') return { bloqueado: true };
    if (funcionInexistente(error)) return { noDisponible: true };
    console.error('kiosco_abrir_sesion:', error.message);
    return { error };
  }
  return data ? { token: data } : { pinIncorrecto: true };
}

export async function cerrarSesionKiosco() {
  const token = tokenKiosco();
  guardarTokenKiosco(null);
  if (!token) return;
  const { error } = await supabase.rpc('kiosco_cerrar_sesion', { p_token: token });
  if (error) console.error('kiosco_cerrar_sesion:', error.message);
}

/* PostgREST contesta PGRST202 cuando la función no existe (la migración no
   se corrió todavía). Ahí el kiosco sigue andando como antes, sin ficha, en
   vez de pedirle el PIN al jugador una y otra vez. */
const funcionInexistente = (error) =>
  error?.code === 'PGRST202' || error?.code === '42883' || /could not find the function/i.test(error?.message || '');

/* La ficha completa del jugador.
     { ficha }              salió bien
     { vencida: true }      no hay token o ya no sirve: hay que pedir el PIN
     { noDisponible: true } la base todavía no tiene la función
     { error }              cualquier otra cosa */
export async function cargarFichaKiosco() {
  const token = tokenKiosco();
  /* Sin token se pregunta igual, con uno que no existe: así se distingue
     "falta el PIN" de "la función no está". */
  const { data, error } = await supabase.rpc('kiosco_ficha', {
    p_token: token || '00000000-0000-0000-0000-000000000000',
  });
  if (error) {
    if (error.code === '28000') return { vencida: true };
    if (funcionInexistente(error)) return { noDisponible: true };
    return { error };
  }
  /* El corte de amarillas del club y sus reinicios (migración 20261202120000),
     para que el kiosco cuente igual que el staff. Si la función todavía no
     está, sigue con el corte de 5 y sin reinicios. */
  let disciplina = { umbral: 5, reinicios: [] };
  try {
    const r = await supabase.rpc('kiosco_disciplina', { p_token: token });
    if (!r.error && r.data) disciplina = r.data;
  } catch { /* sin la función: valores de siempre */ }
  return { ficha: { ...data, disciplina } };
}

/* ── MIS DATOS (migración 20260925120000) ─────────────────────────────── */

/* Lo que el jugador puede proponer cambiar. La lista que manda es la de la
   base (_campos_editables_jugador): esta es sólo para armar el formulario. */
export const CAMPOS_MIS_DATOS = [
  { k: 'contacto', t: 'Mi celular', ayuda: 'Con código de área, ej. 11 5555-5555', tipo: 'tel' },
  { k: 'contacto_emergencia', t: 'Contacto de emergencia', ayuda: 'Nombre y teléfono, ej. Mamá 11 4444-4444', tipo: 'text' },
  { k: 'obra_social', t: 'Obra social / prepaga', ayuda: 'Ej. OSDE 210', tipo: 'text' },
  { k: 'grupo_sanguineo', t: 'Grupo sanguíneo', opciones: ['0+', '0-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] },
];

const conToken = async (fn, params = {}) => {
  const { data, error } = await supabase.rpc(fn, { p_token: tokenKiosco(), ...params });
  if (error) {
    if (error.code === '28000') return { vencida: true };
    if (funcionInexistente(error)) return { noDisponible: true };
    return { error };
  }
  return { data };
};

export const misDatosKiosco = () => conToken('kiosco_mis_datos');
/* Saldo, datos de cobro del club y pagos del jugador (migración 20260927120000). */
export const estadoCuentaKiosco = () => conToken('kiosco_estado_cuenta');
export const proponerCambiosKiosco = (cambios) => conToken('kiosco_proponer_cambios', { p_cambios: cambios });
export const cancelarCambiosKiosco = () => conToken('kiosco_cancelar_cambios');
