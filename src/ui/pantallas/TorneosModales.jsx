import React from 'react';
import { Icono } from '../../iconos';

/* MIS TORNEOS · interfaz moderna (parte 3: ventanas)
 *
 * Ruedas, nuevo torneo, agregar fecha, importar fechas pegadas y
 * sincronizar con el archivo de la liga. Sólo la vista: lo que se guarda y
 * cómo se arma el plan de sincronización sigue en pages/Torneos.jsx.
 */

/* `fijo`: las que tienen mucho para cargar no se cierran tocando afuera,
   para no perder lo escrito por un toque de más. */
function Ventana({ titulo, sub, onCerrar, ancho = 520, pie, children, encima, fijo }) {
  return (
    <div className={encima ? 'tn-modal-fondo encima' : 'tn-modal-fondo'} onClick={fijo ? undefined : onCerrar}>
      <div className="tn-modal" role="dialog" aria-label={titulo} style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">{sub || 'Mis torneos'}</div><h2>{titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

function Campo({ rotulo, children, ancho }) {
  return <label className={ancho ? 'np-campo tn-editor-ancho' : 'np-campo'}><span className="m-rotulo">{rotulo}</span>{children}</label>;
}

function Avisos({ items, max = 99 }) {
  if (!items?.length) return null;
  return (
    <div className="tn-avisos">
      {items.slice(0, max).map((a, i) => <div key={i}><Icono nombre="aviso" size={14} />{a}</div>)}
      {items.length > max && <div>y {items.length - max} más.</div>}
    </div>
  );
}

/* Un grupo de la sincronización: casilla para el grupo entero y una por partido. */
function GrupoSync({ titulo, items, apagado, elegidos, onGrupo, onItem }) {
  if (!items?.length) return null;
  const n = items.filter((i) => elegidos.has(i.clave)).length;
  return (
    <details className={apagado ? 'tn-grupo apagado' : 'tn-grupo'}>
      <summary>
        <input type="checkbox" checked={!apagado && n > 0} ref={(el) => { if (el) el.indeterminate = !apagado && n > 0 && n < items.length; }}
          onChange={onGrupo} onClick={(e) => e.stopPropagation()} aria-label={`Traer ${titulo}`} />
        <span>{titulo}</span>
        <b>{apagado ? 0 : n} / {items.length}</b>
      </summary>
      <div className="tn-grupo-lista">
        {items.slice(0, 400).map((it) => (
          <label key={it.clave}>
            <input type="checkbox" checked={elegidos.has(it.clave)} onChange={() => onItem(it)} />
            <span><span className="tn-grupo-desc">{it.desc}</span>{it.detalle ? ` · ${it.detalle}` : ''}</span>
          </label>
        ))}
      </div>
    </details>
  );
}

function ListaSync({ titulo, items }) {
  if (!items?.length) return null;
  return (
    <details className="tn-grupo">
      <summary><span>{titulo}</span><b>{items.length}</b></summary>
      <div className="tn-grupo-lista">{items.slice(0, 300).map((t, i) => <div key={i} className="tn-grupo-txt">{t}</div>)}</div>
    </details>
  );
}

export default function TorneosModales({ v }) {
  const {
    torneoActivo, categoriasUnicas, rivales, miClubGlobal, ID_MI_CLUB,
    mostrarModalRuedas, setMostrarModalRuedas, formRuedas, setFormRuedas, jornadasOrdenadas, handleGuardarRuedas,
    mostrarModalTorneo, setMostrarModalTorneo, formTorneo, setFormTorneo, handleGuardarTorneo,
    mostrarModalFixture, setMostrarModalFixture, formFixture, setFormFixture, handleGuardarFixture, setAvisosImport, avisosImport, setMostrarModalImportar,
    agregarPartidoMultiple, removerPartidoMultiple, actualizarPartidoMultiple,
    mostrarModalImportar, textoPegado, setTextoPegado, importarFechasPegadas,
    mostrarSync, setMostrarSync, ligaCompetencias, ligaElegida, setLigaElegida, traerDeLiga, trayendoLiga, syncArchivo, leerArchivoSync,
    syncSinResolverOriginal, syncResueltos, setSyncResueltos, syncPlan, syncItems, syncGruposOff, syncElegidos, alternarGrupoSync, alternarItemSync, aplicarSync, sincronizando,
  } = v;

  const opcionesEquipos = (
    <>
      <option value={ID_MI_CLUB}>{miClubGlobal} (mi club)</option>
      {rivales.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
    </>
  );
  const nRueda = parseInt(formRuedas.fechas_primera_rueda, 10);

  return (
    <>
      {mostrarModalRuedas && (
        <Ventana titulo="Ruedas del torneo" sub={`${torneoActivo?.nombre || ''} · ${jornadasOrdenadas.length} fecha(s) cargada(s)`} ancho={460} onCerrar={() => setMostrarModalRuedas(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setMostrarModalRuedas(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={handleGuardarRuedas}>Guardar</button></>}>
          <Campo rotulo="¿Cuántas fechas tiene la primera rueda?">
            <input type="number" min="1" className="m-input" value={formRuedas.fechas_primera_rueda} onChange={(e) => setFormRuedas({ fechas_primera_rueda: e.target.value })} placeholder="Ej: 11" />
          </Campo>
          <div className="tn-recuadro">
            {!nRueda || nRueda < 1 ? 'Dejalo vacío para desactivar las ruedas en este torneo.' : (
              <>
                <div><b>Primera rueda:</b> fechas 1 a {nRueda}</div>
                <div><b>Segunda rueda:</b> fecha {nRueda + 1} en adelante{jornadasOrdenadas.length > nRueda ? ` (hasta la ${jornadasOrdenadas.length})` : ''}</div>
                {jornadasOrdenadas.length > 0 && nRueda >= jornadasOrdenadas.length && <div className="tn-aviso-txt"><Icono nombre="aviso" size={14} />El corte iguala o supera las fechas cargadas: la segunda rueda va a quedar vacía por ahora.</div>}
              </>
            )}
          </div>
          <p className="ct-ayuda">La rueda sale del número escrito en la jornada ("Fecha 7" → 7). Si una jornada no tiene número, se usa su posición en el fixture.</p>
        </Ventana>
      )}

      {mostrarModalTorneo && (
        <Ventana titulo="Nuevo torneo" ancho={440} onCerrar={() => setMostrarModalTorneo(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setMostrarModalTorneo(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={handleGuardarTorneo}>Guardar</button></>}>
          <Campo rotulo="Nombre"><input type="text" className="m-input" value={formTorneo.nombre} onChange={(e) => setFormTorneo({ ...formTorneo, nombre: e.target.value })} placeholder="Ej: Copa Argentina" /></Campo>
          <Campo rotulo="Tipo de competición">
            <div className="m-seg" role="group" aria-label="Tipo de competición">
              {[['Oficial', 'Oficial / liga'], ['Copa', 'Copa'], ['Amistoso', 'Amistoso']].map(([val, t]) => <button key={val} type="button" aria-pressed={formTorneo.tipo === val} onClick={() => setFormTorneo({ ...formTorneo, tipo: val })}>{t}</button>)}
            </div>
          </Campo>
          <Campo rotulo="Categoría">
            <select className="m-input" value={formTorneo.categoria} onChange={(e) => setFormTorneo({ ...formTorneo, categoria: e.target.value })}>{categoriasUnicas.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </Campo>
        </Ventana>
      )}

      {mostrarModalFixture && (
        <Ventana fijo titulo="Agregar fecha" sub={torneoActivo?.nombre} ancho={560} onCerrar={() => setMostrarModalFixture(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setMostrarModalFixture(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={handleGuardarFixture}>{formFixture.tipo_partido === 'multiple' ? 'Guardar fecha completa' : 'Agregar fecha'}</button></>}>
          <Campo rotulo="¿Quiénes juegan?">
            <div className="m-seg" role="group" aria-label="Quiénes juegan">
              {[['propio', 'Tu club (1 cruce)'], ['multiple', 'Fecha completa']].map(([val, t]) => <button key={val} type="button" aria-pressed={formFixture.tipo_partido === val} onClick={() => setFormFixture({ ...formFixture, tipo_partido: val })}>{t}</button>)}
            </div>
          </Campo>
          {formFixture.tipo_partido === 'propio' ? (
            <div className="tn-campos">
              <Campo rotulo="Rival" ancho>
                <select className="m-input" value={formFixture.rival_id} onChange={(e) => setFormFixture({ ...formFixture, rival_id: e.target.value })}>
                  <option value="">Elegí el rival…</option>
                  {rivales.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Jornada / fase"><input type="text" className="m-input" value={formFixture.jornada} onChange={(e) => setFormFixture({ ...formFixture, jornada: e.target.value })} placeholder="Ej: Fecha 1 o Semifinal" /></Campo>
              <Campo rotulo="Fecha del partido"><input type="date" className="m-input" value={formFixture.fecha_partido} onChange={(e) => setFormFixture({ ...formFixture, fecha_partido: e.target.value })} /></Campo>
              <Campo rotulo="Condición" ancho>
                <div className="m-seg" role="group" aria-label="Condición">
                  {['Local', 'Visitante', 'Neutral'].map((c) => <button key={c} type="button" aria-pressed={formFixture.condicion === c} onClick={() => setFormFixture({ ...formFixture, condicion: c })}>{c}</button>)}
                </div>
              </Campo>
            </div>
          ) : (
            <>
              <div className="tn-campos">
                <Campo rotulo="Jornada (para todos)"><input type="text" className="m-input" value={formFixture.jornada} onChange={(e) => setFormFixture({ ...formFixture, jornada: e.target.value })} placeholder="Ej: Fecha 1" /></Campo>
                <Campo rotulo="Día (opcional)"><input type="date" className="m-input" value={formFixture.fecha_partido} onChange={(e) => setFormFixture({ ...formFixture, fecha_partido: e.target.value })} /></Campo>
              </div>
              <button type="button" className="m-btn tn-btn-guiones" onClick={() => { setAvisosImport([]); setMostrarModalImportar(true); }}><Icono nombre="lista" size={15} />Importar fechas pegadas de la web de la liga</button>
              <Avisos items={avisosImport} />
              <span className="m-rotulo">Cruces de la fecha</span>
              <div className="tn-cruces-carga">
                {formFixture.partidos_multiples.map((p, i) => {
                  const mio = p.local_id === ID_MI_CLUB || p.visitante_id === ID_MI_CLUB;
                  return (
                    <div key={i} className={mio ? 'tn-cruce-form mio' : 'tn-cruce-form'}>
                      <div className="mb-cab">
                        <span className="tn-cruce-tit">Partido {i + 1}
                          {mio && <span className="mb-pastilla ok"><Icono nombre="estrella" size={12} />Tu partido · {p.local_id === ID_MI_CLUB ? 'local' : 'visitante'}</span>}
                          {p.jornada && <span className="mb-mut"> · {p.jornada}</span>}{p._crudo?.fecha && <span className="mb-mut"> · {p._crudo.fecha}</span>}
                        </span>
                        {formFixture.partidos_multiples.length > 1 && <button type="button" className="tn-ico peligro" aria-label={`Quitar partido ${i + 1}`} onClick={() => removerPartidoMultiple(i)}><Icono nombre="borrar" size={15} /></button>}
                      </div>
                      <div className="tn-campos">
                        <select className={!p.local_id && p._crudo ? 'm-input falta' : 'm-input'} aria-label="Local" value={p.local_id} onChange={(e) => actualizarPartidoMultiple(i, 'local_id', e.target.value)}>
                          <option value="">{p._crudo && !p.local_id ? `¿Quién es "${p._crudo.local}"?` : 'Local…'}</option>{opcionesEquipos}
                        </select>
                        <select className={!p.visitante_id && p._crudo ? 'm-input falta' : 'm-input'} aria-label="Visitante" value={p.visitante_id} onChange={(e) => actualizarPartidoMultiple(i, 'visitante_id', e.target.value)}>
                          <option value="">{p._crudo && !p.visitante_id ? `¿Quién es "${p._crudo.visitante}"?` : 'Visitante…'}</option>{opcionesEquipos}
                        </select>
                      </div>
                      <div className="tn-cruce-estado">
                        <div className="m-seg m-seg-chico" role="group" aria-label="Estado">
                          {['Pendiente', 'Finalizado'].map((e) => <button key={e} type="button" aria-pressed={p.estado === e} onClick={() => actualizarPartidoMultiple(i, 'estado', e)}>{e}</button>)}
                        </div>
                        {p.estado === 'Finalizado' ? (
                          <span className="tn-goles">
                            <input type="number" min="0" className="m-input" aria-label="Goles local" value={p.goles_local} onChange={(e) => actualizarPartidoMultiple(i, 'goles_local', e.target.value)} />
                            <b>–</b>
                            <input type="number" min="0" className="m-input" aria-label="Goles visitante" value={p.goles_visitante} onChange={(e) => actualizarPartidoMultiple(i, 'goles_visitante', e.target.value)} />
                          </span>
                        ) : <span className="mb-mut">Sin resultado todavía</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <button type="button" className="m-btn tn-btn-guiones" onClick={agregarPartidoMultiple}><Icono nombre="agregar" size={15} />Sumar otro cruce</button>
            </>
          )}
        </Ventana>
      )}

      {mostrarModalImportar && (
        <Ventana fijo titulo="Importar fechas" encima ancho={600} onCerrar={() => { setMostrarModalImportar(false); setTextoPegado(''); }}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => { setMostrarModalImportar(false); setTextoPegado(''); }}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={importarFechasPegadas}>Procesar</button></>}>
          <p className="ct-ayuda">Copiá la jornada desde la web de la liga y pegala acá tal cual, sin acomodar nada. Podés pegar varias jornadas de una: cada cruce se guarda con su propia fecha.</p>
          <textarea className="m-input tn-pegado" rows={12} value={textoPegado} onChange={(e) => setTextoPegado(e.target.value)} placeholder={'Jornada 22\nViernes, 21 de agosto\nVilla Heredia\n20:00\nExcursionistas\n…'} />
        </Ventana>
      )}

      {mostrarSync && (
        <Ventana fijo titulo="Sincronizar con archivo" sub={torneoActivo?.nombre} encima ancho={660} onCerrar={() => { if (!sincronizando) setMostrarSync(false); }}
          pie={<>
            <button type="button" className="m-btn m-btn-s" onClick={() => setMostrarSync(false)} disabled={sincronizando}>Cancelar</button>
            <button type="button" className="m-btn m-btn-p" onClick={aplicarSync} disabled={!syncPlan || !syncElegidos.size || sincronizando}>
              {sincronizando ? 'Aplicando…' : `Aplicar ${syncElegidos.size} cambio${syncElegidos.size === 1 ? '' : 's'}`}
            </button>
          </>}>
          <p className="ct-ayuda">Traé los partidos que la app ya bajó de la liga (o elegí un JSON). Se compara con el fixture de <b>{torneoActivo?.nombre}</b> y antes de cambiar nada te muestra qué va a hacer. Correrlo de nuevo no duplica partidos. Lo que cargaron ustedes manda: un partido finalizado no vuelve atrás y los partidos con toma de datos no cambian de resultado.</p>
          {ligaCompetencias.length > 0 && (
            <div className="tn-sync-liga">
              <select className="m-input" aria-label="Competencia de la liga" value={ligaElegida} onChange={(e) => setLigaElegida(e.target.value)}>
                <option value="">Elegí la competencia de la liga…</option>
                {ligaCompetencias.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.anio ? ` · ${c.anio}` : ''}</option>)}
              </select>
              <button type="button" className="m-btn m-btn-p" onClick={traerDeLiga} disabled={!ligaElegida || trayendoLiga}><Icono nombre="descargar" size={15} />{trayendoLiga ? 'Trayendo…' : 'Traer de la liga'}</button>
            </div>
          )}
          <label className="m-btn tn-btn-guiones">
            <Icono nombre="subir" size={15} />
            {syncArchivo ? `${syncArchivo.nombre} · ${syncArchivo.cruces.length} partidos (cambiar archivo)` : 'Elegir archivo .json'}
            <input type="file" accept=".json,application/json" onChange={leerArchivoSync} hidden />
          </label>
          <Avisos items={syncArchivo?.avisos} max={8} />

          {syncSinResolverOriginal.length > 0 && (
            <div className="tn-sync-quien">
              <span className="m-rotulo">¿Quién es quién? (se recuerda para la próxima)</span>
              {syncSinResolverOriginal.map((nombre) => (
                <div key={nombre} className="tn-sync-fila">
                  <span className={syncResueltos[nombre] ? '' : 'alerta'}>{nombre}</span>
                  <select className="m-input" aria-label={`Quién es ${nombre}`} value={syncResueltos[nombre] || ''} onChange={(e) => setSyncResueltos((r) => ({ ...r, [nombre]: e.target.value }))}>
                    <option value="">Elegir…</option>{opcionesEquipos}
                  </select>
                </div>
              ))}
            </div>
          )}

          {syncPlan && (
            <>
              <div className="tn-sync-cifras">
                {[
                  ['Resultados', syncPlan.actualizar.filter((a) => a.resultado).length],
                  ['Fechas / horas', syncPlan.actualizar.filter((a) => !a.resultado).length],
                  ['Nuevos', syncPlan.nuevos.length],
                  ['Para revisar', syncPlan.revisar.length, 'aviso'],
                  ['Sin cambios', syncPlan.iguales, 'mut'],
                ].map(([l, n, c]) => <div key={l} className={`tn-cifra ${c || ''}`}><span className="m-numero">{n}</span><small>{l}</small></div>)}
              </div>
              {syncPlan.sinResolver.length > 0 && <p className="ct-ayuda alerta">Los partidos de equipos sin elegir arriba no se tocan.</p>}
              <p className="ct-ayuda">Elegí qué traer. Destildá un grupo entero (por ejemplo, horarios) o un partido suelto que en la liga esté mal cargado. Los grupos que apagues quedan apagados para la próxima.</p>
              {[['resultado', 'Resultados nuevos'], ['fecha', 'Fechas'], ['hora', 'Horarios'], ['nuevo', 'Partidos nuevos'], ['corregir', 'Corregir resultado distinto']].map(([grupo, titulo]) => (
                <GrupoSync key={grupo} titulo={titulo} items={syncItems.filter((i) => i.grupo === grupo)} apagado={syncGruposOff.has(grupo)} elegidos={syncElegidos}
                  onGrupo={() => alternarGrupoSync(grupo)} onItem={alternarItemSync} />
              ))}
              <ListaSync titulo="Para revisar (no se cambia solo)" items={syncPlan.revisar.filter((r) => !(r.id && r.cambios)).map((r) => `${r.desc} · ${r.motivo}`)} />
              <ListaSync titulo="Avisos" items={syncPlan.avisos} />
            </>
          )}
        </Ventana>
      )}
    </>
  );
}
