# Visor de futsal

La app para **ver y corregir** lo que sacó el analizador de video. Es aparte de VirtualClub por
ahora, pero usa la misma estética (fondo negro, verde #00ff88, tipografía Outfit) y el mismo stack
(React + Vite), así que se puede llevar adentro de VirtualClub cuando esté maduro.

**Dentro de VirtualClub** está en `/video-analytics` (`src/pages/VideoAnalytics.jsx`): sin link en
ningún menú, a pantalla completa y sólo para el superusuario. Todos los estilos del Visor cuelgan de
`.visor-futsal`, así no se mezclan con los de VirtualClub. Manual completo: `docs/Manual_Video_Analytics.pdf`
(se regenera con `node docs/manual/generar.cjs`).

No hay servidor propio: todo corre en el navegador. El partido es un archivo (`partido.json`)
y la revisión se guarda sola en el navegador (y se puede bajar como archivo).

## Cómo se usa

1. El analizador termina y deja `partido.json` en su carpeta de resultados.
2. Abrís el Visor y arrastrás ese archivo (o "Elegir archivo").
3. **Elegir video** (arriba a la derecha): el `.mp4` de la compu o el link de YouTube. No es
   obligatorio, pero con el video al lado se ve si la IA acertó. Las fotos de cada jugador y
   los clips de las jugadas para revisar vienen dentro de `partido.json`: andan también con YouTube.

### Las tres pantallas

| Pantalla | Para qué |
|---|---|
| **Partido** | Marcador, cara a cara de los dos equipos, el flujo del partido minuto a minuto, mapas de calor (equipos y pelota), red de pases, la lista de jugadas y la tabla de jugadores. Tocá cualquier jugada para verla; tocá un jugador para su ficha. |
| **Repetición** | La cancha 2D en movimiento, sincronizada con el video. Estelas, nombres, velocidades de 0,25× a 4×, y las jugadas marcadas sobre la línea de tiempo. Teclas: espacio, ← → (5 s; con Shift 1 s), `,` `.` cuadro a cuadro. |
| **Revisión** | Lo que la IA no puede saber sola: **quién es quién** (ponerle nombre a cada seguimiento o unirlo con otro tramo del mismo jugador, con sugerencias), **remates** (gol / al arco / afuera / no fue), **jugadas dudosas** (estuvo bien / no fue así) y los **nombres de los equipos y el plantel**. El globito de la pestaña dice cuánto falta. |

La **ficha de jugador** muestra metros, velocidad máxima, sprints, esfuerzos de alta, toques,
pases, recuperaciones y remates, su mapa de calor, las zonas de intensidad de futsal y sus jugadas.

Todo número que depende de la revisión se recalcula al instante: si unís dos tramos, el jugador
suma los metros de los dos; si descartás un pase, deja de contar; si marcás un gol, aparece en el
marcador.

### La revisión

- Se guarda sola en el navegador, atada a ese partido. Si cerrás y volvés a abrir el mismo
  `partido.json`, sigue donde estaba.
- Menú ⋮ → **Descargar revisión** para guardarla o pasársela a otro (por ejemplo el DT).
  **Cargar revisión** para seguir una que te pasaron.

## Para probarlo sin un partido real

En la pantalla de inicio: **Ver un partido de ejemplo**. Son 5 minutos de un partido **simulado**
(lo dice arriba), hecho con `analizador/simular.py` pasando por el mismo análisis que un video real.

## Para quien toque el código

Hace falta Node 20 o más nuevo.

```
cd visor
npm install
npm run dev        # abre en http://localhost:5173
npm test           # pruebas de los cálculos (vitest)
npm run build      # deja la app lista en dist/ (se puede abrir desde cualquier hosting estático)
npm run ejemplo    # regenera el partido de ejemplo (necesita el Python del analizador)
```

| Carpeta | Qué hay |
|---|---|
| `src/datos/partido.js` | Lee `partido.json` y arma el "modelo": personas (seguimientos unidos), eventos con su estado, posesión, mapas de calor, red de pases, sugerencias para unir, pendientes. Sin React: se puede llevar tal cual a VirtualClub. |
| `src/datos/revision.js` | La revisión (nombres, uniones, descartes, estados de eventos) y cómo se guarda. |
| `src/componentes/` | Cancha de futsal en SVG, mapa de calor, gráficos, reproductor de video (archivo o YouTube) y recortes de cara. |
| `src/pantallas/` | Inicio, Partido, Repetición, Revisión y Jugador. |

Los colores de los equipos (azul `#338ced`, naranja `#e76624`) están elegidos para que se
distingan también con daltonismo; no son los colores de las camisetas.

### El formato `partido.json`

Lo escribe `analizador/exportar.py` (`formato: "virtualclub-partido"`, `version: 1`):

- `meta`: título, medidas de la cancha, fps, error de calibración, tamaño del video, de dónde
  salió el video y desde qué segundo.
- `resumen`: los números del informe (pelota vista, posesión, etc.).
- `jugadores`: una fila por seguimiento (rol, equipo, distancia, zonas, velocidades, toques).
- `eventos`: pases, recuperaciones, candidatos a remate y saques, cada uno con `id_evento` (la
  revisión se guarda por ese id). Un remate con `gol_probable` es el último antes de un saque del
  medio (hubo un gol): el marcador lo cuenta en gris hasta que se confirma. Los `saque` llevan
  `despues_de` (`inicio`, `segundo_tiempo`, `gol`, `lateral`, `corner`, `arco`), quién saca (`id`)
  y desde cuándo estuvo parado (`parado_desde`).
- `controles`: quién tuvo la pelota y cuándo: `[id, equipo, ini, fin, x0, y0, x1, y1]`.
- `cuadros`: `[t, [[id, x, y], …], [x, y, interpolada] | null]` en metros.
- `muestras`: para cada seguimiento, hasta 4 momentos (al empezar, dos del medio, al terminar) con
  la caja en el video y `foto` (JPEG 96×160 en base64, con el jugador marcado). Sin `foto`
  (partido.json viejo), el Visor la recorta del archivo de video si se eligió uno.
- `eventos[].clip` (sólo remates y jugadas de confianza baja): `{t: [...], clave, cuadros: [JPEG 400×225]}`,
  unos 7 cuadros alrededor del momento con los jugadores de la jugada marcados; `clave` es el
  índice del cuadro más cercano a `t`. El Visor los pasa en loop o los congela en la clave.
- `parecidos` (opcional, si el analizador reconoció la apariencia): `{id: [[otro_id, coseno], …]}`,
  los 5 seguimientos del mismo equipo, nunca a la vez en cancha, que más se parecen. Con
  `umbral_parecido` (el coseno desde el que dos tramos son la misma persona en ese partido) el
  Visor ordena las sugerencias de unión y las marca «Muy parecido» / «Parecido» / «Poco parecido».
- Si un mismo partido se vuelve a exportar (cambia `meta.generado`), el Visor trae la revisión
  guardada más reciente con el mismo `meta.titulo`.
