# Analizador de video (prueba local)

Primera prueba del análisis de partidos por IA (ver `docs/ANALISIS_VIDEO_IA.md`).
Toma un tramo de un partido y te devuelve:

- **resultado.mp4**: el video con cada jugador marcado (azul = equipo A, naranja = equipo B, los mismos colores que el Visor;
  gris = árbitros y arqueros con otro color, amarillo = pelota) y, abajo, el **radar 2D** de la cancha;
- **mapas de calor** de cada equipo y de la pelota;
- **jugadores.csv**: distancia, metros por minuto, velocidad máxima y media, y sprints de cada seguimiento;
- **informe.html**: todo junto, más los números para evaluar la calidad;
- **datos.json**: las posiciones en metros, cuadro por cuadro.

Todavía no escribe nada en la app ni en la base: es para ver si con nuestras cámaras alcanza.

---

## 0. La forma fácil: «Abrir Analizador»

Doble clic en **`Abrir Analizador.bat`** (Windows) o **`Abrir Analizador.command`** (Mac/Linux).
Se abre una página en el navegador que lleva de la mano en 4 pasos:

1. **Preparar**: la primera vez baja [uv](https://docs.astral.sh/uv/) y un Python 3.12 propio
   (no hace falta tener Python instalado), y con «Instalar lo que falta» instala torch
   (con CUDA si hay placa NVIDIA, si no la versión CPU) y `requirements.txt` en `.venv`.
2. **El partido**: archivo (con «Buscar…») o link, nombre, tramo, medidas de la cancha,
   calidad (Rápida 5 fps/small · Normal 10/medium · Máxima 25/medium) y calibración
   (nueva o la de otro partido con la misma cámara).
3. **Analizando**: corre `analizar.py --no-abrir`, muestra etapas, avance y cuánto falta;
   «Detener» corta sin perder lo hecho y «Retomar» sigue donde quedó.
4. **Verlo en el Visor**: abre `virtual-club.ar/video-analytics` y la carpeta con el `partido.json`.

Al terminar, el analizador saca del video las **fotos de cada jugador** y unos **clips de las
jugadas para revisar** (`fotos.py`) y las mete en `partido.json`, para que la Revisión del Visor
las muestre aunque se vea con YouTube. Para un partido analizado antes de esto: en «Partidos
analizados», **Actualizar** y «Analizar» (reusa lo detectado y la calibración), o
`python exportar.py resultados/<partido> [video.mp4]`.

La página la sirve `lanzador.py` (sólo biblioteca estándar) en `127.0.0.1`, con una clave
al azar en cada arranque: no se ve desde la red y no sube nada. La ventana negra es el
servidor: hay que dejarla abierta. Cada partido queda en `resultados/<nombre>/`, con un
`pedido.json` que guarda lo que se pidió (para Retomar).

Si algo de eso falla, lo de abajo es el camino manual (el mismo que usa el lanzador por dentro).

---

## 1. Instalar (una sola vez, en Windows)

1. **Python 3.11 o 3.12** desde https://www.python.org/downloads/. En el instalador tildá **"Add python.exe to PATH"**.
2. **ffmpeg** ya no hace falta instalarlo aparte: viene con los paquetes de Python (`imageio-ffmpeg`).
3. **Traer el código.** En VS Code, con la carpeta del repo abierta, abrí la terminal (`Ctrl` + `ñ`) y:
   ```
   git fetch origin
   git checkout main
   git pull
   ```
   (Si todavía no está en `main`: `git checkout claude/wonderful-thompson-2cj9um` y `git pull`.)
4. **Crear el entorno de Python:**
   ```
   cd analizador
   python -m venv .venv
   .venv\Scripts\activate
   ```
   Fijate la versión con `python --version`. Si es **3.13 o más nueva**, torch puede no instalarse:
   instalá además Python 3.12 y creá el entorno con esa versión:
   ```
   py -3.12 -m venv .venv
   ```
   Si PowerShell dice que no puede ejecutar scripts, corré una vez
   `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` y repetí la última línea.
5. **Instalar torch.** Para saber si tenés placa NVIDIA: corré `nvidia-smi`. Si muestra una tabla, tenés.
   - **Con placa NVIDIA:**
     ```
     pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
     ```
   - **Sin placa:**
     ```
     pip install torch torchvision
     ```
6. **El resto:**
   ```
   pip install -r requirements.txt
   ```

La primera vez que corre baja el modelo (unos 130 MB).

**Para verificar que quedó todo instalado** (con el entorno activado; tiene que imprimir dos versiones, sin errores):
```
python -c "import torch, cv2; print(torch.__version__, cv2.__version__)"
```

## 2. Correr la prueba con el partido vs 25 de Mayo (Tercera, 22/09)

En el resumen ese partido tiene el PT en el segundo 5 del video. Arrancamos un minuto
después y analizamos 5 minutos:

```
python analizar.py --video "https://youtu.be/M0JUKcmyOWc" --desde 65 --duracion 300 --salida resultados/25demayo
```

Sin placa NVIDIA va a tardar bastante: probá primero con menos cuadros y un modelo más liviano,

```
python analizar.py --video "https://youtu.be/M0JUKcmyOWc" --desde 65 --duracion 120 --fps 5 --modelo small --salida resultados/25demayo_corto
```

**Si se corta** (luz, la compu se apaga, cerrás la ventana): volvé a correr **el mismo comando**.
La detección se guarda de a un minuto de video en `resultados/.../deteccion/` y sigue desde el
último minuto terminado. Si cambiás algo que afecta la detección (cuadros por segundo, modelo,
calibración, tramo), los minutos viejos se apartan en `deteccion_vieja_...` y se detecta de nuevo.

### La medida de la cancha

Por defecto se toma una cancha de **40 × 20 m**. Si la cancha es otra (el reglamento permite de
25 a 42 m de largo y de 15 a 25 m de ancho), **medila y pasala**: 2 m de error en el largo son un
5% de error en todas las distancias y velocidades.

```
python analizar.py --video partido.mp4 --largo 38 --ancho 19 --salida resultados/otra_cancha
```

Las marcas (círculo de 3 m, áreas de 6 m, penal a 6 m, doble penal a 10 m, arco de 3 m) son
siempre las mismas: el programa las ubica solo a partir del largo y el ancho.

### La calibración (la ventana que se abre)

Para pasar de píxeles a metros, el programa necesita saber dónde está la cancha en la imagen.
Se abre un cuadro del video; arriba te dice qué punto marcar y abajo a la derecha te lo
muestra en una cancha chica (el círculo amarillo), para no confundir izquierda y derecha.

| Tecla | Qué hace |
|---|---|
| **Clic** | Marca el punto que te pide |
| **S** | Ese punto no se ve: lo salteás |
| **G** | Saltea todo el grupo (por ejemplo, "Zona de cambios banda lejana" si no tiene marcas) |
| **Z** | Deshace el último |
| **ENTER** | Terminar (mínimo 4 puntos; con **8 o más** se mide el error y se corrige el lente) |
| **ESC** | Salir |

Los puntos vienen por grupos: bordes, centro, penales, cada área (bases de los palos, donde el
área toca la línea de fondo y las puntas de la recta del área) y las marcas de la zona de cambios.

- "Izquierda", "derecha", "lejana" y "cercana" son **como se ve en el video**.
- Marcá donde se cruzan las líneas, lo más preciso que puedas: un error de unos pocos
  píxeles en la otra punta de la cancha es casi un metro.
- Si las esquinas cercanas quedan fuera de cuadro, usá la mitad de cancha, el círculo central, los
  puntos penales y las áreas.
- Al terminar te muestra **la cancha dibujada en amarillo encima del video** y el **error estimado
  en metros** (cada punto se predice calibrando sin él). Si pasa de 0,5 m, fijate cuál es el
  "peor punto" que te indica: casi siempre es un clic mal puesto. ENTER si está bien, R para rehacer.
- **Cámaras gran angular** (de acción, en una esquina): con 6 puntos o más el programa prueba
  corregir la curva del lente y se queda con la corrección sólo si baja el error de verdad. Las
  líneas amarillas tienen que seguir las curvas de las líneas del video.

La calibración queda guardada en la carpeta de resultados (`calibracion.json`, con las medidas de
la cancha). Para reusarla con otro tramo del mismo video: `--calib resultados/25demayo/calibracion.json`.

### Todas las opciones

| Opción | Para qué | Por defecto |
|---|---|---|
| `--video` | Link de YouTube/Vimeo/Drive, o un archivo `.mp4` | — |
| `--desde` | Segundo del video donde empezar | 0 |
| `--duracion` | Cuántos segundos analizar (0 = hasta el final) | 300 |
| `--salida` | Carpeta de resultados | resultados/prueba |
| `--calib` | Reusar una calibración | — |
| `--largo`, `--ancho` | Medidas de la cancha en metros | 40 × 20 (o las de la calibración) |
| `--fps` | Cuadros por segundo que se analizan. 10 alcanza para jugadores; 25 ayuda con la pelota | 10 |
| `--modelo` | `nano`, `small` o `medium` (más grande = más preciso y más lento) | medium |
| `--pelota-fina` | Buscar la pelota también en recortes a tamaño real (`si`, `no`, `auto` = sí con GPU) | auto |
| `--dorsales` | Intentar leer el número de la camiseta (`si`, `no`) | si |
| `--pelota-futsal` | Usar el detector de pelota entrenado con futsal en los recortes, si existe (`auto`, `no`) | auto |

### Detector de pelota entrenado con futsal (opcional)

La IA de fábrica (RF-DETR entrenada con COCO) conoce "pelota de deporte" en general: en
videos de futsal desde la tribuna ve la pelota menos de la mitad del tiempo, y sin pelota no
hay remates. Se puede afinar una IA chica (RF-DETR Nano) sólo para la pelota de futsal:

1. En **Roboflow Universe** (universe.roboflow.com, cuenta gratis) buscá `futsal ball`.
   Elegí uno o más datasets con fotos parecidas a tus videos (cámara alta, cancha cerrada).
2. **Download Dataset → formato COCO (o YOLO) → Download zip to computer**. Varios zip se juntan.
3. En el Analizador, tarjeta **Detector de pelota de futsal → Elegir los .zip… → Entrenar**.
   O a mano: `python entrenar_pelota.py futsal1.zip futsal2.zip --epocas 40`.
4. Arma recortes de 576×576 alrededor de cada pelota (más recortes sin pelota), entrena,
   mide en las fotos de prueba cuántas pelotas encuentra y deja `modelos/pelota_futsal.pth`.
   Con una placa tipo RTX 3060 son 1 a 3 horas; sin placa NVIDIA no conviene.
5. Desde ahí el analizador lo usa solo en los recortes. Como cambia la detección, un partido
   ya analizado hay que **analizarlo de nuevo** (no alcanza «Actualizar»).

Las imágenes de Roboflow tienen la licencia que diga cada dataset (casi todas CC BY 4.0).
Nada sale de tu compu: se descargan, se entrena local y el modelo queda en `modelos/`.

## 3. Qué mirar y qué mandarme

Al terminar se abre `informe.html`. Tiene dos bloques de números.

> Para ver el partido con gráficos, la repetición en 2D y corregir lo que la IA no sabe (quién es
> quién, si un remate fue gol), abrí `partido.json` en el **Visor** (ver `../visor/README.md`).
> Si tenés un `datos.json` de una corrida anterior: `python exportar.py resultados/25demayo`.

**Calidad de la detección** (lo primero que hay que mirar):

| Número | Qué significa | Lo ideal |
|---|---|---|
| Jugadores de campo por cuadro A / B | Cuántos detecta de cada equipo, sin contar arqueros | cerca de 4 / 4 |
| Arqueros · árbitros | Cuántos seguimientos reconoció como arquero y como árbitro | pocos de cada uno |
| Cuadros con la pelota | En qué % de los cuadros la encontró (y cuánto completando huecos cortos) | cuanto más, mejor (todavía no está entrenado para futsal) |
| Candidatos descartados por quietos | "Pelotas" que no se movían: el punto penal, una de repuesto al lado del banco | — |
| Seguimientos de 3 s o más | En cuántos "pedazos" quedó cortado el seguimiento | cuanto más cerca de 14, mejor |
| Tiempo de proceso | Cuánto tardó tu compu | para estimar un partido entero |

**El juego (estimaciones):** posesión (con la parte del tiempo que se pudo asignar), pases,
recuperaciones, candidatos a remate y toques en el área rival. Abajo hay una lista de eventos con
el segundo del video, para ir a verlos.

**Mandame:**
1. Una captura del informe (los dos bloques de números).
2. Una captura de `calibracion.jpg` (la cancha amarilla sobre el video) y el error que te dio.
3. Si podés, subí `resultado.mp4` a Drive y pasame el link.
4. Qué compu usaste y si tiene placa NVIDIA.
5. Si tenés ganas: 3 o 4 pases y 1 o 2 remates de la lista de eventos, con un "estuvo bien" o "no
   fue así". Es lo que nos dice qué tan confiables son.

## Cómo trabaja (versión 4: adaptada a futsal)

1. **Detecta** personas y **todos los candidatos a pelota** de cada cuadro, por bloques de un
   minuto que se pueden retomar. La pelota se busca además en recortes a tamaño real del video
   (el modelo achica la imagen a 576 px y del lado lejano la pelota desaparece). Se descartan los
   candidatos de un tamaño imposible para una pelota de futsal en ese lugar de la cancha.
2. **Separa los colores de camiseta en cada cuadro**, sin el color del piso. En futsal puede haber
   cinco colores en cancha (dos equipos, dos arqueros y los árbitros): los dos grupos más grandes
   son los equipos y el resto queda como "otros". Un grupo de "otros" que juega en el medio de la
   cancha (no en la banda como los árbitros ni en el arco como los arqueros) y con un color
   parecido al de un equipo es ese equipo con otra luz: en el primer partido real, las camisetas
   de 25 de Mayo con sombra se leían grises y medio equipo quedaba afuera.
3. **Sigue a los jugadores dentro de su color**: dos jugadores de distinto color que se cruzan
   no pueden intercambiar el número. Un jugador tapado se espera hasta 3 s.
4. **Descarta** a quien no juega: quieto fuera de las líneas (banco, público) o fuera de las
   líneas con camiseta de equipo (suplentes entrando en calor).
5. **Une los tramos** del mismo equipo: si uno termina y otro empieza dentro de 4 s, cerca y a una
   distancia que se puede correr, es el mismo jugador (nunca une dos que estuvieron a la vez).
6. **Arqueros y árbitros.** De los "otros", el que camina por la banda es árbitro; el que pasa el
   tiempo cerca de un arco es arquero, y es del equipo que defiende ese arco en ese momento (se
   deduce de dónde están sus jugadores; sirve también después del cambio de lado).
7. **La pelota**: descarta los **puntos fijos**, lugares donde aparece una "pelota" casi todos
   los minutos (la marca del doble penal, la mesa de control, una pelota de repuesto; en el
   primer partido real eran 1 de cada 4 pelotas "vistas"). El punto central nunca se descarta.
   Después elige, mirando todo el tramo, la secuencia de candidatos que suma más confianza
   y que se puede recorrer a una velocidad posible. Lo que se queda quieto 20 s o más en el mismo
   lugar (el punto penal, una pelota de repuesto) no es la pelota. Si no se la ve, la secuencia se
   corta: sólo se completan huecos de hasta 0,6 s, y se marcan (en el radar se ve hueca).
8. **Pelota parada** (`reanudaciones.py`): reconoce cuándo el partido está parado y no cuenta
   nada ahí (ni posesión, ni pases, ni recuperaciones):
   - **saque del medio**: cada equipo en su mitad, alguien en el punto central sin rivales a
     menos de 3 m, por lo menos 1,5 s. No necesita ver la pelota. El primero del video es el
     inicio; uno después de cambiar de lado es el segundo tiempo; **cualquier otro quiere decir
     que hubo un gol** del equipo que no saca. El último remate (o el último toque) de ese
     equipo queda como **«¿Fue gol?»** para confirmar en la Revisión;
   - **lateral y corner**: la pelota quieta sobre la banda o en la esquina después de irse
     afuera o de no verse un rato (una pisada cerca de la línea no cuenta);
   - **saque de arco**: la pelota se va por el fondo y la toma el arquero en su área;
   - **pelota adentro del arco**: vista detrás de la línea de fondo (más de 0,3 m), entre los
     palos, tres veces en 1,5 s. Es la señal más directa de un gol y dice quién lo hizo (el
     que ataca ese arco) aunque los colores de un equipo se lean mal.
9. **El juego**: la tiene quien está a menos de 1 m (si un rival está casi igual de cerca, es una
   disputa). Entre dos controles seguidos: mismo equipo = pase; otro equipo = recuperación. Un
   rival que pasa pegado a la pelota un instante (menos de 0,25 s) entre dos del mismo equipo la
   rozó: no son dos recuperaciones. Un "pase" de menos de 2 m entre dos números del mismo equipo
   es el mismo jugador al que se le cortó el seguimiento. Una pelota que sale a más de 43 km/h hacia el arco rival
   después de un control es un candidato a remate, **salvo** que la reciba un compañero lejos
   del arco (es un pase, como el saque largo del arquero al pivot) o que salga de la otra mitad
   sin que se la vea llegar al arco.
10. **Lo físico**, con las zonas de intensidad de futsal: caminar (< 6 km/h), trote (6-12),
   media (12-18), alta (18-25) y sprint (> 25). Esfuerzos de alta intensidad y sprints de 1 s o
   más. Las distancias nunca se suman a través de un hueco del seguimiento. **Cajas cortadas**:
   cuando le tapan las piernas a alguien (al arquero, el arco y la red, todo el tiempo) la caja
   termina más arriba y el pie "salta" metros; se compara el alto de cada caja con el normal de
   una persona a esa altura de la imagen y las muy bajas no se usan para medir. La velocidad
   máxima es la mayor **sostenida durante 1 s**, como la miden los GPS: un pico de un cuadro es
   ruido.

### Los archivos que deja

| Archivo | Qué tiene |
|---|---|
| `informe.html` | Todo junto |
| `resultado.mp4` | El video con cada uno marcado (ARQ = arquero, ARB = árbitro) y el radar 2D abajo |
| `calor_A.png`, `calor_B.png`, `calor_pelota.png` | Mapas de calor |
| `jugadores.csv` | Por seguimiento: rol, distancia total y por zona, velocidades, esfuerzos, sprints, toques |
| `eventos.csv`, `eventos.json` | Pases, recuperaciones, candidatos a remate (con «probable gol») y saques (inicio, después de un gol, lateral, corner, saque de arco), con segundo del video y confianza |
| `partido.json` | **Lo que abre el Visor** (`../visor`): todo el partido en un archivo para verlo y revisarlo, con las fotos y los clips para la Revisión |
| `datos.json` | Las posiciones en metros cuadro por cuadro, los roles, la calibración y los eventos |
| `calibracion.json`, `calibracion.jpg` | La calibración y cómo queda dibujada sobre el video |
| `deteccion/` | Las detecciones por minuto (para retomar). Se puede borrar al terminar |

### Quién es quién: cómo se evita mezclar jugadores

El seguidor (ByteTrack) sólo mira cajas, así que cuando dos jugadores se cruzan puede seguir
con el que no era. Para que cada número sea una sola persona:

- **Color dudoso**: una detección lejos de todos los colores de camiseta (dos personas
  superpuestas, sombra) o a mitad de camino entre dos, va con el equipo de la caja con la que
  se superpone en el cuadro anterior, en vez de saltar de equipo.
- **Cortar**: un seguimiento se corta donde la caja salta más de lo que alguien corre
  (10 m/s) o donde la camiseta cambia de color y se mantiene distinta (0,4 s).
- **Unir con cuidado**: dos tramos se unen solos sólo si el hueco es corto (≤ 2,5 s), el
  segundo empieza donde se esperaba por la carrera del primero, la camiseta es la misma y no
  hay otro candidato parecido. Mejor un tramo cortado (se une en la Revisión mirando las
  fotos) que dos jugadores mezclados.
- **Un arquero por arco**: el que más se ve en ese arco; los otros "arqueros" que estaban al
  mismo tiempo, o que tienen bastante camiseta de equipo, son jugadores.

- **Apariencia** (`apariencia.py`): un modelo de reconocimiento de personas (OSNet-AIN,
  entrenado para reconocer a la misma persona en cámaras distintas) saca de cada recorte una
  "huella" de 512 números que resume complexión, piernas, calzado, pelo y ropa, dos veces por
  segundo. El umbral se calibra solo en cada partido: compara dos jugadores distintos del
  mismo equipo en el mismo instante contra el mismo seguimiento uno a tres segundos después.
  Si ese partido no separa bien (toma muy lejana, video borroso), la apariencia no se usa.
  Con la huella:
  - se corta un seguimiento donde la persona cambia de apariencia y no vuelve (un cruce);
  - se **veta** una unión automática si el final de un tramo y el comienzo del otro no se
    parecen (nunca une sólo por parecido: en las pruebas eso empeoraba);
  - el Visor ordena las sugerencias de «¿Es el mismo jugador…?» por parecido y lo marca
    («Muy parecido», «Parecido», «Poco parecido»).

  El modelo (8,7 MB, licencia MIT) se baja solo la primera vez a `analizador/modelos/` y se
  verifica. Necesita `onnxruntime` (lo instala «Instalar lo que falta»). Las huellas se
  guardan en `apariencia.npz` junto a la detección, así que «Actualizar» no las recalcula.
  Con placa NVIDIA y `onnxruntime-gpu` va en la placa; si no, en el procesador (unos minutos
  más por partido). Para no usarla: `--apariencia no`. Las huellas no salen de la compu: al
  `partido.json` sólo van los 5 tramos más parecidos de cada uno (`parecidos`) y el umbral
  (`umbral_parecido`).

- **Dorsales** (`dorsales.py`, experimental): de cada seguimiento se eligen hasta 24
  momentos en que el jugador se ve grande (80 px o más de alto), solo y entero; se recortan
  dos franjas del torso y un lector de texto (PARSeq, versión ONNX de OnnxTR, Apache 2.0,
  34,5 MB, se baja solo la primera vez) intenta leer un número de 1 o 2 cifras. Vale sólo lo
  que se repite: al menos 2 lecturas seguras (confianza ≥ 0,7) y el 60 % de los votos. Es la
  idea de Koshkina y Elder (CVPR 2024), sin su modelo de legibilidad ni el ajuste con
  camisetas: en una toma desde la tribuna lee a los que pasan cerca de la cámara y casi nunca
  a los del otro lado. En el Visor sale un chip «¿Dorsal 10?» en la tarjeta y «Mismo dorsal»
  en las sugerencias de unión (que suben o bajan según coincida). Deja `dorsales.html` en la
  carpeta del partido con los recortes y lo que leyó, para ver si en ese video se puede.
  Para no usarlo: `--dorsales no`.

`tests/test_identidades.py` lo mide con el partido simulado (sabe quién es quién de verdad)
y colores mal leídos a propósito.

`meta.firma_seguimientos` cambia cuando cambian los seguimientos: el Visor empieza una
revisión nueva (con el plantel de la anterior) en vez de ponerle nombres a la persona equivocada.

## Lo que esta versión todavía NO hace (y está previsto)

- Saber **quién es quién** sola: cada número es un seguimiento, no un jugador. La apariencia
  ayuda a no mezclar y a sugerir, pero los nombres se ponen en la Revisión del Visor; más
  adelante se ayuda con los cambios de la toma en vivo.
- El **arquero-jugador** (5 contra 4) con camiseta de arquero en campo rival queda como "otros".
- **Goles seguros**: se deducen del saque del medio que viene después y se confirman en la
  Revisión. Un gol al final del video (sin el saque) no se ve.
- **Tiros libres y penales**: todavía no se reconocen como pelota parada.
- La pelota **por el aire** se proyecta en el piso más lejos de lo que está: los pases largos
  por arriba pueden salir corridos.
- Escribir en la app.

## Pruebas (para quien toque el código)

No hace falta GPU ni video: usan partidos simulados (cámara con lente gran angular, el punto penal
confundido con la pelota, arqueros, árbitros, pases y remates conocidos).

```
pip install pytest
python -m pytest tests
```

`python simular.py` arma un partido simulado completo (5 contra 5, arqueros, árbitros, cambios,
jugadores tapados, goles con su saque del medio, laterales, corners, saques de arco, pases de
primera y cajas con el ruido de un detector real: bamboleo del pie y piernas tapadas) y lo pasa
por el mismo análisis: es el partido de ejemplo del Visor. `simular(..., verdad={})` deja lo que
pasó de verdad, y `tests/test_reanudaciones.py` compara contra eso: en 5 minutos simulados
encuentra todos los goles, casi todos los laterales, ~85 % de los pases (casi sin falsos), los
remates sin pases disfrazados, y la distancia de los jugadores con ±3 % de error (el arquero,
+4 a +13 %).

`tests/test_partido_real.py` usa el `datos.json` del primer partido real (Libertadores vs
25 de Mayo, 5 minutos; sin video ni fotos) y cuida lo que se sabe que pasó: el saque inicial de
25 de Mayo, el gol de Libertadores a los 2:55 (con la pelota adentro del arco y el saque del medio
de los 3:20), los dos equipos completos y que la mesa de control no sea un lateral.

**El simulador sólo prueba lo que se le enseñó.** Lo que vale es comparar con un partido real
revisado a mano: ver `docs/validacion.md`.

## De dónde salen algunas ideas

Esta versión toma lecciones de dos proyectos abiertos (licencia MIT), reescritas para futsal:
- [jotadcc/ia-futbol-analytics](https://github.com/jotadcc/ia-futbol-analytics): trabajar por
  bloques que se retoman, el error del tiempo de espera de ByteTrack a pocos cuadros por segundo,
  elegir la pelota mirando el recorrido con "no se ve" como opción válida, separar equipo de
  identidad, y no confundir una pérdida con un pase errado.
- [Sujar-Henry/pitch-replay](https://github.com/Sujar-Henry/pitch-replay): medir la calibración
  dejando un punto afuera, descartar las "pelotas" quietas sobre las marcas del piso y no
  suavizar ni sumar distancias a través de huecos.

## Licencias

RF-DETR (Apache 2.0), trackers / ByteTrack (Apache 2.0), supervision (MIT), yt-dlp (Unlicense),
onnxruntime (MIT), OSNet-AIN de Kaiyang Zhou (deep-person-reid, MIT; pesos MSMT17 convertidos a
ONNX por mprib/osnet-ain-x1-0-msmt17-onnx).
PARSeq (Bautista y Atienza, Apache 2.0) en la versión ONNX de OnnxTR (Felix Dittrich, Apache 2.0).
No se usa YOLO de Ultralytics (AGPL).
