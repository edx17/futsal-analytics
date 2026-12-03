import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { fondoDelDispositivo, elegirFondoDispositivo } from '../interfaz';
import ConfiguradorClub from '../../components/club/ConfiguradorClub';

/* CONFIGURACIÓN DEL CLUB · interfaz moderna
 *
 * Sólo la vista: subir el escudo, guardar el club y el manual siguen en
 * pages/Configuracion.jsx. Lo nuevo: la apariencia de este dispositivo con
 * las mismas tres opciones que el resto de la interfaz (como el club, oscuro
 * o claro), y el ID del club guardado aparte: cambiarlo vincula el
 * dispositivo a otro club, así que no queda a mano de un toque. */

const FONDOS = [[null, 'Como el club'], ['oscuro', 'Oscuro'], ['claro', 'Claro']];

export default function ConfiguracionModerno({ v }) {
  const { clubName, setClubName, clubId, setClubId, clubGuardado, escudoUrl, subiendo, handleSubirEscudo, handleGuardarClub, verManual, copiarLinkManual } = v;
  const [fondo, setFondo] = useState(() => fondoDelDispositivo());
  const [vincular, setVincular] = useState(!clubId);
  const elegir = (f) => { elegirFondoDispositivo(f); setFondo(f); };

  return (
    <div className="cg">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · tu club</div>
          <h1 className="m-titulo m-titulo-punto">Configuración</h1>
        </div>
      </div>

      <div className="cg-grilla">
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="club" size={15} />Datos del club</span></div>
          <div className="cg-escudo">
            <div className="cg-escudo-img">
              {subiendo ? <span className="mb-mut">Subiendo…</span> : escudoUrl ? <img src={escudoUrl} alt="Escudo del club" /> : <Icono nombre="escudo" size={34} />}
            </div>
            <div className="cg-escudo-txt">
              <b>Escudo</b>
              <small className="ct-ayuda">Aparece en el encabezado, las placas y los informes. Mejor un PNG con fondo transparente.</small>
              <label className="m-btn m-btn-s cg-subir">
                <Icono nombre="subir" size={15} />{escudoUrl ? 'Cambiar escudo' : 'Subir escudo'}
                <input type="file" accept="image/*" onChange={handleSubirEscudo} hidden />
              </label>
            </div>
          </div>
          <label className="np-campo"><span className="m-rotulo">Nombre del club</span>
            <input className="m-input" value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="Nombre de mi club" />
          </label>

          <div className="cg-vincular">
            <button type="button" className="en-mas" aria-expanded={vincular} onClick={() => setVincular((x) => !x)}>
              <Icono nombre="enlace" size={14} />{vincular ? 'Ocultar el ID del club' : 'Vincular este dispositivo a otro club'}
            </button>
            {vincular && (
              <label className="np-campo"><span className="m-rotulo">ID del club</span>
                <input className="m-input cg-id" value={clubId} onChange={(e) => setClubId(e.target.value)} placeholder="Dejalo vacío para crear uno nuevo" />
                <small className="ct-ayuda">Si es la primera vez, ingresá el ID que te pasamos. Cambiarlo vincula este dispositivo a otro club. Si tenés problemas para vincularlo, escribinos.</small>
              </label>
            )}
          </div>
          <button type="button" className="m-btn m-btn-p" onClick={handleGuardarClub}><Icono nombre="guardar" size={15} />Guardar y entrar</button>
        </section>

        <div className="cg-col">
          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="sol" size={15} />Apariencia de este dispositivo</span></div>
            <div className="m-seg" role="group" aria-label="Fondo">
              {FONDOS.map(([k, t]) => <button key={t} type="button" aria-pressed={fondo === k} onClick={() => elegir(k)}>{t}</button>)}
            </div>
            <small className="ct-ayuda">"Como el club" usa el fondo que eligió el club en Personalizar. Oscuro o claro cambian sólo este dispositivo. Los colores del club se eligen en Personalizar.</small>
          </section>

          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="libroTactico" size={15} />Manual de uso</span></div>
            <p className="cg-txt">Todo lo que hace Virtual.Club, pantalla por pantalla. Para leerlo acá, pasarle el link a alguien del club (no necesita usuario) o guardarlo como PDF.</p>
            <div className="cg-botones">
              <button type="button" className="m-btn m-btn-p" onClick={verManual}><Icono nombre="manual" size={15} />Ver manual</button>
              <button type="button" className="m-btn m-btn-s" onClick={copiarLinkManual}><Icono nombre="enlace" size={15} />Copiar link</button>
            </div>
          </section>
        </div>
      </div>

      <div className="cg-config">
        <ConfiguradorClub clubId={clubGuardado} />
      </div>
    </div>
  );
}
