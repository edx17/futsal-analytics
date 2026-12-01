import React from 'react';
import { Icono } from '../../iconos';
import { ENFOQUES_FISICOS, PLANTILLAS_CANCHA, calcularBloqueCancha, resumenCancha, minutosDe } from '../../utils/rutinaFisica';

/* CREADOR FÍSICO · interfaz moderna
 *
 * Sólo la vista; el estado y el guardado siguen en pages/CreadorFisico.jsx.
 * Suma lo que faltaba para usarlo de verdad: autocompletar con los
 * ejercicios que el club ya usó, ordenar y duplicar, plantillas de cancha y
 * los cálculos (duración, metros y carga) a la vista.
 */

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Acciones({ i, total, mover, duplicar, eliminar, nombre }) {
  return (
    <span className="cf-acciones">
      <button type="button" className="tn-ico" aria-label={`Subir ${nombre}`} disabled={i === 0} onClick={() => mover(i, -1)}><Icono nombre="contraer" size={15} /></button>
      <button type="button" className="tn-ico" aria-label={`Bajar ${nombre}`} disabled={i === total - 1} onClick={() => mover(i, 1)}><Icono nombre="expandir" size={15} /></button>
      <button type="button" className="tn-ico" aria-label={`Duplicar ${nombre}`} title="Duplicar" onClick={() => duplicar(i)}><Icono nombre="copiar" size={15} /></button>
      <button type="button" className="tn-ico peligro" aria-label={`Quitar ${nombre}`} onClick={eliminar}><Icono nombre="borrar" size={15} /></button>
    </span>
  );
}

