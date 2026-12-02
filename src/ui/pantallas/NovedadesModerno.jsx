import React, { useState } from 'react';
import { Icono } from '../../iconos';

/* NOVEDADES · interfaz moderna
 *
 * Sólo la vista: leer, publicar y borrar siguen en pages/Novedades.jsx.
 * Lo nuevo: el mensaje se ve como va a llegar (con las *negritas* y
 * _cursivas_ de WhatsApp), las vencidas se pueden consultar, y el filtro de
 * categoría filtra la lista. */

const PUBLICOS = [['Ambos', 'Todos', 'Cuerpo técnico y jugadores'], ['Jugadores', 'Jugadores', 'En el kiosco y la app del jugador'], ['CT', 'Staff', 'Sólo el cuerpo técnico']];
const VENCE = [[null, 'No vence'], [1, '1 día'], [3, '3 días'], [7, '7 días'], [15, '15 días'], [30, '30 días']];
const ROL = { superuser: 'Superusuario', manager: 'Manager', admin: 'Admin', ct: 'Cuerpo técnico' };
const cuando = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const vence = (iso) => {
  if (!iso) return null;
  const dias = Math.ceil((new Date(iso) - new Date()) / 86400000);
  if (dias <= 0) return { t: `Venció el ${cuando(iso).slice(0, 5)}`, c: '' };
  if (dias === 1) return { t: 'Vence mañana', c: 'aviso' };
  return { t: `Vence en ${dias} días`, c: '' };
};

/* *negrita* y _cursiva_ como en WhatsApp, armado con elementos de React
   (nada de HTML inyectado). */
function conFormato(texto) {
  return String(texto || '').split('\n').map((linea, i, todas) => {
    const partes = [];
    const re = /(\*[^*\n]+\*|_[^_\n]+_)/g;
    let ult = 0; let m;
    while ((m = re.exec(linea))) {
      if (m.index > ult) partes.push(linea.slice(ult, m.index));
      const t = m[0];
      partes.push(t[0] === '*' ? <b key={m.index}>{t.slice(1, -1)}</b> : <em key={m.index}>{t.slice(1, -1)}</em>);
      ult = m.index + t.length;
    }
    if (ult < linea.length) partes.push(linea.slice(ult));
    return <React.Fragment key={i}>{partes}{i < todas.length - 1 && <br />}</React.Fragment>;
  });
}

function Aviso({ h, v }) {
  const { perfil, puedeEliminarTodo, eliminarNovedad, eliminando } = v;
  const [abierto, setAbierto] = useState(false);
  const largo = String(h.mensaje || '').split('\n').length > 8;
  const venc = vence(h.fecha_vencimiento);
  const pub = PUBLICOS.find(([k]) => k === h.publico_objetivo);
  const puedeBorrar = h.autor_id === perfil?.id || puedeEliminarTodo;
  return (
    <article className="m-card nv-aviso">
      <header className="nv-cab">
        <span className="pl-avatar tr-chico">{(h.perfiles?.nombre_completo || '?').slice(0, 2).toUpperCase()}</span>
        <div className="nv-autor"><b>{h.perfiles?.nombre_completo || 'Alguien del club'}</b><small>{ROL[h.perfiles?.rol] || h.perfiles?.rol || ''} · {cuando(h.fecha_creacion)}</small></div>
        {puedeBorrar && <button type="button" className="tn-ico tr-borrar" aria-label="Borrar la novedad" disabled={eliminando === h.id} onClick={() => eliminarNovedad(h.id)}><Icono nombre="borrar" size={15} /></button>}
      </header>
      <div className={largo && !abierto ? 'nv-msj corto' : 'nv-msj'}>{conFormato(h.mensaje)}</div>
      {largo && <button type="button" className="en-mas" onClick={() => setAbierto((x) => !x)}>{abierto ? 'Ver menos' : 'Ver todo'}</button>}
      <div className="en-chips tr-chips">
        <span className="pl-tag nv-pub">{pub ? pub[1] : h.publico_objetivo}</span>
        {(h.categorias || []).map((c) => <span key={c} className="pl-tag">{c}</span>)}
        {(!h.categorias || h.categorias.length === 0) && <span className="pl-tag">Todo el club</span>}
        {venc && <span className={`dc-estado ${venc.c === 'aviso' ? 'borde' : ''}`}><Icono nombre="cronometro" size={12} />{venc.t}</span>}
      </div>
    </article>
  );
}

