import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEsMovil } from '../utils/useEsMovil';

// ==========================================
// CONFIGURACIÓN VISUAL
// ==========================================
import { PLANES, DIAS_TRIAL, formatARS, ahorroAnual, whatsappLink, WHATSAPP_MOSTRAR } from '../utils/planes';
import { Icono } from '../iconos';

const COLORS = {
  bg: '#050505', 
  bgDeep: '#000000',
  bgCard: '#111111',
  text: '#ffffff',
  textDim: '#aaaaaa',
  accent: '#00ff88', 
  accentHover: '#00cc6e',
  border: '#222222',
  overlay: 'rgba(0, 0, 0, 0.6)' 
};

// CSS Global
const GlobalStyles = () => (
  <style>{`
    * { box-sizing: border-box; margin: 0; padding: 0; }
    /* FIX FONDO: el negro va en la raíz del documento (html/body/#root),
       no en los contenedores con video. Así nunca se cuela el blanco
       del navegador ni el gris del gradiente viejo. */
    html, body, #root {
      background-color: ${COLORS.bgDeep};
      min-height: 100%;
    }
    body { 
      min-height: 100vh;
      background-color: ${COLORS.bgDeep};
      color: ${COLORS.text};
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }
    
    @keyframes floatStats {
      0% { transform: translateY(0px); opacity: 0.7; }
      50% { transform: translateY(-10px); opacity: 1; }
      100% { transform: translateY(0px); opacity: 0.7; }
    }

    .feature-card { transition: all 0.3s cubic-bezier(0.23, 1, 0.32, 1); cursor: pointer; }
    .feature-card:hover { 
      transform: translateY(-8px) scale(1.02); 
      border-color: ${COLORS.accent} !important; 
      box-shadow: 0 10px 30px rgba(0,255,136,0.1);
    }
    
    button { transition: all 0.2s ease; font-family: inherit; }
    button:hover { transform: translateY(-2px); }
    button:active { transform: translateY(1px); }

    ::-webkit-scrollbar { width: 8px; }
    ::-webkit-scrollbar-track { background: #000; }
    ::-webkit-scrollbar-thumb { background: #333; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #444; }
  `}</style>
);

// COMPONENTE PARA RELLENAR LOS "HUECOS" HASTA QUE TENGAS LAS FOTOS
const PlaceholderBlock = ({ text, height = '200px', width = '100%', style }) => (
  <div style={{
    width, height, background: '#1a1a1a', border: '1px dashed #333',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: '#666', fontSize: '0.8rem', fontWeight: 'bold', borderRadius: '8px',
    textAlign: 'center', padding: '10px', textTransform: 'uppercase', ...style
  }}>
    [ {text} ]
  </div>
);

// ==========================================
// COMPONENTES AUXILIARES
// ==========================================
const Section = ({ children, style, id, darkBg = false }) => (
  <section id={id} style={{
    padding: '100px 20px',
    borderBottom: `1px solid ${COLORS.border}`,
    position: 'relative',
    background: COLORS.bgDeep,
    ...style
  }}>
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {children}
    </div>
  </section>
);

const Title = ({ children, style }) => (
  <h2 style={{
    fontSize: 'clamp(1.8rem, 4vw + 1rem, 3.5rem)',
    fontWeight: 900,
    textAlign: 'center',
    marginBottom: '20px',
    lineHeight: 1.05,
    letterSpacing: 'clamp(-1px, -0.15vw, -2px)',
    ...style
  }}>{children}</h2>
);

const Subtitle = ({ children, style }) => (
  <p style={{
    fontSize: '1.25rem',
    color: COLORS.textDim,
    textAlign: 'center',
    marginBottom: '80px',
    maxWidth: '750px',
    marginRight: 'auto',
    marginLeft: 'auto',
    lineHeight: 1.6,
    ...style
  }}>{children}</p>
);

const MainButton = ({ children, onClick, style, primary = true }) => (
  <button 
    onClick={onClick}
    style={{
      padding: '16px 32px',
      background: primary ? COLORS.accent : 'rgba(255,255,255,0.05)',
      color: primary ? '#000' : '#fff',
      border: primary ? 'none' : `1px solid ${COLORS.border}`,
      borderRadius: '6px',
      fontWeight: 800,
      fontSize: '1rem',
      cursor: 'pointer',
      textTransform: 'uppercase',
      letterSpacing: '1px',
      boxShadow: primary ? `0 4px 15px ${COLORS.accent}33` : 'none',
      ...style
    }}
  >
    {children}
  </button>
);

