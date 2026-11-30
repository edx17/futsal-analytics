import React from 'react';
import { Icono } from '../iconos';
import { TIPOS, diasEntre, sumarDias } from '../analytics/agenda';
import { resumenClub } from '../analytics/tutores';
import { cargaDelPlantel, zonaDe } from '../analytics/carga';

/* EL INTERIOR DE LOS BLOQUES DEL CENTRO DE MANDO (interfaz moderna)
 *
 * Mismos datos y mismas cuentas que los bloques de siempre (Inicio.jsx los
 * calcula y los pasa en `d`); acá sólo cambia cómo se ven: un número grande
 * por bloque, filas tocables con su estado (Aviso / Alerta, siempre con
 * ícono y texto, nunca sólo color) y los colores del tema.
 * Los bloques que tienen diseño acá están en BLOQUES_MODERNOS (tablero.js);
 * los demás (los del jugador) siguen con el de siempre.
 */

const hoyISO = () => new Date().toISOString().slice(0, 10);
const plata$ = (n) => `$ ${Math.round(n).toLocaleString('es-AR')}`;
const RES = { V: ['ok', 'Victoria', 'subirFlecha'], E: ['aviso', 'Empate', 'pausa'], D: ['alerta', 'Derrota', 'bajarFlecha'] };
const NIVEL = { danger: ['alerta', 'Alerta', 'error'], warning: ['aviso', 'Aviso', 'aviso'], info: ['info', 'Info', 'info'] };

function Cabeza({ icono, children, cuenta, accion }) {
  return (
    <div className="mb-cab">
      <span className="mb-rotulo"><Icono nombre={icono} size={15} />{children}{cuenta != null && <span className="mb-cuenta">· {cuenta}</span>}</span>
      {accion}
    </div>
  );
}

const Enlace = ({ onClick, children }) => (
  <button type="button" className="mb-enlace" onClick={onClick}>{children}<Icono nombre="siguientePag" size={12} /></button>
);

const Pastilla = ({ tono, icono, children }) => (
  <span className={`mb-pastilla ${tono}`}><Icono nombre={icono} size={12} />{children}</span>
);

const Vacio = ({ icono = 'ok', tono, children }) => (
  <div className={`mb-vacio ${tono || ''}`}><Icono nombre={icono} size={18} />{children}</div>
);

function Fila({ icono, tono, titulo, sub, derecha, onClick }) {
  return (
    <button type="button" className="mb-fila" onClick={onClick}>
      <span className={`mb-fila-ico ${tono || ''}`}>{icono}</span>
      <span className="mb-fila-txt"><strong>{titulo}</strong>{sub && <small>{sub}</small>}</span>
      {derecha}
      <Icono nombre="siguientePag" size={14} className="mb-chevron" />
    </button>
  );
}

function Forma({ forma, grande }) {
  if (!forma?.length) return <span className="mb-mut">Sin partidos</span>;
  return (
    <div className={grande ? 'mb-forma grande' : 'mb-forma'} aria-label="Últimos resultados, el más reciente a la derecha">
      {forma.map((f) => (
        <span key={f.id} className={RES[f.res][0]} title={`vs ${f.rival} ${f.gf}-${f.gc} · ${RES[f.res][1]}`}>{f.res}</span>
      ))}
    </div>
  );
}

const Kpi = ({ n, t, tono, chico }) => (
  <div className="mb-kpi"><span className={`m-numero ${tono || ''}`} style={chico ? { fontSize: 20 } : undefined}>{n}</span><small>{t}</small></div>
);

/* Barra partida en tramos (ok / aviso / alerta), con el total como 100%. */
function Barra({ tramos }) {
  const total = tramos.reduce((a, t) => a + t.n, 0);
  if (!total) return null;
  return (
    <div className="mb-barra" role="img" aria-label={tramos.map((t) => `${t.n} ${t.t}`).join(', ')}>
      {tramos.filter((t) => t.n > 0).map((t) => <span key={t.t} className={t.tono} style={{ flexGrow: t.n }} />)}
    </div>
  );
}

const nombreCorto = (j) => `${j.nombre || ''} ${(j.apellido || '').charAt(0)}.`.trim();

