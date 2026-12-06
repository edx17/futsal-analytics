/**
 * PLANES Y PRECIOS
 *
 * Una sola fuente de verdad para lo que se cobra. La usa el landing para
 * mostrar los precios y —cuando se active el control de límites— la app para
 * saber hasta cuántas categorías puede cargar cada club.
 *
 * El valor que escala es la CATEGORÍA (Primera, Tercera, Cuarta…): un club de
 * una sola división no paga lo mismo que uno con seis, y las seis cuestan seis
 * veces más en datos. Es el único límite: ningún plan esconde funciones, para
 * que el plan más barato no sea una versión mutilada del producto.
 */

export const WHATSAPP_NUMERO = '5491167182751';           // formato internacional, sin + ni 0 ni 15
export const WHATSAPP_MOSTRAR = '+54 9 11 6718-2751';

export const whatsappLink = (mensaje = 'Hola! Quiero probar Virtual.Club en mi club.') =>
  `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensaje)}`;

export const DIAS_TRIAL = 30;

/* ══════════════════════════════════════════════════════════════════════════
   CÓMO COBRAR
   Dos vías a propósito, porque los clubes pagan de las dos formas:

   · TRANSFERENCIA → sin comisión. Es la que conviene y por eso va primero.
   · LINK DE MERCADO PAGO → tarjeta y cuotas, con la comisión de MP.

   Los links son FIJOS y REUTILIZABLES: se crean una vez por plan y ciclo
   desde el panel de MP, y los paga quien sea las veces que sea. No hay que
   generar uno por club ni por mes.

   Todo lo que esté vacío simplemente no se muestra: la pantalla se adapta a
   lo que haya cargado y nunca queda un botón que no lleva a ningún lado.
   ══════════════════════════════════════════════════════════════════════════ */

/* Los datos de cobro salen del entorno y NO del código: el repositorio es
   público, así que el alias y el nombre del titular quedarían visibles en
   GitHub y en el historial de commits para siempre. Además, por entorno se
   pueden cambiar sin tocar una línea ni volver a deployar desde cero.

   Van en Vercel (Settings → Environment Variables) y en el .env local. */
export const COBRO = {
  transferencia: {
    alias:   import.meta.env?.VITE_COBRO_ALIAS   || '',
    cbu:     import.meta.env?.VITE_COBRO_CBU     || '',
    titular: import.meta.env?.VITE_COBRO_TITULAR || '',
  },
  /* Link de pago de Mercado Pago por plan y ciclo, para el que quiere pagar
     con tarjeta o en cuotas. Vacíos hoy a propósito: la transferencia no
     tiene comisión, así que es la vía principal. Cuando haga falta, se crean
     una vez en el panel de MP y se pegan acá — son fijos y reutilizables. */
  mercadopago: {
    dt:   { mensual: import.meta.env?.VITE_MP_DT_MENSUAL   || '', anual: import.meta.env?.VITE_MP_DT_ANUAL   || '' },
    ct:   { mensual: import.meta.env?.VITE_MP_CT_MENSUAL   || '', anual: import.meta.env?.VITE_MP_CT_ANUAL   || '' },
    club: { mensual: import.meta.env?.VITE_MP_CLUB_MENSUAL || '', anual: import.meta.env?.VITE_MP_CLUB_ANUAL || '' },
  },
};

/**
 * El mensaje que manda el club cuando ya transfirió.
 *
 * Va armado desde la app con todo lo que hace falta para activarlo sin
 * preguntar nada: qué club es, qué plan, cuánto y cuándo. Un "ya pagué" suelto
 * obliga a tres mensajes de ida y vuelta para saber de quién es.
 */
export function mensajeDePago({ club, planId, ciclo = 'mensual' }) {
  const plan = planPorId(planId);
  const precio = precioDe(planId, ciclo);
  const hoy = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return [
    `Hola! Ya transferí la suscripción de ${club || 'mi club'}.`,
    plan ? `Plan ${plan.nombre} · ${ciclo}${precio ? ` · ${precio.etiqueta}` : ''}` : null,
    `Fecha: ${hoy}`,
    'Adjunto el comprobante.',
  ].filter(Boolean).join('\n');
}

export const hayTransferencia = () => !!(COBRO.transferencia.alias || COBRO.transferencia.cbu);
export const linkMP = (planId, ciclo = 'mensual') =>
  COBRO.mercadopago?.[String(planId || '').toLowerCase()]?.[ciclo] || '';