// ==========================================
// ASÍ SE USA: momentos reales de uso, sin personas ni clubes nombrados.
// (Antes eran "testimonios" con nombres y roles inventados.)
// ==========================================
const USOS = [
  { video: '/assets/uso-cambios.mp4', poster: '/assets/uso-cambios.jpg', titulo: 'Los cambios, en vivo', texto: 'Quién entra y quién sale, para saber después qué quinteto rindió.' },
  { video: '/assets/uso-en-casa.mp4', poster: '/assets/uso-en-casa.jpg', titulo: 'Después, con el video', texto: 'Repasar el partido en casa y completar la carga con la tablet.' },
];

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================
function Landing() {
  const navigate = useNavigate();
  const esMovil = useEsMovil();

  useEffect(() => {
    console.log("Estructura de landing cargada.");
  }, []);

  return (
    <>
      <GlobalStyles />
      
      {/* NAVBAR */}
      <nav style={{ 
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', rowGap: '10px',
        padding: esMovil ? '12px 16px' : '15px 40px', borderBottom: `1px solid ${COLORS.border}`,
        position: 'sticky', top: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(15px)', zIndex: 1000
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }} onClick={() => navigate('/')}>
          <img src="/favicon-32x32.png" alt="logo" style={{ width: '35px', height: '35px', objectFit: 'contain' }} />
          <div style={{ fontSize: '1.4rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '1px' }}>
            VIRTUAL<span style={{color: COLORS.accent}}>CLUB</span>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={() => navigate('/kiosco')} style={secondaryNavLinkStyle}><Icono nombre="celular" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />INGRESO JUGADORES</button>
          <MainButton onClick={() => navigate('/login')} style={{padding: '10px 20px', fontSize: '0.85rem'}}>INICIAR SESIÓN</MainButton>
        </div>
      </nav>

      {/* HERO */}
      <header style={heroContainerStyle}>
        <video 
          autoPlay 
          loop 
          muted 
          playsInline 
          style={heroVideoStyle}
          poster="/assets/hero-poster.jpg" 
        >
          <source src="/assets/hero-cinematic.mp4" type="video/mp4" />
        </video>
        
        <div style={heroOverlayStyle} />

        <div style={heroContentStyle}>
          <div style={badgeStyle}>LA APP DE TU CLUB DE FUTSAL</div>
          <h1 style={heroTitleStyle}>
            Toda la semana de tu equipo,<br />en <span style={{ color: COLORS.accent }}>un solo lugar</span>.
          </h1>
          <p style={heroSubtitleStyle}>
            Citación, presentismo, lesiones y el análisis del partido. Del grupo de WhatsApp y la planilla de papel, a una app que ya lo tiene todo.
          </p>
          <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <MainButton onClick={() => navigate('/registro?plan=trial')}>PROBAR GRATIS {DIAS_TRIAL} DÍAS</MainButton>
            <MainButton onClick={() => window.location.href='#demo'} primary={false}>VER CÓMO FUNCIONA <Icono nombre="bajarFlecha" size="1.2em" relleno="propio" /></MainButton>
          </div>
          <div style={{ marginTop: '18px', fontSize: '0.8rem', color: COLORS.textDim }}>
            Sin tarjeta · Sin permanencia
          </div>
        </div>

        {!esMovil && <div style={heroStatsOverlayStyle}>
          <div style={{...floatingStatStyle, animationDelay: '0s', top: '20%', left: '7%'}}>
            <span style={{color: COLORS.accent}}>›</span> Citación al grupo
          </div>
          <div style={{...floatingStatStyle, animationDelay: '1s', top: '62%', right: '6%'}}>
            <span style={{color: COLORS.accent}}>›</span> Carga del partido en vivo
          </div>
          <div style={{...floatingStatStyle, animationDelay: '2s', bottom: '14%', left: '8%'}}>
            <span style={{color: COLORS.accent}}>›</span> Informe en PDF
          </div>
        </div>}
      </header>

      {/* QUÉ ES */}
      <Section id="que-es" darkBg={true}>
        <div style={esMovil ? { ...splitLayoutStyle, gridTemplateColumns: '1fr', gap: '40px' } : splitLayoutStyle}>
          <div style={mockupContainerStyle}>
            <div style={phoneMockupWrapperStyle}>
              <img src="/assets/mockup-celular.webp" alt="El resumen de un partido en el celular" style={{ ...phoneMockupImgStyle, borderRadius: 0, boxShadow: 'none' }} />
            </div>
          </div>
          
          <div style={textBlockStyle}>
            {/* FIX: Se cambia <badge> por <span> */}
            <span style={{color: COLORS.accent, fontWeight: 700, fontSize: '0.9rem', textTransform: 'uppercase', display: 'block'}}>Inteligencia Deportiva</span>
            <h2 style={{...titleStyle, textAlign: 'left', fontSize: 'clamp(1.9rem, 4vw + 1rem, 2.8rem)', marginTop: '10px'}}>Mucho más que una planilla glorificada.</h2>
            <p style={descriptionStyle}>
              Virtual Club junta en un mismo lugar el plantel, el wellness, la semana de entrenamiento y el análisis de cada partido. Pensado para el futsal y para usarse desde el celular.
            </p>
            <div style={microVideoContainerStyle}>
              <video autoPlay loop muted playsInline style={microVideoStyle}>
                <source src="/assets/micro-carga-evento.mp4" type="video/mp4" />
              </video>
              <span style={{fontSize: '0.8rem', color: COLORS.textDim}}>Cada acción se carga con un par de toques, en vivo o desde el video.</span>
            </div>
          </div>
        </div>
      </Section>

      {/* DEMOSTRACIÓN REAL */}
      <Section id="demo">
        <Title>De la tribuna al análisis</Title>
        <Subtitle>Así se carga un partido en vivo, y así queda armado después.</Subtitle>
        
        <div style={demoFlowContainerStyle}>
          <div style={verticalVideoWrapperStyle}>
            <video autoPlay loop muted playsInline style={verticalVideoStyle} poster="/assets/uso-en-vivo.jpg">
              <source src="/assets/uso-en-vivo.mp4" type="video/mp4" />
            </video>
            <div style={videoLabelStyle}>Carga en vivo, desde la tribuna</div>
          </div>

          {!esMovil && <div style={flowArrowStyle}><Icono nombre="avanzar" size="1.2em" relleno="propio" /></div>}

          <div style={esMovil ? { ...dashboardResultWrapperStyle, flex: '1 1 100%' } : dashboardResultWrapperStyle}>
            <img src="/assets/mockup-temporada.webp" alt="El resumen de la temporada en la compu" style={{ ...dashboardImgStyle, objectFit: 'contain' }} />
            <div style={videoLabelStyle}>Lo que queda armado</div>
          </div>
        </div>
      </Section>

      {/* FEATURES */}
      <Section id="features" darkBg={true}>
        {/* FIX: Se cambia <badge> por <span> */}
        <span style={centralBadgeStyle}>Poder Táctico</span>
        <Title>Herramientas de Nivel Profesional</Title>
        <Subtitle>Diseñadas por y para cuerpos técnicos de futsal.</Subtitle>

        <div style={featuresGridStyle}>
          <div className="feature-card" style={featureCardStyle}>
            <div style={iconStyle}><Icono nombre="video" size="1.2em" relleno="propio" /></div>
            <h3 style={featureTitleStyle}>Videotracking Interactivo</h3>
            <p style={featureDescStyle}>Vinculá eventos con YouTube. Repasá clips al instante.</p>
            <div style={featureImgWrapperStyle}>
              <img src="/assets/videotracking.webp" alt="Videotracking interactivo con eventos sincronizados" style={featureImgStyle} />
            </div>
          </div>

          <div className="feature-card" style={featureCardStyle}>
            <div style={iconStyle}><Icono nombre="usuarios" size="1.2em" relleno="propio" /></div>
            <h3 style={featureTitleStyle}>Rating de Quintetos</h3>
            <p style={featureDescStyle}>La nota de cada quinteto según lo que pasó con ellos en cancha.</p>
            <div style={featureImgWrapperStyle}>
              <img src="/assets/quinteto.png" alt="Tabla de rendimiento por quintetos" style={featureImgStyle} />
            </div>
          </div>

          <div className="feature-card" style={featureCardStyle}>
            <div style={iconStyle}><Icono nombre="lista" size="1.2em" relleno="propio" /></div>
            <h3 style={featureTitleStyle}>Libro Táctico Digital</h3>
            <p style={featureDescStyle}>Diseñá y centralizá ABP, rotaciones y presiones.</p>
            <div style={featureImgWrapperStyle}>
              <img src="/assets/libro.png" alt="Libro táctico digital con jugadas" style={featureImgStyle} />
            </div>
          </div>
        </div>
      </Section>

      {/* TODA LA SEMANA: lo que la cabecera promete y antes no se mostraba. */}
      <Section id="semana">
        <span style={centralBadgeStyle}>No sólo el partido</span>
        <Title>Toda la semana, en un solo lugar</Title>
        <Subtitle>Citás al grupo desde el celular, planificás la semana en la compu y sabés con quién contás antes de entrenar.</Subtitle>
        <img src="/assets/mockup-semana.webp" alt="Citación en el celular, Microciclo en la compu y el resumen del partido" style={{ width: '100%', height: 'auto', display: 'block' }} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'center', marginTop: '36px' }}>
          {['Citación al grupo', 'Microciclo semanal', 'Presentismo', 'Wellness y enfermería', 'Acceso del jugador (kiosco)', 'Informes en PDF'].map((t) => (
            <span key={t} style={semanaChipStyle}><span style={{ color: COLORS.accent, marginRight: 6 }}>✓</span>{t}</span>
          ))}
        </div>
      </Section>

      {/* DATA VISUAL */}
      <Section id="data">
        <Title>Tu fuerte son los datos.<br />Mostralos.</Title>
        <Subtitle>Mapas de calor, transiciones y los números de cada partido, salidos de lo que cargás.</Subtitle>
        
        <div style={esMovil ? { ...dataGridStyle, gridTemplateColumns: '1fr', gap: '20px' } : dataGridStyle}>
          <div style={dataVisualizationWrapperStyle}>
            <div style={dataImgWrapperStyle}>
              <img src="/assets/mapa.png" alt="Mapa de calor del equipo" style={dataImgStyle} />
            </div>
            <span style={dataLabelStyle}>Mapas de Calor y Espacialidad</span>
          </div>
          <div style={dataVisualizationWrapperStyle}>
            <div style={dataImgWrapperStyle}>
              <img src="/assets/trans.png" alt="Mapa de transiciones del equipo" style={dataImgStyle} />
            </div>
            <span style={dataLabelStyle}>Transiciones y Flujo Táctico</span>
          </div>
        </div>
        
        <div style={{...dataVisualizationWrapperStyle, marginTop: '40px'}}>
          <div style={dataImgWrapperStyle}>
            <img src="/assets/app-resumen-tarjetas.webp" alt="Las tarjetas del resumen de un partido" style={dataImgStyle} />
          </div>
          <span style={dataLabelStyle}>Los números de cada partido, explicados</span>
        </div>

        {/* SHOWCASE: REPORTE EXPORTABLE PARA REDES */}
        <div style={esMovil ? { ...reportShowcaseStyle, gridTemplateColumns: '1fr', gap: '30px', marginTop: '50px', paddingTop: '40px' } : reportShowcaseStyle}>
          <div style={reportTextBlockStyle}>
            <span style={{color: COLORS.accent, fontWeight: 700, fontSize: '0.9rem', textTransform: 'uppercase', display: 'block', marginBottom: '12px'}}>Listo para compartir</span>
            <h3 style={{fontSize: '2.2rem', fontWeight: 900, lineHeight: 1.1, marginBottom: '20px', letterSpacing: '-1px'}}>Un informe que cualquiera entiende.</h3>
            <p style={{color: COLORS.textDim, lineHeight: 1.8, fontSize: '1.05rem'}}>
              Cada partido sale en un informe PDF con todo explicado, para el cuerpo técnico o para los jugadores. Y una placa lista para redes con el resultado y las figuras, sin diseñar nada.
            </p>
          </div>
          <div style={reportImgWrapperStyle}>
            <img src="/assets/mockup-informe.webp" alt="El informe PDF del partido" style={reportImgStyle} />
          </div>
        </div>
      </Section>

      {/* VALIDACIÓN */}
      <Section id="validacion" darkBg={true}>
        <Title>Así se usa</Title>
        <Subtitle>Momentos reales de un partido con Virtual Club.</Subtitle>
        
        <div style={testimoniosGridStyle}>
          {USOS.map((t, i) => (
            <div key={i} style={testimonioCardStyle}>
              <video autoPlay loop muted playsInline style={testimonioVideoStyle} poster={t.poster}>
                <source src={t.video} type="video/mp4" />
              </video>
              <div style={testimonioOverlayStyle}>
                <div style={{fontWeight: 800}}>{t.titulo}</div>
                <div style={{fontSize: '0.85rem', color: COLORS.textDim, marginTop: 4}}>{t.texto}</div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* PRECIOS */}
      <Section id="precios" darkBg={true}>
        <Title>Un precio por lo que usás</Title>
        <Subtitle>Lo único que cambia es cuántas categorías manejás. Ningún plan esconde funciones.</Subtitle>

        <div style={planesGridStyle}>
          {PLANES.map((plan) => (
            <div key={plan.id} style={plan.destacado ? planCardDestacadoStyle : planCardStyle}>
              {plan.destacado && <div style={planTagStyle}>RECOMENDADO</div>}

              <div style={{ fontSize: '0.7rem', fontWeight: 900, letterSpacing: '0.12em', color: COLORS.accent }}>
                {plan.nombre}
              </div>
              <div style={{ fontSize: '0.82rem', color: COLORS.textDim, marginTop: '4px' }}>{plan.bajada}</div>

              <div style={{ margin: '20px 0 4px', fontSize: '2rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
                {formatARS(plan.precio.ars)}
                <span style={{ fontSize: '0.8rem', color: COLORS.textDim, fontWeight: 600 }}> /mes</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: COLORS.textDim }}>
                Fuera de Argentina: USD {plan.precio.usd}/mes
              </div>
              <div style={{ fontSize: '0.78rem', color: COLORS.accent, marginTop: '6px', fontWeight: 700 }}>
                Anual USD {plan.precio.usdAnual} · {ahorroAnual(plan)}% menos
              </div>

              <div style={{ fontSize: '0.78rem', color: COLORS.textDim, margin: '18px 0 14px', lineHeight: 1.6, minHeight: '54px' }}>
                {plan.para}
              </div>

              <ul style={{ listStyle: 'none', padding: 0, margin: 0, flex: 1 }}>
                {plan.incluye.map((item) => (
                  <li key={item} style={{ fontSize: '0.82rem', padding: '6px 0', color: COLORS.text }}>
                    <span style={{ color: COLORS.accent, fontWeight: 900, marginRight: '8px' }}><Icono nombre="listo" size="1.2em" relleno="propio" /></span>{item}
                  </li>
                ))}
              </ul>

              <MainButton
                onClick={() => navigate(`/registro?plan=${plan.id}`)}
                primary={!!plan.destacado}
                style={{ width: '100%', marginTop: '22px', fontSize: '0.8rem', padding: '14px' }}
              >
                PROBAR {DIAS_TRIAL} DÍAS GRATIS
              </MainButton>
            </div>
          ))}
        </div>

        <p style={{ textAlign: 'center', color: COLORS.textDim, fontSize: '0.85rem', marginTop: '36px', lineHeight: 1.8 }}>
          Los {DIAS_TRIAL} días son con todo desbloqueado y sin tarjeta. Sin permanencia: si dejás de pagar,
          tus datos quedan guardados.<br />
          ¿Tu club no entra en ninguno? <a href={whatsappLink('Hola! Quiero consultar por un plan para mi club.')}
            target="_blank" rel="noreferrer" style={{ color: COLORS.accent, fontWeight: 700 }}>Escribinos</a> y lo vemos.
        </p>
      </Section>

      {/* CTA INTERMEDIO */}
      <Section id="cta-final" style={{borderBottom: 'none'}}>
        <div style={ctaCardStyle}>
          <div style={ctaContentStyle}>
            <h2 style={{fontSize: '2.5rem', fontWeight: 900, marginBottom: '20px'}}>¿Listo para dominar el 40x20?</h2>
            <p style={{marginBottom: '40px', color: COLORS.text, opacity: 0.9, maxWidth: '600px', margin: '0 auto 40px auto'}}>
              Probalo un mes con tu equipo. Si no te sirve, no pagás nada.
            </p>
            <MainButton onClick={() => navigate('/registro')} style={{fontSize: '1.1rem', padding: '20px 40px'}}>PROBAR GRATIS {DIAS_TRIAL} DÍAS</MainButton>
          </div>
        </div>
      </Section>

      {/* FOOTER */}
      <footer style={footerStyle}>
        <video autoPlay loop muted playsInline style={footerVideoStyle}>
          <source src="/assets/footer-highlights.mp4" type="video/mp4" />
        </video>
        <div style={footerOverlayStyle} />
        
        <div style={footerContentStyle}>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '20px' }}>
            VIRTUAL<span style={{color: COLORS.accent}}>CLUB</span>
          </div>
          <p style={{color: 'var(--text-dim)', maxWidth: '500px', margin: '0 auto'}}>La app que le ordena la semana a tu club.</p>

          <a href={whatsappLink()} target="_blank" rel="noreferrer" style={waButtonStyle}>
            <Icono nombre="whatsapp" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Escribinos por WhatsApp
          </a>
          <div style={{ marginTop: '10px', fontSize: '0.8rem', color: COLORS.textDim }}>{WHATSAPP_MOSTRAR}</div>

          <div style={{marginTop: '30px', display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap', fontSize: '0.85rem'}}>
            <a href="#precios" style={footerLinkStyle}>Precios</a>
            <a href="#demo" style={footerLinkStyle}>Cómo funciona</a>
            <a href={whatsappLink('Hola! Tengo una consulta sobre Virtual.Club.')} target="_blank" rel="noreferrer" style={footerLinkStyle}>Soporte</a>
          </div>
          <div style={{ marginTop: '24px', fontSize: '0.72rem', color: '#444' }}>Hecho en Argentina · Para futsal</div>
          <p style={{ marginTop: '50px', fontSize: '0.8rem', color: '#333' }}>© 2026 VirtualFutsal. Software diseñado para la victoria.</p>
        </div>
      </footer>
    </>
  );
}

// ==========================================
// ESTILOS EN JS
// ==========================================

const planesGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(270px, 100%), 1fr))', gap: '22px', maxWidth: '1100px', margin: '0 auto' };
const planCardStyle = { background: COLORS.bgCard, border: `1px solid ${COLORS.border}`, borderRadius: '12px', padding: '30px 26px', display: 'flex', flexDirection: 'column', position: 'relative' };
const planCardDestacadoStyle = { ...planCardStyle, border: `1px solid ${COLORS.accent}`, boxShadow: '0 0 0 1px rgba(0,255,136,0.2), 0 20px 60px rgba(0,255,136,0.07)' };
const planTagStyle = { position: 'absolute', top: '-11px', left: '50%', transform: 'translateX(-50%)', background: COLORS.accent, color: '#000', fontSize: '0.6rem', fontWeight: 900, letterSpacing: '0.1em', padding: '4px 12px', borderRadius: '20px', whiteSpace: 'nowrap' };
const waButtonStyle = { display: 'inline-flex', alignItems: 'center', gap: '9px', background: '#25D366', color: '#fff', fontWeight: 800, fontSize: '0.85rem', padding: '13px 22px', borderRadius: '8px', textDecoration: 'none', marginTop: '28px' };
const footerLinkStyle = { color: COLORS.textDim, textDecoration: 'none', borderBottom: `1px solid ${COLORS.border}`, paddingBottom: '2px' };

