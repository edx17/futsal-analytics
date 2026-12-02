import React, { useState } from 'react';
import { Icono } from '../iconos';
import { PALETAS, TEMA_POR_DEFECTO, ESTADOS, paletaDePixeles, variablesTema, esHex } from './tema';
import { guardarTema, elegirFondoDispositivo } from './interfaz';
import { EscudoClub } from './ShellModerno';
import QueMostrar from './QueMostrar';

/* PERSONALIZAR
 *
 * Identidad del club (colores, fondo): la cambia el manager o el
 * superusuario; se guarda en clubes.tema y la ve todo el club.
 * Qué mostrar (QueMostrar.jsx): el tablero de cada uno y, para el manager,
 * el de cada rol del club.
 * El escudo es el que el club ya tiene cargado (no se sube otro acá).
 */

/** Lee los píxeles del escudo (si el servidor lo permite) y propone la paleta. */
function paletaDelEscudo(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const lado = 64;
        const c = document.createElement('canvas');
        c.width = lado; c.height = lado;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, lado, lado);
        resolve(paletaDePixeles(ctx.getImageData(0, 0, lado, lado).data));
      } catch (e) { reject(e); }
    };
    img.onerror = reject;
    img.src = url;
  });
}

export default function Personalizar({ perfil, permisos, clubId, tema, onCerrar }) {
  const puedeEditar = permisos.esSuperUser || permisos.rolActual === 'manager';
  const [pestana, setPestana] = useState('identidad');
  const [aviso, setAviso] = useState(null);
  const [guardado, setGuardado] = useState(null);
  const actual = tema.tema;
  const escudo = localStorage.getItem('escudo_url') || perfil?.clubes?.escudo_url || '';
  const nombre = localStorage.getItem('mi_club') || perfil?.clubes?.nombre || '';
  const vista = variablesTema(actual);

  const poner = async (cambios) => {
    if (!puedeEditar) return;
    setGuardado('guardando');
    const r = await guardarTema(clubId, { ...actual, ...cambios });
    if (!r.pisado) setGuardado(r.ok ? 'ok' : 'error');
  };
  const desdeEscudo = async () => {
    setAviso(null);
    try {
      const p = await paletaDelEscudo(escudo);
      if (!p) { setAviso('El escudo no tiene colores claros para sacar una paleta. Elegilos a mano.'); return; }
      poner(p);
      setAviso('Paleta sacada del escudo. Podés ajustar cada color a mano.');
    } catch {
      setAviso('No se pudo leer el escudo desde acá (el servidor no lo permite). Elegí los colores a mano.');
    }
  };

  return (
    <>
      <div className="m-velo" onClick={onCerrar} />
      <aside className="m-panel" role="dialog" aria-label="Personalizar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px', borderBottom: '1px solid var(--line)' }}>
          <div className="m-seg" role="tablist" style={{ flex: 1 }}>
            <button type="button" role="tab" aria-pressed={pestana === 'identidad'} style={{ flex: 1 }} onClick={() => setPestana('identidad')}>Identidad del club</button>
            <button type="button" role="tab" aria-pressed={pestana === 'mostrar'} style={{ flex: 1 }} onClick={() => setPestana('mostrar')}>Qué mostrar</button>
          </div>
          <button type="button" className="m-icono-btn" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>

        <div className="m-panel-cuerpo">
          {pestana === 'identidad' ? (
            <>
              {!puedeEditar && <div className="m-aviso"><Icono nombre="info" size={16} />Los colores del club los define el manager.</div>}

              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="m-rotulo">Vista previa en vivo</div>
                <div className="m-card" style={{ display: 'flex', gap: 14, alignItems: 'center', padding: 16 }}>
                  <EscudoClub url={escudo} nombre={nombre} />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                    <div style={{ font: '700 16px var(--m-display)', color: 'var(--tx)' }}>{nombre || 'Tu club'}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="m-btn m-btn-p" style={{ minHeight: 34 }}>Citación</span>
                      <span className="m-btn m-btn-q" style={{ minHeight: 34 }}>Video</span>
                      <span className="m-btn m-btn-s" style={{ minHeight: 34, color: 'var(--alertat)' }}><Icono nombre="error" size={14} />Alerta</span>
                    </div>
                  </div>
                </div>
              </section>

              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="m-rotulo">Paletas sugeridas</div>
                <div className="m-paletas">
                  {PALETAS.map((pal) => (
                    <button key={pal.nombre} type="button" className="m-paleta" title={pal.nombre} aria-label={pal.nombre} disabled={!puedeEditar}
                      aria-pressed={actual.p === pal.p && actual.q === pal.q} onClick={() => poner({ p: pal.p, q: pal.q, a: pal.a })}>
                      <span style={{ background: pal.p }} /><span style={{ background: pal.q }} /><span style={{ background: pal.a }} />
                    </button>
                  ))}
                </div>
              </section>

              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="m-rotulo">Colores a mano</div>
                <div className="m-colores">
                  {[['p', 'Primario'], ['q', 'Secundario'], ['a', 'Acento']].map(([k, rotulo]) => (
                    <label key={k}>{rotulo}
                      <input type="color" value={esHex(actual[k]) ? actual[k] : TEMA_POR_DEFECTO[k]} disabled={!puedeEditar} onChange={(e) => poner({ [k]: e.target.value.toUpperCase() })} />
                    </label>
                  ))}
                </div>
                {escudo && puedeEditar && (
                  <button type="button" className="m-btn m-btn-s" onClick={desdeEscudo}><Icono nombre="escudo" size={16} />Sacar la paleta del escudo</button>
                )}
                {aviso && <div className="m-aviso">{aviso}</div>}
                <div className="m-aviso">
                  <Icono nombre="info" size={16} />
                  <span>
                    Contraste: texto sobre el primario {vista.ajustes.textoSobrePrimario.contraste}:1 ({vista.ajustes.textoSobrePrimario.color === '#000000' ? 'negro' : 'blanco'}).
                    {vista.ajustes.primarioComoTexto.ajustado ? ' El primario, usado como texto, se ajusta solo para leerse sobre el fondo.' : ''}
                  </span>
                </div>
              </section>

              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="m-rotulo">Fondo</div>
                <div className="m-seg">
                  {[['oscuro', 'Oscuro'], ['claro', 'Claro'], ['auto', 'Automático']].map(([v, t]) => (
                    <button key={v} type="button" style={{ flex: 1 }} aria-pressed={(actual.fondo || 'oscuro') === v} disabled={!puedeEditar} onClick={() => { elegirFondoDispositivo(null); poner({ fondo: v }); }}>{t}</button>
                  ))}
                </div>
              </section>

              <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="m-rotulo">Colores de estado (fijos)</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[['ok', 'Ganado · ok', 'ok'], ['aviso', 'Empate · aviso', 'aviso'], ['alerta', 'Perdido · alerta', 'error']].map(([k, t, ic]) => (
                    <span key={k} className="m-btn m-btn-s" style={{ minHeight: 34, color: `var(--${k}t)` }}><Icono nombre={ic} size={14} />{t}</span>
                  ))}
                </div>
                <div style={{ fontSize: 13, color: 'var(--mut)' }}>No cambian con el club ({ESTADOS.ok}, {ESTADOS.aviso}, {ESTADOS.alerta}) y siempre van con ícono o texto.</div>
              </section>

              {puedeEditar && (
                <button type="button" className="m-btn m-btn-fantasma" onClick={() => poner({ ...TEMA_POR_DEFECTO })}>Volver a los colores de la app</button>
              )}
              {guardado === 'guardando' && <div className="m-estado-guardado">Guardando…</div>}
              {guardado === 'ok' && <div className="m-estado-guardado" style={{ color: 'var(--okt)' }}><Icono nombre="ok" size={14} />Guardado: lo ve todo el club.</div>}
              {guardado === 'error' && <div className="m-estado-guardado" style={{ color: 'var(--alertat)' }}><Icono nombre="error" size={14} />Quedó en este dispositivo, pero no se pudo guardar para el club.</div>}
              {!clubId && <div style={{ fontSize: 12, color: 'var(--mut)' }}>Sin club elegido, los colores quedan sólo en este dispositivo.</div>}
            </>
          ) : (
            <QueMostrar perfil={perfil} permisos={permisos} clubId={clubId} puedeEditar={puedeEditar} />
          )}
        </div>
      </aside>
    </>
  );
}
