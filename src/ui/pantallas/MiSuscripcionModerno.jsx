import React, { useState } from 'react';
import { Icono } from '../../iconos';
import InformarPago from '../../components/suscripcion/InformarPago';
import { PLANES, COBRO, hayTransferencia, linkMP, whatsappLink, mensajeDePago, precioDe, formatARS, estadoSuscripcion, fechaCorta, DIAS_GRACIA } from '../../utils/planes';

/* MI SUSCRIPCIÓN · interfaz moderna
 *
 * Sólo la vista: el plan, el estado y el conteo de categorías siguen saliendo
 * de pages/MiSuscripcion.jsx. Lo nuevo: el uso de categorías como barra, qué
 * incluye el plan, los otros planes para comparar (y pedir el cambio por
 * WhatsApp con el mensaje armado) y el pago en una sola tarjeta. */

function Copiar({ etiqueta, valor }) {
  const [listo, setListo] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(valor); setListo(true); setTimeout(() => setListo(false), 2000); } catch { /* queda a la vista */ }
  };
  return (
    <button type="button" className="su-copiar" onClick={copiar} title="Tocá para copiar">
      <small>{etiqueta}</small><b>{valor}</b><span>{listo ? <><Icono nombre="listo" size={13} />Copiado</> : <><Icono nombre="copiar" size={13} />Copiar</>}</span>
    </button>
  );
}