const titleStyle = { 
  fontSize: '3.5rem', 
  fontWeight: 900, 
  textAlign: 'center', 
  marginBottom: '20px', 
  lineHeight: 1.05, 
  letterSpacing: '-2px' 
};

const secondaryNavLinkStyle = { padding: '8px 20px', background: 'transparent', color: COLORS.textDim, border: 'none', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem' };

// FIX DE Z-INDEX: Contenedor SIN fondo sólido para que el video (zIndex:-1)
// quede visible contra el negro del body. NO ponerle background acá.
const heroContainerStyle = { height: '90vh', width: '100%', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: COLORS.text, zIndex: 1 };
// Video en la capa inferior del contenedor (-1). background:#000 => si no carga, negro (no blanco).
const heroVideoStyle = { position: 'absolute', top: '50%', left: '50%', minWidth: '100%', minHeight: '100%', width: 'auto', height: 'auto', zIndex: -1, transform: 'translateX(-50%) translateY(-50%)', objectFit: 'cover', background: 'var(--bg)' };
// Oscurecimiento arriba del video (0)
const heroOverlayStyle = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: `linear-gradient(to bottom, rgba(0,0,0,0.8) 0%, ${COLORS.overlay} 50%, rgba(0,0,0,0.9) 100%)`, zIndex: 0 };
// Textos y botones arriba de todo (10)
const heroContentStyle = { position: 'relative', zIndex: 10, maxWidth: '850px', padding: '0 20px' };

