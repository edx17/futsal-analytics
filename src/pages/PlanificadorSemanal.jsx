import React, { useState, useEffect, useMemo, useRef } from 'react';
import NotasDe from '../components/notas/NotasDe';
import { useVincularNotas } from '../utils/anotadorContexto';
import { useEsMovil, esMovilAhora } from '../utils/useEsMovil';
import { supabase } from '../supabase';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { mapaDisponibilidad } from '../utils/disponibilidad';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../components/ToastContext';

// IMPORTAMOS AUTH PARA EL GRAN FILTRO
import { useAuth } from '../context/AuthContext';
import FiltrosTareas from '../components/FiltrosTareas';
import { pasaFiltros, etiquetaFase, etiquetaFormato, colorFase, leerFase, FILTROS_VACIOS } from '../utils/taxonomiaTareas';
import { Icono } from '../iconos';
import PortadaVideo from '../components/PortadaVideo';
import { useVistaModerna } from '../ui/vista';
import MicrocicloModerno from '../ui/pantallas/MicrocicloModerno';
import MicrocicloModales from '../ui/pantallas/MicrocicloModales';
import { useEjerciciosFisicos } from '../utils/useEjerciciosFisicos';
import { rutinaASesion, sesionARutina } from '../utils/rutinaFisica';
import { useUltimoPedido } from '../utils/ultimoPedido';

// =======================================================
// UTILIDADES PARA TAREAS FÍSICAS Y CÁLCULOS
// =======================================================
// --- HELPERS DE FECHA (strings 'YYYY-MM-DD', siempre en hora local) ---
const aFechaStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseFechaStr = (str) => { const [y, m, d] = String(str).split('-').map(Number); return new Date(y, m - 1, d); };
const sumarDiasStr = (str, n) => { const d = parseFechaStr(str); d.setDate(d.getDate() + n); return aFechaStr(d); };
// Lunes de la semana a la que pertenece esa fecha (la grilla arranca en lunes).
const lunesDe = (str) => { const d = parseFechaStr(str); const dia = d.getDay(); d.setDate(d.getDate() + (dia === 0 ? -6 : 1 - dia)); return aFechaStr(d); };
const diffDias = (desde, hasta) => Math.round((parseFechaStr(hasta) - parseFechaStr(desde)) / 86400000);
const COLORES_TEMA = ['#00ff88', '#22d3ee', '#f59e0b', '#a855f7', '#ef4444'];

const getIconoTarea = (tarea) => {
  if (tarea.categoria_ejercicio === 'Físico') {
    return tarea.espacio === 'Gimnasio' ? 'pesas' : 'fisico';
  }
  return 'pelota';
};

const RenderRutinaFisica = ({ data }) => {
  if (!data || !data.bloques) return <div style={{padding: '20px', color: 'var(--text-dim)'}}>Sin detalles físicos cargados.</div>;

  return (
    <div style={{ padding: '15px', width: '100%', height: '100%', overflowY: 'auto', background: 'var(--panel)', boxSizing: 'border-box', textAlign: 'left' }}>
      <h4 style={{ color: '#f59e0b', marginTop: 0, marginBottom: '15px', textTransform: 'uppercase', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
        <Icono nombre={data.sub_modo === 'gimnasio' ? 'pesas' : 'fisico'} size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{data.sub_modo === 'gimnasio' ? 'Circuito de Gimnasio / Fuerza' : 'Bloques de Acondicionamiento en Cancha'}
      </h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {data.bloques.map((b, i) => (
          <div key={b.id || i} style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: '12px', borderRadius: '8px', borderLeft: '3px solid #f59e0b' }}>
            {data.sub_modo === 'gimnasio' ? (
              <>
                <div style={{ fontWeight: '900', color: 'var(--text)', fontSize: '1.1rem' }}>{i + 1}. {b.nombre}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginTop: '10px' }}>
                  <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: '4px', textAlign: 'center' }}><span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)' }}>SERIES</span><strong style={{ color: 'var(--text)' }}>{b.series || '-'}</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: '4px', textAlign: 'center' }}><span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)' }}>REPS</span><strong style={{ color: 'var(--text)' }}>{b.reps || '-'}</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: '4px', textAlign: 'center' }}><span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)' }}>INTENSIDAD</span><strong style={{ color: 'var(--text)' }}>{b.rir || '-'}</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: '4px', textAlign: 'center' }}><span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)' }}>PAUSA</span><strong style={{ color: 'var(--text)' }}>{b.pausa || '-'}</strong></div>
                </div>
                {b.notas && <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '10px', fontStyle: 'italic' }}><Icono nombre="nota" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{b.notas}</div>}
              </>
            ) : (
              <>
                <div style={{ fontWeight: '900', color: 'var(--text)', fontSize: '1.1rem' }}>{b.nombreBloque}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginTop: '10px' }}>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Dist:</span> <strong style={{ color: 'var(--text)' }}>{b.distancia}m</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Trabajo:</span> <strong style={{ color: 'var(--text)' }}>{b.tiempoTrabajo}s</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Pausa:</span> <strong style={{ color: 'var(--text)' }}>{b.micropausa}s</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Pasadas:</span> <strong style={{ color: 'var(--text)' }}>{b.pasadas}</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Series:</span> <strong style={{ color: 'var(--text)' }}>{b.series}</strong></div>
                  <div style={{ background: 'var(--bg)', padding: '6px', borderRadius: '4px', fontSize: '0.8rem' }}><span style={{ color: 'var(--text-dim)' }}>Macro:</span> <strong style={{ color: 'var(--text)' }}>{b.macropausa}m</strong></div>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// =======================================================