export default function MiSuscripcionModerno({ v }) {
  const { club, plan, limite, fundador, categoriasUsadas, esPrueba, fechaFormateada, hayVencimiento, pagarPorWhatsapp } = v;
  const [ciclo, setCiclo] = useState('mensual');
  const es = estadoSuscripcion(club);
  const estado = es.estado === 'suspendida' ? ['susp', 'Suspendida', 'El acceso está pausado hasta registrar el pago.']
    : es.estado === 'solo_lectura' ? ['susp', 'Solo lectura', `Venció el ${fechaCorta(es.vence)} y pasaron los ${DIAS_GRACIA} días de gracia. Se puede ver y exportar todo, pero no cargar nada hasta renovar. El kiosco de los jugadores está en pausa.`]
      : es.estado === 'gracia' ? ['susp', 'Vencida · en gracia', `Venció el ${fechaCorta(es.vence)}. Todo sigue andando hasta el ${fechaCorta(es.finGracia)}; después queda en solo lectura.`]
        : esPrueba ? ['borde', 'En prueba', hayVencimiento ? `La prueba termina el ${fechaFormateada}.` : 'Período de prueba.']
          : ['ok', 'Al día', fundador ? 'Socio fundador: sin cargo.' : hayVencimiento ? `Próximo vencimiento: ${fechaFormateada}.` : 'Sin vencimiento registrado.'];
  const pct = limite && categoriasUsadas != null ? Math.min(100, Math.round((categoriasUsadas / limite) * 100)) : null;
  const precio = plan ? precioDe(plan.id, ciclo) : null;
  const mp = plan ? linkMP(plan.id, ciclo) : '';

  return (
    <div className="su">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · tu plan</div>
          <h1 className="m-titulo m-titulo-punto">Mi suscripción</h1>
        </div>
      </div>

      <section className="m-card su-hero">
        <div className="su-hero-cab">
          <div>
            <div className="m-rotulo">{club.nombre}</div>
            <h2>Plan {plan ? plan.nombre : (club.plan_actual || 'Básico')}</h2>
            {plan && <p className="su-bajada">{plan.bajada}</p>}
          </div>
          <div className="su-estado">
            <span className={`dc-estado ${estado[0]}`}>{estado[1]}</span>
            {fundador && <span className="dc-estado ok"><Icono nombre="estrella" size={12} />Socio fundador</span>}
          </div>
        </div>
        <p className="su-txt">{estado[2]}</p>
        {es.estado === 'por_vencer' && <div className="m-aviso"><Icono nombre="aviso" size={15} />{es.dias === 0 ? 'Vence hoy.' : `Vence en ${es.dias} ${es.dias === 1 ? 'día' : 'días'}.`}</div>}

        <div className="su-uso">
          <div className="su-uso-cab"><span>Categorías en uso</span><b>{categoriasUsadas == null ? '…' : limite == null ? `${categoriasUsadas} · sin límite` : `${categoriasUsadas} de ${limite}`}</b></div>
          {pct != null && <div className="su-barra"><i style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--alerta)' : undefined }} /></div>}
          <small className="ct-ayuda">{limite == null ? 'Tu plan no tiene tope de categorías.' : pct >= 100 ? 'Llegaste al tope: para sumar otra categoría hace falta un plan más grande.' : 'El plan se mide por categorías (Primera, Tercera…). Jugadores y cuerpo técnico son ilimitados.'}</small>
        </div>

        {plan && (
          <div className="su-incluye">
            <span className="m-rotulo">Incluye</span>
            <ul>{plan.incluye.map((t) => <li key={t}><Icono nombre="listo" size={14} />{t}</li>)}</ul>
          </div>
        )}
      </section>

      <section className="su-planes">
        <h2 className="m-rotulo">Los planes</h2>
        <div className="su-grilla">
          {PLANES.map((p) => {
            const actual = plan?.id === p.id;
            return (
              <article key={p.id} className={actual ? 'm-card su-plan actual' : 'm-card su-plan'}>
                <div className="su-plan-cab"><b>{p.nombre}</b>{actual && <span className="dc-estado ok">Tu plan</span>}</div>
                <div className="su-precio">{formatARS(p.precio.ars)}<small> / mes</small></div>
                <small className="ct-ayuda">o USD {p.precio.usd} por mes · USD {p.precio.usdAnual} por año</small>
                <p>{p.para}</p>
                <span className="pl-tag">{p.limiteCategorias == null ? 'Categorías ilimitadas' : `Hasta ${p.limiteCategorias} ${p.limiteCategorias === 1 ? 'categoría' : 'categorías'}`}</span>
                {!actual && !fundador && (
                  <a className="m-btn m-btn-s" href={whatsappLink(`Hola! Quiero pasar ${club.nombre} al plan ${p.nombre}.`)} target="_blank" rel="noreferrer"><Icono nombre="whatsapp" size={15} />Pedir este plan</a>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {!fundador && (
        <section className="m-card fs-sec su-pago">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="tarjetaCredito" size={15} />Pagar la suscripción</span></div>
          {plan && (
            <>
              <div className="m-seg" role="group" aria-label="Ciclo">
                <button type="button" aria-pressed={ciclo === 'mensual'} onClick={() => setCiclo('mensual')}>Mensual</button>
                <button type="button" aria-pressed={ciclo === 'anual'} onClick={() => setCiclo('anual')}>Anual · 2 meses de regalo</button>
              </div>
              <div className="su-monto"><span>Plan {plan.nombre} · {ciclo}</span><b>{precio?.etiqueta}</b></div>
            </>
          )}
          {hayTransferencia() && (
            <div className="su-via">
              <span className="m-rotulo"><Icono nombre="banco" size={13} />Transferencia · sin recargo</span>
              {COBRO.transferencia.alias && <Copiar etiqueta="Alias" valor={COBRO.transferencia.alias} />}
              {COBRO.transferencia.cbu && <Copiar etiqueta="CBU" valor={COBRO.transferencia.cbu} />}
              {COBRO.transferencia.titular && <small className="ct-ayuda">Titular: {COBRO.transferencia.titular}</small>}
              <a className="m-btn m-btn-p su-wa" href={whatsappLink(mensajeDePago({ club: club.nombre, planId: plan?.id, ciclo }))} target="_blank" rel="noreferrer"><Icono nombre="whatsapp" size={15} />Ya transferí · avisar por WhatsApp</a>
              <small className="ct-ayuda">Se abre WhatsApp con el aviso escrito (club, plan, monto y fecha). Mandá el comprobante y se activa el acceso.</small>
            </div>
          )}
          {plan && <InformarPago club={club} planId={plan.id} ciclo={ciclo} />}
          {mp && (
            <div className="su-via">
              <span className="m-rotulo"><Icono nombre="tarjetaCredito" size={13} />Mercado Pago · tarjeta y cuotas</span>
              <a className="m-btn m-btn-s" href={mp} target="_blank" rel="noreferrer">Pagar {ciclo === 'anual' ? 'el año' : 'el mes'} con Mercado Pago</a>
            </div>
          )}
          <button type="button" className={hayTransferencia() ? 'm-btn m-btn-s' : 'm-btn m-btn-p'} onClick={pagarPorWhatsapp}>
            <Icono nombre="whatsapp" size={15} />{hayTransferencia() ? 'Tengo una consulta' : 'Arreglar el pago por WhatsApp'}
          </button>
        </section>
      )}
    </div>
  );
}