const tiempo = (seg) => (seg >= 60 ? `${Math.floor(seg / 60)}' ${seg % 60 ? `${seg % 60}"` : ''}`.trim() : `${seg}"`);

export default function CreadorFisicoModerno({ v }) {
  const {
    editando, fichaTecnica: f, setFichaTecnica, categoriasClub, modoFisico, setModoFisico,
    bloquesGimnasio, actualizarEjercicio, agregarEjercicioGimnasio, eliminarEjercicio, moverEjercicio, duplicarEjercicio,
    bloquesCancha, actualizarBloqueCancha, agregarBloqueCancha, eliminarBloqueCancha, moverBloqueCancha, duplicarBloqueCancha, aplicarPlantilla,
    ejerciciosUsados, hayCambios, volver, confirmarGuardado, guardando,
  } = v;
  const set = (k, val) => setFichaTecnica({ ...f, [k]: val });
  const carga = (Number(f.duracion_estimada) || 0) * (Number(f.intensidad_rpe) || 0);
  const total = resumenCancha(bloquesCancha);
  const minCancha = minutosDe(total.segundos);
  const seriesGym = bloquesGimnasio.reduce((a, b) => a + (Number(b.series) || 0), 0);

  return (
    <div className="cf">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación · Creador físico</div>
          <h1 className="m-titulo m-titulo-punto">{editando ? 'Editar rutina' : 'Nueva rutina'}</h1>
        </div>
        <div className="cf-cab-acciones">
          {hayCambios && <span className="mb-pastilla aviso">Sin guardar</span>}
          <button type="button" className="m-btn m-btn-s" onClick={volver}><Icono nombre="volver" size={16} />Volver</button>
          <button type="button" className="m-btn m-btn-p" onClick={confirmarGuardado} disabled={guardando}><Icono nombre="guardar" size={16} />{guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Guardar en el banco'}</button>
        </div>
      </div>

      <datalist id="cf-ejercicios">{ejerciciosUsados.slice(0, 300).map((n) => <option key={n} value={n} />)}</datalist>

      <div className="cf-grilla">
        <section className="m-card cf-ficha">
          <span className="mb-rotulo"><Icono nombre="lista" size={15} />Ficha de la rutina</span>
          <Campo rotulo="Nombre de la rutina *"><input type="text" className="m-input" placeholder="Ej: Fuerza máxima · tren inferior" value={f.titulo} onChange={(e) => set('titulo', e.target.value)} /></Campo>
          <Campo rotulo="Objetivo principal"><input type="text" className="m-input" placeholder="Ej: Mejorar la curva fuerza-velocidad" value={f.objetivo_principal} onChange={(e) => set('objetivo_principal', e.target.value)} /></Campo>
          <Campo rotulo="Categoría">
            <select className="m-input" value={f.categoria_recomendada} onChange={(e) => set('categoria_recomendada', e.target.value)}>
              <option value="Todas">Todas las categorías</option>
              {categoriasClub.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Campo>
          <div className="np-campo">
            <span className="m-rotulo">Espacio de trabajo</span>
            <div className="m-seg" role="group" aria-label="Espacio">
              {[['Gimnasio', 'Gimnasio'], ['Cancha Principal', 'Cancha'], ['Pista/Arena', 'Otro']].map(([val, t]) => <button key={val} type="button" aria-pressed={f.espacio === val} onClick={() => set('espacio', val)}>{t}</button>)}
            </div>
          </div>
          <div className="cf-dos">
            <Campo rotulo="Duración (min)"><input type="number" min="0" className="m-input" value={f.duracion_estimada} onChange={(e) => set('duracion_estimada', e.target.value)} /></Campo>
            <Campo rotulo="RPE global (1-10)"><input type="number" min="1" max="10" className="m-input" value={f.intensidad_rpe} onChange={(e) => set('intensidad_rpe', e.target.value)} /></Campo>
          </div>
          <div className="cf-carga"><span>Carga de la rutina (duración × RPE)</span><b>{carga} UA</b></div>
          <Campo rotulo="Descripción / notas del profe"><textarea className="m-input mcm-area" placeholder="Calentamiento sugerido, progresiones, cuidados…" value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} /></Campo>
          <Campo rotulo="Video demostrativo"><input type="text" className="m-input" placeholder="https://youtube.com/…" value={f.video_url} onChange={(e) => set('video_url', e.target.value)} /></Campo>
        </section>

        <div className="cf-constructor">
          <div className="m-card cf-modo">
            <div className="m-seg" role="group" aria-label="Tipo de rutina">
              <button type="button" aria-pressed={modoFisico === 'gimnasio'} onClick={() => setModoFisico('gimnasio')}><Icono nombre="pesas" size={16} />Gimnasio / fuerza</button>
              <button type="button" aria-pressed={modoFisico === 'cancha'} onClick={() => setModoFisico('cancha')}><Icono nombre="fisico" size={16} />Cancha / metabólico</button>
            </div>
            <div className="cf-resumen">
              {modoFisico === 'gimnasio' ? (
                <><span><b>{bloquesGimnasio.length}</b> ejercicios</span><span><b>{seriesGym}</b> series</span></>
              ) : (
                <><span><b>{total.metros.toLocaleString('es-AR')}</b> m</span><span><b>{total.pasadasTotales}</b> pasadas</span><span><b>{minCancha}'</b> estimados</span></>
              )}
            </div>
          </div>

          {modoFisico === 'gimnasio' ? (
            <section className="m-card cf-lista">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="pesas" size={15} />Ejercicios</span><span className="mb-mut">Escribí y elegí de los que ya usaron</span></div>
              {bloquesGimnasio.map((ej, i) => (
                <div key={ej.id} className="cf-item">
                  <div className="cf-item-cab">
                    <span className="mcm-num">{i + 1}</span>
                    <input type="text" list="cf-ejercicios" className="m-input cf-nombre" aria-label={`Ejercicio ${i + 1}`} placeholder="Ej: Sentadilla búlgara" value={ej.nombre} onChange={(e) => actualizarEjercicio(ej.id, 'nombre', e.target.value)} />
                    <Acciones i={i} total={bloquesGimnasio.length} mover={moverEjercicio} duplicar={duplicarEjercicio} eliminar={() => eliminarEjercicio(ej.id)} nombre={ej.nombre || `ejercicio ${i + 1}`} />
                  </div>
                  <div className="cf-campos">
                    <Campo rotulo="Tipo" clase="cf-ancho2"><select className="m-input" value={ej.tipo || ''} onChange={(e) => actualizarEjercicio(ej.id, 'tipo', e.target.value)}><option value="">Sin especificar</option>{ENFOQUES_FISICOS.map((o) => <option key={o} value={o}>{o}</option>)}</select></Campo>
                    <Campo rotulo="Series"><input type="number" min="0" className="m-input" placeholder="4" value={ej.series} onChange={(e) => actualizarEjercicio(ej.id, 'series', e.target.value)} /></Campo>
                    <Campo rotulo="Reps / tiempo"><input type="text" className="m-input" placeholder="8-10" value={ej.reps} onChange={(e) => actualizarEjercicio(ej.id, 'reps', e.target.value)} /></Campo>
                    <Campo rotulo="Intensidad"><input type="text" className="m-input" placeholder="RIR 2 / 80 %" value={ej.rir} onChange={(e) => actualizarEjercicio(ej.id, 'rir', e.target.value)} /></Campo>
                    <Campo rotulo="Pausa"><input type="text" className="m-input" placeholder="90 s" value={ej.pausa} onChange={(e) => actualizarEjercicio(ej.id, 'pausa', e.target.value)} /></Campo>
                  </div>
                  <input type="text" className="m-input" aria-label="Notas" placeholder="Notas (ej: excéntrica lenta…)" value={ej.notas} onChange={(e) => actualizarEjercicio(ej.id, 'notas', e.target.value)} />
                </div>
              ))}
              <button type="button" className="m-btn tn-btn-guiones" onClick={agregarEjercicioGimnasio}><Icono nombre="agregar" size={15} />Agregar ejercicio</button>
            </section>
          ) : (
            <section className="m-card cf-lista">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="fisico" size={15} />Bloques de acondicionamiento</span></div>
              <div className="cf-plantillas">
                <span className="m-rotulo">Plantillas</span>
                {PLANTILLAS_CANCHA.map((p) => <button key={p.id} type="button" className="mc-chip" onClick={() => aplicarPlantilla(p)}><Icono nombre="agregar" size={13} />{p.titulo}</button>)}
              </div>
              {bloquesCancha.map((b, i) => {
                const c = calcularBloqueCancha(b);
                return (
                  <div key={b.id} className="cf-item">
                    <div className="cf-item-cab">
                      <span className="mcm-num">{i + 1}</span>
                      <input type="text" className="m-input cf-nombre" aria-label={`Nombre del bloque ${i + 1}`} value={b.nombreBloque} onChange={(e) => actualizarBloqueCancha(b.id, 'nombreBloque', e.target.value)} />
                      <Acciones i={i} total={bloquesCancha.length} mover={moverBloqueCancha} duplicar={duplicarBloqueCancha} eliminar={() => eliminarBloqueCancha(b.id)} nombre={b.nombreBloque || `bloque ${i + 1}`} />
                    </div>
                    <div className="cf-campos cf-campos6">
                      <Campo rotulo="Distancia (m)"><input type="number" min="0" className="m-input" placeholder="100" value={b.distancia} onChange={(e) => actualizarBloqueCancha(b.id, 'distancia', e.target.value)} /></Campo>
                      <Campo rotulo="Trabajo (s)"><input type="number" min="0" className="m-input" placeholder="15" value={b.tiempoTrabajo} onChange={(e) => actualizarBloqueCancha(b.id, 'tiempoTrabajo', e.target.value)} /></Campo>
                      <Campo rotulo="Micropausa (s)"><input type="number" min="0" className="m-input" placeholder="15" value={b.micropausa} onChange={(e) => actualizarBloqueCancha(b.id, 'micropausa', e.target.value)} /></Campo>
                      <Campo rotulo="Pasadas"><input type="number" min="0" className="m-input" placeholder="10" value={b.pasadas} onChange={(e) => actualizarBloqueCancha(b.id, 'pasadas', e.target.value)} /></Campo>
                      <Campo rotulo="Series"><input type="number" min="0" className="m-input" placeholder="3" value={b.series} onChange={(e) => actualizarBloqueCancha(b.id, 'series', e.target.value)} /></Campo>
                      <Campo rotulo="Macropausa (min)"><input type="number" min="0" className="m-input" placeholder="3" value={b.macropausa} onChange={(e) => actualizarBloqueCancha(b.id, 'macropausa', e.target.value)} /></Campo>
                    </div>
                    <div className="cf-calc">
                      <span><small>Volumen</small><b>{c.metros.toLocaleString('es-AR')} m</b></span>
                      <span><small>Pasadas</small><b>{c.pasadasTotales}</b></span>
                      <span><small>Duración</small><b>{c.segundos ? tiempo(c.segundos) : '–'}</b></span>
                    </div>
                  </div>
                );
              })}
              <button type="button" className="m-btn tn-btn-guiones" onClick={agregarBloqueCancha}><Icono nombre="agregar" size={15} />Agregar bloque</button>
              {minCancha > 0 && Number(f.duracion_estimada) !== minCancha && (
                <div className="cf-sugerencia">
                  <span>Los bloques suman <b>{minCancha}'</b> de trabajo y pausas. La ficha dice {f.duracion_estimada || 0}'.</span>
                  <button type="button" className="m-btn m-btn-s tn-btn-chico" onClick={() => set('duracion_estimada', minCancha)}>Usar {minCancha}'</button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