export default function NovedadesModerno({ v }) {
  const {
    mensaje, setMensaje, publico, setPublico, categoriasDisponibles, categoriasDestino, toggleCategoria, seleccionarTodas, todasSeleccionadas,
    diasVencimiento, setDiasVencimiento, enviarNovedad, loading, historial, vencidas, EMOJIS,
  } = v;
  const [emojis, setEmojis] = useState(false);
  const [lista, setLista] = useState('vigentes');
  const [filtro, setFiltro] = useState('Todas');
  const base = lista === 'vigentes' ? historial : vencidas;
  const filtradas = filtro === 'Todas' ? base : base.filter((h) => (h.categorias || []).includes(filtro) || (h.categorias || []).length === 0);

  return (
    <div className="nv">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · avisos para el staff y los jugadores</div>
          <h1 className="m-titulo m-titulo-punto">Novedades</h1>
        </div>
      </div>

      <div className="nv-grilla">
        <form className="m-card fs-sec nv-nueva" onSubmit={enviarNovedad}>
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="nota" size={15} />Nueva novedad</span></div>
          <label className="np-campo"><span className="m-rotulo">Para quién</span>
            <div className="m-seg nv-seg">{PUBLICOS.map(([k, t]) => <button key={k} type="button" aria-pressed={publico === k} onClick={() => setPublico(k)}>{t}</button>)}</div>
            <small className="ct-ayuda">{PUBLICOS.find(([k]) => k === publico)?.[2]}</small>
          </label>
          <div className="np-campo"><span className="m-rotulo">Categorías</span>
            <div className="bt-chips nv-cats">
              <button type="button" className="mc-chip" aria-pressed={todasSeleccionadas} onClick={seleccionarTodas}>Todas</button>
              {categoriasDisponibles.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={categoriasDestino.includes(c)} onClick={() => toggleCategoria(c)}>{c}</button>)}
            </div>
          </div>
          <label className="np-campo"><span className="m-rotulo">Mensaje</span>
            <div className="nv-texto">
              <textarea className="m-input" rows={7} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Escribí el aviso. *Así* sale en negrita y _así_ en cursiva." />
              <button type="button" className="tn-ico nv-emo" aria-label="Agregar emoji" aria-expanded={emojis} onClick={() => setEmojis((x) => !x)}>😀</button>
              {emojis && <div className="nv-emojis">{EMOJIS.map((e) => <button key={e} type="button" onClick={() => { setMensaje(mensaje + e); setEmojis(false); }}>{e}</button>)}</div>}
            </div>
          </label>
          <label className="np-campo"><span className="m-rotulo">Vence</span>
            <div className="bt-chips nv-cats">{VENCE.map(([d, t]) => <button key={t} type="button" className="mc-chip" aria-pressed={diasVencimiento === d} onClick={() => setDiasVencimiento(d)}>{t}</button>)}</div>
          </label>
          {mensaje.trim() && (
            <div className="nv-previa"><span className="m-rotulo">Así se va a ver</span><div className="nv-msj">{conFormato(mensaje)}</div></div>
          )}
          <button type="submit" className="m-btn m-btn-p" disabled={loading}><Icono nombre="enviar" size={15} />{loading ? 'Publicando…' : 'Publicar'}</button>
        </form>

        <section className="nv-lista">
          <div className="m-card fs-barra">
            <div className="m-seg" role="group" aria-label="Qué novedades">
              <button type="button" aria-pressed={lista === 'vigentes'} onClick={() => setLista('vigentes')}>Vigentes · {historial.length}</button>
              <button type="button" aria-pressed={lista === 'vencidas'} onClick={() => setLista('vencidas')}>Vencidas · {vencidas.length}</button>
            </div>
            {categoriasDisponibles.length > 1 && (
              <div className="bt-chips" role="group" aria-label="Categoría">
                {['Todas', ...categoriasDisponibles].map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={filtro === c} onClick={() => setFiltro(c)}>{c}</button>)}
              </div>
            )}
          </div>
          {filtradas.length === 0
            ? <div className="mb-vacio"><Icono nombre="info" size={16} />{lista === 'vigentes' ? 'No hay novedades vigentes. Las que ya vencieron están en "Vencidas".' : 'No hay novedades vencidas.'}</div>
            : filtradas.map((h) => <Aviso key={h.id} h={h} v={v} />)}
        </section>
      </div>
    </div>
  );
}