/* `limiteCategorias: null` = sin límite. */
export const PLANES = [
  {
    id: 'dt',
    nombre: 'DT',
    bajada: 'Un entrenador, un equipo.',
    limiteCategorias: 1,
    precio: { ars: 30000, usd: 25, usdAnual: 250 },
    para: 'El técnico que maneja una sola categoría, la escuelita o el equipo único.',
    incluye: [
      '1 categoría',
      'Jugadores y cuerpo técnico ilimitados',
      'Citación, presentismo y enfermería',
      'Análisis de partido, video y reportes',
      'Acceso de los jugadores (kiosco y wellness)',
    ],
  },
  {
    id: 'ct',
    nombre: 'CT',
    bajada: 'El cuerpo técnico completo.',
    limiteCategorias: 3,
    destacado: true,
    precio: { ars: 40000, usd: 30, usdAnual: 300 },
    para: 'El club que maneja primera y las formativas de abajo.',
    incluye: [
      'Hasta 3 categorías',
      'Todo lo del plan DT',
      'Comparación entre categorías',
      'Soporte prioritario por WhatsApp',
    ],
  },
  {
    id: 'club',
    nombre: 'CLUB',
    bajada: 'Toda la institución.',
    limiteCategorias: null,
    precio: { ars: 60000, usd: 40, usdAnual: 400 },
    para: 'El club con todas las divisiones, masculino y femenino.',
    incluye: [
      'Categorías ilimitadas',
      'Todo lo del plan CT',
      'Tesorería y sponsors',
      'Acompañamiento en la puesta en marcha',
    ],
  },
];

/* ══════════════════════════════════════════════════════════════════════════
   QUÉ PUEDE HACER CADA CLUB
   ══════════════════════════════════════════════════════════════════════════ */

/** Los clubes que ya usaban la app antes de que tuviera precio. No pagan. */
export const esFundador = (club) => club?.socio_fundador === true;

/**
 * Cuántas categorías distintas puede cargar este club.
 * `null` = sin límite. El orden importa: fundador gana sobre todo, después el
 * override manual del club, y recién al final el límite del plan.
 */
export function limiteDelClub(club) {
  if (!club) return null;
  if (esFundador(club)) return null;
  if (club.limite_categorias != null && club.limite_categorias !== '') return Number(club.limite_categorias);
  return limiteDelPlan(club.plan_actual);
}

/**
 * ¿Puede sumar un jugador en `categoriaNueva`?
 *
 * Sólo molesta cuando la categoría es realmente nueva para el club: mover
 * jugadores entre las que ya tiene nunca se bloquea, y un club que ya está
 * por encima del tope puede seguir trabajando con lo que tiene cargado.
 */
export function puedeUsarCategoria({ club, categoriasActuales = [], categoriaNueva }) {
  const limite = limiteDelClub(club);
  const nueva = String(categoriaNueva || '').trim().toLowerCase();
  if (!nueva) return { permitido: true };

  const actuales = categoriasActuales.map(c => String(c || '').trim().toLowerCase()).filter(Boolean);
  if (actuales.includes(nueva)) return { permitido: true };          // ya la usa
  if (limite == null) return { permitido: true };                    // sin tope
  if (actuales.length < limite) return { permitido: true };

  const plan = planPorId(club?.plan_actual);
  return {
    permitido: false,
    limite,
    motivo: `Tu plan ${plan ? plan.nombre : 'actual'} permite ${limite} ${limite === 1 ? 'categoría' : 'categorías'} `
      + `y ya tenés ${actuales.length} (${actuales.join(', ')}). Para sumar "${String(categoriaNueva).trim()}" hay que pasar al plan siguiente.`,
  };
}

export const planPorId = (id) => PLANES.find(p => p.id === String(id || '').toLowerCase()) || null;

/** Cuántas categorías permite un plan. Un id desconocido no bloquea a nadie. */
export const limiteDelPlan = (id) => {
  const plan = planPorId(id);
  return plan ? plan.limiteCategorias : null;
};

export const formatARS = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

/* El anual sólo se ofrece en dólares: atar un precio en pesos por doce meses
   es regalar plata con la inflación argentina. */
export const ahorroAnual = (plan) => {
  const mensualAnualizado = plan.precio.usd * 12;
  return Math.round((1 - plan.precio.usdAnual / mensualAnualizado) * 100);
};

/* ══════════════════════════════════════════════════════════════════════════
   RENOVACIONES
   El cobro es a mano: el club escribe, se arregla el pago y se le extiende el
   vencimiento desde ADM SUSCRIPCIONES. Estas dos funciones son para que esa
   parte no dependa de contar días en la cabeza.
   ══════════════════════════════════════════════════════════════════════════ */

const aISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Nueva fecha de vencimiento al renovar.
 *
 * Si la suscripción todavía está vigente, se SUMA a lo que le queda; si ya
 * venció, arranca de hoy. Renovar tres días antes no puede costarle al club
 * los días que le sobraban.
 */
export function renovar(vencimientoActual, { meses = 0, anios = 0 } = {}) {
  const hoy = new Date();
  hoy.setHours(12, 0, 0, 0);

  let base = hoy;
  if (vencimientoActual) {
    const actual = new Date(`${String(vencimientoActual).split('T')[0]}T12:00:00`);
    if (!Number.isNaN(actual.getTime()) && actual > hoy) base = actual;
  }

  const salida = new Date(base);
  salida.setMonth(salida.getMonth() + Number(meses || 0));
  salida.setFullYear(salida.getFullYear() + Number(anios || 0));
  return aISO(salida);
}

