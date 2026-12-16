# Cómo saber si el análisis acierta (con partidos reales, no sólo simulados)

El simulador sirve para no romper nada y para probar ideas, pero **sólo prueba lo que se le
enseñó**: si el video real tiene un problema que el simulador no imita, el simulador no lo ve.
Para llegar al "98 % efectivo" hay que medir contra partidos reales revisados a mano, siempre con
los mismos pasos. Nada de esto sube video a ningún lado.

## 1. La planilla de verdad (eventos)

Mirá 5 minutos del `tramo.mp4` de un partido ya analizado y anotá lo que pasó en un
`verdad.csv` (se puede armar en Excel o Google Sheets y guardar como CSV):

```
tiempo,tipo,equipo,nota
0:00,inicio,B,
0:41,gol,A,Matoff
1:12,lateral,B,
1:30,remate,A,
2:05,corner,A,
3:10,arco,B,saque del arquero
,pases,A,31
,pases,B,27
```

- `tiempo`: el del tramo (m:ss), aproximado está bien (±2-6 s según el tipo).
- `tipo`: `inicio`, `gol`, `lateral`, `corner`, `arco` (saque de arco), `remate`, `pases`
  (sin tiempo: en `nota` va cuántos hubo).
- `equipo`: A o B como quedaron en el Visor (A es el azul).
- Sólo se compara lo que anotaste. Para decir que no hubo corners: `,corner,,0`.

Después:

```
python validar.py "resultados/2026 Fecha 21 3ra vs 25 de Mayo" verdad.csv
```

Dice, para cada tipo, cuántos encontró (recall), cuántos de los que marcó son reales (precisión)
y los tiempos de los que faltaron o sobraron, para ir a mirarlos. Con dos o tres partidos así ya
se sabe qué ajustar y se puede repetir después de cada cambio para ver si mejoró de verdad.

Contar pases mirando el video es lo más pesado: alcanza con 2 minutos bien contados.

## 2. Distancias y velocidades: tres pruebas en la cancha

No hay forma de saber la distancia real de un partido sin GPS, pero sí se puede probar el sistema
con recorridos conocidos, filmados con **la misma cámara y en el mismo lugar** que los partidos:

1. **El arquero quieto**: 1 minuto parado bajo el arco (moviéndose como en un partido, pero sin
   desplazarse). La distancia real es casi 0: lo que mida es el ruido.
2. **Vueltas a la cancha**: alguien trota 2 vueltas por las líneas (2 × 120 m = 240 m en una
   cancha de 40 × 20).
3. **Pique de 20 m**: de una línea marcada a otra, con un cronómetro (o contando cuadros del
   video). Da la velocidad real para comparar con la máxima que informa.

Con eso se ajusta el filtro de distancias para esa cámara, en vez de adivinar.

## 3. Mandarme los datos (sin video)

Para buscar los errores en el partido real me sirve el **`datos.json`** de la carpeta del partido:
tiene las posiciones en metros y las cajas de cada jugador cuadro por cuadro, la pelota, los
eventos y la calibración. **No tiene video, ni fotos, ni nombres.** Con eso puedo medir, por ejemplo,
cuánto "salta" la caja del arquero o dónde se perdió un pase.

Ojo: el repositorio `futsal-analytics` es **público**. El `partido.json` lleva las fotos de los
jugadores: ese no conviene subirlo ahí. El `datos.json` no tiene fotos ni nombres, pero igual se
puede mandar por otro lado si preferís que no quede público.

## 4. Lo que se investigó (motores que ya existen)

| Qué | Para qué serviría | Estado |
|---|---|---|
| [jotadcc/ia-futbol-analytics](https://github.com/jotadcc/ia-futbol-analytics) | De donde salió la idea. En su partido real: ~27 de 40 pases sugeridos bien (68 %), ~13 de 20 cambios de posesión, pelota ubicada ~75 % del tiempo. El marcador lo corrigieron mirando los **saques del medio** ("un tiempo apuntaba a un saque: hubo que buscar el gol para atrás"). | Ya tomado: detección por bloques, candidatos de pelota, y ahora el gol por el saque del medio. |
| [Sujar-Henry/pitch-replay](https://github.com/Sujar-Henry/pitch-replay) | Velocidad "sostenida" (ventana centrada), sprints de 1 s, descartar puntos con saltos imposibles. En su hoja de ruta: detector de pelota afinado, números de camiseta, eventos validados. | Ya tomado lo de la velocidad y los saltos. |
| [roboflow/sports](https://github.com/roboflow/sports) | Detector de **pelota** entrenado aparte y pasado por recortes (`InferenceSlicer`), equipos por apariencia (SigLIP + UMAP + KMeans), puntos de la cancha automáticos. | El analizador ya busca la pelota en recortes. El paso grande sería **un detector de pelota entrenado con futsal**. |
| Datos de futsal en Roboflow Universe ([jugadores y pelota](https://universe.roboflow.com/masters-program/futsal-player-and-ball-detection-ch025/dataset/), [futsal-player](https://universe.roboflow.com/adios-k6drb/futsal-player), puntos de cancha de futsal, [paper](https://ceur-ws.org/Vol-4213/paper11.pdf)) | Imágenes reales de futsal etiquetadas: para **medir** qué tan bien ve la pelota y los jugadores nuestro detector, y para **afinarlo** (entrenar RF-DETR con pelota de futsal). | Lo más prometedor para los pases: la mayoría de los que faltan es porque no se vio la pelota. Entrenar lleva horas de GPU (la GTX 1660 alcanza, lento). |
| Números de camiseta ([Koshkina y Elder](https://arxiv.org/abs/2405.13896), código `mkoshkina/jersey-number-pipeline`) | Leer el dorsal: resolvería "quién es quién" sin revisión manual. 87 % en fútbol. | Con una cámara de tribuna los números se ven chicos: hay que probar con tu video si se leen. |
| Detección de acciones de SoccerNet ([T-DEED](https://github.com/arturxe2/T-DEED), [sn-spotting](https://github.com/soccernet/sn-spotting)) | Reconocer pase, remate, lateral, gol directamente del video. 12 tipos de acción. | Entrenado con transmisiones de TV de fútbol (otra cámara, otro deporte); los datos piden un acuerdo (NDA). No sirve tal cual para futsal con una cámara fija. |

**Conclusión:** no hay un motor de futsal listo para usar. Lo que más exactitud puede dar, en este
orden: (1) medir con partidos reales (esta guía), (2) un detector de pelota afinado con imágenes de
futsal, (3) leer los dorsales si la cámara lo permite.