const badgeStyle = { display: 'inline-block', padding: '6px 16px', background: 'rgba(255,255,255,0.05)', border: `1px solid ${COLORS.accent}44`, color: COLORS.accent, borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700, letterSpacing: '2px', marginBottom: '20px', textTransform: 'uppercase' };
const heroTitleStyle = { fontSize: 'clamp(2.3rem, 6vw + 1rem, 5rem)', fontWeight: 900, marginBottom: '25px', lineHeight: 1.0, letterSpacing: 'clamp(-1.5px, -0.2vw, -3px)' };
const heroSubtitleStyle = { fontSize: '1.4rem', color: COLORS.text, opacity: 0.8, marginBottom: '50px', lineHeight: 1.6, maxWidth: '650px', margin: '0 auto 50px auto' };
const heroStatsOverlayStyle = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 5, pointerEvents: 'none' };
const floatingStatStyle = { position: 'absolute', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(5px)', padding: '10px 18px', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', fontWeight: 'bold', color: 'var(--text)', animation: 'floatStats 4s infinite ease-in-out' };

const splitLayoutStyle = { display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '80px', alignItems: 'center' };
const mockupContainerStyle = { position: 'relative', width: '100%' };
const textBlockStyle = { textAlign: 'left' };
const descriptionStyle = { color: COLORS.textDim, lineHeight: 1.8, fontSize: '1.1rem', marginBottom: '30px' };
const microVideoContainerStyle = { background: '#080808', border: '1px solid var(--border)', borderRadius: '8px', padding: '15px', display: 'flex', alignItems: 'center', gap: '15px' };
const microVideoStyle = { width: '80px', height: '50px', objectFit: 'cover', borderRadius: '4px', background: 'var(--bg)' };

