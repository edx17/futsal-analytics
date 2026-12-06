import React from 'react';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';

/* CITACIÓN · interfaz moderna
 *
 * Sólo la vista. La carga, la sugerencia (presentismo + rendimiento +
 * bloqueos), el armado del mensaje, copiar, WhatsApp, Tablón, placa y
 * guardado siguen en pages/Citacion.jsx y llegan en `v`.
 */

function Campo({ titulo, children, ancho }) {
  return (
    <label className="np-campo" style={ancho ? { gridColumn: ancho } : undefined}>
      <span className="m-rotulo">{titulo}</span>
      {children}
    </label>
  );
}

export default function CitacionModerno({ v }) {
  const {
    partidos, partidoId, elegirPartido, partido, form, cambiarCampo, recalcularCitacion, minutosAntes, partesDeFecha,
    aplicarSugerencia, limpiar, calculandoRatings, convocados, limite, excedido, arquerosCitados, refuerzos, diagRating,
    otrasCategorias, categoriasExtra, alternarCategoria, evaluacion, seleccion, tildar, mismaCategoria,
    verPlantilla, setVerPlantilla, plantilla, cambiarPlantilla, agregarMarcador, PLACEHOLDERS, guardarPlantillaClub, restaurarPlantilla,
    ORDENES_CONVOCADOS = [], orden, cambiarOrden, cuartetos = {}, ponerCuarteto,
    mensajeManual, setMensajeManual, textoFinal, copiar, exportarWhatsApp, publicarEnTablon, publicando, abrirPlaca, guardarCitacion, guardando,
    placa, irA,
  } = v;
  const miClub = localStorage.getItem('mi_club') || '';
  const escudo = localStorage.getItem('escudo_url') || '';

  return (
    <div className="ct">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación</div>
          <h1 className="m-titulo m-titulo-punto">Citación</h1>
          <p className="ag-bajada">Armá la convocatoria del próximo partido y mandá el mensaje al grupo.</p>
        </div>
      </div>

      {partidos.length === 0 ? (
        <div className="m-card cp-vacio">
          <span className="mb-fila-ico"><Icono nombre="calendario" size={22} /></span>
          <div><strong>No hay partidos pendientes cargados.</strong><p>Cargá el fixture desde Mis torneos o creá el partido desde Nuevo partido.</p></div>
          <button type="button" className="m-btn m-btn-s" onClick={() => irA('/torneos')}><Icono nombre="torneos" size={16} />Mis torneos</button>
          <button type="button" className="m-btn m-btn-p" onClick={() => irA('/nuevo-partido')}><Icono nombre="nuevoPartido" size={16} />Nuevo partido</button>
        </div>
      ) : (
        <div className="np-grilla ct-grilla">
          <div className="np-principal">
            {/* 1 · PARTIDO */}
            <section className="m-card np-seccion">
              <div className="np-paso"><span>1</span><h2>¿Qué partido?</h2></div>
              <div className="ct-partidos">
                {partidos.map((p) => {
                  const f = partesDeFecha(p.fecha);
                  const sel = String(p.id) === String(partidoId);
                  return (
                    <button key={p.id} type="button" className={sel ? 'np-partido elegido' : 'np-partido'} aria-pressed={sel} onClick={() => elegirPartido(p.id)}>
                      <EscudoClub url={p.escudo_rival} nombre={p.rival || '?'} chico neutro />
                      <span className="np-partido-txt">
                        <small>{f.dia} {f.corta} · {p.categoria || 'Sin categoría'}</small>
                        <strong>{(p.rival || 'Rival').toUpperCase()}</strong>
                        <small>{p.condicion || 'Local'} · {p.competicion || 'Amistoso'}{p.jornada ? ` · ${p.jornada}` : ''}</small>
                      </span>
                      {sel && <Icono nombre="ok" size={18} className="ok" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2 · DATOS */}
            <section className="m-card np-seccion">
              <div className="np-paso"><span>2</span><h2>Datos de la citación</h2></div>
              <div className="ct-campos">
                <Campo titulo="Sede (nombre de la cancha)" ancho="span 2"><input className="m-input" value={form.sede} placeholder="Ej: Polideportivo del barrio" onChange={(e) => cambiarCampo('sede', e.target.value)} /></Campo>
                <Campo titulo="Hora de inicio"><input className="m-input" value={form.horario} placeholder="20:30" onChange={(e) => cambiarCampo('horario', e.target.value)} /></Campo>
                <Campo titulo="Hora de citación">
                  <span className="ct-citacion">
                    <input className="m-input np-destacado" value={form.horaCitacion} placeholder="19:00" onChange={(e) => cambiarCampo('horaCitacion', e.target.value)} />
                    <button type="button" className="m-btn m-btn-s" title={`Poner ${minutosAntes} minutos antes del inicio`} onClick={recalcularCitacion}>−{minutosAntes}′</button>
                  </span>
                </Campo>
                <Campo titulo="Dirección" ancho="span 3"><input className="m-input" value={form.direccion} placeholder="Ej: Calle 123, Localidad" onChange={(e) => cambiarCampo('direccion', e.target.value)} /></Campo>
                <Campo titulo="Entrada"><input className="m-input" value={form.entrada} placeholder="$8000." onChange={(e) => cambiarCampo('entrada', e.target.value)} /></Campo>
                <Campo titulo="Indumentaria" ancho="1 / -1"><textarea className="m-input rv-notas" value={form.indumentaria} onChange={(e) => cambiarCampo('indumentaria', e.target.value)} /></Campo>
              </div>
            </section>

            {/* 3 · CONVOCATORIA */}
            <section className="m-card np-seccion">
              <div className="ct-conv-cab">
                <div className="np-paso"><span>3</span><h2>Convocatoria</h2></div>
                <div className="ct-conv-acciones">
                  <button type="button" className="m-btn m-btn-q" onClick={aplicarSugerencia}><Icono nombre="destello" size={16} relleno="propio" />{calculandoRatings ? 'Sugerir…' : 'Sugerir'}</button>
                  <button type="button" className="m-btn m-btn-s" onClick={limpiar}>Limpiar</button>
                </div>
              </div>

              <div className="ct-contadores">
                <span className={`mb-pastilla ${excedido ? 'alerta' : convocados.length ? 'ok' : ''}`}><Icono nombre={excedido ? 'error' : 'usuarios'} size={12} />{convocados.length}/{limite} convocados{excedido ? ' · te pasaste del límite' : ''}</span>
                <span className={`mb-pastilla ${arquerosCitados === 0 ? 'aviso' : ''}`}><Icono nombre="arco" size={12} />{arquerosCitados} arquero{arquerosCitados === 1 ? '' : 's'}{arquerosCitados === 0 ? ' · falta arquero' : ''}</span>
                {refuerzos > 0 && <span className="mb-pastilla ct-refuerzo"><Icono nombre="transferencias" size={12} />{refuerzos} de otra categoría</span>}
                {calculandoRatings && <span className="mb-pastilla"><Icono nombre="cargando" size={12} />Calculando rendimientos…</span>}
              </div>

              {!calculandoRatings && diagRating && diagRating.conDatos === 0 && (
                <div className="m-aviso"><Icono nombre="aviso" size={16} />
                  <span><strong>El rendimiento no se está usando en esta sugerencia.</strong>{' '}
                    {diagRating.partidos === 0
                      ? <>No hay partidos finalizados de <b>{partido?.categoria}</b> para mirar.</>
                      : <>Se miraron los últimos {diagRating.partidos} partidos de <b>{partido?.categoria}</b>, pero ninguno tiene acciones cargadas.</>}
                    {' '}Mientras tanto el puntaje sale sólo del presentismo.</span>
                </div>
              )}

              {otrasCategorias.length > 0 && (
                <div className="ct-otras">
                  <span className="m-rotulo">Sumar de otra categoría</span>
                  {partido?.categoria && <span className="mb-pastilla ok">{partido.categoria}</span>}
                  {otrasCategorias.map((c) => {
                    const activa = categoriasExtra.includes(c);
                    return <button key={c} type="button" className="ag-tipo" aria-pressed={activa} style={{ '--tipo': 'var(--q)' }} onClick={() => alternarCategoria(c)}><Icono nombre={activa ? 'listo' : 'agregar'} size={14} />{c}</button>;
                  })}
                </div>
              )}

              <div className="ct-jugadores">
                {evaluacion.evaluados.map((ev) => {
                  const tildado = !!seleccion[ev.id];
                  const tono = ev.score >= 70 ? 'ok' : ev.score >= 50 ? 'aviso' : '';
                  return (
                    <button key={ev.id} type="button" className={`ct-jug${tildado ? ' tildado' : ''}${ev.bloqueo && !tildado ? ' bloqueado' : ''}`} aria-pressed={tildado} onClick={() => tildar(ev.id)}>
                      <span className="ct-check" aria-hidden="true">{tildado && <Icono nombre="listo" size={14} />}</span>
                      <span className="ct-jug-txt">
                        <strong>
                          {ev.esArquero && <Icono nombre="arco" size={13} />}{ev.jugador.apellido}, {ev.jugador.nombre}
                          <span className="ct-dorsal">#{ev.jugador.dorsal ?? '–'}</span>
                          {!mismaCategoria(ev.jugador) && <span className="mb-pastilla ct-refuerzo">{ev.jugador.categoria}</span>}
                        </strong>
                        {ev.motivos.length > 0 && <small>{ev.motivos.join(' · ')}</small>}
                        {ev.bloqueo && <small className="alerta"><Icono nombre="prohibido" size={12} />{ev.bloqueo}</small>}
                        {ev.aviso && !ev.bloqueo && <small className="aviso"><Icono nombre="aviso" size={12} />{ev.aviso}</small>}
                      </span>
                      <span className={`ct-score ${tono}`} style={{ '--pct': `${Math.max(0, Math.min(100, ev.score))}%` }}><span className="m-numero">{ev.score}</span></span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* 4 · EL MENSAJE (al costado en escritorio) */}
          <aside className="m-card np-resumen ct-mensaje">
            <div className="mb-linea">
              <div className="np-paso"><span>4</span><h2>El mensaje</h2></div>
              <button type="button" className="mb-enlace" onClick={() => setVerPlantilla((x) => !x)}>{verPlantilla ? 'ocultar plantilla' : 'editar plantilla'}</button>
            </div>

            <div className="ct-cruce">
              <EscudoClub url={escudo} nombre={miClub} chico /><span className="m-hero-vs">vs</span><EscudoClub url={partido?.escudo_rival} nombre={partido?.rival || '?'} chico neutro />
              <span className="ct-cruce-txt"><strong>{partido?.rival || 'Rival'}</strong><small>{form.horaCitacion ? `Citados ${form.horaCitacion}` : 'Sin hora de citación'}{form.horario ? ` · inicio ${form.horario}` : ''}</small></span>
            </div>

            {verPlantilla && (
              <div className="ct-plantilla">
                <textarea className="m-input ct-mono" value={plantilla} onChange={(e) => cambiarPlantilla(e.target.value)} />
                <div className="ct-marcadores">
                  {PLACEHOLDERS.map(([clave, ayuda]) => <button key={clave} type="button" title={ayuda} onClick={() => agregarMarcador(clave)}>{clave}</button>)}
                </div>
                <div className="rv-acciones">
                  <button type="button" className="m-btn m-btn-s" onClick={guardarPlantillaClub}><Icono nombre="guardar" size={15} />Guardar para el club</button>
                  <button type="button" className="m-btn m-btn-fantasma" onClick={restaurarPlantilla}>Restaurar</button>
                </div>
              </div>
            )}

            {/* Orden de la lista de convocados en el mensaje */}
            <div className="np-campo">
              <span className="m-rotulo">Orden de los convocados</span>
              <div className="m-seg ct-orden">{ORDENES_CONVOCADOS.map(([k, t, ayuda]) => <button key={k} type="button" title={ayuda} aria-pressed={orden === k} onClick={() => cambiarOrden(k)}>{t}</button>)}</div>
              {orden === 'cuartetos' && (() => {
                const campo = convocados.filter((j) => !String(j.posicion || '').toLowerCase().includes('arquero'));
                const max = Math.max(2, Math.ceil(campo.length / 4));
                return campo.length === 0 ? <small className="ct-ayuda">Tildá a los convocados y después armá los cuartetos acá.</small> : (
                  <div className="ct-cuartetos">
                    {[...campo].sort((a, b) => String(a.apellido || '').localeCompare(String(b.apellido || ''), 'es')).map((j) => {
                      const n = Number(cuartetos[String(j.id)]) || 0;
                      return (
                        <div key={j.id} className="ct-cuarteto-fila">
                          <span>{j.apellido}{j.posicion ? <small> · {j.posicion}</small> : null}</span>
                          <div className="m-seg m-seg-chico">
                            {Array.from({ length: max }, (_, i) => i + 1).map((k) => <button key={k} type="button" aria-pressed={n === k} aria-label={`${k}° cuarteto`} onClick={() => ponerCuarteto(j.id, n === k ? 0 : k)}>{k}°</button>)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            <label className="np-campo">
              <span className="m-rotulo">Vista previa{mensajeManual !== null ? ' · editado a mano' : ''}</span>
              <textarea className="ct-burbuja" value={textoFinal} onChange={(e) => setMensajeManual(e.target.value)} />
            </label>
            {mensajeManual !== null && <button type="button" className="mb-enlace" onClick={() => setMensajeManual(null)}><Icono nombre="deshacer" size={12} />Volver al mensaje automático</button>}

            <div className="ct-acciones">
              <button type="button" className="m-btn m-btn-p" onClick={copiar}><Icono nombre="copiar" size={16} />Copiar mensaje</button>
              <button type="button" className="m-btn ct-wsp" onClick={exportarWhatsApp}><Icono nombre="whatsapp" size={16} />WhatsApp</button>
              <button type="button" className="m-btn m-btn-q" disabled={publicando} onClick={publicarEnTablon}><Icono nombre="fijado" size={16} />{publicando ? 'Publicando…' : 'Publicar en el Tablón'}</button>
              <button type="button" className="m-btn m-btn-s" onClick={abrirPlaca}><Icono nombre="imagen" size={16} />Placa para redes</button>
              <button type="button" className="m-btn m-btn-s ct-guardar" disabled={guardando} onClick={guardarCitacion}><Icono nombre="guardar" size={16} />{guardando ? 'Guardando…' : 'Guardar convocatoria'}</button>
            </div>
            <p className="ct-ayuda"><b>WhatsApp</b> abre el mensaje escrito y vos elegís el grupo · <b>Tablón</b> lo publica en la app, lo muestra en el kiosco de cada jugador y dispara el push · <b>Guardar</b> deja los convocados precargados en Nuevo partido, sin avisar a nadie.</p>
          </aside>
        </div>
      )}
      {placa}
    </div>
  );
}
