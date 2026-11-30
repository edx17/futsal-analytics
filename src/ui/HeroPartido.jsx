import React, { useState, useEffect } from 'react';
import { Icono } from '../iconos';
import { momentoDelPartido, cuentaRegresiva, cuandoEs } from './centro';
import { EscudoClub } from './ShellModerno';

/* EL HERO DEL CENTRO DE MANDO: el próximo partido.
 * Sólo muestra lo que ya trae el Inicio: el partido pendiente (rival, fecha,
 * horario, lugar, competición, condición), la preparación (disponibles,
 * suspendidos, en duda) y la forma de los últimos cinco. Nada inventado. */

function Contador({ objetivo }) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  const c = cuentaRegresiva(objetivo, ahora);
  const celdas = [[c.dias, 'días'], [c.horas, 'horas'], [c.minutos, 'min']];
  return (
    <div className="m-contador" aria-label={`Faltan ${c.dias} días, ${c.horas} horas y ${c.minutos} minutos`}>
      {celdas.map(([n, t]) => (
        <div key={t}><span className="m-numero">{String(n).padStart(2, '0')}</span><small>{t}</small></div>
      ))}
    </div>
  );
}

const RES = { V: ['ok', 'Ganado'], E: ['aviso', 'Empate'], D: ['alerta', 'Perdido'] };

export default function HeroPartido({ proximo, prep, forma, escudo, nombreClub, esMovil, onIr, puedeEscribir }) {
  if (!proximo) {
    return (
      <section className="m-hero m-hero-vacio">
        <div className="m-rotulo">Próximo partido</div>
        <h2 className="m-titulo" style={{ fontSize: 28 }}>Sin partidos pendientes<span style={{ color: 'var(--pt)' }}>.</span></h2>
        {puedeEscribir && <button type="button" className="m-btn m-btn-p" onClick={() => onIr('/nuevo-partido')}><Icono nombre="nuevoPartido" size={16} />Nuevo partido</button>}
      </section>
    );
  }
  const m = momentoDelPartido(proximo.fecha, proximo.horario);
  const fechaTxt = m ? m.fecha.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const horaTxt = m?.conHora ? `${String(m.fecha.getHours()).padStart(2, '0')}:${String(m.fecha.getMinutes()).padStart(2, '0')}` : null;
  const condicion = proximo.condicion && proximo.condicion !== 'Neutral' ? proximo.condicion : null;
  const rival = String(proximo.rival || '').toUpperCase();

  return (
    <section className="m-hero">
      <div className="m-hero-arriba">
        <span className="m-chip"><span className="m-vivo" />{m ? cuandoEs(m.fecha) : 'Próximo'}</span>
        <span className="m-rotulo">{[proximo.competicion, proximo.categoria].filter(Boolean).join(' · ')}</span>
      </div>

      <div className="m-hero-cuerpo">
        <div className="m-hero-cruce">
          <div className="m-hero-equipo">
            <EscudoClub url={escudo} nombre={nombreClub} />
            <span>{nombreClub}</span>
          </div>
          <span className="m-hero-vs">vs</span>
          <div className="m-hero-equipo">
            <span className="m-escudo m-escudo-rival" aria-hidden="true">{rival.replace(/[^A-ZÁÉÍÓÚÑ ]/g, '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('')}</span>
            <span>{rival}</span>
          </div>
        </div>
        {m && <Contador objetivo={m.fecha} />}
      </div>

      <div className="m-hero-datos">
        <span><Icono nombre="calendario" size={15} />{fechaTxt}{horaTxt ? ` · ${horaTxt} h` : ''}</span>
        {proximo.lugar && <span><Icono nombre="ubicacion" size={15} />{proximo.lugar}</span>}
        {condicion && <span><Icono nombre="inicio" size={15} />{condicion}</span>}
      </div>

      <div className="m-hero-pie" style={{ flexDirection: esMovil ? 'column' : 'row' }}>
        {prep && (
          <div className="m-hero-prep">
            {[[prep.disponibles, 'disponibles', 'okt', 'ok'], [prep.susp, 'suspendidos', 'alertat', 'error'], [prep.enDuda, 'en duda', 'avisot', 'pregunta']].map(([n, t, c, ic]) => (
              <div key={t}><span className="m-numero" style={{ color: `var(--${c})` }}>{n}</span><small><Icono nombre={ic} size={12} />{t}</small></div>
            ))}
          </div>
        )}
        {forma?.length > 0 && (
          <div className="m-hero-forma" aria-label="Últimos resultados, el más reciente a la derecha">
            <small className="m-rotulo">Forma</small>
            <div>
              {forma.map((f) => (
                <span key={f.id} title={`vs ${f.rival} ${f.gf}-${f.gc} · ${RES[f.res][1]}`} style={{ background: `color-mix(in srgb, var(--${RES[f.res][0]}) 18%, transparent)`, color: `var(--${RES[f.res][0]}t)` }}>{f.res}</span>
              ))}
            </div>
          </div>
        )}
        <div className="m-hero-acciones">
          {puedeEscribir && <button type="button" className="m-btn m-btn-p" onClick={() => onIr('/citacion')}><Icono nombre="citacion" size={16} />Citación</button>}
          <button type="button" className="m-btn m-btn-s" onClick={() => onIr('/scouting-rivales')}><Icono nombre="rivales" size={16} />Scouting rival</button>
          {puedeEscribir && <button type="button" className="m-btn m-btn-s" onClick={() => onIr('/microciclo')}><Icono nombre="microciclo" size={16} />Microciclo</button>}
        </div>
      </div>
    </section>
  );
}
