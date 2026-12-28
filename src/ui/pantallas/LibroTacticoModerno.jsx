import React from 'react';
import { Icono } from '../../iconos';
import PortadaVideo from '../../components/PortadaVideo';
import { colorFase, leerFase } from '../../utils/taxonomiaTareas';

/* LIBRO TÁCTICO · interfaz moderna
 *
 * Sólo la vista: leer, borrar e imprimir el PDF siguen en
 * pages/LibroTactico.jsx. El kiosco usa siempre la vista de siempre.
 *
 * Arranca en "Todas", ordenadas por situación. Antes arrancaba en la
 * primera situación de la lista (Inicio), casi siempre vacía, y las
 * jugadas con una situación fuera de la lista no se veían en ninguna
 * pestaña: ahora caen en "Otras". */

export const OTRAS = 'Otras';
const pasos = (t) => t.editor_data?.frames?.length || 0;

function Media({ t, grande, animacion }) {
  const ReproductorLoop = animacion;
  if (grande) {
    if (t.video_mp4_url) return <video src={t.video_mp4_url} controls />;
    if (pasos(t) > 1) return <ReproductorLoop editorData={t.editor_data} />;
  } else if (t.video_mp4_url) return <PortadaVideo grafico={t.url_grafico} icono="jugada" />;
  if (t.url_grafico) return <img src={t.url_grafico} alt={grande ? 'Gráfico de la jugada' : ''} loading="lazy" />;
  return grande ? <span className="mb-mut">Sin gráfico</span> : <Icono nombre="jugada" size={40} />;
}

function Carta({ t, abrir, situacionDe }) {
  const sit = situacionDe(t);
  return (
    <button type="button" className="bt-carta" style={{ '--nat': colorFase(leerFase(t).fase) }} onClick={() => abrir(t)}>
      <span className="bt-media">
        <Media t={t} />
        {pasos(t) > 1 && !t.video_mp4_url && <span className="bt-sello"><Icono nombre="reproducir" size={11} />Animada · {pasos(t)} pasos</span>}
      </span>
      <span className="bt-cuerpo">
        <span className="bt-nat"><i />{[leerFase(t).fase, sit].filter(Boolean).join(' · ') || 'Sin situación'}</span>
        <b className="bt-titulo">{t.titulo}</b>
        {t.objetivo_principal && <span className="lt-objetivo">{t.objetivo_principal}</span>}
        {t.categoria_recomendada && t.categoria_recomendada !== 'Todas' && <span className="lt-para">Para {t.categoria_recomendada}</span>}
      </span>
    </button>
  );
}

