/* RECORRIDOS DE PRIMERA VEZ: qué se puede hacer en cada sección. Las capturas
   son las del Manual (public/manual) y el ancla lleva a su sección. */
export const RECORRIDOS = {
  '/inicio': {
    titulo: 'Centro de mando', img: 'inicio', ancla: 'inicio',
    puntos: [
      ['nuevoPartido', 'El próximo partido arriba', 'Cuenta regresiva, quiénes están disponibles y accesos a la Citación, el rival y el Microciclo.'],
      ['aviso', 'Lo que hay que resolver hoy', 'Suspendidos, lesiones, wellness en rojo, aptos y cuotas. Tocando cada aviso vas a la pantalla donde se resuelve.'],
      ['agenda', 'Los próximos 7 días', 'Partidos, entrenamientos, cumpleaños y vencimientos de un vistazo.'],
      ['personalizar', 'Armalo a tu gusto', 'Con "Ordenar tablero" movés los bloques; en Personalizar elegís cuáles ver.'],
    ],
  },
  '/nuevo-partido': {
    titulo: 'Nuevo partido', img: 'partido', ancla: 'partido',
    puntos: [
      ['torneos', 'Elegí el torneo y el rival', 'O tomá un partido que ya esté en el fixture: se completa solo.'],
      ['usuarios', 'Armá la convocatoria', 'Los citados y el quinteto inicial. Si ya hiciste la Citación, vienen cargados.'],
      ['reproducir', 'Iniciá la toma de datos', 'Cargás cada acción en vivo desde el celular o la tablet.'],
    ],
  },
  '/citacion': {
    titulo: 'Citación', img: 'citacion', ancla: 'citacion',
    puntos: [
      ['calendario', 'El próximo partido', 'Sede, dirección y horario; la hora de citación se calcula sola.'],
      ['usuarios', 'A quién citar', 'La app sugiere según presentismo, rendimiento, lesiones y suspensiones. Vos decidís.'],
      ['ordenar', 'El mensaje como lo usa tu club', 'Orden alfabético, por puesto o por cuartetos, y tu propia plantilla.'],
      ['whatsapp', 'Mandalo al grupo', 'WhatsApp con el mensaje escrito, el Tablón y el kiosco de cada jugador.'],
    ],
  },
  '/microciclo': {
    titulo: 'Microciclo', img: 'microciclo', ancla: 'microciclo',
    puntos: [
      ['calendario', 'La semana entera', 'Cada día con sus sesiones, y el partido del fin de semana.'],
      ['agregar', 'Agregá sesiones', 'Con tareas del banco, rutinas físicas y la carga planificada.'],
      ['copiar', 'Copiá una semana', 'Repetí la estructura de otra semana en un toque.'],
    ],
  },
  '/plantel': {
    titulo: 'Mi plantel', img: 'plantel', ancla: 'plantel', soloCel: true,
    puntos: [
      ['agregar', 'Cargá a tus jugadores', 'Uno por uno o todos juntos con la planilla de Excel.'],
      ['celular', 'Pasales su acceso', 'Kiosco y planilla: el mensaje con el PIN de cada uno, listo para WhatsApp.'],
      ['ver', 'La ficha de cada jugador', 'Datos, apto médico, contacto y tutores. Desde ahí lo editás o lo das de baja.'],
    ],
  },
  '/resumen': {
    titulo: 'Resumen por partido', img: 'resumen', ancla: 'match',
    puntos: [
      ['resumenPartido', 'Vista express', 'El resultado, los goles y lo más importante, explicado para el vestuario.'],
      ['analisis', 'Vista avanzada', 'Quintetos, remates, mapas de calor, transiciones y pelota parada.'],
      ['descargar', 'Informe PDF y placa', 'El informe del partido para el cuerpo técnico y la placa lista para redes.'],
    ],
  },
};

/** El recorrido que corresponde a una ruta (/resumen/123 → /resumen). */
export const recorridoDe = (pathname) => {
  const clave = Object.keys(RECORRIDOS).find((k) => pathname === k || pathname.startsWith(`${k}/`));
  return clave ? { clave, ...RECORRIDOS[clave] } : null;
};