const demoFlowContainerStyle = { display: 'flex', alignItems: 'center', gap: '30px', justifyContent: 'center', marginTop: '60px', flexWrap: 'wrap' };
const verticalVideoWrapperStyle = { width: '220px', aspectRatio: '9/16', background: 'var(--bg)', borderRadius: '12px', border: `2px solid #333`, overflow: 'hidden', position: 'relative', boxShadow: '0 10px 40px rgba(0,0,0,0.4)' };
const verticalVideoStyle = { width: '100%', height: '100%', objectFit: 'cover', background: 'var(--bg)' };
const videoLabelStyle = { position: 'absolute', bottom: 0, left: 0, width: '100%', background: 'linear-gradient(to top, rgba(0,0,0,0.9), transparent)', padding: '20px 10px 10px 10px', fontSize: '0.8rem', fontWeight: 700, color: COLORS.accent, textAlign: 'center' };
const flowArrowStyle = { fontSize: '3rem', color: '#333', fontWeight: 900 };
const dashboardResultWrapperStyle = { flex: 1, maxWidth: '600px', aspectRatio: '16/10', background: 'var(--bg)', borderRadius: '12px', border: `2px solid ${COLORS.border}`, overflow: 'hidden', position: 'relative', boxShadow: '0 10px 40px rgba(0,0,0,0.4)' };
const dashboardImgStyle = { width: '100%', height: '100%', objectFit: 'cover' };

