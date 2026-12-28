import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { esSesionArqueros } from '../../arqueros/modelo';
import { diaTemporada, infoPeriodo, MARCAS_PARTIDO, PERIODOS } from '../../microciclo/temporada';
import { useTemporada } from '../../microciclo/useTemporada';
import { feriadosDe, findesLargos } from '../../microciclo/feriados';
import { useConfigClub } from '../../club/useConfigClub';
import MicrocicloTemporada from './MicrocicloTemporada';

/* MICROCICLO · interfaz moderna (parte 1: la semana y el mes)
 *
 * Sólo la vista. Las sesiones, los temas, el arrastre entre días, el editor
 * de la sesión y las ventanas siguen en pages/PlanificadorSemanal.jsx.
 * La carga va con una escala fija (verde a rojo) que no cambia con el club.
 */

const CARGAS = ['Baja', 'Media-Baja', 'Media', 'Media-Alta', 'Alta'];
const claseCarga = (n) => `mc-c${Math.max(0, CARGAS.indexOf(n || 'Media')) + 1}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_LARGOS = { LUN: 'Lunes', MAR: 'Martes', MIE: 'Miércoles', JUE: 'Jueves', VIE: 'Viernes', SAB: 'Sábado', DOM: 'Domingo' };
const mesDe = (fechaStr) => MESES[Number(String(fechaStr).slice(5, 7)) - 1] || '';

function Partido({ p, chico }) {
  return (
    <div className={chico ? 'mc-partido chico' : 'mc-partido'} title={`Partido vs ${p.rival || ''}`}>
      <span className="mc-partido-rot"><Icono nombre="versus" size={13} />Partido</span>
      <b>vs {p.rival || '—'}</b>
      {!chico && <small>{[p.competicion, p.condicion, p.horario && String(p.horario).slice(0, 5)].filter(Boolean).join(' · ')}</small>}
    </div>
  );
}

/* Lo de la temporada en un día: período, si se entrena y partidos sin rival. */
function MarcasDia({ t, conSesion, chico }) {
  if (!t.periodo && !t.entreno && !t.partidos.length && !t.feriado && !t.libre) return null;
  return (
    <>
      {t.feriado && (
        <div className={`mc-feriado${chico ? ' chico' : ''}`} title={t.feriado.nombre}>
          {!chico && <b>{t.feriado.noLaborable ? 'No laborable' : 'Feriado'}</b>}<span>{t.feriado.nombre}</span>
        </div>
      )}
      {t.libre && <span className="mc-libre">Libre</span>}
      {t.partidos.map((m) => (
        <div key={m.tipo} className={`mc-sinrival ${m.tipo}${chico ? ' chico' : ''}`} title={m.nota || undefined}>
          <Icono nombre="versus" size={12} /><b>{MARCAS_PARTIDO.find((x) => x.id === m.tipo)?.[chico ? 'corto' : 'label']}</b>{!chico && <small>Rival a confirmar{m.nota ? ` · ${m.nota}` : ''}</small>}
        </div>
      ))}
      {t.entreno && !conSesion && <span className="mc-entreno">Entreno{t.horario ? ` · ${t.horario}` : ''}</span>}
    </>
  );
}

/* La sesión de arqueros se abre en su propia pantalla (/arqueros). */
function SesionArqueros({ s, v }) {
  const { tareasBanco, eliminarSesion, irArqueros } = v;
  const a = s.arqueros || {};
  const minutos = (a.bloques || []).reduce((t, b) => t + (b.minutos != null ? Number(b.minutos) || 0 : Number(tareasBanco.find((x) => x.id === b.tarea_id)?.duracion_estimada) || 0), 0);
  const abrir = () => irArqueros({ sesionId: s.id });
  return (
    <div role="button" tabIndex={0} className={`mc-sesion mc-arq ${claseCarga(s.nivel_carga)}`} draggable
      onClick={abrir} onKeyDown={(e) => { if (e.key === 'Enter') abrir(); }}
      onDragStart={(e) => { e.dataTransfer.setData('sesionId', s.id); }}>
      <div className="mc-sesion-cab">
        <span className="mc-sesion-tipo"><Icono nombre="arquero" size={13} /> Arqueros</span>
        <button type="button" className="mc-x" aria-label="Eliminar sesión" onClick={(e) => eliminarSesion(s.id, e)}><Icono nombre="cerrar" size={14} /></button>
      </div>
      <div className="mc-sesion-datos">
        {a.hora && <span className="mc-dato">{a.hora}</span>}
        {minutos > 0 && <span className="mc-dato"><Icono nombre="reloj" size={12} />{minutos}'</span>}
        <span className="mc-dato">{(a.arqueros || []).length} arq.</span>
        {(a.bloques || []).length > 0 && <span className="mc-dato">{a.bloques.length} {a.bloques.length === 1 ? 'tarea' : 'tareas'}</span>}
        {s.categoria_equipo && v.filtroCategoria === 'Todas' && <span className="mc-dato">{s.categoria_equipo}</span>}
      </div>
      {a.paralelo && <span className="mc-paralelo">Bloque paralelo al equipo</span>}
      {s.objetivo && <p className="mc-objetivo">{s.objetivo}</p>}
    </div>
  );
}

function Sesion({ s, v, dia }) {
  if (esSesionArqueros(s)) return <SesionArqueros s={s} v={v} />;
  const { tareasBanco, abrirModal, eliminarSesion, getIconoTarea, esMovil } = v;
  const tareas = (s.tareas_ids || []).map((id) => tareasBanco.find((t) => t.id === id)).filter(Boolean);
  const minutos = tareas.reduce((a, t) => a + (Number(t.duracion_estimada) || 0), 0) + (s.bloque_fisico ? Number(s.duracion_fisico) || 0 : 0);
  return (
    <div role="button" tabIndex={0} className={`mc-sesion ${claseCarga(s.nivel_carga)}`} draggable
      onClick={() => abrirModal(dia, s)} onKeyDown={(e) => { if (e.key === 'Enter') abrirModal(dia, s); }}
      onDragStart={(e) => { e.dataTransfer.setData('sesionId', s.id); }}>
      <div className="mc-sesion-cab">
        <span className="mc-sesion-tipo">{s.tipo_sesion || 'Sesión'}</span>
        <button type="button" className="mc-x" aria-label="Eliminar sesión" onClick={(e) => eliminarSesion(s.id, e)}><Icono nombre="cerrar" size={14} /></button>
      </div>
      <div className="mc-sesion-datos">
        <span className="mc-carga"><i />{s.nivel_carga || 'Media'}</span>
        {minutos > 0 && <span className="mc-dato"><Icono nombre="reloj" size={12} />{minutos}'</span>}
        {s.categoria_equipo && v.filtroCategoria === 'Todas' && <span className="mc-dato">{s.categoria_equipo}</span>}
      </div>
      {s.objetivo && <p className="mc-objetivo">{s.objetivo}</p>}
      {s.bloque_fisico && <span className="mc-fisico"><Icono nombre="fisico" size={12} />{s.duracion_fisico}' · {String(s.enfoque_fisico || 'Físico').split('/')[0].trim()}</span>}
      {tareas.length > 0 && (esMovil ? <span className="mc-dato"><Icono nombre="lista" size={12} />{tareas.length} tareas</span> : (
        <ol className="mc-tareas">
          {tareas.map((t) => <li key={t.id}><Icono nombre={getIconoTarea(t)} size={12} /><span>{t.titulo}</span></li>)}
        </ol>
      ))}
    </div>
  );
}

function Bajas({ bajas }) {
  if (!bajas.length) return null;
  return (
    <div className="mc-bajas">
      <span className="mc-bajas-rot"><Icono nombre="botiquin" size={12} />No disponibles · {bajas.length}</span>
      {bajas.map((b) => (
        <span key={b.id} className="mc-baja" title={b.estado.detalle || ''}>
          <i style={{ background: b.estado.color }} />{b.jugador.apellido || b.jugador.nombre}{b.estado.nivel === 'readaptacion' && <small> · readapt.</small>}
        </span>
      ))}
    </div>
  );
}

/* La carga de cada día de la semana, para ver la ondulación del microciclo. */
function OndaSemana({ dias, sesiones, partidos }) {
  return (
    <div className="mc-onda" aria-label="Carga de cada día">
      {dias.map((d) => {
        const ses = sesiones.filter((s) => s.fecha === d.fechaStr);
        const max = ses.reduce((m, s) => Math.max(m, CARGAS.indexOf(s.nivel_carga || 'Media') + 1), 0);
        const hayPartido = partidos.some((p) => p.fecha === d.fechaStr);
        return (
          <div key={d.fechaStr} className="mc-onda-dia" title={hayPartido ? 'Partido' : max ? `Carga ${CARGAS[max - 1]}` : 'Sin sesión'}>
            <div className="mc-onda-col">{hayPartido ? <span className="mc-onda-partido"><Icono nombre="versus" size={12} /></span> : max > 0 && <span className={`mc-onda-barra mc-c${max}`} style={{ height: `${max * 20}%` }} />}</div>
            <small>{d.diaNombre.charAt(0)}</small>
          </div>
        );
      })}
    </div>
  );
}

const LS_ARQ = 'mc_ver_arqueros';
const leerVerArq = () => { try { return localStorage.getItem(LS_ARQ) !== '0'; } catch { return true; } };

export default function MicrocicloModerno({ v: vBase }) {
  /* El turno de arqueros se puede esconder; va primero en cada día y no
     suma a los números del equipo. */
  const [verArq, setVerArq] = useState(leerVerArq);
  const alternarArq = () => setVerArq((x) => { try { localStorage.setItem(LS_ARQ, x ? '0' : '1'); } catch { /* sin storage */ } return !x; });
  const todas = vBase.sesiones;
  const arqSemana = todas.filter(esSesionArqueros);
  const sesionesVisibles = [...todas.filter(esSesionArqueros), ...todas.filter((s) => !esSesionArqueros(s))].filter((s) => verArq || !esSesionArqueros(s));
  const v = { ...vBase, sesiones: sesionesVisibles };
  const {
    modoVista, setModoVista, filtroCategoria, setFiltroCategoria, misCategorias, categoriasMostrar, diasCalendario, navegarTiempo, irAHoy,
    abrirModalCopiar, lunesVisible, temaDeLaSemana, temasDeLaSemana, abrirModalTema, cargando, sesiones, partidosOficiales, noDisponiblesDe,
    tareasBanco, abrirModal, handleDrop, diaSheet, setDiaSheet, fechaReferencia, esMovil,
  } = v;
  const semanal = modoVista === 'semanal';
  const [verTemporada, setVerTemporada] = useState(false);
  const temporada = useTemporada({ inicio: diasCalendario[0]?.fechaStr, fin: diasCalendario[diasCalendario.length - 1]?.fechaStr, categorias: filtroCategoria === 'Todas' ? misCategorias : [filtroCategoria] });
  /* Feriados nacionales del país del club (Argentina si no eligió) y los fines de semana largos. */
  const config = useConfigClub();
  const pais = config.pais || 'AR';
  const feriados = feriadosDe(pais, diasCalendario.map((d) => Number(d.fechaStr.slice(0, 4))));
  const feriadoDe = new Map(feriados.map((x) => [x.fecha, x]));
  const findes = findesLargos(feriados);
  const tDe = (fecha, hayPartido) => {
    const del = temporada.marcas.filter((m) => m.fecha === fecha);
    return { ...diaTemporada(fecha, temporada.periodos, temporada.marcas, hayPartido), feriado: feriadoDe.get(fecha), finde: findes.has(fecha),
      libre: del.some((m) => m.tipo === 'sin_entreno'), horario: del.find((m) => m.tipo === 'entreno')?.nota };
  };
  const hayFeriados = diasCalendario.some((d) => feriadoDe.has(d.fechaStr)); const hayFindes = diasCalendario.some((d) => findes.has(d.fechaStr));
  const periodosVisibles = PERIODOS.filter((x) => temporada.periodos.some((p) => p.tipo === x.id));
  const primero = diasCalendario[0]; const ultimo = diasCalendario[6];
  const periodo = !primero ? '' : semanal
    ? (mesDe(primero.fechaStr) === mesDe(ultimo.fechaStr) ? `${primero.numero} al ${ultimo.numero} de ${mesDe(ultimo.fechaStr)}` : `${primero.numero} de ${mesDe(primero.fechaStr)} al ${ultimo.numero} de ${mesDe(ultimo.fechaStr)}`)
    : `${MESES[fechaReferencia.getMonth()]} ${fechaReferencia.getFullYear()}`;

  /* Resumen de lo que se ve (sólo la semana). */
  const enSemana = semanal ? sesiones.filter((s) => !esSesionArqueros(s) && diasCalendario.some((d) => d.fechaStr === s.fecha)) : [];
  const arqEnSemana = semanal ? arqSemana.filter((s) => diasCalendario.some((d) => d.fechaStr === s.fecha)).length : arqSemana.length;
  const partidosSemana = semanal ? partidosOficiales.filter((p) => diasCalendario.some((d) => d.fechaStr === p.fecha)) : [];
  const minutosSemana = enSemana.reduce((a, s) => a + (s.tareas_ids || []).reduce((b, id) => b + (Number(tareasBanco.find((t) => t.id === id)?.duracion_estimada) || 0), 0) + (s.bloque_fisico ? Number(s.duracion_fisico) || 0 : 0), 0);
  const tareasSemana = enSemana.reduce((a, s) => a + (s.tareas_ids || []).length, 0);

  return (
    <div className="mc">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación · Planificador semanal</div>
          <h1 className="m-titulo m-titulo-punto">Microciclo</h1>
        </div>
        {semanal && <button type="button" className="m-btn m-btn-s" onClick={abrirModalCopiar} title="Copiar la planificación de esta semana a otra"><Icono nombre="copiar" size={16} />Copiar semana</button>}
      </div>

      <div className="m-card mc-barra">
        <div className="m-seg" role="group" aria-label="Vista">
          {[['semanal', 'Semana'], ['mensual', 'Mes']].map(([id, t]) => <button key={id} type="button" aria-pressed={modoVista === id} onClick={() => setModoVista(id)}>{t}</button>)}
        </div>
        <select className="m-input mc-cat" aria-label="Categoría" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
          {misCategorias.length !== 1 && <option value="Todas">{misCategorias.length > 1 ? 'Todas mis categorías' : 'Todas las categorías'}</option>}
          {categoriasMostrar.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="mc-nav">
          <button type="button" className="tn-ico" aria-label="Anterior" onClick={() => navegarTiempo(-1)}><Icono nombre="volver" size={18} /></button>
          <span className="mc-periodo">{periodo}</span>
          <button type="button" className="tn-ico" aria-label="Siguiente" onClick={() => navegarTiempo(1)}><Icono nombre="avanzar" size={18} /></button>
          <button type="button" className="m-btn m-btn-s mc-hoy" onClick={irAHoy}>Hoy</button>
        </div>
        <button type="button" className="mc-chip" onClick={() => setVerTemporada(true)} title="Pretemporada, temporada, días de entrenamiento y partidos sin rival">
          <Icono nombre="calendario" size={13} />Temporada
        </button>
        <button type="button" className="mc-chip mc-chip-arq" aria-pressed={verArq} onClick={alternarArq} title="Mostrar u ocultar las sesiones de arqueros">
          <Icono nombre="arquero" size={13} />Arqueros{arqEnSemana > 0 && <small>{arqEnSemana}</small>}
        </button>
      </div>

      {semanal && lunesVisible && !cargando && (
        <div className="mc-cabsemana">
          {filtroCategoria !== 'Todas' ? (
            <button type="button" className={temaDeLaSemana ? 'm-card mc-tema' : 'm-card mc-tema vacio'} style={temaDeLaSemana?.color ? { '--tema': temaDeLaSemana.color } : undefined}
              onClick={() => abrirModalTema(temaDeLaSemana, lunesVisible, filtroCategoria)}>
              <span className="mc-tema-ico"><Icono nombre="objetivo" size={18} /></span>
              <span className="mc-tema-txt">
                <span className="m-rotulo">Tema de la semana · {filtroCategoria}</span>
                {temaDeLaSemana ? <b>{temaDeLaSemana.titulo}</b> : <em>Definí el patrón o la temática que atraviesa toda la semana…</em>}
                {temaDeLaSemana?.detalle && <small>{temaDeLaSemana.detalle}</small>}
              </span>
              <Icono nombre={temaDeLaSemana ? 'editar' : 'agregar'} size={16} />
            </button>
          ) : (
            <div className="m-card mc-temas">
              <span className="m-rotulo"><Icono nombre="objetivo" size={14} />Tema de la semana</span>
              {temasDeLaSemana.map((t) => (
                <button key={t.id} type="button" className="mc-chip" style={t.color ? { '--tema': t.color } : undefined} onClick={() => abrirModalTema(t, lunesVisible, t.categoria_equipo)}><i />{t.categoria_equipo}: {t.titulo}</button>
              ))}
              <button type="button" className="mc-chip mc-chip-nuevo" disabled={categoriasMostrar.length === 0} onClick={() => abrirModalTema(null, lunesVisible, categoriasMostrar[0] || 'Primera')}>
                <Icono nombre="agregar" size={13} />{temasDeLaSemana.length === 0 ? 'Definir tema de la semana' : 'Agregar otra categoría'}
              </button>
            </div>
          )}
          <div className="m-card mc-resumen">
            <div className="mc-resumen-cifras">
              <div><span className="m-numero">{enSemana.length}</span><small>{enSemana.length === 1 ? 'sesión' : 'sesiones'}</small></div>
              <div><span className="m-numero">{tareasSemana}</span><small>tareas</small></div>
              <div><span className="m-numero">{minutosSemana}'</span><small>planificados</small></div>
              <div><span className="m-numero">{partidosSemana.length}</span><small>{partidosSemana.length === 1 ? 'partido' : 'partidos'}</small></div>
            </div>
            <OndaSemana dias={diasCalendario} sesiones={sesiones.filter((s) => !esSesionArqueros(s))} partidos={partidosOficiales} />
          </div>
        </div>
      )}

      {cargando ? <div className="m-card"><div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando la agenda…</div></div> : semanal ? (
        <div className="mc-semana">
          {diasCalendario.map((dia) => {
            const ses = sesiones.filter((s) => s.fecha === dia.fechaStr);
            const par = partidosOficiales.filter((p) => p.fecha === dia.fechaStr);
            const bajas = noDisponiblesDe(dia.fechaStr);
            const t = tDe(dia.fechaStr, par.length > 0);
            return (
              <section key={dia.fechaStr} className={`mc-dia${dia.isHoy ? ' hoy' : ''}${t.periodo ? ' mc-per' : ''}${t.finde ? ' mc-fl' : ''}${t.feriado ? ' mc-fer' : ''}`} style={t.periodo ? { '--per': infoPeriodo(t.periodo.tipo).color } : undefined} onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, dia.fechaStr)}>
                <header className="mc-dia-cab">
                  <span className="mc-dia-nombre">{esMovil ? DIAS_LARGOS[dia.diaNombre] : dia.diaNombre}</span>
                  <span className="mc-dia-num">{dia.numero}</span>
                  {dia.isHoy && <span className="mb-pastilla mc-hoy-pill">Hoy</span>}
                  {t.periodo && (t.inicioPeriodo || dia === diasCalendario[0]) && <span className="mc-per-rot">{infoPeriodo(t.periodo.tipo).label}</span>}
                </header>
                <div className="mc-dia-cuerpo">
                  {par.map((p) => <Partido key={`p-${p.id}`} p={p} />)}
                  <MarcasDia t={t} conSesion={ses.length > 0} />
                  {(ses.length > 0 || par.length > 0) && <Bajas bajas={bajas} />}
                  {ses.map((s) => <Sesion key={s.id} s={s} v={v} dia={dia} />)}
                  <div className="mc-agregar-fila">
                    <button type="button" className="mc-agregar" onClick={() => abrirModal(dia)}><Icono nombre="agregar" size={14} />{ses.length || par.length ? 'Agregar' : 'Agregar sesión'}</button>
                    <button type="button" className="mc-agregar mc-agregar-arq" title="Agregar una sesión de arqueros" onClick={() => v.irArqueros({ fecha: dia.fechaStr })}><Icono nombre="arquero" size={14} />{esMovil ? 'Arqueros' : ''}</button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="m-card mc-mes">
          <div className="mc-mes-cab">{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => <span key={d}>{esMovil ? d.charAt(0) : d}</span>)}</div>
          <div className="mc-mes-grilla">
            {diasCalendario.map((dia) => {
              const ses = sesiones.filter((s) => s.fecha === dia.fechaStr);
              const par = partidosOficiales.filter((p) => p.fecha === dia.fechaStr);
              const t = tDe(dia.fechaStr, par.length > 0);
              return (
                <div key={dia.fechaStr} role="button" tabIndex={0} className={`mc-celda${dia.isHoy ? ' hoy' : ''}${dia.isMesActual ? '' : ' fuera'}${t.periodo ? ' mc-per' : ''}${t.entreno ? ' mc-ent' : ''}${t.finde ? ' mc-fl' : ''}${t.feriado ? ' mc-fer' : ''}`}
                  style={t.periodo ? { '--per': infoPeriodo(t.periodo.tipo).color } : undefined}
                  onClick={() => (esMovil ? setDiaSheet({ dia, sesiones: ses, partidos: par }) : abrirModal(dia))}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrirModal(dia); }}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, dia.fechaStr)}>
                  <span className="mc-celda-num">{t.inicioPeriodo && !esMovil && <em className="mc-per-rot">{infoPeriodo(t.periodo.tipo).label}</em>}{dia.numero}</span>
                  <div className="mc-celda-items">
                    {par.map((p) => (esMovil ? <i key={`p-${p.id}`} className="mc-punto partido" /> : <Partido key={`p-${p.id}`} p={p} chico />))}
                    {esMovil ? <>{t.feriado && <i className="mc-punto feriado" />}{t.partidos.map((m) => <i key={m.tipo} className="mc-punto sinrival" />)}{t.entreno && !ses.length && <i className="mc-punto entreno" />}</> : <MarcasDia t={t} conSesion={ses.length > 0} chico />}
                    {ses.map((s) => (esMovil ? <i key={s.id} className={`mc-punto ${claseCarga(s.nivel_carga)}`} /> : (
                      <button key={s.id} type="button" draggable className={`mc-mini ${claseCarga(s.nivel_carga)}${esSesionArqueros(s) ? ' mc-arq' : ''}`} title={s.objetivo || 'Ver sesión'}
                        onClick={(e) => { e.stopPropagation(); if (esSesionArqueros(s)) v.irArqueros({ sesionId: s.id }); else abrirModal(dia, s); }} onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData('sesionId', s.id); }}>
                        <i /><span>{s.objetivo || s.tipo_sesion}</span>{s.bloque_fisico && <Icono nombre="fisico" size={11} />}
                      </button>
                    )))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mc-leyenda">
            <span className="m-rotulo">Carga</span>
            {CARGAS.map((c, i) => <span key={c} className={`mc-carga mc-c${i + 1}`}><i />{c}</span>)}
            <span className="mc-carga mc-ley-partido"><Icono nombre="versus" size={12} />Partido</span>
            {periodosVisibles.length > 0 && <span className="m-rotulo mc-ley-sep">Temporada</span>}
            {periodosVisibles.map((x) => <span key={x.id} className="mc-carga mc-ley-per" style={{ '--per': x.color }}><i />{x.label}</span>)}
            {temporada.periodos.length > 0 && <span className="mc-carga"><span className="mc-entreno">Entreno</span>día de entrenamiento</span>}
            {hayFeriados && <span className="mc-carga"><span className="mc-feriado chico"><span>Feriado</span></span></span>}
            {hayFindes && <span className="mc-carga mc-ley-fl"><i />Fin de semana largo</span>}
          </div>
        </div>
      )}

      {verTemporada && (
        <MicrocicloTemporada categorias={categoriasMostrar} categoriaInicial={filtroCategoria} pais={pais} onCerrar={() => setVerTemporada(false)} onGuardado={temporada.recargar} />
      )}

      {diaSheet && (
        <div className="tn-modal-fondo" onClick={() => setDiaSheet(null)}>
          <div className="tn-modal" role="dialog" aria-label="Sesiones del día" onClick={(e) => e.stopPropagation()}>
            <div className="tn-modal-cab">
              <div><div className="m-rotulo">{DIAS_LARGOS[diaSheet.dia.diaNombre]}</div><h2>{diaSheet.dia.numero} de {mesDe(diaSheet.dia.fechaStr)}</h2></div>
              <button type="button" className="tn-ico" aria-label="Cerrar" onClick={() => setDiaSheet(null)}><Icono nombre="cerrar" size={18} /></button>
            </div>
            <div className="tn-modal-cuerpo">
              {diaSheet.partidos.map((p) => <Partido key={`p-${p.id}`} p={p} />)}
              <MarcasDia t={tDe(diaSheet.dia.fechaStr, diaSheet.partidos.length > 0)} conSesion={diaSheet.sesiones.length > 0} />
              {diaSheet.sesiones.length === 0 && diaSheet.partidos.length === 0 && <div className="mb-vacio"><Icono nombre="info" size={16} />No hay sesiones este día.</div>}
              {diaSheet.sesiones.map((s) => <Sesion key={s.id} s={s} v={{ ...v, abrirModal: (d, x) => { abrirModal(d, x); setDiaSheet(null); } }} dia={diaSheet.dia} />)}
            </div>
            <div className="tn-modal-pie mc-pie-uno">
              <button type="button" className="m-btn m-btn-p" onClick={() => { abrirModal(diaSheet.dia); setDiaSheet(null); }}><Icono nombre="agregar" size={15} />Agregar sesión</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
