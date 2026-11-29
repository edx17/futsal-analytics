# Brief para Lovable · VirtualClub · Pantalla principal ("Centro de mando")

> Pegá todo este texto en un proyecto **nuevo** de Lovable. Adjuntá la captura
> actual de la pantalla principal (escritorio y, si tenés, celular).

---

## 0. Reglas del pedido (leer primero)

- **Sólo diseño.** Es un mockup navegable con **datos de ejemplo escritos a mano**.
  No conectes Supabase, ninguna base de datos, ni GitHub. No hace falta login.
- **No inventes funciones nuevas.** Rediseñá lo que ya existe (lista abajo).
  Podés proponer cómo agrupar, jerarquizar y mostrar, pero los datos son éstos.
- **Idioma:** español rioplatense ("Cargá", "Tocá", "Nadie debe nada. Al día.").
- **Entregá 3 variantes** de la misma pantalla (ver punto 6), con un selector
  arriba para pasar de una a otra, y un botón para ver cada una en
  **escritorio (1440 px)** y **celular (390 px)**.

---

## 1. Qué es VirtualClub

Una app para clubes de **futsal** (fútbol de salón, 5 vs 5) de Argentina.
La usan el cuerpo técnico (DT, preparador físico, ayudantes), la comisión
(manager, tesorero) y los jugadores. Toma de datos en vivo de los partidos,
análisis, plantel, entrenamientos, tesorería y juegos para los chicos.

La **pantalla principal** ("Centro de mando") es lo primero que ven al entrar.
Su trabajo: **en 5 segundos, decirte qué tenés que resolver hoy** y llevarte
a hacerlo. Lo que no es accionable va más abajo.

**Cuándo y dónde se usa:** mucho desde el **celular**, al costado de la cancha,
a veces con sol, con una mano. También en la PC del club para planificar.

---

## 2. Identidad visual (lo que hay que respetar)

- **Tema oscuro** de base. Fondo `#000000`, paneles `#111111`, bordes `#222222`.
- **Acento verde** `#00ff88` (marca). Texto `#ffffff`, secundario `#888888`.
- Colores de estado que ya se usan: rojo para alertas/derrotas, amarillo
  para avisos/empates, verde para victorias/ok, violeta para video, azul
  para información.
- **Tipografía:** Outfit (títulos y cuerpo). Números grandes en una condensada
  tipo Barlow Condensed está bien.
- Logo "VF" (cuadrado naranja/negro) y el escudo de cada club (circular).
- Se puede refinar todo esto (grises, sombras, radios, jerarquía), pero que
  se siga reconociendo: **oscuro + verde**.

**Lo que hoy no funciona y queremos mejorar:**
- Todo pesa lo mismo: muchos recuadros iguales con borde de color, cuesta
  saber qué mirar primero.
- Mucho texto chico y gris, difícil de leer en el celular.
- Bloques vacíos ("Sin análisis del último partido", "Semana despejada")
  ocupan el mismo lugar que los que tienen información.
- Los encabezados de cada bloque son todos iguales (MAYÚSCULAS chiquitas).

---

## 3. La pantalla, pieza por pieza (todo esto tiene que estar)

### 3.1 Cabecera
- Escudo del club + rótulo "CENTRO DE MANDO · MANAGER" + nombre del club
  ("LIBERTADORES SC" → usá **"CLUB ATLÉTICO EJEMPLO"**).
- Selector de **rama**: TODAS · MASC · FEM (segmentado).
- Selector de **categoría**: Todas / Primera / Tercera / Cuarta…
- (Sólo superusuario) selector de **club**.
- Campanita de notificaciones con contador.
- Botón **Editar** (para elegir y ordenar los bloques) y botón **QR** (acceso
  de jugadores).

### 3.2 Franja "Hoy"
Una línea fija arriba: "HOY · DOM 29/11 · Hoy no hay nada agendado" o
"Entrenamiento 19 h · Partido vs Unión Oeste 21 h", con un chip "2 avisos".
Se puede cerrar.

### 3.3 Bloques (los elige y ordena cada usuario con "Editar")
Cada rol arranca con un orden distinto. Para el mockup usá el del **manager**:

1. **Requiere tu atención** (lo más importante, arriba de todo): lista de
   alertas accionables, cada una con ícono, título y detalle, y flecha para ir.
   Ej.: "PÉREZ, a una del corte — 4 amarillas en Primera";
   "2 jugadores sin tutor a quién llamar — 2 sin ningún tutor cargado";
   "Vence el apto de 3 jugadores esta semana".