const centralBadgeStyle = { display: 'block', textAlign: 'center', color: COLORS.accent, fontWeight: 700, fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '10px' };
const featuresGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '30px' };
const featureCardStyle = { background: COLORS.bgCard, padding: '30px', borderRadius: '8px', border: `1px solid ${COLORS.border}`, position: 'relative', overflow: 'hidden', height: '350px', display: 'flex', flexDirection: 'column' };
const iconStyle = { fontSize: '2.5rem', marginBottom: '20px', color: COLORS.accent };
const featureCardTitleStyle = { fontSize: '1.4rem', fontWeight: 800, marginBottom: '10px' };
const featureCardDescStyle = { color: COLORS.textDim, fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '25px' };
const featureTitleStyle = { fontSize: '1.4rem', fontWeight: 800, marginBottom: '10px' };
const featureDescStyle = { color: COLORS.textDim, fontSize: '0.9rem', lineHeight: 1.6, marginBottom: '15px' };

const dataGridStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px', flexWrap: 'wrap' };
const dataVisualizationWrapperStyle = { background: 'var(--bg)', border: `1px solid ${COLORS.border}`, borderRadius: '12px', padding: '15px', position: 'relative', overflow: 'hidden' };
const dataLabelStyle = { display: 'block', marginTop: '15px', fontSize: '0.9rem', color: COLORS.textDim, fontWeight: 600, textAlign: 'center' };