// COMPONENTE INTERNO: Reproductor Automático ("Modo GIF" Nativo)
// =======================================================
const ReproductorLoop = ({ editorData }) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [cvSize, setCvSize] = useState({ w: 0, h: 0 });
  const isMountedRef = useRef(true);

  const frames = editorData?.frames || [];
  const pitchCfg = editorData?.cancha || { variant: '40x20', material: 'azul' };

  const PITCH_VARIANTS = {
    '40x20': { mW: 40, mH: 20 },
    '28x20': { mW: 28, mH: 20 },
    '20x20_mitad': { mW: 20, mH: 20 },
    '20x20_central': { mW: 20, mH: 20 },
  };

  const BASE_W = 800;
  function getBaseH(variant) {
    const vrt = PITCH_VARIANTS[variant] || PITCH_VARIANTS['40x20'];
    return BASE_W / (vrt.mW / vrt.mH);
  }

  const TEAM_COLORS = {
    home: { fill: '#2979ff', stroke: '#82b0ff' },
    away: { fill: '#ef4444', stroke: '#ff8a80' },
    verde: { fill: '#22c55e', stroke: '#86efac' },
    rosa: { fill: '#ec4899', stroke: '#f9a8d4' },
    'gk-ama': { fill: '#eab308', stroke: '#fde047' },
    'gk-vio': { fill: '#a855f7', stroke: '#d8b4fe' },
    staff: { fill: '#111111', stroke: '#555555' },
  };

  const ARROW_STYLES = {
    'arrow-pase': { color: '#ffffff', dash: [9,5], width: 2.2 },
    'arrow-conduccion': { color: '#ffe600', dash: [], width: 2.5 },
    'arrow-disparo': { color: '#ff3860', dash: [], width: 3 },
    'arrow-presion': { color: '#00e5ff', dash: [4,3], width: 2 },
  };

  const MATERIALS = {
    azul: (ctx,w,h) => { ctx.fillStyle='#1e3a8a'; ctx.fillRect(0,0,w,h) },
    verde: (ctx,w,h) => { ctx.fillStyle='#064e3b'; ctx.fillRect(0,0,w,h) },
    naranja: (ctx,w,h) => { ctx.fillStyle='#92400e'; ctx.fillRect(0,0,w,h) },
    gris: (ctx,w,h) => { ctx.fillStyle='#334155'; ctx.fillRect(0,0,w,h) },
    parquet: (ctx,w,h) => {
      const g = ctx.createLinearGradient(0,0,w,0);
      g.addColorStop(0,'#7c4f2a'); g.addColorStop(.5,'#9b6035'); g.addColorStop(1,'#7c4f2a');
      ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
      ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = .8;
      const pw = w/22;
      for (let x=pw; x<w; x+=pw) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke() }
    },
    negro: (ctx,w,h) => {
      const g = ctx.createLinearGradient(0,0,w,h);
      g.addColorStop(0,'#1a1c26'); g.addColorStop(1,'#12141c');
      ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
    },
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const variant = pitchCfg.variant || pitchCfg.tamaño || '40x20';
    const baseH = getBaseH(variant);
    const ratio = BASE_W / baseH;
    
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      
      const cw = entry.contentRect.width;
      const ch = entry.contentRect.height;
      if (cw === 0 || ch === 0) return;

      let w = Math.min(cw, ch * ratio);
      let h = w / ratio;
      
      if (h > ch) { h = ch; w = h * ratio; }
      
      w = Math.floor(w);
      h = Math.floor(h);

      setCvSize(prev => {
        if (Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2) {
          return { w, h };
        }
        return prev;
      });
    });
    
    observer.observe(container);
    return () => observer.disconnect();
  }, [pitchCfg.variant, pitchCfg.tamaño]);

  function mX(m, mW, L) { return L.px + (m/mW)*L.ppw; }
  function mY(m, mH, L) { return L.py + (m/mH)*L.pph; }
  function playerRadius(cW) { return cW * 0.021; }
  function lighten(hex, amt) {
    if (!hex || !hex.startsWith('#')) return hex||'#fff';
    let c = hex.slice(1); if(c.length===3) c=c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
    return '#'+c.match(/../g).map(h => Math.min(255,parseInt(h,16)+amt).toString(16).padStart(2,'0')).join('');
  }

  function drawPitch(ctx, cW, cH, cfg) {
    const variant = cfg.variant || cfg.tamaño || '40x20';
    const vrt = PITCH_VARIANTS[variant] || PITCH_VARIANTS['40x20'];
    const MW = vrt.mW, MH = vrt.mH;
    const p = Math.min(cW, cH) * 0.045;
    const L = { px: p, py: p, ppw: cW-2*p, pph: cH-2*p };
    const lc = cfg.lineColor || '#ffffff';
    const alpha = cfg.material === 'negro' ? .9 : .8;

    ctx.fillStyle = '#0a0b0f'; ctx.fillRect(0,0,cW,cH);

    ctx.save(); ctx.beginPath(); ctx.rect(L.px, L.py, L.ppw, L.pph); ctx.clip();
    ctx.save(); ctx.translate(L.px, L.py);
    (MATERIALS[cfg.material] || MATERIALS.azul)(ctx, L.ppw, L.pph);
    ctx.restore(); ctx.restore();

    ctx.shadowBlur = 16; ctx.shadowColor = 'rgba(0,0,0,.8)';
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 5;
    ctx.strokeRect(L.px, L.py, L.ppw, L.pph); ctx.shadowBlur = 0;

    function line(x1,y1,x2,y2,lw=1.5, dash=[]) {
      ctx.strokeStyle=lc; ctx.lineWidth=lw; ctx.globalAlpha=alpha; ctx.setLineDash(dash);
      ctx.beginPath(); ctx.moveTo(mX(x1,MW,L), mY(y1,MH,L)); ctx.lineTo(mX(x2,MW,L), mY(y2,MH,L)); ctx.stroke();
      ctx.globalAlpha=1; ctx.setLineDash([]);
    }
    function dot(x,y,r=3) {
      ctx.fillStyle=lc; ctx.globalAlpha=alpha;
      ctx.beginPath(); ctx.arc(mX(x,MW,L), mY(y,MH,L), r, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha=1;
    }

    ctx.save(); ctx.beginPath(); ctx.rect(L.px, L.py, L.ppw, L.pph); ctx.clip();
    const midX = MW/2, midY = MH/2;

    if (variant === '40x20' || variant === '28x20' || variant === '20x20_central') {
      line(midX,0, midX,MH, 2);
      const rPx = (3/MW)*L.ppw;
      ctx.strokeStyle=lc; ctx.lineWidth=1.5; ctx.globalAlpha=alpha;
      ctx.beginPath(); ctx.arc(mX(midX,MW,L), mY(midY,MH,L), rPx, 0, Math.PI*2); ctx.stroke();
      ctx.globalAlpha=1; dot(midX, midY);
    }

    if (cfg.showZones !== false) {
      const gy1 = midY - 1.5, gy2 = midY + 1.5;
      ctx.strokeStyle=lc; ctx.lineWidth=1.5; ctx.globalAlpha=.8;
      const drawArea = (isLeft) => {
        const baseX = isLeft ? 0 : MW; const sign = isLeft ? 1 : -1; const rPx = (6/MW)*L.ppw;
        ctx.beginPath();
        if (isLeft) {
          ctx.arc(mX(baseX,MW,L), mY(gy1,MH,L), rPx, -Math.PI/2, 0, false);
          ctx.lineTo(mX(baseX+6,MW,L), mY(gy2,MH,L));
          ctx.arc(mX(baseX,MW,L), mY(gy2,MH,L), rPx, 0, Math.PI/2, false);
        } else {
          ctx.arc(mX(baseX,MW,L), mY(gy1,MH,L), rPx, -Math.PI/2, Math.PI, true);
          ctx.lineTo(mX(baseX-6,MW,L), mY(gy2,MH,L));
          ctx.arc(mX(baseX,MW,L), mY(gy2,MH,L), rPx, Math.PI, Math.PI/2, true);
        }
        ctx.stroke();
        dot(baseX + 6*sign, midY, 2.5); dot(baseX + 10*sign, midY, 2.5);
        const cr = (0.25/MW)*L.ppw;
        ctx.beginPath(); ctx.arc(mX(baseX,MW,L), mY(0,MH,L), cr, isLeft?0:Math.PI/2, isLeft?Math.PI/2:Math.PI, false); ctx.stroke();
        ctx.beginPath(); ctx.arc(mX(baseX,MW,L), mY(MH,MH,L), cr, isLeft?-Math.PI/2:Math.PI, isLeft?0:-Math.PI/2, false); ctx.stroke();
      };
      if (variant !== '20x20_central') { drawArea(true); drawArea(false); }
    }
    ctx.restore();
    ctx.strokeStyle=lc; ctx.lineWidth=2; ctx.globalAlpha=alpha;
    ctx.strokeRect(L.px, L.py, L.ppw, L.pph); ctx.globalAlpha=1;
  }

  function drawElements(ctx, elements, arrows, cW) {
    elements.filter(e => e.type?.startsWith('zone')).forEach(el => drawItem(ctx, el, cW));
    arrows.forEach(a => drawArr(ctx, a));
    elements.filter(e => !e.type?.startsWith('zone')).forEach(el => drawItem(ctx, el, cW));
  }

  function drawArr(ctx, a) {
    const st = ARROW_STYLES[a.style]||ARROW_STYLES['arrow-pase'];
    const color = a.color||st.color;
    ctx.strokeStyle=color; ctx.lineWidth=a.lineW||st.width;
    ctx.setLineDash(a.dashed!==undefined?(a.dashed?[9,5]:[]):st.dash);
    ctx.globalAlpha=a.opacity??1;
    const curve=a.curve||0, mx2=(a.x1+a.x2)/2, my2=(a.y1+a.y2)/2;
    const dx=a.x2-a.x1, dy=a.y2-a.y1;
    const cpx=mx2-dy*curve, cpy=my2+dx*curve;
    ctx.beginPath(); ctx.moveTo(a.x1,a.y1); ctx.quadraticCurveTo(cpx,cpy,a.x2,a.y2); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha=1;
    const ang=Math.atan2(a.y2-cpy,a.x2-cpx), hs=(a.lineW||st.width)*3.5;
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.moveTo(a.x2,a.y2);
    ctx.lineTo(a.x2-hs*Math.cos(ang-.42),a.y2-hs*Math.sin(ang-.42));
    ctx.lineTo(a.x2-hs*Math.cos(ang+.42),a.y2-hs*Math.sin(ang+.42));
    ctx.closePath(); ctx.fill();
  }

  function drawItem(ctx, el, cW) {
    const { type: t, x, y, rotation = 0 } = el;
    ctx.save();
    let cx = x, cy = y;
    if (t === 'zone-rect' || t === 'zone-ellipse') { cx = x + el.w/2; cy = y + el.h/2; }
    if (rotation) { ctx.translate(cx, cy); ctx.rotate(rotation * Math.PI / 180); ctx.translate(-cx, -cy); }

    const PLAYER_TYPES = ['home','away','verde','rosa','gk-ama','gk-vio','staff'];

    if (PLAYER_TYPES.includes(t)) {
      const r = (el.size==='sm'?.8:el.size==='lg'?1.2:1)*playerRadius(cW);
      const tc = TEAM_COLORS[t] || TEAM_COLORS.home;
      const fill = el.color || tc.fill;
      ctx.shadowBlur=5; ctx.shadowColor='rgba(0,0,0,.5)';
      const g = ctx.createRadialGradient(x-r*.3,y-r*.35,0,x,y,r);
      g.addColorStop(0, lighten(fill,55)); g.addColorStop(1, fill);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = el.stroke || tc.stroke; ctx.lineWidth=1.8; ctx.stroke(); ctx.shadowBlur=0;
      
      if (t==='gk-ama'||t==='gk-vio'||t==='staff') {
        ctx.strokeStyle='#fff'; ctx.lineWidth=1; ctx.globalAlpha=.45;
        ctx.beginPath(); ctx.arc(x,y,r+3,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1;
      }
      ctx.fillStyle='#fff'; ctx.font=`700 ${r*.85}px Syne,sans-serif`;
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(el.label||'', x, y+.5);
    }
    else if (t==='ball') {
      const r = cW*0.013; ctx.globalAlpha = 1;
      ctx.shadowBlur=4; ctx.shadowColor='rgba(0,0,0,.5)';
      ctx.fillStyle='#ffffff'; ctx.beginPath(); ctx.arc(x, y, r*0.9, 0, Math.PI*2); ctx.fill();
      ctx.font = `${r*2.2}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚽', x, y + r*0.08); ctx.shadowBlur=0;
    }
    else if (t==='cono_alto'||t==='cono') {
      const r = cW*0.012; ctx.shadowBlur=4; ctx.shadowColor='rgba(0,0,0,.4)';
      ctx.fillStyle='#ea580c'; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fb923c'; ctx.beginPath(); ctx.arc(x,y,r*0.6,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r*0.2,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,0.2)'; ctx.lineWidth=1; ctx.stroke(); ctx.shadowBlur=0;
    }
    else if (t==='cono_plato') {
      const r = cW*0.013; ctx.shadowBlur=2; ctx.shadowColor='rgba(0,0,0,.4)';
      ctx.fillStyle='#facc15'; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#ca8a04'; ctx.beginPath(); ctx.arc(x,y,r*0.3,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#a16207'; ctx.lineWidth=1; ctx.stroke(); ctx.shadowBlur=0;
    }
    else if (t==='valla') {
      const w=cW*.055, h=cW*.012; ctx.shadowBlur=4; ctx.shadowColor='rgba(0,0,0,.5)';
      const g = ctx.createLinearGradient(x, y-h/2, x, y+h/2);
      g.addColorStop(0, '#fcd34d'); g.addColorStop(1, '#d97706');
      ctx.fillStyle=g; ctx.fillRect(x-w/2, y-h/2, w, h);
      ctx.strokeStyle='#333'; ctx.lineWidth=1; ctx.strokeRect(x-w/2,y-h/2,w,h);
      ctx.fillStyle='#222'; ctx.fillRect(x-w/2+2,y-h,4,h*2); ctx.fillRect(x+w/2-6,y-h,4,h*2); ctx.shadowBlur=0;
    }
    else if (t==='mini_arco'||t==='arco') {
      const w = t==='mini_arco' ? cW*.05 : cW*.09; const depth = t==='mini_arco' ? w*0.4 : w*0.35;
      ctx.shadowBlur=5; ctx.shadowColor='rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.moveTo(x - w/2, y); ctx.lineTo(x - w/2 * 0.8, y - depth); ctx.lineTo(x + w/2 * 0.8, y - depth); ctx.lineTo(x + w/2, y);
      ctx.fillStyle='rgba(255, 255, 255, 0.15)'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.beginPath(); ctx.strokeStyle='rgba(255, 255, 255, 0.4)'; ctx.lineWidth=0.5;
      for(let i=-w; i<w*2; i+=w/8){ ctx.moveTo(x+i,y); ctx.lineTo(x+i+depth,y-depth); ctx.moveTo(x+i,y); ctx.lineTo(x+i-depth,y-depth); }
      ctx.stroke(); ctx.restore();
      ctx.beginPath(); ctx.moveTo(x - w/2, y); ctx.lineTo(x - w/2 * 0.8, y - depth); ctx.lineTo(x + w/2 * 0.8, y - depth); ctx.lineTo(x + w/2, y);
      ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - w/2, y); ctx.lineTo(x + w/2, y);
      ctx.strokeStyle=t==='arco'?'#ff3860':'#ffffff'; ctx.lineWidth=3; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - w/2, y, 2.5, 0, Math.PI*2); ctx.arc(x + w/2, y, 2.5, 0, Math.PI*2);
      ctx.fillStyle='#fff'; ctx.fill(); ctx.shadowBlur=0;
    }
    else if (t==='zone-rect') {
      ctx.globalAlpha=el.opacity??0.18; ctx.fillStyle=el.fill||'#00e5ff'; ctx.fillRect(el.x,el.y,el.w,el.h);
      ctx.globalAlpha=1; ctx.strokeStyle=el.stroke||'#00e5ff'; ctx.lineWidth=el.lineW||1.8;
      ctx.setLineDash(el.dashed?[7,4]:[]); ctx.strokeRect(el.x,el.y,el.w,el.h); ctx.setLineDash([]);
    }
    else if (t==='zone-ellipse') {
      const ecx=el.x+el.w/2, ecy=el.y+el.h/2;
      ctx.globalAlpha=el.opacity??0.18; ctx.fillStyle=el.fill||'#ff3860';
      ctx.beginPath(); ctx.ellipse(ecx,ecy,Math.abs(el.w/2),Math.abs(el.h/2),0,0,Math.PI*2); ctx.fill();
      ctx.globalAlpha=1; ctx.strokeStyle=el.stroke||'#ff3860'; ctx.lineWidth=el.lineW||1.8;
      ctx.setLineDash(el.dashed?[7,4]:[]); ctx.stroke(); ctx.setLineDash([]);
    }
    else if (t==='text') {
      ctx.font=`${el.bold?'700':'500'} ${el.fontSize||13}px Syne,sans-serif`; ctx.textAlign='left'; ctx.textBaseline='top';
      if(el.bg!==false){const m=ctx.measureText(el.label||'');ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(x-4,y-4,m.width+8,(el.fontSize||13)+8);}
      ctx.fillStyle=el.color||'#fff'; ctx.fillText(el.label||'',x,y);
    }
    ctx.restore();
  }

  useEffect(() => {
    isMountedRef.current = true;
    const cv = canvasRef.current;
    if (!cv || cvSize.w === 0) return;
    const ctx = cv.getContext('2d');

    const DURATION = 800;
    const PAUSE = 500;
    let animId;

    const variant = pitchCfg.variant || pitchCfg.tamaño || '40x20';
    const baseH = getBaseH(variant);

    const playLoop = async () => {
      while (isMountedRef.current) {
        if (frames.length < 2) {
          const f0 = frames[0] || {};
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, cvSize.w, cvSize.h);
          ctx.scale(cvSize.w / BASE_W, cvSize.h / baseH);
          
          drawPitch(ctx, BASE_W, baseH, pitchCfg);
          drawElements(ctx, f0.elements || f0.elementos || [], f0.arrows || f0.lineas || [], BASE_W);
          break; 
        }

        for (let i = 0; i < frames.length - 1; i++) {
          if (!isMountedRef.current) break;
          const fA = frames[i];
          const fB = frames[i + 1];
          const elsA = fA.elements || fA.elementos || [];
          const elsB = fB.elements || fB.elementos || [];
          const arrsA = fA.arrows || fA.lineas || [];

          await new Promise(resolve => {
            let startTime = null;
            const animate = (timestamp) => {
              if (!isMountedRef.current) return resolve();
              if (!startTime) startTime = timestamp;
              const progress = Math.min((timestamp - startTime) / DURATION, 1);
              const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;

              const interpolated = elsA.map(elA => {
                const elB = elsB.find(b => b.id === elA.id);
                if (!elB) return elA;
                return {
                  ...elA,
                  x: elA.x + (elB.x - elA.x) * ease,
                  y: elA.y + (elB.y - elA.y) * ease,
                  rotation: (elA.rotation||0) + ((elB.rotation||0) - (elA.rotation||0)) * ease,
                };
              });
              
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.clearRect(0, 0, cvSize.w, cvSize.h);
              ctx.scale(cvSize.w / BASE_W, cvSize.h / baseH);
              
              drawPitch(ctx, BASE_W, baseH, pitchCfg);
              drawElements(ctx, interpolated, arrsA, BASE_W);

              if (progress < 1) animId = requestAnimationFrame(animate);
              else resolve();
            };
            animId = requestAnimationFrame(animate);
          });

          if (!isMountedRef.current) break;
          await new Promise(res => setTimeout(res, PAUSE));
        }
        await new Promise(res => setTimeout(res, 1000));
      }
    };

    playLoop();
    return () => { isMountedRef.current = false; cancelAnimationFrame(animId); };
  }, [frames, cvSize, pitchCfg]);

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: '#0a0b0f', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <canvas 
        ref={canvasRef} 
        width={cvSize.w} 
        height={cvSize.h} 
        style={{ display: 'block', maxWidth: '100%', maxHeight: '100%' }}
      />
      {frames.length > 1 && (
        <div style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(239, 68, 68, 0.9)', color: 'white', padding: '3px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', animation: 'pulse 2s infinite' }}>
          <Icono nombre="reproducir" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ANIMACIÓN
        </div>
      )}
    </div>
  );
};
// =======================================================

const PlanificadorSemanal = () => {
  const navigate = useNavigate(); 
  const { perfil } = useAuth(); // <-- GRAN FILTRO AUTH

  // --- GRAN FILTRO ---
  const misCategorias = perfil?.categorias_asignadas || [];

  // EXTRAER CATEGORÍAS PARA EL SUPERUSER
  const [categoriasExtraidas, setCategoriasExtraidas] = useState([]);
  useEffect(() => {
    const fetchCategorias = async () => {
      const club_id = localStorage.getItem('club_id') || 'club_default';
      if (club_id === 'club_default') return;
      const { data } = await supabase.from('jugadores').select('categoria').eq('club_id', club_id);
      if (data) {
        const unicas = [...new Set(data.map(j => j.categoria).filter(Boolean))].sort();
        setCategoriasExtraidas(unicas);
      }
    };
    fetchCategorias();
  }, []);

  // Con el configurador del club: sus categorías activas en su orden (al CT, sólo las suyas).
  const configClub = useConfigClub();
  const categoriasMostrar = misCategorias.length > 0 ? segunClub(misCategorias, configClub, { soloLasDeDatos: true }) : segunClub(categoriasExtraidas, configClub);
  const [filtroCategoria, setFiltroCategoria] = useState(misCategorias.length === 1 ? misCategorias[0] : 'Todas');

  const [fechaReferencia, setFechaReferencia] = useState(new Date());
  /* En PC y tablet arranca en el mes, para ver lo que viene; en el celular, en la semana. */
  const [modoVista, setModoVista] = useState(() => (esMovilAhora() ? 'semanal' : 'mensual'));
  const [diasCalendario, setDiasCalendario] = useState([]);
  const [sesiones, setSesiones] = useState([]);
  const [lesiones, setLesiones] = useState([]);
  const [jugadoresPlantel, setJugadoresPlantel] = useState([]);
  const [partidosOficiales, setPartidosOficiales] = useState([]);
  const [tareasBanco, setTareasBanco] = useState([]);
  const [cargando, setCargando] = useState(true);
  /* Semana, mes o categoría cambiados rápido: sólo vale la última carga. */
  const nuevoPedido = useUltimoPedido();

  // --- RESPONSIVE STATE ---
  const esMovil = useEsMovil();
  const moderna = useVistaModerna();

  // Modal State
  const [mostrarModal, setMostrarModal] = useState(false);
  const [modoModal, setModoModal] = useState('crear'); 
  const [tareaSeleccionadaDetalle, setTareaSeleccionadaDetalle] = useState(null); 
  const [diaSeleccionado, setDiaSeleccionado] = useState(null);
  const [diaSheet, setDiaSheet] = useState(null); // vista mensual mobile: hoja de sesiones del día
  const [filtrosTarea, setFiltrosTarea] = useState(FILTROS_VACIOS);
  const [soloRecomendadas, setSoloRecomendadas] = useState(false);
  const [tareaArrastrada, setTareaArrastrada] = useState(null);

  // Tema/hilo conductor de la semana + copia de microciclos
  const [temasSemana, setTemasSemana] = useState([]);
  const [modalTema, setModalTema] = useState(null);
  const [mostrarModalCopiar, setMostrarModalCopiar] = useState(false);
  const [copiaDestino, setCopiaDestino] = useState('');
  const [copiaIncluirTareas, setCopiaIncluirTareas] = useState(true);
  const [copiaIncluirFisico, setCopiaIncluirFisico] = useState(true);
  const [copiaIncluirTema, setCopiaIncluirTema] = useState(true);

  /* El bloque físico ocupa media pantalla en el celular. Para mirar solo las
     tareas de cancha se pliega a una línea de resumen; la elección se
     recuerda, así el que no lo usa no tiene que plegarlo en cada sesión. */
  const [fisicoAbierto, setFisicoAbierto] = useState(() => {
    try { return localStorage.getItem('planif_fisico_abierto') !== 'no'; } catch { return true; }
  });
  const alternarFisico = () => setFisicoAbierto((abierto) => {
    try { localStorage.setItem('planif_fisico_abierto', abierto ? 'no' : 'si'); } catch { /* storage bloqueado */ }
    return !abierto;
  });
  const [copiaModo, setCopiaModo] = useState('agregar');
  const [copiando, setCopiando] = useState(false);
  
  const { showToast } = useToast(); 

  const [nuevaSesion, setNuevaSesion] = useState({
    id: null,
    fecha: '', // NUEVO CAMPO AÑADIDO
    tipo_sesion: 'Entrenamiento',
    objetivo: '',
    nivel_carga: 'Media', 
    categoria_equipo: misCategorias.length > 0 ? misCategorias[0] : 'Primera',
    tareas_ids: [],
    comentarios: '',
    bloque_fisico: false,
    enfoque_fisico: 'Activación / Core / Prevención',
    duracion_fisico: '',
    detalle_fisico: []
  });

  // El anotador: la semana que se está viendo (microciclo) y, con una sesión abierta, esa sesión.
  const lunesSemana = lunesDe(aFechaStr(fechaReferencia));
  const ddmm = (str) => (str ? `${str.slice(8, 10)}/${str.slice(5, 7)}` : '');
  useVincularNotas({ tipo: 'microciclo', id: lunesSemana, nombre: `Semana del ${ddmm(lunesSemana)}` });
  useVincularNotas(mostrarModal && nuevaSesion.id
    ? { tipo: 'sesion', id: nuevaSesion.id, nombre: `${ddmm(nuevaSesion.fecha)}${nuevaSesion.objetivo ? ` · ${nuevaSesion.objetivo}` : ''}` } : null);

  /* Los que no están disponibles cada día, para planificar sabiendo con quién
     se cuenta. Se cachea por fecha porque la grilla pregunta lo mismo muchas
     veces mientras dibuja la semana. */
  const noDisponiblesDe = useMemo(() => {
    const cache = {};
    return (fechaStr) => {
      if (!cache[fechaStr]) {
        const mapa = mapaDisponibilidad(lesiones, jugadoresPlantel, fechaStr);
        cache[fechaStr] = Object.entries(mapa).map(([id, estado]) => ({
          id, estado,
          jugador: jugadoresPlantel.find(j => String(j.id) === id),
        })).filter(x => x.jugador);
      }
      return cache[fechaStr];
    };
  }, [lesiones, jugadoresPlantel]);


  const nivelesCarga = {
    'Baja': { color: '#10b981', label: 'Baja' },
    'Media-Baja': { color: '#84cc16', label: 'Med-Baja' },
    'Media': { color: '#eab308', label: 'Media' },
    'Media-Alta': { color: '#f97316', label: 'Med-Alta' },
    'Alta': { color: '#ef4444', label: 'Alta' }
  };

  const mesesNombres = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const diasNombres = ['LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB', 'DOM'];

  // 1. Motor del Calendario
  useEffect(() => {
    const calcularCalendario = () => {
      const year = fechaReferencia.getFullYear();
      const month = fechaReferencia.getMonth();
      const date = fechaReferencia.getDate();
      
      let grid = [];

      if (modoVista === 'semanal') {
        const day = fechaReferencia.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const lunes = new Date(year, month, date + diffToMonday);
        
        for (let i = 0; i < 7; i++) {
          const dia = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
          grid.push({
            fechaStr: `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`,
            diaNombre: diasNombres[dia.getDay() === 0 ? 6 : dia.getDay() - 1],
            numero: dia.getDate(),
            isHoy: dia.toDateString() === new Date().toDateString(),
            isMesActual: true
          });
        }
      } else {
        const primerDiaDelMes = new Date(year, month, 1);
        const day = primerDiaDelMes.getDay();
        const diffToMonday = day === 0 ? -6 : 1 - day;
        const startGridDate = new Date(year, month, 1 + diffToMonday);

        for (let i = 0; i < 42; i++) {
          const dia = new Date(startGridDate.getFullYear(), startGridDate.getMonth(), startGridDate.getDate() + i);
          grid.push({
            fechaStr: `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`,
            diaNombre: diasNombres[dia.getDay() === 0 ? 6 : dia.getDay() - 1],
            numero: dia.getDate(),
            isHoy: dia.toDateString() === new Date().toDateString(),
            isMesActual: dia.getMonth() === month
          });
        }
      }
      setDiasCalendario(grid);
    };
    
    calcularCalendario();
  }, [fechaReferencia, modoVista]);

  // 2. Traer Datos
  useEffect(() => {
    if (diasCalendario.length > 0) {
      cargarDatos();
    }
  }, [diasCalendario, filtroCategoria, misCategorias.length]);

  // 3. RECUPERAR SESIÓN EN BORRADOR
  useEffect(() => {
    const borradorStr = sessionStorage.getItem('borradorSesion');
    if (borradorStr && diasCalendario.length > 0) {
      try {
        const borrador = JSON.parse(borradorStr);
        const diaTarget = diasCalendario.find(d => d.fechaStr === borrador.fechaStr);
        if (diaTarget) {
          abrirModal(diaTarget, borrador, true); 
          sessionStorage.removeItem('borradorSesion');
        }
      } catch (e) {
        console.error("Error leyendo borrador", e);
      }
    }
  }, [diasCalendario]);

  const cargarDatos = async () => {
    const vigente = nuevoPedido();
    setCargando(true);
    try {
      const club_id = localStorage.getItem('club_id') || 'club_default';
      const inicio = diasCalendario[0].fechaStr;
      const fin = diasCalendario[diasCalendario.length - 1].fechaStr;

      let querySesiones = supabase.from('sesiones').select('*').eq('club_id', club_id).gte('fecha', inicio).lte('fecha', fin);
      
      if (filtroCategoria !== 'Todas') {
        querySesiones = querySesiones.eq('categoria_equipo', filtroCategoria);
      } else if (misCategorias.length > 0) {
        querySesiones = querySesiones.in('categoria_equipo', misCategorias); 
      }

      /* Quién no está disponible cada día. La Enfermería es la fuente; acá
         sólo se lee para que el CT planifique sabiendo con quién cuenta. */
      let qJugPlantel = supabase.from('jugadores').select('id, nombre, apellido, categoria, activo').eq('club_id', club_id);
      if (filtroCategoria !== 'Todas') qJugPlantel = qJugPlantel.eq('categoria', filtroCategoria);
      else if (misCategorias.length > 0) qJugPlantel = qJugPlantel.in('categoria', misCategorias);

      // 🛡️ SOLO PARTIDOS DE MI EQUIPO
      //
      // Torneos.jsx mete en `partidos` DOS cosas bajo el mismo club_id:
      //   1. Mis partidos (condicion Local/Visitante, nombre_propio = mi club)
      //   2. Cruces entre OTROS equipos del torneo (condicion 'Neutral',
      //      nombre_propio = el equipo local de ese cruce, mas local_rival_id)
      // Los segundos no van al microciclo: el equipo no juega ese dia.
      //
      // Antes se filtraba comparando nombre_propio contra
      // `localStorage.mi_club || 'MI EQUIPO'`, pero Torneos resuelve ese nombre
      // por otro camino (fixture -> mi_club -> perfil.clubes.nombre -> 'TU CLUB').
      // Si mi_club no estaba seteado, no coincidia NADA y el fixture desaparecia
      // entero del planificador.
      //
      // Criterio actual, el mismo que usa Torneos.jsx: un cruce es AJENO solo si
      // tiene local_rival_id, o si su nombre_propio figura en la tabla `rivales`.
      // No depende de localStorage.
      let queryPartidos = supabase
        .from('partidos')
        .select('*')
        .eq('club_id', club_id)
        .gte('fecha', inicio)
        .lte('fecha', fin);
      
      if (filtroCategoria !== 'Todas') {
        queryPartidos = queryPartidos.eq('categoria', filtroCategoria);
      } else if (misCategorias.length > 0) {
        queryPartidos = queryPartidos.in('categoria', misCategorias);
      }

      // rivales.club_id es TEXT (partidos.club_id es UUID): se compara como string.
      const queryRivales = supabase.from('rivales').select('nombre').eq('club_id', club_id);
      const queryTareas = supabase
        .from('tareas')
        .select('id, titulo, descripcion, categoria_ejercicio, duracion_estimada, intensidad_rpe, espacio, jugadores_involucrados, url_grafico, editor_data, video_url, video_mp4_url, fase_juego, subfase_juego, objetivo_principal, categoria_recomendada, formato_tarea')
        .eq('club_id', club_id)
        .order('created_at', { ascending: false });

      // Temas de las semanas visibles. Si todavía no se corrió la migración de
      // `temas_semana`, el planificador sigue funcionando, sin la barra de tema.
      let queryTemas = supabase
        .from('temas_semana')
        .select('*')
        .eq('club_id', club_id)
        .gte('fecha_inicio', lunesDe(inicio))
        .lte('fecha_inicio', fin);

      if (filtroCategoria !== 'Todas') {
        queryTemas = queryTemas.eq('categoria_equipo', filtroCategoria);
      } else if (misCategorias.length > 0) {
        queryTemas = queryTemas.in('categoria_equipo', misCategorias);
      }

      /* LOS SIETE PEDIDOS A LA VEZ. Antes iban uno detrás del otro (sesiones,
         plantel y lesiones, rivales, partidos, tareas, temas) y las esperas se
         sumaban: con una conexión lenta el microciclo tardaba lo que tardaran
         todos juntos. Ahora tarda lo que tarde el más lento. */
      const [rSesiones, rJugPlantel, rLesiones, rRivales, rPartidos, rTareas, rTemas] = await Promise.all([
        querySesiones,
        qJugPlantel,
        supabase.from('lesiones').select('*').eq('club_id', club_id).neq('estado', 'alta'),
        queryRivales,
        queryPartidos,
        queryTareas,
        Promise.resolve(queryTemas).catch((e) => ({ data: null, error: e })),
      ]);
      if (rSesiones.error) throw rSesiones.error;
      if (rPartidos.error) throw rPartidos.error;
      if (rTareas.error) throw rTareas.error;
      if (rLesiones.error) console.warn('Microciclo sin datos de lesiones:', rLesiones.error.message);
      if (rTemas.error) console.warn('Temas de la semana no disponibles:', rTemas.error.message);
      if (!vigente()) return;

      const norm = (s) => String(s || '').trim().toLowerCase();
      const nombresRivales = new Set((rRivales.data || []).map(r => norm(r.nombre)).filter(Boolean));
      const esCruceAjeno = (p) =>
        !!p.local_rival_id ||
        (!!p.nombre_propio && nombresRivales.has(norm(p.nombre_propio)));

      setJugadoresPlantel((rJugPlantel.data || []).filter(j => j.activo !== false));
      setLesiones(rLesiones.data || []);
      setSesiones(rSesiones.data || []);
      setPartidosOficiales((rPartidos.data || []).filter(p => !esCruceAjeno(p)));
      setTareasBanco(rTareas.data || []);
      setTemasSemana(rTemas.error ? [] : (rTemas.data || []));
    } catch (error) {
      console.error("Error cargando datos:", error.message);
    } finally {
      if (vigente()) setCargando(false);
    }
  };

  const navegarTiempo = (direccion) => {
    const nuevaFecha = new Date(fechaReferencia);
    if (modoVista === 'semanal') {
      nuevaFecha.setDate(nuevaFecha.getDate() + (direccion * 7));
    } else {
      nuevaFecha.setMonth(nuevaFecha.getMonth() + direccion);
    }
    setFechaReferencia(nuevaFecha);
  };

  const abrirModal = (dia, sesionExistente = null, forzarEdicion = false) => {
    setDiaSeleccionado(dia);
    setFiltrosTarea(FILTROS_VACIOS);
    setSoloRecomendadas(false);
    setTareaSeleccionadaDetalle(null);
    
    if (sesionExistente) {
      setModoModal(forzarEdicion ? 'editar' : 'ver');
      setNuevaSesion({
        id: sesionExistente.id || null,
        fecha: sesionExistente.fecha, // INICIALIZAMOS LA FECHA
        tipo_sesion: sesionExistente.tipo_sesion,
        objetivo: sesionExistente.objetivo || '',
        nivel_carga: sesionExistente.nivel_carga || 'Media',
        categoria_equipo: sesionExistente.categoria_equipo || (categoriasMostrar.length > 0 ? categoriasMostrar[0] : 'Primera'),
        tareas_ids: sesionExistente.tareas_ids || [],
        comentarios: sesionExistente.comentarios || '',
        bloque_fisico: sesionExistente.bloque_fisico || false,
        enfoque_fisico: sesionExistente.enfoque_fisico || 'Activación / Core / Prevención',
        duracion_fisico: sesionExistente.duracion_fisico || '',
        detalle_fisico: Array.isArray(sesionExistente.detalle_fisico) ? sesionExistente.detalle_fisico : []
      });
    } else {
      setModoModal('crear');
      setNuevaSesion({ 
        id: null,
        fecha: dia.fechaStr, // INICIALIZAMOS LA FECHA
        tipo_sesion: 'Entrenamiento', 
        objetivo: '', 
        nivel_carga: 'Media',
        categoria_equipo: filtroCategoria === 'Todas' ? (categoriasMostrar.length > 0 ? categoriasMostrar[0] : 'Primera') : filtroCategoria,
        tareas_ids: [],
        comentarios: '',
        bloque_fisico: false,
        enfoque_fisico: 'Activación / Core / Prevención',
        duracion_fisico: '',
        detalle_fisico: []
      });
    }
    setMostrarModal(true);
  };

  const toggleTarea = (tareaId) => {
    setNuevaSesion(prev => {
      const ids = prev.tareas_ids || [];
      const nuevasTareas = ids.includes(tareaId) ? ids.filter(id => id !== tareaId) : [...ids, tareaId];
      return { ...prev, tareas_ids: nuevasTareas };
    });
  };

  // --- ORDEN MANUAL DE LAS TAREAS DE LA SESIÓN ---
  // El orden vive en el propio array `tareas_ids` (jsonb), así que se guarda tal cual.
  const reubicarTarea = (desde, hasta) => {
    setNuevaSesion(prev => {
      const ids = [...(prev.tareas_ids || [])];
      if (desde < 0 || hasta < 0 || desde >= ids.length || hasta >= ids.length || desde === hasta) return prev;
      const [movida] = ids.splice(desde, 1);
      ids.splice(hasta, 0, movida);
      return { ...prev, tareas_ids: ids };
    });
  };

  const moverTarea = (tareaId, direccion) => {
    const ids = nuevaSesion.tareas_ids || [];
    const desde = ids.indexOf(tareaId);
    if (desde === -1) return;
    reubicarTarea(desde, desde + direccion);
  };

  const cambiarPosicionTarea = (tareaId, valor) => {
    const ids = nuevaSesion.tareas_ids || [];
    const desde = ids.indexOf(tareaId);
    const posicion = parseInt(valor, 10);
    if (desde === -1 || Number.isNaN(posicion)) return;
    const hasta = Math.min(Math.max(posicion - 1, 0), ids.length - 1);
    reubicarTarea(desde, hasta);
  };

  const soltarSobreTarea = (tareaIdDestino) => {
    const ids = nuevaSesion.tareas_ids || [];
    if (!tareaArrastrada || tareaArrastrada === tareaIdDestino) { setTareaArrastrada(null); return; }
    reubicarTarea(ids.indexOf(tareaArrastrada), ids.indexOf(tareaIdDestino));
    setTareaArrastrada(null);
  };

  const ENFOQUES_FISICOS = [
    'Activación / Core / Prevención',
    'Fuerza Máxima / Estructural',
    'Potencia / Pliometría',
    'RSA (Repeated Sprint Ability)',
    'Velocidad y Agilidad (COD)',
    'Resistencia Intermitente',
    'Recuperación Activa',
  ];

  const nuevoItemFisico = () => ({
    id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `pf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ejercicio: '',
    tipo: nuevaSesion.enfoque_fisico || 'Fuerza Máxima / Estructural',
    series: '',
    reps: '',
    peso: '',
    pausa: '',
    notas: '',
  });

  const agregarItemFisico = () => {
    setNuevaSesion(prev => ({ ...prev, detalle_fisico: [...(prev.detalle_fisico || []), nuevoItemFisico()] }));
  };

  const actualizarItemFisico = (id, campo, valor) => {
    setNuevaSesion(prev => ({
      ...prev,
      detalle_fisico: (prev.detalle_fisico || []).map(it => it.id === id ? { ...it, [campo]: valor } : it)
    }));
  };

  const eliminarItemFisico = (id) => {
    setNuevaSesion(prev => ({ ...prev, detalle_fisico: (prev.detalle_fisico || []).filter(it => it.id !== id) }));
  };

  /* Rutinas del Creador físico dentro del bloque físico de la sesión:
     cargar una guardada o guardar este bloque para reusarlo. */
  const { rutinas: rutinasFisicas, nombres: ejerciciosUsados, recargar: recargarFisicos } = useEjerciciosFisicos(localStorage.getItem('club_id') || perfil?.club_id || null);
  const cargarRutinaEnSesion = (t) => {
    setNuevaSesion(prev => ({
      ...prev,
      bloque_fisico: true,
      detalle_fisico: [...(prev.detalle_fisico || []).filter(it => String(it.ejercicio || '').trim()), ...rutinaASesion(t.editor_data)],
      duracion_fisico: prev.duracion_fisico || t.duracion_estimada || '',
    }));
    showToast(`Rutina "${t.titulo}" sumada al bloque físico.`, 'success');
  };
  const guardarBloqueComoRutina = async (nombre) => {
    const rutina = sesionARutina(nuevaSesion.detalle_fisico || []);
    if (!rutina.bloques.length) { showToast('El bloque físico no tiene ejercicios con nombre.', 'warning'); return false; }
    const club_id = localStorage.getItem('club_id') || perfil?.club_id;
    if (!club_id) { showToast('No hay un club elegido.', 'error'); return false; }
    const { error } = await supabase.from('tareas').insert([{
      club_id, titulo: nombre, categoria_recomendada: nuevaSesion.categoria_equipo || 'Todas', espacio: 'Gimnasio', url_grafico: null,
      editor_data: rutina, categoria_ejercicio: 'Físico', fase_juego: 'Fuerza / Prevención',
      duracion_estimada: parseInt(nuevaSesion.duracion_fisico, 10) || 0, intensidad_rpe: 0, jugadores_involucrados: 'Individual/Grupal',
      objetivo_principal: nuevaSesion.enfoque_fisico || '', descripcion: '', video_url: '',
    }]);
    if (error) { showToast('No se pudo guardar la rutina: ' + error.message, 'error'); return false; }
    showToast(`Rutina "${nombre}" guardada en el Banco.`, 'success');
    recargarFisicos();
    return true;
  };

  const irACreadorYGuardarBorrador = () => {
    const borrador = { ...nuevaSesion, fechaStr: diaSeleccionado.fechaStr, returnTo: window.location.pathname };
    sessionStorage.setItem('borradorSesion', JSON.stringify(borrador));
    navigate('/creador-tareas'); 
  };

  // NUEVA FUNCIÓN PARA EL DRAG & DROP
  const handleDrop = async (e, nuevaFechaStr) => {
    e.preventDefault();
    const sesionId = e.dataTransfer.getData('sesionId');
    if (!sesionId) return;

    try {
      const { error } = await supabase
        .from('sesiones')
        .update({ fecha: nuevaFechaStr })
        .eq('id', sesionId);
      
      if (error) throw error;
      showToast('¡Sesión reprogramada al nuevo día!', 'success');
      cargarDatos();
    } catch (error) {
      showToast("Error al mover la sesión: " + error.message, "error");
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  //  COPIAR UNA SEMANA COMPLETA A OTRA
  //  Duplica la estructura del microciclo (tipo, objetivo, carga, físico y,
  //  si se quiere, las tareas) corriendo cada sesión los días que separan
  //  un lunes del otro. Los comentarios/novedades NO se copian: son el
  //  registro de lo que pasó ese día puntual.
  // ═══════════════════════════════════════════════════════════════════════
  const abrirModalCopiar = () => {
    if (diasCalendario.length === 0) return;
    setCopiaDestino(sumarDiasStr(diasCalendario[0].fechaStr, 7));
    setCopiaIncluirTareas(true);
    setCopiaIncluirFisico(true);
    setCopiaIncluirTema(true);
    setCopiaModo('agregar');
    setMostrarModalCopiar(true);
  };

  const copiarSemana = async () => {
    const origenLunes = diasCalendario[0]?.fechaStr;
    if (!origenLunes || !copiaDestino) return;

    const destinoLunes = lunesDe(copiaDestino);
    if (destinoLunes === origenLunes) {
      showToast('Elegí una semana distinta a la actual.', 'warning');
      return;
    }
    if (sesiones.length === 0) {
      showToast('Esta semana no tiene sesiones para copiar.', 'warning');
      return;
    }
    if (copiaModo === 'reemplazar' &&
        !window.confirm('Se van a BORRAR las sesiones que ya existan en la semana destino antes de copiar. ¿Seguir?')) {
      return;
    }

    setCopiando(true);
    try {
      const club_id = localStorage.getItem('club_id') || 'club_default';
      const delta = diffDias(origenLunes, destinoLunes);
      const destinoFin = sumarDiasStr(destinoLunes, 6);

      if (copiaModo === 'reemplazar') {
        let borrado = supabase.from('sesiones').delete()
          .eq('club_id', club_id).gte('fecha', destinoLunes).lte('fecha', destinoFin);
        if (filtroCategoria !== 'Todas') {
          borrado = borrado.eq('categoria_equipo', filtroCategoria);
        } else if (misCategorias.length > 0) {
          borrado = borrado.in('categoria_equipo', misCategorias);
        }
        const { error: errBorrar } = await borrado;
        if (errBorrar) throw errBorrar;
      }

      const nuevas = sesiones.map(s => ({
        club_id,
        fecha: sumarDiasStr(s.fecha, delta),
        tipo_sesion: s.tipo_sesion,
        objetivo: s.objetivo,
        categoria_equipo: s.categoria_equipo,
        nivel_carga: s.nivel_carga,
        tareas_ids: copiaIncluirTareas ? (s.tareas_ids || []) : [],
        comentarios: null,
        bloque_fisico: copiaIncluirFisico ? s.bloque_fisico : false,
        enfoque_fisico: copiaIncluirFisico ? s.enfoque_fisico : null,
        duracion_fisico: copiaIncluirFisico ? s.duracion_fisico : null,
        detalle_fisico: copiaIncluirFisico ? s.detalle_fisico : null,
        // La sesión de arqueros viaja con sus bloques, sin el registro de la cancha.
        ...(s.arqueros ? { arqueros: { ...s.arqueros, registro: {} } } : {}),
      }));

      const { error } = await supabase.from('sesiones').insert(nuevas);
      if (error) throw error;

      // El tema de la semana también se arrastra, si hay uno cargado.
      const temasOrigen = temasSemana.filter(t => t.fecha_inicio === origenLunes);
      if (copiaIncluirTema && temasOrigen.length > 0) {
        try {
          const { error: errTema } = await supabase.from('temas_semana').upsert(
            temasOrigen.map(t => ({
              club_id,
              categoria_equipo: t.categoria_equipo,
              fecha_inicio: destinoLunes,
              titulo: t.titulo,
              detalle: t.detalle,
              color: t.color,
            })),
            { onConflict: 'club_id,categoria_equipo,fecha_inicio' }
          );
          if (errTema) throw errTema;
        } catch (errTema) {
          console.warn('No se pudo copiar el tema de la semana:', errTema.message);
        }
      }

      setMostrarModalCopiar(false);
      showToast(`Se copiaron ${nuevas.length} sesión/es a la semana del ${destinoLunes.split('-').reverse().slice(0, 2).join('/')}`, 'success');
      // Saltamos a la semana destino para que el CT vea el resultado y edite las tareas.
      setFechaReferencia(parseFechaStr(destinoLunes));
    } catch (error) {
      showToast('Error al copiar la semana: ' + error.message, 'error');
    } finally {
      setCopiando(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════
  //  TEMA DE LA SEMANA (hilo conductor que cruza todo el microciclo)
  // ═══════════════════════════════════════════════════════════════════════
  const abrirModalTema = (temaExistente, lunes, categoria) => {
    setModalTema(temaExistente ? { ...temaExistente } : {
      id: null,
      fecha_inicio: lunes,
      categoria_equipo: categoria,
      titulo: '',
      detalle: '',
      color: COLORES_TEMA[0],
    });
  };

  // En la vista "Todas mis categorías" el tema se elige desde el propio modal.
  // Si esa categoría ya tiene tema esa semana, se abre el existente en vez de
  // arrancar uno nuevo que después lo pisaría.
  const cambiarCategoriaTema = (categoria) => {
    const existente = temasSemana.find(t => t.fecha_inicio === modalTema.fecha_inicio && t.categoria_equipo === categoria);
    setModalTema(existente ? { ...existente } : {
      id: null,
      fecha_inicio: modalTema.fecha_inicio,
      categoria_equipo: categoria,
      titulo: '',
      detalle: '',
      color: modalTema.color || COLORES_TEMA[0],
    });
  };

  // La tabla `temas_semana` viene de una migración aparte: si todavía no se
  // corrió, conviene decirlo con todas las letras en vez del error crudo.
  const mensajeErrorTema = (error) =>
    /does not exist|schema cache|Could not find the table/i.test(error.message || '')
      ? 'Falta correr la migración `temas_semana` en Supabase (supabase/migrations/20260825140000_temas_semana.sql).'
      : error.message;

  const guardarTema = async () => {
    if (!modalTema?.titulo?.trim()) {
      showToast('Poné un título para el tema de la semana.', 'warning');
      return;
    }
    try {
      const club_id = localStorage.getItem('club_id') || 'club_default';
      const payload = {
        club_id,
        categoria_equipo: modalTema.categoria_equipo,
        fecha_inicio: modalTema.fecha_inicio,
        titulo: modalTema.titulo.trim(),
        detalle: modalTema.detalle?.trim() || null,
        color: modalTema.color || COLORES_TEMA[0],
      };

      if (modalTema.id) {
        const { error } = await supabase.from('temas_semana').update(payload).eq('id', modalTema.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('temas_semana')
          .upsert([payload], { onConflict: 'club_id,categoria_equipo,fecha_inicio' });
        if (error) throw error;
      }

      setModalTema(null);
      showToast('Tema de la semana guardado', 'success');
      cargarDatos();
    } catch (error) {
      showToast('Error al guardar el tema: ' + mensajeErrorTema(error), 'error');
    }
  };

  const eliminarTema = async () => {
    if (!modalTema?.id) return;
    if (!window.confirm('¿Borrar el tema de esta semana?')) return;
    try {
      const { error } = await supabase.from('temas_semana').delete().eq('id', modalTema.id);
      if (error) throw error;
      setModalTema(null);
      showToast('Tema eliminado', 'info');
      cargarDatos();
    } catch (error) {
      showToast('Error al eliminar el tema: ' + mensajeErrorTema(error), 'error');
    }
  };

  const guardarSesion = async () => {
    if (!nuevaSesion.categoria_equipo) {
        showToast("Por favor, ingresá una categoría.", "warning");
        return;
    }

    try {
      const club_id = localStorage.getItem('club_id') || 'club_default';
      const payload = {
        club_id,
        fecha: nuevaSesion.fecha, // UTILIZAMOS LA FECHA DEL ESTADO EN VEZ DEL DIA SELECCIONADO
        tipo_sesion: nuevaSesion.tipo_sesion,
        objetivo: nuevaSesion.objetivo,
        categoria_equipo: nuevaSesion.categoria_equipo,
        nivel_carga: nuevaSesion.nivel_carga,
        tareas_ids: nuevaSesion.tareas_ids,
        comentarios: nuevaSesion.comentarios,
        bloque_fisico: nuevaSesion.bloque_fisico,
        enfoque_fisico: nuevaSesion.bloque_fisico ? nuevaSesion.enfoque_fisico : null,
        duracion_fisico: nuevaSesion.bloque_fisico ? Number(nuevaSesion.duracion_fisico) : null,
        detalle_fisico: nuevaSesion.bloque_fisico ? (nuevaSesion.detalle_fisico || []) : null,
      };

      if (nuevaSesion.id) {
        const { error } = await supabase.from('sesiones').update(payload).eq('id', nuevaSesion.id);
        if (error) throw error;
        showToast('¡Sesión actualizada correctamente!', 'success');
      } else {
        const { error } = await supabase.from('sesiones').insert([payload]);
        if (error) throw error;
        showToast('¡Sesión planificada con éxito!', 'success');
      }

      setMostrarModal(false);
      cargarDatos();
    } catch (error) {
      showToast("Error al guardar la sesión: " + error.message, "error");
    }
  };

  const eliminarSesion = async (id, e) => {
    if(e) e.stopPropagation(); 
    if (!window.confirm("¿Eliminar esta sesión del calendario?")) return;
    try {
      const { error } = await supabase.from('sesiones').delete().eq('id', id);
      if (error) throw error;
      setSesiones(sesiones.filter(s => s.id !== id));
      showToast("Sesión eliminada", "info");
      
      if (mostrarModal && nuevaSesion.id === id) {
        setMostrarModal(false);
      }
    } catch (error) {
      showToast("Error al eliminar: " + error.message, "error");
    }
  };


  const esRecomendadaParaSesion = (t) =>
    !t.categoria_recomendada ||
    t.categoria_recomendada === 'Todas' ||
    t.categoria_recomendada === nuevaSesion.categoria_equipo;

  const tareasFiltradas = tareasBanco.filter(t => {
    const coincideEdad = !soloRecomendadas || esRecomendadaParaSesion(t);
    return coincideEdad && pasaFiltros(t, filtrosTarea);
  }).sort((a, b) => {
    const aSel = nuevaSesion.tareas_ids?.includes(a.id);
    const bSel = nuevaSesion.tareas_ids?.includes(b.id);
    if (aSel !== bSel) return aSel ? -1 : 1;
    if (aSel && bSel) return nuevaSesion.tareas_ids.indexOf(a.id) - nuevaSesion.tareas_ids.indexOf(b.id);
    const aRec = esRecomendadaParaSesion(a) && a.categoria_recomendada === nuevaSesion.categoria_equipo;
    const bRec = esRecomendadaParaSesion(b) && b.categoria_recomendada === nuevaSesion.categoria_equipo;
    if (aRec !== bRec) return aRec ? -1 : 1;
    return 0;
  });

  // Semana visible (en modo semanal diasCalendario[0] siempre es lunes).
  const lunesVisible = modoVista === 'semanal' && diasCalendario.length > 0 ? diasCalendario[0].fechaStr : null;
  const temasDeLaSemana = lunesVisible ? temasSemana.filter(t => t.fecha_inicio === lunesVisible) : [];
  const temaDeLaSemana = filtroCategoria !== 'Todas'
    ? temasDeLaSemana.find(t => t.categoria_equipo === filtroCategoria)
    : (temasDeLaSemana.length === 1 ? temasDeLaSemana[0] : null);

  // Tareas de la sesión, en el orden elegido por el cuerpo técnico (no alfabético).
  const tareasOrdenadas = (nuevaSesion.tareas_ids || [])
    .map(id => tareasBanco.find(tb => tb.id === id))
    .filter(Boolean);

  const tiempoEstimadoTotal = (nuevaSesion.tareas_ids || []).reduce((acc, id) => {
    const t = tareasBanco.find(tb => tb.id === id);
    return acc + (t && t.duracion_estimada ? Number(t.duracion_estimada) : 0);
  }, 0);

  const tiempoFisico = nuevaSesion.bloque_fisico ? Number(nuevaSesion.duracion_fisico || 0) : 0;
  const tiempoTotalSesion = tiempoEstimadoTotal + tiempoFisico;

  return (
    <div style={{ paddingBottom: '80px', maxWidth: moderna ? 'none' : '1400px', margin: '0 auto', animation: 'fadeIn 0.3s' }}>

      {/* Interfaz moderna: la semana y el mes (ui/pantallas/MicrocicloModerno). */}
      {moderna && (
        <MicrocicloModerno v={{
          modoVista, setModoVista, filtroCategoria, setFiltroCategoria, misCategorias, categoriasMostrar, diasCalendario, navegarTiempo,
          irAHoy: () => setFechaReferencia(new Date()), abrirModalCopiar, lunesVisible, temaDeLaSemana, temasDeLaSemana, abrirModalTema, cargando,
          sesiones, partidosOficiales, noDisponiblesDe, tareasBanco, abrirModal, eliminarSesion, handleDrop, diaSheet, setDiaSheet, fechaReferencia,
          esMovil, getIconoTarea,
          irArqueros: (st) => navigate('/arqueros', { state: { categoria: filtroCategoria !== 'Todas' ? filtroCategoria : undefined, ...st } }),
        }} />
      )}

      {!moderna && (<>
      {/* HEADER CONTROLES */}
      <div className="bento-card" style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'stretch' : 'center', marginBottom: '20px', background: 'var(--panel)', border: '1px solid var(--border)', gap: '15px', padding: esMovil ? '15px' : '20px' }}>
        <div>
          <h1 className="stat-label" style={{ color: 'var(--accent)', fontSize: esMovil ? '1.2rem' : '1.5rem', margin: 0 }}>PLANIFICADOR DE SESIONES</h1>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>Micro y Macrociclos de tu plantel.</p>
        </div>
        
        <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: '10px', alignItems: esMovil ? 'stretch' : 'center', width: esMovil ? '100%' : 'auto' }}>
          
          <div style={{ display: 'flex', background: 'var(--bg)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <button onClick={() => setModoVista('semanal')} style={{ ...toggleBtn, background: modoVista === 'semanal' ? 'var(--accent)' : 'transparent', color: modoVista === 'semanal' ? '#000' : 'var(--text-dim)' }}>Semana</button>
            <button onClick={() => setModoVista('mensual')} style={{ ...toggleBtn, background: modoVista === 'mensual' ? 'var(--accent)' : 'transparent', color: modoVista === 'mensual' ? '#000' : 'var(--text-dim)' }}>Mes</button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold', textTransform: 'uppercase', display: esMovil ? 'none' : 'block' }}>Categoría:</span>
            <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} style={{ padding: '10px', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--accent)', borderRadius: '6px', outline: 'none', fontWeight: 'bold', flex: esMovil ? 1 : 'none', minHeight: '40px' }}>
              {(misCategorias.length !== 1) && <option value="Todas">{misCategorias.length > 1 ? "TODAS MIS CATEGORÍAS" : "TODAS LAS CATEGORÍAS"}</option>}
              {categoriasMostrar.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '5px', background: 'var(--bg)', padding: '5px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <button aria-label="Anterior" onClick={() => navegarTiempo(-1)} style={navBtn}><Icono nombre="anteriorPag" size="1.2em" relleno="propio" /></button>
            <span style={{ fontWeight: '900', color: 'var(--text)', fontSize: esMovil ? '0.8rem' : '0.9rem', minWidth: modoVista === 'semanal' && !esMovil ? '180px' : 'auto', textAlign: 'center', textTransform: 'uppercase', flex: esMovil ? 1 : 'none' }}>
              {diasCalendario.length > 0 && modoVista === 'semanal' && `Semana ${diasCalendario[0].numero}/${String(diasCalendario[0].fechaStr).split('-')[1]} al ${diasCalendario[6].numero}/${String(diasCalendario[6].fechaStr).split('-')[1]}`}
              {diasCalendario.length > 0 && modoVista === 'mensual' && `${mesesNombres[fechaReferencia.getMonth()]} ${fechaReferencia.getFullYear()}`}
            </span>
            <button aria-label="Siguiente" onClick={() => navegarTiempo(1)} style={navBtn}><Icono nombre="siguientePag" size="1.2em" relleno="propio" /></button>
            <button onClick={() => setFechaReferencia(new Date())} style={{...navBtn, fontSize: '0.7rem', width: 'auto', padding: '0 10px', background: 'var(--border)'}}>HOY</button>
          </div>

          {modoVista === 'semanal' && (
            <button
              onClick={abrirModalCopiar}
              title="Copiar la planificación de esta semana a otra"
              style={{ background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', borderRadius: '8px', padding: '10px 14px', fontSize: '0.75rem', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap', minHeight: '40px' }}
            >
              <Icono nombre="copiar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />COPIAR SEMANA
            </button>
          )}
        </div>
      </div>

      {cargando ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--accent)' }}><Icono nombre="cargando" size="1.2em" girar style={{ marginRight: 8 }} />Cargando agenda...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          
          {/* HILO CONDUCTOR DE LA SEMANA: cruza todo el microciclo */}
          {modoVista === 'semanal' && lunesVisible && (
            <div style={{ marginBottom: '4px' }}>
              {filtroCategoria !== 'Todas' ? (
                <button
                  onClick={() => abrirModalTema(temaDeLaSemana, lunesVisible, filtroCategoria)}
                  style={{
                    width: '100%', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px',
                    background: temaDeLaSemana ? `linear-gradient(90deg, ${temaDeLaSemana.color || 'var(--accent)'}22, transparent 70%)` : 'var(--panel)',
                    border: `1px solid ${temaDeLaSemana ? `${temaDeLaSemana.color || '#00ff88'}55` : 'var(--border)'}`,
                    borderLeft: `5px solid ${temaDeLaSemana ? (temaDeLaSemana.color || '#00ff88') : 'var(--border)'}`,
                    borderRadius: '8px', padding: '10px 14px', color: 'var(--text)', minHeight: '48px'
                  }}
                >
                  <span style={{ fontSize: '1.1rem' }}><Icono nombre="objetivo" size="1.2em" relleno="propio" /></span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: '0.6rem', letterSpacing: '0.5px', fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
                      Tema de la semana · {filtroCategoria}
                    </span>
                    {temaDeLaSemana ? (
                      <>
                        <span style={{ display: 'block', fontWeight: 900, fontSize: esMovil ? '0.9rem' : '1rem', color: temaDeLaSemana.color || 'var(--accent)' }}>{temaDeLaSemana.titulo}</span>
                        {temaDeLaSemana.detalle && <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>{temaDeLaSemana.detalle}</span>}
                      </>
                    ) : (
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>Definí el patrón o la temática que atraviesa toda la semana…</span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.9rem', color: 'var(--accent)', fontWeight: 'bold', display: 'flex' }}><Icono nombre={temaDeLaSemana ? 'editar' : 'agregar'} size="1.1em" relleno="propio" /></span>
                </button>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px 14px' }}>
                  <span style={{ fontSize: '0.6rem', letterSpacing: '0.5px', fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-dim)' }}><Icono nombre="objetivo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Tema de la semana</span>

                  {temasDeLaSemana.map(t => (
                    <button
                      key={t.id}
                      onClick={() => abrirModalTema(t, lunesVisible, t.categoria_equipo)}
                      style={{ ...chipStyle, background: 'var(--bg)', color: t.color || 'var(--accent)', borderColor: `${t.color || '#00ff88'}55` }}
                    >
                      {t.categoria_equipo}: {t.titulo}
                    </button>
                  ))}

                  {/* Con el filtro en "Todas" la categoría se elige adentro del modal. */}
                  <button
                    onClick={() => abrirModalTema(null, lunesVisible, categoriasMostrar[0] || 'Primera')}
                    disabled={categoriasMostrar.length === 0}
                    style={{ ...chipStyle, background: 'transparent', color: 'var(--accent)', borderColor: 'var(--accent)', borderStyle: 'dashed', opacity: categoriasMostrar.length === 0 ? 0.4 : 1 }}
                  >
                    <Icono nombre="agregar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{temasDeLaSemana.length === 0 ? 'Definir tema de la semana' : 'Agregar otra categoría'}
                  </button>
                </div>
              )}

              {/* la línea que efectivamente cruza los 7 días */}
              <div style={{
                height: '3px', borderRadius: '2px', margin: '6px 2px 0',
                background: (temaDeLaSemana || temasDeLaSemana.length > 0)
                  ? `linear-gradient(90deg, ${(temaDeLaSemana || temasDeLaSemana[0]).color || '#00ff88'}, transparent)`
                  : 'var(--border)'
              }} />
            </div>
          )}

          {/* HEADER DÍAS (Solo en modo mensual) */}
          {modoVista === 'mensual' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: esMovil ? '2px' : '10px', textAlign: 'center' }}>
              {diasNombres.map((d, i) => (
                <div key={i} style={{ fontSize: esMovil ? '0.65rem' : '0.8rem', fontWeight: '900', color: 'var(--text-dim)' }}>{esMovil ? d.charAt(0) : d}</div>
              ))}
            </div>
          )}

          {/* GRILLA PRINCIPAL */}
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: modoVista === 'mensual' ? 'repeat(7, 1fr)' : (esMovil ? '1fr' : 'repeat(7, 1fr)'), 
            gap: modoVista === 'semanal' ? (esMovil ? '15px' : '10px') : (esMovil ? '2px' : '5px'), 
            alignItems: 'stretch' 
          }}>
            {diasCalendario.map((dia, idx) => {
              const sesionesDia = sesiones.filter(s => s.fecha === dia.fechaStr);
              const bajasDia = noDisponiblesDe(dia.fechaStr);
              const partidosDia = partidosOficiales.filter(p => p.fecha === dia.fechaStr);
              const opacidadMes = dia.isMesActual ? 1 : 0.4;

              if (modoVista === 'semanal') {
                return (
                  <div key={idx} style={{ background: dia.isHoy ? '#111827' : 'var(--panel)', border: dia.isHoy ? '2px solid var(--accent)' : '1px solid var(--border)', borderRadius: '12px', display: 'flex', flexDirection: esMovil ? 'row' : 'column', overflow: 'hidden', minHeight: esMovil ? 'auto' : '400px' }}>
                    
                    {/* CABECERA DEL DÍA */}
                    <div style={{ background: dia.isHoy ? 'var(--accent)' : 'var(--panel)', padding: '10px', textAlign: 'center', borderBottom: esMovil ? 'none' : '1px solid var(--border)', borderRight: esMovil ? '1px solid var(--border)' : 'none', minWidth: esMovil ? '70px' : 'auto', maxWidth: esMovil ? '70px' : 'auto', display: 'flex', flexDirection: 'column', justifyContent: esMovil ? 'flex-start' : 'center', flexShrink: 0 }}>
                      <span style={{ display: 'block', fontSize: esMovil ? '0.8rem' : '0.7rem', fontWeight: '900', color: dia.isHoy ? '#000' : 'var(--text-dim)' }}>{dia.diaNombre}</span>
                      <span style={{ fontSize: '1.8rem', fontWeight: '900', color: dia.isHoy ? '#000' : 'var(--text)' }}>{dia.numero}</span>
                    </div>

                    {/* CONTENIDO DEL DÍA (AÑADIDOS EVENTOS ONDRAG Y ONDROP) */}
                    <div 
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => handleDrop(e, dia.fechaStr)}
                      style={{ padding: '10px', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}
                    >
                      {partidosDia.map(partido => (
                        <div key={`partido-${partido.id}`} style={{ background: 'rgba(59, 130, 246, 0.1)', borderLeft: '4px solid #3b82f6', padding: '10px', borderRadius: '6px', position: 'relative' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: '900', color: '#3b82f6', marginBottom: '2px' }}>PARTIDO OFICIAL</div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 'bold', color: 'var(--text)', marginBottom: '5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>vs {partido.rival?.toUpperCase()}</div>
                          <div style={{ fontSize: '0.65rem', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                            {partido.competicion} - {partido.condicion}
                          </div>
                        </div>
                      ))}

                      {bajasDia.length > 0 && (sesionesDia.length > 0 || partidosDia.length > 0) && (
                        <div style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '6px', padding: '8px 10px' }}>
                          <div style={{ fontSize: '0.58rem', fontWeight: 900, color: '#ef4444', letterSpacing: '0.05em', marginBottom: '5px' }}>
                            <Icono nombre="botiquin" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />NO DISPONIBLES ({bajasDia.length})
                          </div>
                          {bajasDia.map(b => (
                            <div key={b.id} title={b.estado.detalle || ''}
                              style={{ fontSize: '0.65rem', color: 'var(--text-dim)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              <span style={{ color: b.estado.color, fontWeight: 800 }}>•</span>{' '}
                              {b.jugador.apellido || b.jugador.nombre}
                              {b.estado.nivel === 'readaptacion' && <span style={{ color: '#f59e0b' }}> (readapt.)</span>}
                            </div>
                          ))}
                        </div>
                      )}

                      {sesionesDia.map(sesion => {
                        const colorNivel = nivelesCarga[sesion.nivel_carga]?.color || 'var(--text-dim)';
                        const tareasIds = sesion.tareas_ids || [];
                        
                        return (
                          <div 
                            key={sesion.id} 
                            onClick={() => abrirModal(dia, sesion)} 
                            draggable
                            onDragStart={(e) => { e.dataTransfer.setData('sesionId', sesion.id); }}
                            style={{ background: 'var(--bg)', borderLeft: `4px solid ${colorNivel}`, padding: '10px', borderRadius: '6px', position: 'relative', cursor: 'grab', transition: '0.2s', boxShadow: '0 2px 5px rgba(0,0,0,0.3)' }}
                          >
                            <button aria-label="Eliminar" onClick={(e) => eliminarSesion(sesion.id, e)} style={{ position: 'absolute', top: '5px', right: '5px', background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1.2rem', padding: '5px', zIndex: 2 }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                            <div style={{ fontSize: '0.75rem', fontWeight: '900', color: 'var(--text)', marginBottom: '2px', paddingRight: '25px' }}>{sesion.tipo_sesion.toUpperCase()}</div>
                            <div style={{ fontSize: '0.65rem', color: colorNivel, fontWeight: 'bold', marginBottom: '8px', textTransform: 'uppercase' }}>CARGA: {sesion.nivel_carga || 'MEDIA'}</div>
                            
                            {sesion.bloque_fisico && (
                              <div style={{ background: '#f59e0b20', border: '1px solid #f59e0b50', padding: '3px 6px', borderRadius: '4px', fontSize: '0.6rem', color: '#fcd34d', fontWeight: 'bold', display: 'inline-block', marginBottom: '8px', maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                <Icono nombre="fisico" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />{sesion.duracion_fisico}' - {sesion.enfoque_fisico?.split('/')[0]}
                              </div>
                            )}

                            {sesion.objetivo && <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic', marginBottom: '8px', lineHeight: '1.2' }}>"{sesion.objetivo}"</div>}

                            {tareasIds.length > 0 && !esMovil && (
                              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '8px', marginTop: '8px' }}>
                                <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>TAREAS:</span>
                                <ol style={{ margin: 0, paddingLeft: '18px', color: 'var(--text)', fontSize: '0.7rem', lineHeight: '1.4' }}>
                                  {tareasIds.map(id => {
                                    const t = tareasBanco.find(tb => tb.id === id);
                                    return t ? <li key={id}><Icono nombre={getIconoTarea(t)} size="1em" relleno="propio" /> {t.titulo}</li> : null;
                                  })}
                                </ol>
                              </div>
                            )}
                            {tareasIds.length > 0 && esMovil && (
                               <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '5px', borderTop: '1px solid var(--border)', paddingTop: '5px' }}><Icono nombre="lista" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tareasIds.length} tareas asignadas</div>
                            )}
                          </div>
                        );
                      })}

                      <button onClick={() => abrirModal(dia)} style={{ marginTop: 'auto', background: 'transparent', border: '1px dashed var(--border)', color: 'var(--text-dim)', padding: '12px', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer', fontWeight: 'bold', transition: '0.2s', width: '100%', minHeight: '44px' }}>
                        + AGREGAR
                      </button>
                    </div>
                  </div>
                );
              } else {
                // VISTA MENSUAL (AÑADIDOS EVENTOS ONDRAG Y ONDROP)
                return (
                  <div 
                    key={idx} 
                    onClick={() => esMovil ? setDiaSheet({ dia, sesiones: sesionesDia, partidos: partidosDia }) : abrirModal(dia)} 
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDrop(e, dia.fechaStr)}
                    style={{ background: dia.isHoy ? '#111827' : 'var(--panel)', border: dia.isHoy ? '1px solid var(--accent)' : '1px solid var(--border)', borderRadius: esMovil ? '4px' : '8px', display: 'flex', flexDirection: 'column', minHeight: esMovil ? '60px' : '100px', padding: esMovil ? '2px' : '5px', opacity: opacidadMes, cursor: 'pointer', overflow: 'hidden' }} 
                    className="mes-card"
                  >
                    <div style={{ textAlign: 'right', fontSize: esMovil ? '0.7rem' : '0.8rem', fontWeight: '900', color: dia.isHoy ? 'var(--accent)' : (dia.isMesActual ? 'var(--text)' : 'var(--text-dim)'), marginBottom: '2px' }}>
                      {dia.numero}
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      {partidosDia.map(partido => (
                        esMovil ? (
                          <div key={`partido-${partido.id}`} style={{ width: '100%', height: '6px', background: '#3b82f6', borderRadius: '2px', marginBottom: '2px' }} title={`Partido vs ${partido.rival}`} />
                        ) : (
                          <div key={`partido-${partido.id}`} style={{ background: 'rgba(59, 130, 246, 0.2)', borderLeft: '2px solid #3b82f6', padding: '4px', borderRadius: '3px', fontSize: '0.6rem', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <span style={{ fontWeight: 'bold', color: '#93c5fd' }}>vs {partido.rival?.substring(0,4).toUpperCase()}</span>
                          </div>
                        )
                      ))}

                      {sesionesDia.map(sesion => {
                        const colorNivel = nivelesCarga[sesion.nivel_carga]?.color || 'var(--text-dim)';
                        return esMovil ? (
                          <div 
                            key={sesion.id} 
                            draggable
                            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData('sesionId', sesion.id); }}
                            style={{ width: '100%', height: '6px', background: colorNivel, borderRadius: '2px' }} 
                            title={sesion.tipo_sesion} 
                          />
                        ) : (
                          <div 
                            key={sesion.id} 
                            onClick={(e) => { e.stopPropagation(); abrirModal(dia, sesion); }}
                            draggable
                            onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData('sesionId', sesion.id); }}
                            style={{ background: `${colorNivel}20`, borderLeft: `2px solid ${colorNivel}`, padding: '4px', borderRadius: '3px', fontSize: '0.6rem', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'grab' }}
                            title={sesion.objetivo || 'Ver Sesión'}
                          >
                            <span style={{ fontWeight: 'bold' }}>
                              {sesion.tipo_sesion.substring(0,3).toUpperCase()} {sesion.bloque_fisico && <Icono nombre="fisico" size="1.1em" relleno="propio" />}
                            </span>
                            {sesion.tareas_ids?.length > 0 && <span style={{ color: colorNivel }}>{sesion.tareas_ids.length}T</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }
            })}
          </div>
          <style>{`.mes-card:hover { border-color: var(--border) !important; background: var(--panel) !important; }`}</style>
        </div>
      )}
      </>)}

      {/* LAS NOTAS DE LA SEMANA (las del anotador) */}
      <div style={{ marginTop: '20px' }}>
        <NotasDe tipo="microciclo" id={lunesSemana} nombre={`Semana del ${ddmm(lunesSemana)}`} titulo={`NOTAS DE LA SEMANA DEL ${ddmm(lunesSemana)}`} compacto />
      </div>

      {/* MODAL PRINCIPAL: DETALLES / EDICIÓN DE SESIÓN */}
      {/* HOJA DE DÍA (vista mensual mobile) */}
      {!moderna && diaSheet && (
        <div onClick={() => setDiaSheet(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1100, display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--panel)', borderTop: '2px solid var(--accent)', borderTopLeftRadius: '16px', borderTopRightRadius: '16px', width: '100%', maxHeight: '75vh', overflowY: 'auto', padding: '16px', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))', animation: 'fadeIn 0.2s' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <span className="stat-label" style={{ color: 'var(--accent)' }}>{diaSheet.dia.numero} · {(mesesNombres[fechaReferencia.getMonth()] || '').toUpperCase()}</span>
              <button aria-label="Cerrar" onClick={() => setDiaSheet(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text)', fontSize: '1.5rem', cursor: 'pointer', lineHeight: 1 }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            </div>

            {diaSheet.partidos.map(partido => (
              <div key={`p-${partido.id}`} style={{ background: 'rgba(59,130,246,0.15)', borderLeft: '3px solid #3b82f6', borderRadius: '6px', padding: '12px', marginBottom: '8px' }}>
                <div style={{ color: '#93c5fd', fontWeight: 900, fontSize: '0.85rem' }}><Icono nombre="versus" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />vs {(partido.rival || '—').toUpperCase()}</div>
              </div>
            ))}

            {diaSheet.sesiones.length === 0 && diaSheet.partidos.length === 0 ? (
              <div style={{ color: 'var(--text-dim)', textAlign: 'center', padding: '20px 0', fontSize: '0.85rem' }}>No hay sesiones este día.</div>
            ) : diaSheet.sesiones.map(sesion => {
              const colorNivel = nivelesCarga[sesion.nivel_carga]?.color || 'var(--text-dim)';
              return (
                <button key={sesion.id} onClick={() => { abrirModal(diaSheet.dia, sesion); setDiaSheet(null); }}
                  style={{ width: '100%', textAlign: 'left', background: `${colorNivel}15`, borderLeft: `3px solid ${colorNivel}`, border: `1px solid ${colorNivel}40`, borderRadius: '8px', padding: '12px', marginBottom: '8px', cursor: 'pointer', color: 'var(--text)', minHeight: '48px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontWeight: 900, fontSize: '0.9rem' }}>{(sesion.tipo_sesion || 'SESIÓN').toUpperCase()} {sesion.bloque_fisico && <Icono nombre="fisico" size="1.1em" relleno="propio" />}</span>
                    {sesion.tareas_ids?.length > 0 && <span style={{ color: colorNivel, fontSize: '0.75rem', fontWeight: 800 }}>{sesion.tareas_ids.length}T</span>}
                  </div>
                  {sesion.objetivo && <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontStyle: 'italic', marginTop: '4px' }}>"{sesion.objetivo}"</div>}
                </button>
              );
            })}

            <button onClick={() => { abrirModal(diaSheet.dia); setDiaSheet(null); }}
              style={{ width: '100%', marginTop: '8px', background: 'transparent', border: '1px dashed var(--accent)', color: 'var(--accent)', padding: '14px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 900, cursor: 'pointer', minHeight: '48px' }}>
              + AGREGAR SESIÓN
            </button>
          </div>
        </div>
      )}

      {/* Interfaz moderna: las ventanas (ui/pantallas/MicrocicloModales). */}
      {moderna && (
        <MicrocicloModales v={{
          diasCalendario, sesiones, mostrarModalCopiar, setMostrarModalCopiar, copiaDestino, setCopiaDestino, sumarDiasStr, lunesDe,
          copiaIncluirTareas, setCopiaIncluirTareas, copiaIncluirFisico, setCopiaIncluirFisico, copiaIncluirTema, setCopiaIncluirTema, copiaModo, setCopiaModo, copiarSemana, copiando,
          modalTema, setModalTema, categoriasMostrar, cambiarCategoriaTema, COLORES_TEMA, guardarTema, eliminarTema,
          mostrarModal, setMostrarModal, modoModal, setModoModal, nuevaSesion, setNuevaSesion, diaSeleccionado, eliminarSesion, fisicoAbierto, alternarFisico,
          ENFOQUES_FISICOS, agregarItemFisico, actualizarItemFisico, eliminarItemFisico, tareasOrdenadas, tiempoTotalSesion, tareaArrastrada, setTareaArrastrada,
          soltarSobreTarea, cambiarPosicionTarea, moverTarea, toggleTarea, irACreadorYGuardarBorrador, filtrosTarea, setFiltrosTarea, soloRecomendadas, setSoloRecomendadas,
          tareasFiltradas, tareaSeleccionadaDetalle, setTareaSeleccionadaDetalle, guardarSesion, getIconoTarea, ResumenFisico, RenderRutinaFisica, ReproductorLoop, esMovil,
          rutinasFisicas, ejerciciosUsados, cargarRutinaEnSesion, guardarBloqueComoRutina,
        }} />
      )}

      {!moderna && (<>
      {/* ═══════════ MODAL: COPIAR SEMANA ═══════════ */}
      {mostrarModalCopiar && diasCalendario.length > 0 && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '15px' }}>
          <div className="bento-card" style={{ background: 'var(--panel)', width: '100%', maxWidth: '520px', border: '2px solid var(--accent)', maxHeight: '90vh', overflowY: 'auto', padding: esMovil ? '18px' : '25px' }}>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: 'var(--accent)', textTransform: 'uppercase', fontSize: '1.1rem' }}>
                <Icono nombre="copiar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Copiar semana<br />
                <span style={{ color: 'var(--text)', fontSize: '0.8rem', fontWeight: 'normal' }}>
                  {sesiones.length} sesión/es · semana del {diasCalendario[0].fechaStr.split('-').reverse().slice(0, 2).join('/')}
                </span>
              </h3>
              <button aria-label="Cerrar" onClick={() => setMostrarModalCopiar(false)} style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', width: '34px', height: '34px', borderRadius: '50%', cursor: 'pointer', fontSize: '1rem' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={labelStyle}>Semana destino</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                  {[1, 2, 3, 4].map(n => {
                    const destino = sumarDiasStr(diasCalendario[0].fechaStr, n * 7);
                    const activo = copiaDestino && lunesDe(copiaDestino) === destino;
                    return (
                      <button
                        key={n}
                        onClick={() => setCopiaDestino(destino)}
                        style={{ ...chipStyle, background: activo ? 'var(--accent)' : 'var(--bg)', color: activo ? '#000' : 'var(--text-dim)', borderColor: activo ? 'var(--accent)' : 'var(--border)' }}
                      >
                        +{n} sem
                      </button>
                    );
                  })}
                </div>
                <input type="date" value={copiaDestino} onChange={e => setCopiaDestino(e.target.value)} style={inputStyle} />
                {copiaDestino && (
                  <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                    Se copia a la semana del {lunesDe(copiaDestino).split('-').reverse().slice(0, 2).join('/')} al {sumarDiasStr(lunesDe(copiaDestino), 6).split('-').reverse().slice(0, 2).join('/')}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text)' }}>
                  <input type="checkbox" checked={copiaIncluirTareas} onChange={e => setCopiaIncluirTareas(e.target.checked)} style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }} />
                  Copiar también las tareas de cada sesión
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text)' }}>
                  <input type="checkbox" checked={copiaIncluirFisico} onChange={e => setCopiaIncluirFisico(e.target.checked)} style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }} />
                  Copiar el bloque físico
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text)' }}>
                  <input type="checkbox" checked={copiaIncluirTema} onChange={e => setCopiaIncluirTema(e.target.checked)} style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }} />
                  Copiar el tema de la semana
                </label>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontStyle: 'italic' }}>
                  Los comentarios / novedades no se copian: son de ese día puntual.
                </span>
              </div>

              <div>
                <label style={labelStyle}>Si la semana destino ya tiene sesiones</label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button onClick={() => setCopiaModo('agregar')} style={{ ...chipStyle, background: copiaModo === 'agregar' ? 'var(--accent)' : 'var(--bg)', color: copiaModo === 'agregar' ? '#000' : 'var(--text-dim)', borderColor: copiaModo === 'agregar' ? 'var(--accent)' : 'var(--border)' }}>
                    Agregar a lo que ya hay
                  </button>
                  <button onClick={() => setCopiaModo('reemplazar')} style={{ ...chipStyle, background: copiaModo === 'reemplazar' ? '#ef4444' : 'var(--bg)', color: copiaModo === 'reemplazar' ? '#fff' : 'var(--text-dim)', borderColor: copiaModo === 'reemplazar' ? '#ef4444' : 'var(--border)' }}>
                    Reemplazar la semana
                  </button>
                </div>
              </div>

              <button onClick={copiarSemana} disabled={copiando} className="btn-action" style={{ width: '100%', padding: '14px', fontSize: '0.95rem', fontWeight: 900, opacity: copiando ? 0.6 : 1 }}>
                {copiando ? 'COPIANDO…' : <><Icono nombre="copiar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />COPIAR PLANIFICACIÓN</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════ MODAL: TEMA DE LA SEMANA ═══════════ */}
      {modalTema && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '15px' }}>
          <div className="bento-card" style={{ background: 'var(--panel)', width: '100%', maxWidth: '480px', border: `2px solid ${modalTema.color || 'var(--accent)'}`, maxHeight: '90vh', overflowY: 'auto', padding: esMovil ? '18px' : '25px' }}>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '15px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
              <h3 style={{ margin: 0, color: modalTema.color || 'var(--accent)', textTransform: 'uppercase', fontSize: '1.1rem' }}>
                <Icono nombre="objetivo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Tema de la semana<br />
                <span style={{ color: 'var(--text)', fontSize: '0.8rem', fontWeight: 'normal' }}>
                  {modalTema.categoria_equipo} · semana del {String(modalTema.fecha_inicio).split('-').reverse().slice(0, 2).join('/')}
                </span>
              </h3>
              <button aria-label="Cerrar" onClick={() => setModalTema(null)} style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', width: '34px', height: '34px', borderRadius: '50%', cursor: 'pointer', fontSize: '1rem' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {categoriasMostrar.length > 1 && (
                <div>
                  <label style={labelStyle}>Categoría</label>
                  <select
                    value={modalTema.categoria_equipo}
                    onChange={e => cambiarCategoriaTema(e.target.value)}
                    style={inputStyle}
                  >
                    {categoriasMostrar.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              )}

              <div>
                <label style={labelStyle}>Patrón / temática</label>
                <input
                  type="text"
                  value={modalTema.titulo}
                  onChange={e => setModalTema({ ...modalTema, titulo: e.target.value })}
                  placeholder="Ej: Presión alta tras pérdida"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Detalle (opcional)</label>
                <textarea
                  value={modalTema.detalle || ''}
                  onChange={e => setModalTema({ ...modalTema, detalle: e.target.value })}
                  placeholder="Qué se busca, contra qué rival, qué se mide…"
                  style={{ ...inputStyle, minHeight: '70px', resize: 'vertical', fontSize: '0.9rem' }}
                />
              </div>

              <div>
                <label style={labelStyle}>Color del hilo</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {COLORES_TEMA.map(c => (
                    <button
                      key={c}
                      onClick={() => setModalTema({ ...modalTema, color: c })}
                      style={{ width: '34px', height: '34px', borderRadius: '50%', background: c, border: modalTema.color === c ? '3px solid var(--text)' : '1px solid var(--border)', cursor: 'pointer' }}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                {modalTema.id && (
                  <button aria-label="Eliminar" onClick={eliminarTema} style={{ background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', padding: '14px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}><Icono nombre="borrar" size="1.2em" relleno="propio" /></button>
                )}
                <button onClick={guardarTema} className="btn-action" style={{ flex: 1, padding: '14px', fontSize: '0.95rem', fontWeight: 900 }}>
                  <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GUARDAR TEMA
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mostrarModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: esMovil ? '10px' : '20px' }}>
          
          <div className="bento-card" style={{ background: 'var(--panel)', width: '100%', maxWidth: '950px', border: '2px solid var(--accent)', maxHeight: esMovil ? '90vh' : '95vh', overflowY: 'auto', WebkitOverflowScrolling: 'touch', display: 'flex', flexDirection: 'column', position: 'relative', padding: esMovil ? '15px' : '30px' }}>
            
            {/* HEADER DEL MODAL PRINCIPAL */}
            <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', marginBottom: '15px', borderBottom: '1px solid var(--border)', paddingBottom: '10px', alignItems: esMovil ? 'flex-start' : 'center', gap: esMovil ? '15px' : '0', position: 'relative' }}>
              <div style={{ paddingRight: esMovil ? '40px' : '0' }}>
                <h3 style={{ margin: 0, color: 'var(--accent)', textTransform: 'uppercase', fontSize: esMovil ? '1.1rem' : '1.3rem' }}>
                  <Icono nombre={modoModal === 'ver' ? 'ver' : (nuevaSesion.id ? 'editar' : 'agregar')} size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{modoModal === 'ver' ? 'Detalles de la Sesión' : (nuevaSesion.id ? 'Editar Sesión' : 'Planificar Nueva Sesión')} <br/>
                  <span style={{color: 'var(--text)', fontSize: '0.85rem'}}>{diaSeleccionado?.diaNombre} {diaSeleccionado?.numero}</span>
                </h3>
              </div>
              <div style={{ display: 'flex', gap: '10px', width: esMovil ? '100%' : 'auto', justifyContent: esMovil ? 'space-between' : 'flex-end', alignItems: 'center' }}>
                <div style={{display: 'flex', gap: '10px'}}>
                  {modoModal === 'ver' && (
                    <button onClick={() => setModoModal('editar')} style={{ background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.85rem', padding: '8px 15px', borderRadius: '4px', fontWeight: 'bold' }}>
                      <Icono nombre="editar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EDICIÓN
                    </button>
                  )}
                  {modoModal === 'editar' && (
                    <button onClick={(e) => eliminarSesion(nuevaSesion.id, e)} style={{ background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', cursor: 'pointer', fontSize: '0.85rem', padding: '8px 15px', borderRadius: '4px', fontWeight: 'bold' }}>
                      <Icono nombre="borrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ELIMINAR
                    </button>
                  )}
                </div>
                <button aria-label="Cerrar" onClick={() => setMostrarModal(false)} style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', width: '38px', height: '38px', borderRadius: '50%', cursor: 'pointer', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', position: esMovil ? 'absolute' : 'relative', top: esMovil ? '0' : 'auto', right: esMovil ? '0' : 'auto' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
              </div>
            </div>

            {/* CONTENIDO DEL MODAL: CONDICIONAL SEGÚN EL MODO */}
            {modoModal === 'ver' ? (
              // ==========================================
              // MODO VISTA (SÓLO LECTURA)
              // ==========================================
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', animation: 'fadeIn 0.2s' }}>
                
                {/* COLUMNA IZQUIERDA: INFO GENERAL */}
                <div style={{ flex: '1 1 100%', display: 'flex', flexDirection: 'column', gap: '15px', minWidth: 0 }}>
                  <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <h4 style={{ color: 'var(--accent)', margin: '0 0 10px 0', fontSize: '0.8rem', textTransform: 'uppercase' }}>Datos de la Sesión</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem' }}>
                      <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: 'var(--text-dim)'}}>Categoría:</span> <strong style={{color: 'var(--text)'}}>{nuevaSesion.categoria_equipo}</strong></div>
                      <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: 'var(--text-dim)'}}>Tipo:</span> <strong style={{color: 'var(--text)'}}>{nuevaSesion.tipo_sesion}</strong></div>
                      <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: 'var(--text-dim)'}}>Carga General:</span> <strong style={{color: nivelesCarga[nuevaSesion.nivel_carga]?.color || 'var(--text)'}}>{nuevaSesion.nivel_carga}</strong></div>
                    </div>
                    <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                      <span style={{color: 'var(--text-dim)', display: 'block', marginBottom: '5px', fontSize: '0.75rem'}}>Objetivo Principal:</span>
                      <strong style={{color: 'var(--text)', fontSize: '0.95rem'}}>{nuevaSesion.objetivo || 'Sin definir'}</strong>
                    </div>
                  </div>

                  {nuevaSesion.id && (
                    <NotasDe tipo="sesion" id={nuevaSesion.id} titulo="NOTAS DE ESTA SESIÓN" compacto
                      nombre={`${ddmm(nuevaSesion.fecha)}${nuevaSesion.objetivo ? ` · ${nuevaSesion.objetivo}` : ''}`} />
                  )}
                  
                  {nuevaSesion.bloque_fisico && (
                    <div style={{ background: '#f59e0b20', padding: '15px', borderRadius: '8px', border: '1px solid #f59e0b50' }}>
                      <button type="button" onClick={alternarFisico} aria-expanded={fisicoAbierto}
                        style={{ ...botonPlegarFisico, marginBottom: fisicoAbierto ? '10px' : 0 }}>
                        <span style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                          <Icono nombre="fisico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Bloque de Preparación Física
                        </span>
                        <Icono nombre={fisicoAbierto ? 'contraer' : 'expandir'} size="1.1em" />
                      </button>
                      {!fisicoAbierto && <ResumenFisico sesion={nuevaSesion} />}
                      {fisicoAbierto && (<>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem' }}>
                        <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: '#fcd34d'}}>Enfoque:</span> <strong style={{color: 'var(--text)', textAlign: 'right'}}>{nuevaSesion.enfoque_fisico}</strong></div>
                        <div style={{display: 'flex', justifyContent: 'space-between'}}><span style={{color: '#fcd34d'}}>Duración:</span> <strong style={{color: 'var(--text)'}}>{nuevaSesion.duracion_fisico} min</strong></div>
                      </div>

                      {(nuevaSesion.detalle_fisico || []).length > 0 && (
                        <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #f59e0b40', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {nuevaSesion.detalle_fisico.map((item, idx) => (
                            <div key={item.id || idx} style={{ background: 'rgba(0,0,0,0.35)', borderRadius: '6px', padding: '10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                                <span style={{ background: '#f59e0b', color: '#000', fontWeight: '900', fontSize: '0.7rem', minWidth: '20px', height: '20px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{idx + 1}</span>
                                <strong style={{ color: 'var(--text)', fontSize: '0.9rem' }}>{item.ejercicio || 'Ejercicio'}</strong>
                              </div>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {item.tipo && <span style={{ ...pillStyle, color: '#fcd34d', borderColor: '#f59e0b40' }}>{item.tipo}</span>}
                                {item.series && <span style={pillStyle}><Icono nombre="microciclo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{item.series} series</span>}
                                {item.reps && <span style={pillStyle}><Icono nombre="numero" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{item.reps}</span>}
                                {item.peso && <span style={pillStyle}><Icono nombre="pesas" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{item.peso}</span>}
                                {item.pausa && <span style={pillStyle}><Icono nombre="pausa" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{item.pausa}</span>}
                              </div>
                              {item.notas && <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', marginTop: '6px', fontStyle: 'italic' }}><Icono nombre="nota" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{item.notas}</div>}
                            </div>
                          ))}
                        </div>
                      )}
                      </>)}
                    </div>
                  )}

                  {nuevaSesion.comentarios && (
                    <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                      <h4 style={{ color: 'var(--text-dim)', margin: '0 0 10px 0', fontSize: '0.8rem', textTransform: 'uppercase' }}>Comentarios / Novedades</h4>
                      <p style={{ color: 'var(--text-dim)', fontSize: '0.9rem', lineHeight: '1.5', margin: 0, whiteSpace: 'pre-wrap' }}>{nuevaSesion.comentarios}</p>
                    </div>
                  )}
                </div>

                {/* COLUMNA DERECHA: TAREAS (VISOR) */}
                <div style={{ flex: '1 1 100%', display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 'bold', display: 'block' }}>TAREAS ASIGNADAS</span>
                      <span style={{ fontSize: '1.4rem', color: 'var(--accent)', fontWeight: '900' }}>{nuevaSesion.tareas_ids?.length || 0}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 'bold', display: 'block' }}>TIEMPO TOTAL</span>
                      <span style={{ fontSize: '1.4rem', color: 'var(--text)', fontWeight: '900' }}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tiempoTotalSesion}'</span>
                    </div>
                  </div>

                  <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', flex: 1, padding: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {(!nuevaSesion.tareas_ids || nuevaSesion.tareas_ids.length === 0) && (
                      <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem', textAlign: 'center', padding: '20px 0' }}>No hay tareas asignadas.</span>
                    )}
                    
                    {tareasOrdenadas.map((t, idx) => {
                      return (
                        <div 
                          key={t.id} 
                          onClick={() => setTareaSeleccionadaDetalle(t)} 
                          style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px', borderRadius: '6px', cursor: 'pointer', transition: '0.2s', background: 'var(--panel)', border: '1px solid var(--border)' }}
                        >
                          <span style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'var(--accent)', color: '#000', fontSize: '0.75rem', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{idx + 1}</span>
                          <div style={{ width: '55px', height: '42px', borderRadius: '4px', background: 'var(--bg)', border: '1px solid var(--border)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {t.video_mp4_url ? (
                              <PortadaVideo grafico={t.url_grafico} icono={getIconoTarea(t)} chico />
                            ) : t.url_grafico ? (
                              <img src={t.url_grafico} alt="Gráfico" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <span style={{ fontSize: '1.2rem', color: 'var(--text-dim)' }}><Icono nombre={getIconoTarea(t)} size="1em" relleno="propio" /></span>
                            )}
                          </div>
                          <div style={{ flex: 1, overflow: 'hidden' }}>
                            <span style={{ display: 'block', fontSize: '0.9rem', color: 'var(--text)', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.titulo}</span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                              <span style={{ fontSize: '0.65rem', color: 'var(--accent)', fontWeight: 'bold', textTransform: 'uppercase' }}>{t.categoria_ejercicio}</span>
                              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}>• <Icono nombre="cronometro" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />{t.duracion_estimada}'</span>
                            </div>
                          </div>
                          <div style={{ color: 'var(--accent)', fontSize: '1.2rem', paddingRight: '5px', display: 'flex' }}><Icono nombre="ver" size="1em" /></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

            ) : (

              // ==========================================
              // MODO CREACIÓN / EDICIÓN
              // ==========================================
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
                  {/* COLUMNA IZQUIERDA: DATOS GENERALES Y PF */}
                  <div style={{ flex: '1 1 100%', display: 'flex', flexDirection: 'column', gap: '15px', minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '12px', flexDirection: esMovil ? 'column' : 'row' }}>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>Fecha</label>
                        <input 
                          type="date" 
                          value={nuevaSesion.fecha || ''} 
                          onChange={e => setNuevaSesion({...nuevaSesion, fecha: e.target.value})} 
                          style={inputStyle} 
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>Categoría</label>
                        <select value={nuevaSesion.categoria_equipo} onChange={e => setNuevaSesion({...nuevaSesion, categoria_equipo: e.target.value})} style={inputStyle}>
                          {categoriasMostrar.length === 0 && <option value="Primera">Primera</option>}
                          {categoriasMostrar.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>Tipo de Sesión</label>
                        <select value={nuevaSesion.tipo_sesion} onChange={e => setNuevaSesion({...nuevaSesion, tipo_sesion: e.target.value})} style={inputStyle}>
                          <option value="Entrenamiento">Entrenamiento</option>
                          <option value="Gimnasio">Gimnasio</option>
                          <option value="Amistoso">Amistoso (No Oficial)</option>
                          <option value="Descanso">Sesión Especial</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle}>Objetivo Principal Táctico/Técnico</label>
                      <input type="text" value={nuevaSesion.objetivo} onChange={e => setNuevaSesion({...nuevaSesion, objetivo: e.target.value})} style={inputStyle} placeholder="Ej: Transiciones Ofensivas y Superioridad 3v2" />
                    </div>

                    <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                      <label style={labelStyle}>Carga Subjetiva Esperada (RPE)</label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                        {Object.entries(nivelesCarga).map(([key, val]) => (
                          <button
                            key={key}
                            onClick={() => setNuevaSesion({...nuevaSesion, nivel_carga: key})}
                            style={{
                              flex: '1 1 auto', padding: '10px 5px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.7rem', fontWeight: '900', textTransform: 'uppercase', minHeight: '40px',
                              background: nuevaSesion.nivel_carga === key ? val.color : 'var(--panel)',
                              color: nuevaSesion.nivel_carga === key ? '#000' : 'var(--text-dim)',
                              transition: '0.2s'
                            }}
                          >
                            {val.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* SECCIÓN PREPARADOR FÍSICO */}
                    <div style={{ background: 'rgba(245, 158, 11, 0.05)', padding: '15px', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.4)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: nuevaSesion.bloque_fisico && fisicoAbierto ? '15px' : '0' }}>
                        {nuevaSesion.bloque_fisico ? (
                          <button type="button" onClick={alternarFisico} aria-expanded={fisicoAbierto}
                            style={{ ...botonPlegarFisico, flex: 1, width: 'auto', fontSize: '0.75rem' }}>
                            <span style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                              <Icono nombre="fisico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />BLOQUE FÍSICO
                            </span>
                            <Icono nombre={fisicoAbierto ? 'contraer' : 'expandir'} size="1.1em" />
                          </button>
                        ) : (
                          <label style={{ ...labelStyle, color: '#f59e0b', margin: 0, fontSize: '0.75rem' }}><Icono nombre="fisico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />BLOQUE FÍSICO</label>
                        )}
                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '5px' }}>
                          <input 
                            type="checkbox" 
                            checked={nuevaSesion.bloque_fisico} 
                            onChange={(e) => {
                              setNuevaSesion({...nuevaSesion, bloque_fisico: e.target.checked});
                              // Recién incluido está vacío: se abre para cargarlo aunque se haya dejado plegado.
                              if (e.target.checked && !fisicoAbierto) alternarFisico();
                            }} 
                            style={{ marginRight: '8px', accentColor: '#f59e0b', width: '18px', height: '18px' }}
                          />
                          <span style={{ fontSize: '0.8rem', color: 'var(--text)', fontWeight: 'bold' }}>Incluir</span>
                        </label>
                      </div>

                      {nuevaSesion.bloque_fisico && !fisicoAbierto && <ResumenFisico sesion={nuevaSesion} />}

                      {nuevaSesion.bloque_fisico && fisicoAbierto && (
                        <div style={{ animation: 'fadeIn 0.3s' }}>
                          {/* Cabecera: enfoque general + duración total */}
                          <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: '12px' }}>
                            <div style={{ flex: 2 }}>
                              <label style={{...labelStyle, color: '#fcd34d'}}>Enfoque General del Bloque</label>
                              <select value={nuevaSesion.enfoque_fisico} onChange={e => setNuevaSesion({...nuevaSesion, enfoque_fisico: e.target.value})} style={{...inputStyle, borderColor: '#f59e0b80', fontSize: '0.85rem'}}>
                                <option value="Activación / Core / Prevención">Activación / Prevención</option>
                                <option value="Fuerza Máxima / Estructural">Fuerza Máxima / Estructural</option>
                                <option value="Potencia / Pliometría">Potencia / Pliometría</option>
                                <option value="RSA (Repeated Sprint Ability)">RSA (Sprints Repetidos)</option>
                                <option value="Velocidad y Agilidad (COD)">Velocidad / Agilidad / COD</option>
                                <option value="Resistencia Intermitente">Resistencia Intermitente</option>
                                <option value="Recuperación Activa">Recuperación Activa</option>
                              </select>
                            </div>
                            <div style={{ flex: 1 }}>
                              <label style={{...labelStyle, color: '#fcd34d'}}>Duración Total (min)</label>
                              <input type="number" placeholder="Ej: 20" value={nuevaSesion.duracion_fisico} onChange={e => setNuevaSesion({...nuevaSesion, duracion_fisico: e.target.value})} style={{...inputStyle, borderColor: '#f59e0b80', textAlign: 'center'}} />
                            </div>
                          </div>

                          {/* Detalle de ejercicios */}
                          <div style={{ marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {(nuevaSesion.detalle_fisico || []).length === 0 && (
                              <span style={{ color: '#8a6d3b', fontSize: '0.78rem', fontStyle: 'italic' }}>
                                Agregá los ejercicios del bloque (tipo, series, reps, peso, pausa...).
                              </span>
                            )}

                            {(nuevaSesion.detalle_fisico || []).map((item, idx) => (
                              <div key={item.id} style={{ background: 'var(--panel)', border: '1px solid #f59e0b40', borderRadius: '8px', padding: '12px', borderLeft: '3px solid #f59e0b' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                                  <span style={{ background: '#f59e0b', color: '#000', fontWeight: '900', fontSize: '0.75rem', width: '22px', height: '22px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{idx + 1}</span>
                                  <input
                                    type="text"
                                    placeholder="Ejercicio (ej: Sentadilla, Sprint 20m, Plancha...)"
                                    value={item.ejercicio}
                                    onChange={e => actualizarItemFisico(item.id, 'ejercicio', e.target.value)}
                                    style={{ ...inputStyle, flex: 1, minHeight: '38px', padding: '8px 10px', fontSize: '0.85rem', fontWeight: 'bold' }}
                                  />
                                  <button aria-label="Eliminar" onClick={() => eliminarItemFisico(item.id)} style={{ background: '#3a1212', border: '1px solid #7f1d1d', color: '#ef4444', width: '34px', height: '34px', borderRadius: '6px', cursor: 'pointer', flexShrink: 0, fontSize: '0.9rem' }}><Icono nombre="borrar" size="1.2em" relleno="propio" /></button>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: esMovil ? '1fr 1fr' : 'repeat(5, 1fr)', gap: '8px' }}>
                                  <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '4px' }}>Tipo</label>
                                    <select value={item.tipo} onChange={e => actualizarItemFisico(item.id, 'tipo', e.target.value)} style={{ ...inputStyle, minHeight: '36px', padding: '6px', fontSize: '0.72rem' }}>
                                      {ENFOQUES_FISICOS.map(op => <option key={op} value={op}>{op}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '4px' }}>Series</label>
                                    <input type="text" placeholder="4" value={item.series} onChange={e => actualizarItemFisico(item.id, 'series', e.target.value)} style={{ ...inputStyle, minHeight: '36px', padding: '6px', fontSize: '0.8rem', textAlign: 'center' }} />
                                  </div>
                                  <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '4px' }}>Reps / Tiempo</label>
                                    <input type="text" placeholder="8 / 20s" value={item.reps} onChange={e => actualizarItemFisico(item.id, 'reps', e.target.value)} style={{ ...inputStyle, minHeight: '36px', padding: '6px', fontSize: '0.8rem', textAlign: 'center' }} />
                                  </div>
                                  <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '4px' }}>Peso / Carga</label>
                                    <input type="text" placeholder="60kg / 80%" value={item.peso} onChange={e => actualizarItemFisico(item.id, 'peso', e.target.value)} style={{ ...inputStyle, minHeight: '36px', padding: '6px', fontSize: '0.8rem', textAlign: 'center' }} />
                                  </div>
                                  <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '4px' }}>Pausa</label>
                                    <input type="text" placeholder="90s" value={item.pausa} onChange={e => actualizarItemFisico(item.id, 'pausa', e.target.value)} style={{ ...inputStyle, minHeight: '36px', padding: '6px', fontSize: '0.8rem', textAlign: 'center' }} />
                                  </div>
                                </div>

                                <input
                                  type="text"
                                  placeholder="Notas / técnica (opcional)"
                                  value={item.notas}
                                  onChange={e => actualizarItemFisico(item.id, 'notas', e.target.value)}
                                  style={{ ...inputStyle, minHeight: '34px', padding: '7px 10px', fontSize: '0.78rem', marginTop: '8px', fontStyle: 'italic' }}
                                />
                              </div>
                            ))}

                            <button
                              onClick={agregarItemFisico}
                              style={{ background: 'transparent', border: '1px dashed #f59e0b', color: '#f59e0b', padding: '12px', borderRadius: '6px', fontSize: '0.82rem', fontWeight: 'bold', cursor: 'pointer', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                            >
                              <span style={{ fontSize: '1.1rem' }}><Icono nombre="agregar" size="1.2em" relleno="propio" /></span> Agregar Ejercicio Físico
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={labelStyle}>Comentarios / Novedades</label>
                      <textarea 
                        value={nuevaSesion.comentarios} 
                        onChange={e => setNuevaSesion({...nuevaSesion, comentarios: e.target.value})} 
                        style={{ ...inputStyle, minHeight: '80px', resize: 'vertical', fontSize: '0.9rem' }} 
                        placeholder="Ej: Faltó Martínez. Rodríguez entrenó diferenciado."
                      />
                    </div>
                  </div>

                  {/* COLUMNA DERECHA: TAREAS EN CANCHA */}
                  <div style={{ flex: '1 1 100%', display: 'flex', flexDirection: 'column', gap: '15px', minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--panel)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                      <div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 'bold', display: 'block' }}>TAREAS SELECCIONADAS</span>
                        <span style={{ fontSize: '1.4rem', color: 'var(--accent)', fontWeight: '900' }}>{nuevaSesion.tareas_ids?.length || 0}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 'bold', display: 'block' }}>TIEMPO TOTAL</span>
                        <span style={{ fontSize: '1.4rem', color: 'var(--text)', fontWeight: '900' }}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tiempoTotalSesion}' min</span>
                      </div>
                    </div>
                    
                    {/* ORDEN MANUAL DE LAS TAREAS DE LA SESIÓN */}
                    {tareasOrdenadas.length > 0 && (
                      <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <span style={{ fontSize: '0.6rem', color: 'var(--accent)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Orden de la sesión · {esMovil ? 'usá las flechas o escribí el número' : 'arrastrá, usá las flechas o escribí el número'}
                        </span>

                        {tareasOrdenadas.map((t, idx) => (
                          <div
                            key={t.id}
                            draggable={!esMovil}
                            onDragStart={() => setTareaArrastrada(t.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => soltarSobreTarea(t.id)}
                            onDragEnd={() => setTareaArrastrada(null)}
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px', borderRadius: '6px', background: 'var(--panel)', border: tareaArrastrada === t.id ? '1px dashed var(--accent)' : '1px solid var(--border)', opacity: tareaArrastrada === t.id ? 0.5 : 1, cursor: esMovil ? 'default' : 'grab' }}
                          >
                            <input
                              type="number"
                              min="1"
                              max={tareasOrdenadas.length}
                              value={idx + 1}
                              onChange={(e) => cambiarPosicionTarea(t.id, e.target.value)}
                              title="Posición dentro de la sesión"
                              style={{ width: '46px', textAlign: 'center', padding: '6px 4px', background: 'var(--bg)', border: '1px solid var(--accent)', borderRadius: '6px', color: 'var(--accent)', fontWeight: 900, fontSize: '0.85rem', minHeight: '36px', outline: 'none', flexShrink: 0 }}
                            />
                            <div style={{ flex: 1, overflow: 'hidden' }}>
                              <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 'bold', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><Icono nombre={getIconoTarea(t)} size="1em" relleno="propio" /> {t.titulo}</span>
                              <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)' }}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{t.duracion_estimada}'{t.fase_juego ? ` • ${t.fase_juego}` : ''}</span>
                            </div>
                            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                              <button onClick={() => moverTarea(t.id, -1)} disabled={idx === 0} title="Subir" style={{ ...btnOrdenStyle, opacity: idx === 0 ? 0.25 : 1, cursor: idx === 0 ? 'default' : 'pointer' }}><Icono nombre="contraer" size="1em" /></button>
                              <button onClick={() => moverTarea(t.id, 1)} disabled={idx === tareasOrdenadas.length - 1} title="Bajar" style={{ ...btnOrdenStyle, opacity: idx === tareasOrdenadas.length - 1 ? 0.25 : 1, cursor: idx === tareasOrdenadas.length - 1 ? 'default' : 'pointer' }}><Icono nombre="expandir" size="1em" /></button>
                              <button onClick={() => toggleTarea(t.id)} title="Quitar de la sesión" style={{ ...btnOrdenStyle, color: '#ef4444', borderColor: '#ef444455' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <button 
                      onClick={irACreadorYGuardarBorrador} 
                      style={{ background: 'transparent', border: '1px dashed var(--accent)', color: 'var(--accent)', padding: '15px', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                    >
                      <span style={{fontSize: '1.2rem'}}><Icono nombre="agregar" size="1.2em" relleno="propio" /></span> Crear Nueva Tarea y Volver
                    </button>

                    <FiltrosTareas valores={filtrosTarea} onCambiar={setFiltrosTarea} compacto={esMovil} />

                    {/* TOGGLE: solo tareas recomendadas para la categoría de la sesión */}
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-dim)', padding: '2px 0' }}>
                      <input
                        type="checkbox"
                        checked={soloRecomendadas}
                        onChange={(e) => setSoloRecomendadas(e.target.checked)}
                        style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
                      />
                      Mostrar solo las recomendadas para <strong style={{ color: 'var(--text)' }}>{nuevaSesion.categoria_equipo}</strong>
                    </label>

                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', margin: '0 0 6px' }}>Tocá una tarea para ver de qué se trata · con <b style={{ color: 'var(--accent)' }}>+</b> la agregás a la sesión.</div>
                    <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', flex: 1, minHeight: esMovil ? '300px' : '400px', maxHeight: '500px', overflowY: 'auto', WebkitOverflowScrolling: 'touch', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {tareasFiltradas.length === 0 && <span style={{ color: 'var(--text-dim)', fontSize: '0.85rem', textAlign: 'center', marginTop: '30px' }}>No se encontraron tareas.</span>}
                      
                      {tareasFiltradas.map(t => {
                        const isSelected = nuevaSesion.tareas_ids?.includes(t.id);
                        const recomendadaExacta = t.categoria_recomendada && t.categoria_recomendada !== 'Todas' && t.categoria_recomendada === nuevaSesion.categoria_equipo;
                        return (
                          /* Tocar la tarea abre su detalle (de qué se trata); el botón
                             redondo de la derecha la agrega o la saca de la sesión. */
                          <div key={t.id} role="button" tabIndex={0} onClick={() => setTareaSeleccionadaDetalle(t)}
                            onKeyDown={(e) => { if (e.key === 'Enter') setTareaSeleccionadaDetalle(t); }}
                            title="Ver de qué se trata"
                            style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', borderRadius: '6px', cursor: 'pointer', transition: '0.2s', background: isSelected ? 'rgba(0, 255, 136, 0.1)' : 'var(--panel)', border: isSelected ? '1px solid var(--accent)' : '1px solid var(--border)' }}>
                            <div style={{ width: '50px', height: '38px', borderRadius: '4px', background: 'var(--bg)', border: '1px solid var(--border)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {t.video_mp4_url ? (
                                <PortadaVideo grafico={t.url_grafico} icono={getIconoTarea(t)} chico />
                              ) : t.url_grafico ? (
                                <img src={t.url_grafico} alt="Gráfico" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                <span style={{ fontSize: '1.2rem', color: 'var(--text-dim)' }}><Icono nombre={getIconoTarea(t)} size="1em" relleno="propio" /></span>
                              )}
                            </div>
                            <div style={{ flex: 1, overflow: 'hidden' }}>
                              <span style={{ display: 'block', fontSize: '0.85rem', color: isSelected ? 'var(--text)' : 'var(--text-dim)', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.titulo}</span>
                              {resumenTarea(t) && <span style={resumenTareaStyle}>{resumenTarea(t)}</span>}
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                                {etiquetaFase(t) && <span style={{ ...pillStyle, color: colorFase(leerFase(t).fase), borderColor: '#2a4a3a' }}>{etiquetaFase(t)}</span>}
                                {t.formato_tarea && <span style={{ ...pillStyle, color: '#22d3ee', borderColor: '#0e7490' }}>{etiquetaFormato(t.formato_tarea)}</span>}
                                <span style={pillStyle}><Icono nombre="cronometro" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{t.duracion_estimada}'</span>
                                <span style={pillStyle}><Icono nombre="rayo" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{t.intensidad_rpe}/10</span>
                                {recomendadaExacta && <span style={{ ...pillStyle, color: '#facc15', borderColor: '#ca8a0455', background: '#facc1515' }}><Icono nombre="diana" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{t.categoria_recomendada}</span>}
                              </div>
                            </div>
                            <span aria-hidden="true" style={{ color: 'var(--text-dim)', flexShrink: 0, display: 'flex' }}><Icono nombre="ver" size="1.1em" relleno="propio" /></span>
                            <button type="button" onClick={(e) => { e.stopPropagation(); toggleTarea(t.id); }}
                              aria-label={isSelected ? `Sacar "${t.titulo}" de la sesión` : `Agregar "${t.titulo}" a la sesión`}
                              title={isSelected ? 'Sacar de la sesión' : 'Agregar a la sesión'}
                              style={{ width: '40px', height: '40px', borderRadius: '50%', border: '2px solid', borderColor: isSelected ? 'var(--accent)' : 'var(--border)', background: isSelected ? 'var(--accent)' : 'transparent', color: isSelected ? '#000' : 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer', padding: 0 }}>
                              <Icono nombre={isSelected ? 'listo' : 'agregar'} size="1.2em" relleno="propio" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '20px', borderTop: '1px solid var(--border)', paddingTop: '20px' }}>
                  <button onClick={guardarSesion} className="btn-action" style={{ width: '100%', padding: '15px', fontSize: '1rem', fontWeight: '900' }}>
                    <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{nuevaSesion.id ? 'GUARDAR CAMBIOS' : 'PLANIFICAR SESIÓN'}
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL SECUNDARIO INDEPENDIENTE: VISOR DE DETALLES DE TAREA */}
      {/* ========================================================= */}
      {tareaSeleccionadaDetalle && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.95)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: esMovil ? '0' : '20px' }}>
          
          <div className="bento-card" style={{ background: 'var(--panel)', width: '100%', maxWidth: '950px', height: esMovil ? '100%' : 'auto', maxHeight: esMovil ? '100%' : '95vh', border: esMovil ? 'none' : '2px solid var(--accent)', display: 'flex', flexDirection: 'column', overflowY: 'auto', WebkitOverflowScrolling: 'touch', animation: 'fadeIn 0.2s', borderRadius: esMovil ? '0' : '12px', position: 'relative' }}>
            
            {/* HEADER DE LA TAREA */}
            <div style={{ padding: esMovil ? '15px' : '20px', background: 'linear-gradient(135deg, #1f2937 0%, #111827 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border)', position: 'relative', flexShrink: 0 }}>
              <div style={{ flex: 1, paddingRight: '40px' }}>
                <span style={{ fontSize: '0.65rem', fontWeight: 'bold', color: 'var(--text)', background: 'rgba(0,0,0,0.5)', padding: '4px 8px', borderRadius: '4px', textTransform: 'uppercase', display: 'inline-block', marginBottom: '8px' }}>
                  {tareaSeleccionadaDetalle.categoria_ejercicio}{etiquetaFase(tareaSeleccionadaDetalle) ? ` • ${etiquetaFase(tareaSeleccionadaDetalle)}` : ''}{tareaSeleccionadaDetalle.formato_tarea ? ` • ${etiquetaFormato(tareaSeleccionadaDetalle.formato_tarea)}` : ''}
                </span>
                <h2 style={{ margin: '0 0 5px 0', color: 'var(--text)', fontSize: esMovil ? '1.2rem' : '1.8rem', textTransform: 'uppercase', fontWeight: '900', lineHeight: 1.2 }}>
                  {tareaSeleccionadaDetalle.titulo}
                </h2>
                <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem', fontWeight: 'bold', display: 'block', marginTop: '5px' }}>{tareaSeleccionadaDetalle.objetivo_principal}</span>
              </div>
              {/* BOTÓN CERRAR FIJO ARRIBA A LA DERECHA */}
              <button aria-label="Cerrar" onClick={() => setTareaSeleccionadaDetalle(null)} style={{ position: 'absolute', top: esMovil ? '10px' : '15px', right: esMovil ? '10px' : '15px', background: 'rgba(0,0,0,0.7)', border: '1px solid #444', color: 'var(--text)', width: '38px', height: '38px', borderRadius: '50%', fontSize: '1.2rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 20 }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', padding: esMovil ? '15px' : '20px' }}>
              {/* VISUAL Y MULTIMEDIA */}
              <div style={{ flex: '1 1 100%', padding: esMovil ? '0 0 15px 0' : '10px', borderRight: esMovil ? 'none' : '1px solid var(--border)', borderBottom: esMovil ? '1px solid var(--border)' : 'none', minWidth: '0' }}>
                
                {/* 🛡️ CONTENEDOR RELATIVO PARA ENCAPSULAR AL CANVAS ABSOLUTO (LÓGICA BANCOTAREAS) */}
                <div style={{ background: 'var(--bg)', borderRadius: '12px', border: '1px solid var(--border)', overflow: 'hidden', width: '100%', aspectRatio: '16/9', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  
                  {tareaSeleccionadaDetalle.categoria_ejercicio === 'Físico' && tareaSeleccionadaDetalle.editor_data?.tipo === 'rutina_fisica' ? (
                    <RenderRutinaFisica data={tareaSeleccionadaDetalle.editor_data} />
                  ) : tareaSeleccionadaDetalle.video_mp4_url ? (
                    <video src={tareaSeleccionadaDetalle.video_mp4_url} autoPlay loop muted playsInline controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  ) : tareaSeleccionadaDetalle.editor_data?.frames?.length > 0 ? (
                    <ReproductorLoop editorData={tareaSeleccionadaDetalle.editor_data} />
                  ) : tareaSeleccionadaDetalle.url_grafico ? (
                    <img src={tareaSeleccionadaDetalle.url_grafico} alt="Gráfico" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  ) : (
                    <span style={{ color: 'var(--text-dim)', fontSize: '4rem' }}><Icono nombre={getIconoTarea(tareaSeleccionadaDetalle)} size="1em" relleno="propio" /></span>
                  )}

                </div>
                
                {tareaSeleccionadaDetalle.video_url && (
                  <div style={{ marginTop: '15px' }}>
                    <a href={tareaSeleccionadaDetalle.video_url} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#2563eb', color: '#ffffff', textAlign: 'center', padding: '15px', borderRadius: '8px', textDecoration: 'none', fontWeight: 'bold', fontSize: '0.95rem' }}>
                      <Icono nombre="reproducir" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VER VIDEO DE REFERENCIA
                    </a>
                  </div>
                )}
              </div>

              {/* BLOQUE DE DATOS Y REGLAS */}
              <div style={{ flex: '1 1 100%', padding: esMovil ? '15px 0 0 0' : '10px', display: 'flex', flexDirection: 'column', gap: '15px', minWidth: '0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div style={{ background: 'var(--panel)', padding: '12px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border)' }}>
                    <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>DURACIÓN</span>
                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: 'var(--text)' }}>{tareaSeleccionadaDetalle.duracion_estimada}'</span>
                  </div>
                  <div style={{ background: 'var(--panel)', padding: '12px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border)' }}>
                    <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>RPE (INTENSIDAD)</span>
                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: tareaSeleccionadaDetalle.intensidad_rpe > 7 ? '#ef4444' : '#eab308' }}>{tareaSeleccionadaDetalle.intensidad_rpe}/10</span>
                  </div>
                  <div style={{ background: 'var(--panel)', padding: '12px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border)' }}>
                    <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>CARGA (UC)</span>
                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: 'var(--accent)' }}>{(tareaSeleccionadaDetalle.duracion_estimada || 0) * (tareaSeleccionadaDetalle.intensidad_rpe || 0)}</span>
                  </div>
                  <div style={{ background: 'var(--panel)', padding: '12px', borderRadius: '8px', textAlign: 'center', border: '1px solid var(--border)' }}>
                    <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold' }}>JUGADORES</span>
                    <span style={{ fontSize: '1.1rem', fontWeight: '900', color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tareaSeleccionadaDetalle.jugadores_involucrados}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <h4 style={{ margin: '0 0 8px 0', color: 'var(--accent)', textTransform: 'uppercase', fontSize: '0.8rem' }}>Reglas y Desarrollo:</h4>
                  <div style={{ background: 'var(--bg)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border)', color: 'var(--text-dim)', fontSize: '0.9rem', lineHeight: '1.6', whiteSpace: 'pre-wrap', flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
                    {tareaSeleccionadaDetalle.descripcion || "Sin descripción detallada."}
                  </div>
                </div>
              </div>
            </div>

            {/* Desde el editor de la sesión: agregarla o sacarla sin volver a la lista. */}
            {mostrarModal && modoModal !== 'ver' && (() => {
              const enSesion = nuevaSesion.tareas_ids?.includes(tareaSeleccionadaDetalle.id);
              return (
                <div style={{ position: 'sticky', bottom: 0, display: 'flex', gap: '10px', padding: esMovil ? '12px 15px calc(12px + env(safe-area-inset-bottom))' : '15px 20px', background: 'var(--panel)', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
                  <button type="button" onClick={() => setTareaSeleccionadaDetalle(null)} style={{ flex: '0 0 auto', padding: '14px 18px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', fontWeight: 'bold', cursor: 'pointer' }}>
                    VOLVER
                  </button>
                  <button type="button" className={enSesion ? undefined : 'btn-action'}
                    onClick={() => { toggleTarea(tareaSeleccionadaDetalle.id); setTareaSeleccionadaDetalle(null); }}
                    style={{ flex: 1, padding: '14px', fontWeight: '900', borderRadius: '8px', cursor: 'pointer', ...(enSesion ? { background: 'transparent', border: '1px solid #ef4444', color: '#ef4444' } : {}) }}>
                    <Icono nombre={enSesion ? 'borrar' : 'agregar'} size="1.1em" relleno="propio" style={{ marginRight: 6 }} />
                    {enSesion ? 'SACAR DE LA SESIÓN' : 'AGREGAR A LA SESIÓN'}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      </>)}

    </div>
  );
};

const toggleBtn = { padding: '10px 15px', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold', transition: '0.2s', flex: 1 };
const navBtn = { background: 'var(--panel)', border: 'none', color: 'var(--text)', width: '40px', height: '40px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' };
const labelStyle = { display: 'block', fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '8px' };
/* Mismos valores que la clase .campo de App.css. Se mantiene como objeto
   porque hay treinta usos que le agregan cosas con spread. */
const inputStyle = { width: '100%', minHeight: '44px', padding: '11px 12px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--text)', fontSize: '0.9rem', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' };
// Una línea para saber de qué se trata la tarea sin abrirla: el objetivo, o el principio de la descripción.
const resumenTarea = (t) => String(t.objetivo_principal || t.descripcion || '').replace(/\s+/g, ' ').trim();
const resumenTareaStyle = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: '0.72rem', color: 'var(--text-dim)', lineHeight: 1.35, marginTop: '2px' };
const pillStyle = { fontSize: '0.65rem', background: 'var(--panel)', color: 'var(--text-dim)', padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--border)' };

// Cabecera del bloque físico: toda la fila pliega y despliega el bloque.
const botonPlegarFisico = {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', width: '100%',
  background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left',
  color: '#f59e0b', fontSize: '0.8rem', fontWeight: 'bold', textTransform: 'uppercase',
};

// Lo que se ve con el bloque físico plegado: una línea para saber que está.
function ResumenFisico({ sesion }) {
  const cantidad = (sesion.detalle_fisico || []).length;
  const partes = [
    sesion.enfoque_fisico,
    sesion.duracion_fisico ? `${sesion.duracion_fisico} min` : null,
    cantidad ? `${cantidad} ejercicio${cantidad > 1 ? 's' : ''}` : null,
  ].filter(Boolean);
  return (
    <div style={{ marginTop: '8px', fontSize: '0.8rem', color: '#fcd34d' }}>
      {partes.length ? partes.join(' · ') : 'Sin detalle cargado'}
    </div>
  );
}
const btnOrdenStyle = { width: '30px', height: '30px', borderRadius: '6px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: '0.75rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 };
const chipStyle = { fontSize: '0.7rem', fontWeight: 'bold', padding: '6px 10px', borderRadius: '20px', border: '1px solid var(--border)', cursor: 'pointer', whiteSpace: 'nowrap', transition: '0.15s' };

export default PlanificadorSemanal;