2. **Los próximos 7 días**: agenda (partidos, entrenamientos, cumpleaños).
   Ej.: "Mié 2/12 · Entrenamiento 19 h"; "Sáb 5/12 · vs Sportivo Sur (L) 16 h".
   Vacía: "Semana despejada. Nada agendado."
3. **Próximo partido**: rival, fecha, hora, local/visitante, torneo, y
   botón "Citación".
4. **La plata del mes** (sólo manager/tesorero): Entró $ 1.250.000 ·
   Salió $ 430.000 · Saldo $ 820.000; "Falta cobrar $ 180.000 (12 cuotas)".
5. **Qué falta cargar**: "Sin apto cargado 19", "Sin tutor a quién llamar 2",
   "Wellness de hoy 8 de 14".
6. **Accesos rápidos**: 6 botones con ícono (Nuevo partido, Microciclo,
   Wellness, Scouting, Disciplina, Plantel) + "ver los 11".
7. **Estado del equipo / torneo**: Pts 46 · DG −2 · V-E-D 13-7-12 ·
   GF/GC 84/86, con la etiqueta "Forma estable".
8. **Forma · últimos 5**: V V E D V (círculos de color) + xG del último.
9. **Figuras del último partido**: 3 jugadores con foto, nota (8.6, 8.1, 7.7).
   Vacía: "Sin análisis del último partido".
10. **Último resultado**: "Torneo 2026 · vs R. Central 1 - 4", botones
    "Resumen" y "Video".
11. **Tablón de anuncios**: 2–3 novedades con autor y fecha.
    Vacía: "Sin novedades recientes."

Otros bloques que existen (para el cuerpo técnico; mostralos en una de las
variantes si suman): **Wellness sin cargar**, **Carga del plantel** (carga
de entrenamiento), **Pulso del plantel** (estado anímico/físico promedio).

### 3.4 Navegación
- **Escritorio:** barra lateral izquierda colapsable con logo "VIRTUAL.CLUB",
  "Centro de mando" y grupos plegables (Operaciones, Competición, Análisis,
  Planificación, Plantel, Juegos, Configurador GOD, Administración, Sistema),
  abajo "Manual de uso" y "Cerrar sesión".
- **Celular:** barra inferior fija: Inicio · Hoy · (+) botón central grande ·
  Stats · Menú.
- Botón flotante verde abajo a la derecha: **Anotador** (notas rápidas).

---

## 4. Datos de ejemplo (usá éstos, no inventes nombres reales)

Club: Club Atlético Ejemplo · Rama Masculino · Categoría Primera.
Jugadores: Pérez, Gómez, Ruiz, Sosa, Díaz, Vera, Luna, Benítez.
Rivales: Atlético Norte, Sportivo Sur, Unión Oeste, Deportivo Centro,
Racing Este, R. Central.

Incluí **un estado vacío** de cada bloque en alguna variante (cómo se ve
cuando no hay datos): que ocupe menos lugar y no parezca un error.

---

## 5. Requisitos de uso

- **Celular primero:** todo tiene que entenderse y tocarse con el pulgar.
  Botones de al menos 44 px de alto. Texto mínimo 13–14 px.
- **Jerarquía clara:** lo urgente (Requiere tu atención, Hoy) se ve primero
  y distinto; lo informativo (torneo, tablón) más tranquilo.
- **Números grandes** para lo que se mira de un vistazo (saldo, puntos,
  resultado).
- **Contraste alto** (se usa al sol).
- Nada de animaciones largas; transiciones cortas.
- Escritorio: grilla de 3 columnas (los bloques ocupan 1, 2 o 3 columnas).
  Tablet: 2. Celular: 1.

---

## 6. Las 3 variantes que quiero comparar

- **A · "Refinada":** la misma estructura de hoy, ordenada y pulida: menos
  bordes de color, mejor tipografía, jerarquía por tamaño y espacio, bloques
  vacíos compactos.
- **B · "Tablero de partido":** inspirada en los gráficos de TV deportiva:
  una franja superior fuerte con lo de hoy y el próximo partido, números
  grandes, tarjetas con más contraste.
- **C · "Bandeja de trabajo":** arriba una lista única de "cosas para hacer
  hoy" (alertas + lo que falta cargar + agenda de hoy, ordenadas por
  urgencia, cada una con su botón de acción) y abajo el resto en un resumen
  compacto.

Para cada variante: escritorio y celular, con datos y con un par de bloques
vacíos.

---

## 7. Qué NO hacer

- No conectar Supabase / bases / GitHub ni pedir claves.
- No cambiar los nombres de las secciones del menú ni agregar módulos nuevos.
- No usar fotos reales de personas (usá iniciales o siluetas).
- No pasar a tema claro.