// ESTILOS DE IMÁGENES (capturas reales)
const phoneMockupWrapperStyle = { width: '100%', height: '500px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', border: `1px solid ${COLORS.border}`, borderRadius: '24px', overflow: 'hidden', padding: '20px' };
const phoneMockupImgStyle = { height: '100%', width: 'auto', maxWidth: '100%', objectFit: 'contain', borderRadius: '16px', boxShadow: '0 15px 50px rgba(0,0,0,0.6)' };

const featureImgWrapperStyle = { marginTop: 'auto', height: '150px', width: '100%', borderRadius: '6px', overflow: 'hidden', border: `1px solid ${COLORS.border}`, background: 'var(--bg)' };
const featureImgStyle = { width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' };

const dataImgWrapperStyle = { width: '100%', borderRadius: '8px', overflow: 'hidden', background: 'var(--bg)' };
const dataImgStyle = { width: '100%', height: 'auto', display: 'block' };

const reportShowcaseStyle = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'center', marginTop: '80px', paddingTop: '60px', borderTop: `1px solid ${COLORS.border}` };
const reportTextBlockStyle = { textAlign: 'left' };
const reportImgWrapperStyle = { width: '100%', borderRadius: '16px', overflow: 'hidden', border: `1px solid ${COLORS.accent}33`, boxShadow: `0 20px 60px rgba(0,0,0,0.5)`, background: 'var(--bg)' };
const reportImgStyle = { width: '100%', height: 'auto', display: 'block' };