export default function BloqueCentro({ id, d }) {
  const { ir } = d;

  if (id === 'm_triage') {
    const { triage } = d;
    return (
      <>
        <Cabeza icono="rayo" cuenta={triage.length || null}>Requiere tu atención</Cabeza>
        {triage.length === 0 ? <Vacio tono="ok">Todo en orden. Nada urgente.</Vacio> : (
          <div className="mb-filas">
            {triage.map((a, i) => {
              const [tono, txt, ic] = NIVEL[a.nivel] || NIVEL.info;
              const icono = a.ico === 'tarjetaRoja' ? <Icono nombre="tarjeta" color="roja" size={18} /> : <Icono nombre={a.ico} size={18} relleno="propio" />;
              return <Fila key={i} icono={icono} tono={tono} titulo={a.titulo} sub={a.sub} onClick={() => ir(a.ruta)} derecha={<Pastilla tono={tono} icono={ic}>{txt}</Pastilla>} />;
            })}
          </div>
        )}
      </>
    );
  }

  if (id === 'm_estado') {
    const { v, e, d: der, gf, gc } = d.anual;
    const pts = v * 3 + e; const dg = gf - gc;
    const jugados = v + e + der;
    const invIdx = d.forma.slice().reverse().findIndex((f) => f.res === 'D');
    const nInv = invIdx === -1 ? d.forma.length : invIdx;
    return (
      <>
        <Cabeza icono="trofeo" accion={nInv >= 3 ? <Pastilla tono="ok" icono="fuego">En racha · {nInv} invicto</Pastilla> : null}>Temporada {new Date().getFullYear()}</Cabeza>
        {jugados === 0 ? <Vacio icono="pelota">Sin partidos jugados este año.</Vacio> : (
          <div className="mb-temporada">
            <div className="mb-grande"><span className="m-numero">{pts}</span><small>puntos en {jugados} partido{jugados !== 1 ? 's' : ''}</small></div>
            <div className="mb-kpis">
              <Kpi n={(dg > 0 ? '+' : '') + dg} t="DG" tono={dg > 0 ? 'ok' : dg < 0 ? 'alerta' : ''} />
              <Kpi n={`${v}-${e}-${der}`} t="V-E-D" chico />
              <Kpi n={`${gf}/${gc}`} t="GF/GC" chico />
              <Kpi n={`${Math.round((pts / (jugados * 3)) * 100)}%`} t="Efectividad" chico />
            </div>
            <div className="mb-linea"><span className="mb-mut">Últimos 5</span><Forma forma={d.forma} grande /></div>
          </div>
        )}
      </>
    );
  }

  if (id === 'm_ultimo') {
    const { ultimo, ultAnalisis } = d;
    if (!ultimo) return (<><Cabeza icono="pelota">Último partido</Cabeza><Vacio icono="pelota">Sin partidos jugados.</Vacio></>);
    const gf = parseInt(ultimo.goles_propios, 10) || 0; const gc = parseInt(ultimo.goles_rival, 10) || 0;
    const res = gf > gc ? 'V' : gf === gc ? 'E' : 'D';
    const [tono, txt, ic] = RES[res];
    const hayXg = ultAnalisis.xgPropio > 0 || ultAnalisis.xgRival > 0;
    const figuras = ultAnalisis.ranking.slice(0, 3);
    return (
      <>
        <Cabeza icono="pelota" accion={<span className="mb-mut">{ultimo.fecha?.split('-').reverse().join('/')}</span>}>Último partido</Cabeza>
        <div className="mb-mut" style={{ marginTop: -4 }}>vs {String(ultimo.rival || '').toUpperCase()}{ultimo.competicion ? ` · ${ultimo.competicion}` : ''}</div>
        <div className="mb-marcador"><span className={`m-numero ${tono}`}>{gf} – {gc}</span><Pastilla tono={tono} icono={ic}>{txt}</Pastilla></div>
        {hayXg && <div className="mb-texto">xG <strong>{ultAnalisis.xgPropio.toFixed(1)}</strong> vs <strong>{ultAnalisis.xgRival.toFixed(1)}</strong></div>}
        {figuras.length > 0 && <div className="mb-texto mb-mut">Figuras: {figuras.map((j, i) => <span key={j.id}>{i > 0 ? ' · ' : ''}<span style={{ color: i === 0 ? 'var(--tx)' : undefined, fontWeight: i === 0 ? 700 : 500 }}>{j.nombre} {Number(j.impacto).toFixed(1)}</span></span>)}</div>}
        <div className="mb-botones">
          <button type="button" className="m-btn m-btn-s" onClick={() => ir(`/resumen/${ultimo.id}`)}>Resumen</button>
          <button type="button" className="m-btn m-btn-p" onClick={() => ir(`/resumen/${ultimo.id}`)}><Icono nombre="reproducir" size={14} />Video</button>
        </div>
      </>
    );
  }

  if (id === 'm_forma') {
    const { xgPropio, xgRival } = d.ultAnalisis; const hayXg = xgPropio > 0 || xgRival > 0;
    const golF = d.ultimo ? (parseInt(d.ultimo.goles_propios, 10) || 0) : 0; const delta = golF - xgPropio;
    const ver = !hayXg ? null : delta > 0.6 ? ['ok', 'Con eficacia', 'ok'] : delta < -0.6 ? ['alerta', 'Faltó pegada', 'error'] : ['info', 'Lo esperado', 'info'];
    return (
      <>
        <Cabeza icono="evolucion">Forma · últimos 5</Cabeza>
        <Forma forma={d.forma} grande />
        {hayXg && (
          <div className="mb-linea" style={{ marginTop: 'auto' }}>
            <span className="mb-texto">xG último <strong>{xgPropio.toFixed(1)}</strong> a favor · <strong>{xgRival.toFixed(1)}</strong> en contra</span>
            {ver && <Pastilla tono={ver[0]} icono={ver[2]}>{ver[1]}</Pastilla>}
          </div>
        )}
      </>
    );
  }

  if (id === 'm_protagonistas') {
    const top = d.ultAnalisis.ranking.slice(0, 3);
    return (
      <>
        <Cabeza icono="estrella">Figuras · último partido</Cabeza>
        {top.length === 0 ? <Vacio icono="estrella">Sin análisis del último partido.</Vacio> : (
          <div className="mb-filas">
            {top.map((j, i) => (
              <Fila key={j.id} icono={<span className="m-numero" style={{ fontSize: 16 }}>{i + 1}</span>} tono={i === 0 ? 'p' : ''} titulo={j.nombre} sub={j.posicion || '—'}
                onClick={() => ir('/jugador', { jugadorId: j.id })} derecha={<span className={`m-numero ${Number(j.impacto) >= 6 ? 'ok' : 'alerta'}`} style={{ fontSize: 20 }}>{Number(j.impacto).toFixed(1)}</span>} />
            ))}
          </div>
        )}
      </>
    );
  }

  if (id === 'm_pulso') {
    const { pulso } = d;
    const tono = pulso.score >= 3.5 ? 'ok' : pulso.score >= 2.5 ? 'aviso' : 'alerta';
    return (
      <>
        <Cabeza icono="pulso" accion={pulso.registros ? <span className="mb-mut">{pulso.registros} carga{pulso.registros !== 1 ? 's' : ''}</span> : null}>Pulso del plantel · hoy</Cabeza>
        {pulso.registros === 0 ? <Vacio icono="wellness">Sin cargas de wellness hoy.</Vacio> : (
          <div className="mb-kpis dos">
            <div className="mb-grande"><span className={`m-numero ${tono}`}>{pulso.score}<small>/5</small></span><small>readiness</small></div>
            <div className="mb-grande"><span className={`m-numero ${pulso.enRojo > 0 ? 'alerta' : 'ok'}`}>{pulso.enRojo}</span><small>en rojo</small></div>
          </div>
        )}
      </>
    );
  }

  if (id === 'm_agenda') {
    const lista = d.semana.slice(0, 6);
    const restan = d.semana.length - lista.length;
    const rotulo = (f) => {
      const n = diasEntre(hoyISO(), f);
      if (n <= 0) return 'Hoy';
      if (n === 1) return 'Mañana';
      const [y, m, dd] = f.split('-').map(Number);
      return new Date(y, m - 1, dd).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
    };
    return (
      <>
        <Cabeza icono="agenda" accion={<Enlace onClick={() => ir('/agenda')}>ver agenda</Enlace>}>Los próximos 7 días</Cabeza>
        {lista.length === 0 ? <Vacio icono="calendario">Semana despejada. Nada agendado.</Vacio> : (
          <div className="mb-dias">
            {lista.map((ev) => {
              const def = TIPOS[ev.tipo];
              return (
                <button key={ev.id} type="button" className="mb-dia" onClick={() => ir(ev.ruta)}>
                  <span className="mb-dia-cuando">{rotulo(ev.fecha)}{ev.hora ? ` · ${ev.hora}` : ''}</span>
                  <span className="mb-dia-que"><span style={{ color: def.color, display: 'flex' }}><Icono nombre={def.ico} size={16} relleno="propio" /></span>{ev.titulo}</span>
                  {ev.categoria && <small>{ev.categoria}</small>}
                </button>
              );
            })}
          </div>
        )}
        {restan > 0 && <Enlace onClick={() => ir('/agenda')}>y {restan} cosa{restan > 1 ? 's' : ''} más esta semana</Enlace>}
      </>
    );
  }

  if (id === 'm_plata') {
    const { plata } = d;
    if (!plata) return null;
    return (
      <>
        <Cabeza icono="tesoreria" accion={<Enlace onClick={() => ir('/tesoreria')}>tesorería</Enlace>}>La plata del mes</Cabeza>
        <div className="mb-grande"><span className={`m-numero ${plata.saldo >= 0 ? 'ok' : 'alerta'}`}>{plata$(plata.saldo)}</span><small>saldo del mes</small></div>
        <div className="mb-flujo">
          <span><Icono nombre="bajarFlecha" size={14} className="ok" />Entró <strong>{plata$(plata.cobrado)}</strong></span>
          <span><Icono nombre="subirFlecha" size={14} className="alerta" />Salió <strong>{plata$(plata.gastado)}</strong></span>
        </div>
        <button type="button" className={`mb-caja ${plata.vencidas > 0 ? 'alerta' : ''}`} onClick={() => ir('/tesoreria')}>
          <span className="mb-linea"><span>Falta cobrar</span><strong className={`m-numero ${plata.pendiente > 0 ? 'aviso' : ''}`} style={{ fontSize: 18 }}>{plata$(plata.pendiente)}</strong></span>
          <small>{plata.deudores === 0 ? 'Nadie debe nada. Al día.' : `${plata.deudores} ${plata.deudores === 1 ? 'jugador' : 'jugadores'}${plata.vencidas > 0 ? ` · ${plata.vencidas} cuota${plata.vencidas > 1 ? 's' : ''} vencida${plata.vencidas > 1 ? 's' : ''} por ${plata$(plata.montoVencido)}` : ''}`}</small>
        </button>
      </>
    );
  }

  if (id === 'm_cumplimiento') {
    const hoyD = hoyISO(); const en30 = sumarDias(hoyD, 30);
    const tut = resumenClub(d.jugadoresBD, d.tutoresBD, hoyD);
    const apto = (j) => (j.vencimiento_apto ? String(j.vencimiento_apto).slice(0, 10) : null);
    const filas = [
      { k: 'v', ico: 'medico', t: 'Apto vencido', n: d.jugadoresBD.filter((j) => apto(j) && apto(j) < hoyD).length, grave: true },
      { k: 'p', ico: 'calendario', t: 'Apto vence en 30 días', n: d.jugadoresBD.filter((j) => apto(j) && apto(j) >= hoyD && apto(j) <= en30).length },
      { k: 's', ico: 'pregunta', t: 'Sin apto cargado', n: d.jugadoresBD.filter((j) => !apto(j)).length },
      { k: 't', ico: 'familia', t: 'Sin tutor a quién llamar', n: tut.conGraves, grave: true },
    ].filter((f) => f.n > 0);
    return (
      <>
        <Cabeza icono="lista" cuenta={filas.length || null}>Qué falta cargar</Cabeza>
        {filas.length === 0 ? <Vacio tono="ok">Las fichas están completas.</Vacio> : (
          <div className="mb-filas">
            {filas.map((f) => (
              <Fila key={f.k} icono={<Icono nombre={f.ico} size={18} relleno="propio" />} tono={f.grave ? 'alerta' : 'aviso'} titulo={f.t} onClick={() => ir('/plantel')}
                derecha={<span className={`m-numero ${f.grave ? 'alerta' : 'aviso'}`} style={{ fontSize: 24 }}>{f.n}</span>} />
            ))}
          </div>
        )}
      </>
    );
  }

  if (id === 'm_wellness_pend') {
    const hoyD = hoyISO();
    const cargaron = new Set(d.wellnessVentana.filter((w) => String(w.fecha).slice(0, 10) === hoyD).map((w) => String(w.jugador_id)));
    const faltan = d.jugadoresBD.filter((j) => !cargaron.has(String(j.id)));
    const total = d.jugadoresBD.length;
    const pct = total > 0 ? Math.round((cargaron.size / total) * 100) : 0;
    const tono = pct >= 80 ? 'ok' : pct >= 50 ? 'aviso' : 'alerta';
    return (
      <>
        <Cabeza icono="wellness" accion={<Enlace onClick={() => ir('/wellness')}>ver</Enlace>}>Wellness de hoy</Cabeza>
        <div className="mb-grande"><span className={`m-numero ${tono}`}>{cargaron.size}<small>/{total}</small></span><small>cargaron · {pct}%</small></div>
        <Barra tramos={[{ n: cargaron.size, t: 'cargaron', tono }, { n: total - cargaron.size, t: 'faltan', tono: 'vacio' }]} />
        {faltan.length > 0 && <div className="mb-texto mb-mut">Faltan: {faltan.slice(0, 4).map(nombreCorto).join(', ')}{faltan.length > 4 ? ` y ${faltan.length - 4} más` : ''}</div>}
      </>
    );
  }

  if (id === 'm_carga') {
    const filas = cargaDelPlantel(d.wellnessVentana, d.jugadoresBD, hoyISO()).filter((c) => c.acwr != null);
    const riesgo = filas.filter((c) => zonaDe(c.acwr).id === 'riesgo');
    const prec = filas.filter((c) => zonaDe(c.acwr).id === 'precaucion');
    const enZona = filas.length - riesgo.length - prec.length;
    return (
      <>
        <Cabeza icono="fisiologia" accion={<Enlace onClick={() => ir('/rendimiento')}>detalle</Enlace>}>Carga del plantel</Cabeza>
        {filas.length === 0 ? <Vacio icono="info">Todavía no hay suficientes días de RPE cargados.</Vacio> : (
          <>
            <div className="mb-kpis">
              <Kpi n={enZona} t="En zona" tono="ok" />
              <Kpi n={prec.length} t="Precaución" tono="aviso" />
              <Kpi n={riesgo.length} t="Riesgo" tono="alerta" />
            </div>
            <Barra tramos={[{ n: enZona, t: 'en zona', tono: 'ok' }, { n: prec.length, t: 'en precaución', tono: 'aviso' }, { n: riesgo.length, t: 'en riesgo', tono: 'alerta' }]} />
            {riesgo.length > 0 && <div className="mb-texto"><Pastilla tono="alerta" icono="error">Riesgo</Pastilla> {riesgo.slice(0, 3).map((c) => nombreCorto(c.jugador)).join(', ')}{riesgo.length > 3 ? ` y ${riesgo.length - 3} más` : ''}</div>}
          </>
        )}
      </>
    );
  }

  if (id === 'm_novedades') {
    return (
      <>
        <Cabeza icono="novedades" accion={<Enlace onClick={() => ir('/novedades')}>todas</Enlace>}>Tablón</Cabeza>
        {d.novedades.length === 0 ? <Vacio icono="novedades">Sin novedades recientes.</Vacio> : (
          <div className="mb-filas">
            {d.novedades.map((n) => (
              <div key={n.id} className="mb-nota">
                <div className="mb-linea"><strong>{n.perfiles?.nombre_completo || 'Administración'}</strong><small className="mb-mut">{new Date(n.fecha_creacion).toLocaleDateString('es-AR')}</small></div>
                <p>{n.mensaje}</p>
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  if (id === 'm_accesos') {
    const { accesos } = d;
    return (
      <>
        <Cabeza icono="rayo" accion={(accesos.ocultos > 0 || accesos.verTodos) && <Enlace onClick={accesos.alternar}>{accesos.verTodos ? 'ver menos' : `ver los ${accesos.total}`}</Enlace>}>Accesos rápidos</Cabeza>
        <div className="mb-accesos">
          {accesos.links.map((l) => (
            <button key={l.ruta} type="button" className="mb-acceso" onClick={() => accesos.ir(l)}>
              <span style={{ color: l.color }}>{l.icon === 'tarjetas' ? <Icono nombre="tarjetas" size={24} /> : <Icono nombre={l.icon} size={24} relleno="propio" />}</span>
              {l.titulo}
            </button>
          ))}
        </div>
      </>
    );
  }

  return null;
}