/** Cuánto hay que cobrarle a un club por un ciclo, en pesos y en dólares. */
export function precioDe(planId, ciclo = 'mensual') {
  const plan = planPorId(planId);
  if (!plan) return null;
  return ciclo === 'anual'
    ? { usd: plan.precio.usdAnual, ars: null, etiqueta: `USD ${plan.precio.usdAnual} / año` }
    : { usd: plan.precio.usd, ars: plan.precio.ars, etiqueta: `${formatARS(plan.precio.ars)} o USD ${plan.precio.usd} / mes` };
}

/** Las categorías distintas que tiene cargadas un club, normalizadas. */
export const categoriasDe = (jugadores = []) => {
  const set = new Set();
  jugadores.forEach(j => {
    const c = String(j?.categoria || '').trim().toLowerCase();
    if (c) set.add(c);
  });
  return [...set];
};

/* ══════════════════════════════════════════════════════════════════════════
   ESTADO DE LA SUSCRIPCIÓN
   Una sola regla para la app, el kiosco y los avisos:
   · al día / en prueba ........ todo anda.
   · por vencer (≤ 7 días) ..... todo anda, con un aviso amarillo.
   · en gracia (7 días después del vencimiento) ... todo anda, con un cartel rojo.
   · solo lectura (pasada la gracia) .............. se ve y se exporta, no se carga nada;
                                                    el kiosco muestra "suscripción pausada".
   · suspendida (la apagó Virtual.Club a mano) ..... sólo Mi suscripción, como siempre.
   Las fechas son días de Argentina: el club vence al terminar el día de su
   vencimiento, no a las 21 hs del día anterior (que es lo que pasaba al
   comparar contra la medianoche de Londres).
   ══════════════════════════════════════════════════════════════════════════ */

export const DIAS_GRACIA = 7;
export const DIAS_AVISO_VENCIMIENTO = 7;

/** El día de hoy en Argentina, como 'AAAA-MM-DD'. */
export function hoyArgentina(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

const diasEntre = (desdeISO, hastaISO) =>
  Math.round((Date.UTC(...hastaISO.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0))) -
              Date.UTC(...desdeISO.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)))) / 864e5);

/**
 * Cómo está la suscripción de un club hoy.
 * Devuelve { estado, dias, vence, finGracia, esPrueba } donde `dias` es
 * cuántos días quedan (para vencer o para que termine la gracia).
 */
export function estadoSuscripcion(club, ahora = new Date()) {
  if (!club) return { estado: 'sin_club', dias: null, vence: null, finGracia: null, esPrueba: false };
  const esPrueba = String(club.plan_actual || '').toLowerCase() === 'trial';
  const vence = club.fecha_vencimiento ? String(club.fecha_vencimiento).slice(0, 10) : null;
  if (club.suscripcion_activa === false) return { estado: 'suspendida', dias: null, vence, finGracia: null, esPrueba };
  if (!vence) return { estado: 'al_dia', dias: null, vence: null, finGracia: null, esPrueba };
  const hoy = hoyArgentina(ahora);
  const quedan = diasEntre(hoy, vence);           // 0 = vence hoy (todavía vale)
  if (quedan >= 0) return { estado: quedan < DIAS_AVISO_VENCIMIENTO ? 'por_vencer' : 'al_dia', dias: quedan, vence, finGracia: null, esPrueba };
  const finGracia = (() => { const d = new Date(`${vence}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + DIAS_GRACIA); return d.toISOString().slice(0, 10); })();
  const restanGracia = diasEntre(hoy, finGracia);
  if (restanGracia >= 0) return { estado: 'gracia', dias: restanGracia, vence, finGracia, esPrueba };
  return { estado: 'solo_lectura', dias: 0, vence, finGracia, esPrueba };
}

/** ¿Puede cargar o modificar datos? (La base lo controla igual.) */
export const puedeEscribir = (club, ahora) => !['solo_lectura', 'suspendida'].includes(estadoSuscripcion(club, ahora).estado);

/** 'AAAA-MM-DD' → '04/01/2027'. */
export const fechaCorta = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

/**
 * Semáforo de uso de un club nuevo (panel de altas).
 *   verde    · entró alguien en los últimos 3 días y ya cargó jugadores.
 *   amarillo · entró en los últimos 10 días, o entra pero todavía no cargó jugadores.
 *   rojo     · hace más de 10 días que nadie entra (o nunca entró).
 */
export function semaforoUso({ ultimo_ingreso, jugadores } = {}, ahora = new Date()) {
  if (!ultimo_ingreso) return 'rojo';
  const dias = (ahora - new Date(ultimo_ingreso)) / 864e5;
  if (dias > 10) return 'rojo';
  return dias <= 3 && Number(jugadores) > 0 ? 'verde' : 'amarillo';
}