function Detalle({ v }) {
  const { jugadaSeleccionada: t, setJugadaSeleccionada, situacionDe, esStaff, eliminarJugada, editarJugada, imprimir, preparando, ReproductorLoop } = v;
  const cerrar = () => setJugadaSeleccionada(null);
  const sit = situacionDe(t);
  return (
    <div className="tn-modal-fondo" onClick={cerrar}>
      <div className="tn-modal" role="dialog" aria-label={t.titulo} style={{ maxWidth: 960, '--nat': colorFase(leerFase(t).fase) }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo bt-detalle-rot"><i />{[leerFase(t).fase, sit].filter(Boolean).join(' · ') || 'Libro táctico'}</div><h2>{t.titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          {t.objetivo_principal && <p className="mcm-objetivo">{t.objetivo_principal}</p>}
          <div className="mcm-media lt-media"><Media grande t={t} animacion={ReproductorLoop} /></div>
          <div className="lt-datos">
            {pasos(t) > 1 && <span className="mc-dato"><Icono nombre="reproducir" size={12} />{pasos(t)} pasos</span>}
            <span className="mc-dato"><Icono nombre="usuarios" size={12} />{t.categoria_recomendada && t.categoria_recomendada !== 'Todas' ? `Para ${t.categoria_recomendada}` : 'Para todas las categorías'}</span>
          </div>
          <span className="m-rotulo">Desarrollo y movimientos</span>
          <p className="mcm-texto mcm-caja">{t.descripcion || 'El cuerpo técnico no agregó detalles escritos para esta jugada.'}</p>
          {t.video_url && <a className="m-btn m-btn-s" href={t.video_url} target="_blank" rel="noreferrer"><Icono nombre="reproducir" size={15} />Ver video de ejemplo</a>}
        </div>
        <div className={esStaff ? 'tn-modal-pie lt-pie' : 'tn-modal-pie'}>
          {esStaff && <button type="button" className="m-btn m-btn-s mcm-borrar" onClick={() => eliminarJugada(t.id)}><Icono nombre="borrar" size={15} />{t.categoria_ejercicio !== 'Libro Táctico' ? 'Sacar del libro' : 'Borrar'}</button>}
          <button type="button" className="m-btn m-btn-s" onClick={() => imprimir([t], t.titulo, sit || '')} disabled={preparando}><Icono nombre="descargar" size={15} />{preparando ? 'Preparando…' : 'PDF'}</button>
          {esStaff && <button type="button" className="m-btn m-btn-p" onClick={() => editarJugada(t)}><Icono nombre="editar" size={15} />Editar jugada</button>}
        </div>
      </div>
    </div>
  );
}

export default function LibroTacticoModerno({ v }) {
  const { tacticas, cargando, situaciones, situacionDe, tabActivo, setTabActivo, setJugadaSeleccionada, jugadaSeleccionada, imprimir, preparando, esStaff, nuevaJugada } = v;
  const deSit = (s) => tacticas.filter((t) => (situaciones.includes(situacionDe(t)) ? situacionDe(t) : OTRAS) === s);
  const grupos = [...situaciones, OTRAS].map((s) => [s, deSit(s)]).filter(([, l]) => l.length);
  const todas = tabActivo === 'Todas';
  const visibles = todas ? tacticas : deSit(tabActivo);
  const plural = (n) => `${n} ${n === 1 ? 'jugada' : 'jugadas'}`;
  const pdf = () => (todas ? imprimir(tacticas, 'Libro Táctico', `Playbook oficial · ${plural(tacticas.length)}`)
    : imprimir(visibles, tabActivo, `Libro Táctico · ${plural(visibles.length)}`));
  const grilla = (lista) => <div className="bt-grilla">{lista.map((t) => <Carta key={t.id} t={t} abrir={setJugadaSeleccionada} situacionDe={situacionDe} />)}</div>;

  return (
    <div className="bt lt">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación · Playbook del equipo</div>
          <h1 className="m-titulo m-titulo-punto">Libro táctico</h1>
        </div>
        <div className="cf-cab-acciones">
          <button type="button" className="m-btn m-btn-s" onClick={pdf} disabled={!visibles.length || preparando}
            title={todas ? 'Todas las jugadas, con portada e índice' : 'Las jugadas de esta situación'}>
            <Icono nombre="descargar" size={16} />{preparando ? 'Preparando…' : todas ? 'PDF del libro' : `PDF · ${tabActivo}`}
          </button>
          {esStaff && <button type="button" className="m-btn m-btn-p" onClick={nuevaJugada}><Icono nombre="agregar" size={16} />Nueva jugada</button>}
        </div>
      </div>

      {tacticas.length > 0 && (
        <div className="m-card bt-barra">
          <div className="bt-chips" role="group" aria-label="Situación">
            <button type="button" className="mc-chip" aria-pressed={todas} onClick={() => setTabActivo('Todas')}>Todas<small>{tacticas.length}</small></button>
            {grupos.map(([s, l]) => (
              <button key={s} type="button" className="mc-chip" aria-pressed={tabActivo === s} onClick={() => setTabActivo(s)}>{s}<small>{l.length}</small></button>
            ))}
          </div>
        </div>
      )}

      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Abriendo el libro…</div>
        : tacticas.length === 0 ? (
          <div className="m-card bt-vacio">
            <Icono nombre="libroTactico" size={36} />
            <b>Todavía no hay jugadas</b>
            <span className="mb-mut">Las tareas guardadas con la naturaleza "Libro Táctico" aparecen acá, ordenadas por situación.</span>
            {esStaff && <button type="button" className="m-btn m-btn-p" onClick={nuevaJugada}><Icono nombre="agregar" size={16} />Nueva jugada</button>}
          </div>
        ) : todas ? grilla(grupos.flatMap(([, l]) => l))
          : visibles.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay jugadas para esta situación.</div>
          : grilla(visibles)}

      {jugadaSeleccionada && <Detalle v={v} />}
    </div>
  );
}