const semanaChipStyle = { padding: '10px 16px', borderRadius: '999px', border: `1px solid ${COLORS.border}`, background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontWeight: 600 };
const testimoniosGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(250px, 100%), 1fr))', gap: '20px', maxWidth: '760px', margin: '0 auto' };
const testimonioCardStyle = { width: '100%', aspectRatio: '9/16', borderRadius: '12px', border: `2px solid ${COLORS.border}`, overflow: 'hidden', position: 'relative', background: 'var(--bg)' };
const testimonioVideoStyle = { width: '100%', height: '100%', objectFit: 'cover', background: 'var(--bg)' };
const testimonioOverlayStyle = { position: 'absolute', bottom: 0, left: 0, width: '100%', background: 'linear-gradient(to top, rgba(0,0,0,0.9), transparent)', padding: '30px 15px 15px 15px' };

const ctaCardStyle = { background: '#0c0c0c', borderRadius: '12px', border: `1px solid ${COLORS.accent}66`, padding: '80px 40px', textAlign: 'center', position: 'relative', overflow: 'hidden', boxShadow: `0 10px 40px ${COLORS.accent}11` };
const ctaContentStyle = { position: 'relative', zIndex: 2 };

// FOOTER SIN fondo sólido: así el video del final (zIndex:-1) vuelve a verse.
const footerStyle = { padding: '100px 20px', textAlign: 'center', position: 'relative', overflow: 'hidden', borderTop: `1px solid ${COLORS.border}` };
const footerVideoStyle = { position: 'absolute', top: '50%', left: '50%', minWidth: '100%', minHeight: '100%', width: 'auto', height: 'auto', zIndex: -1, transform: 'translateX(-50%) translateY(-50%)', objectFit: 'cover', opacity: 0.3, background: 'var(--bg)' };
const footerOverlayStyle = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: `linear-gradient(to bottom, #000 0%, ${COLORS.overlay} 50%, #000 100%)`, zIndex: 0 };
const footerContentStyle = { position: 'relative', zIndex: 10 };

export default Landing;