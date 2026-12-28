/**
 * CreadorTareas.jsx — v3.5 Pro (Categorías Recomendadas + Carga MP4 Nativa)
 * Motor táctico: FutsalBoard canvas (nativo, sin react-konva)
 */

import { useVolver } from '../utils/useVolver';
import { useState, useRef, useEffect, useReducer, useCallback, useMemo } from 'react'
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { useEsMovil } from '../utils/useEsMovil'
import { supabase } from '../supabase'
import { useLocation, useNavigate } from 'react-router-dom'
import { trayectosEntre, tiradorEn, puntoEnTrayecto, bowDesdeTirador } from '../utils/trayectoria'
/* El motor de dibujo vive en src/tactica/pizarra.js: lo comparten este
   editor, el Banco de Tareas y el Libro Táctico. */
import {
  PITCH_VARIANTS, TEAM_COLORS, ARROW_STYLES, MATERIAL_LABELS,
  BASE_W, getBaseH, renderBoard, hitEl, hitArrow, getDPR, uid, PITCH_CFG_DEFAULT,
  convertOldEl, convertOldLine,
} from '../tactica/pizarra'
import { FORMACIONES, CLAVES_FORMACION, elementosDeFormacion } from '../tactica/formaciones'
import { imantar, dibujarGuias, esAlineable } from '../tactica/alineacion'
import { useToast } from '../components/ToastContext'
import { useAuth } from '../context/AuthContext' 
import { NATURALEZAS, FASES, FORMATOS, subfasesDe } from '../utils/taxonomiaTareas';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';


const INIT_BOARD = { elements:[], arrows:[], selected:null, history:[] }

function boardReducer(state, action) {
  const save = (s) => ({ ...s, history:[...s.history, {elements:JSON.parse(JSON.stringify(s.elements)),arrows:JSON.parse(JSON.stringify(s.arrows))}].slice(-50) })
  switch(action.type) {
    case 'ADD_EL':    { const s=save(state); return {...s, elements:[...s.elements, action.el]} }
    case 'ADD_ARR':   { const s=save(state); return {...s, arrows:[...s.arrows, action.arr]} }
    case 'MOVE_EL':   return {...state, elements:state.elements.map(e=>e.id===action.id?{...e,x:action.x,y:action.y}:e)}
    case 'SELECT':    return {...state, selected:action.sel}
    case 'UPDATE_SEL':{
      const { type, id, isArrow, ...patch } = action; 
      return isArrow 
        ? {...state, arrows: state.arrows.map(a => a.id === id ? {...a, ...patch} : a)} 
        : {...state, elements: state.elements.map(e => e.id === id ? {...e, ...patch} : e)} 
    }
    case 'DEL_SEL':   { if(!state.selected)return state; const s=save(state); const{id,isArrow}=s.selected; return {...s,elements:isArrow?s.elements:s.elements.filter(e=>e.id!==id),arrows:isArrow?s.arrows.filter(a=>a.id!==id):s.arrows,selected:null} }
    /* Duplicar: la copia aparece corrida para que se vea que son dos, y
       queda seleccionada para moverla de una. Sin `bow`: la copia no hereda
       el recorrido del original. */
    case 'ADD_VARIOS': { const s=save(state); return {...s, elements:[...s.elements, ...action.els]} }
    case 'DUP_SEL': {
      if(!state.selected||state.selected.isArrow) return state
      const orig=state.elements.find(e=>e.id===state.selected.id); if(!orig) return state
      const s=save(state)
      const copia={...orig, id:action.id, x:orig.x+26, y:orig.y+26}
      delete copia.bow
      if(copia.label && /^\d+$/.test(copia.label)){
        const usados=new Set(s.elements.filter(e=>e.type===orig.type).map(e=>e.label))
        let n=Number(copia.label)+1
        while(usados.has(String(n))) n++
        copia.label=String(n)
      }
      return {...s, elements:[...s.elements, copia], selected:{id:copia.id,isArrow:false}}
    }
    /* Espejar: la misma jugada por la otra punta. En futsal media pizarra se
       repite de los dos lados, y rehacerla ficha por ficha es media hora. */
    case 'MIRROR': {
      const s=save(state)
      const W=action.ancho, H=action.alto
      const ejeX=(v)=>W-v, ejeY=(v)=>H-v
      const vert=action.eje==='vertical'
      const pt=(x,y)=>vert?{x,y:ejeY(y)}:{x:ejeX(x),y}
      return {
        ...s,
        elements: s.elements.map(e=>{
          if(e.type?.startsWith('zone')){
            // Las zonas se anclan en su esquina: hay que reflejar la esquina opuesta.
            const p=pt(e.x+(vert?0:e.w), e.y+(vert?e.h:0))
            return {...e, x:vert?e.x:p.x, y:vert?p.y:e.y}
          }
          const p=pt(e.x,e.y)
          const r=e.rotation?((vert?-e.rotation:180-e.rotation)%360+360)%360:e.rotation
          const el={...e, x:p.x, y:p.y, rotation:r}
          if(el.bow) el.bow=vert?{x:el.bow.x,y:-el.bow.y}:{x:-el.bow.x,y:el.bow.y}
          return el
        }),
        arrows: s.arrows.map(a=>{
          const p1=pt(a.x1,a.y1), p2=pt(a.x2,a.y2)
          // Reflejar invierte el sentido de giro, así que la curvatura cambia de signo.
          return {...a, x1:p1.x, y1:p1.y, x2:p2.x, y2:p2.y, curve:a.curve?-a.curve:a.curve}
        }),
        selected:null,
      }
    }
    case 'LAYER':     { if(!state.selected||state.selected.isArrow)return state; const arr=[...state.elements]; const i=arr.findIndex(e=>e.id===state.selected.id); if(action.dir==='front'&&i<arr.length-1)[arr[i],arr[i+1]]=[arr[i+1],arr[i]]; if(action.dir==='back'&&i>0)[arr[i],arr[i-1]]=[arr[i-1],arr[i]]; return {...state,elements:arr} }
    case 'UNDO':      { if(!state.history.length)return state; const prev=state.history[state.history.length-1]; return {...state,...prev,history:state.history.slice(0,-1),selected:null} }
    case 'CLEAR':     { const s=save(state); return {...s,elements:[],arrows:[],selected:null} }
    case 'LOAD':      return {...INIT_BOARD, elements:action.elements||[], arrows:action.arrows||[]}
    default:          return state
  }
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap');
.ct-root *,ct-root *::before,.ct-root *::after{box-sizing:border-box;margin:0;padding:0}
.ct-root{
  --bg:#0a0b0f;--s1:#111318;--s2:#181b23;--s3:#1f2230;
  --border:#252836;--border2:#2e3245;
  --accent:#00ff88;--accentb:#00e5ff;--red:#ef4444;--blue:#3b82f6;
  --text:#dde1f0;--muted:#5a6080;--muted2:#3a3f55;
  /* La pizarra es una herramienta oscura a propósito, como cualquier
     editor sobre lienzo: el modo claro no la toca. Pero antes redefinía
     sólo la mitad de los tokens, así que --panel y --text-dim se colaban
     del tema global y en modo claro el modal salía blanco con letra gris
     clara adentro de un editor negro. Se definen acá los que faltaban. */
  --panel:#111318;--hover:#181b23;--text-dim:#9aa2c0;
  --ok:#10b981;--aviso:#f59e0b;--peligro:#ef4444;--info:#60a5fa;
  --frio:#22d3ee;--amarillo:#facc15;
  font-family:'Syne',sans-serif;color:var(--text);background:var(--bg);
  display:flex;flex-direction:column;overflow:hidden;user-select:none;
  /* Queda al lado de la barra lateral en la compu y arriba de la barra de
     abajo en el celular (App.jsx define --vc-barra y --vc-barra-abajo). Por
     debajo de esas barras y de su menú (z-index 1000+), así se pueden abrir. */
  position:fixed;top:0;left:var(--vc-barra,0px);right:0;bottom:var(--vc-barra-abajo,0px);z-index:900;
  transition:left .3s cubic-bezier(0.4,0,0.2,1),bottom .3s;
}
/* Con la ficha o el texto abiertos, el editor sube por encima de la barra de
   abajo de la app: si no, la ventana quedaba atrapada debajo y en el celular
   la barra tapaba el botón Guardar. */
.ct-root.con-ventana{z-index:10040}
.ct-header{height:50px;background:var(--s1);border-bottom:2px solid var(--border);display:flex;align-items:center;gap:8px;padding:0 14px;flex-shrink:0;overflow-x:auto}
.ct-header.edit-mode{border-bottom-color:var(--blue)}
.ct-workspace{flex:1;display:flex;overflow:hidden}
.ct-sidebar{width:215px;background:var(--s1);border-right:1px solid var(--border);display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;flex-shrink:0}
.ct-sidebar::-webkit-scrollbar{width:3px}.ct-sidebar::-webkit-scrollbar-thumb{background:var(--border2)}
.ct-sbl{font-size:9px;font-weight:700;letter-spacing:1.8px;color:var(--muted);text-transform:uppercase;padding:11px 14px 5px}
.ct-sbb{padding:0 8px 8px}
.ct-grid{display:grid;grid-template-columns:1fr 1fr;gap:3px}
.ct-grid.s1{grid-template-columns:1fr}
.ct-tool{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:7px 4px;background:var(--s2);border:1px solid var(--border);border-radius:7px;cursor:pointer;font-size:9px;color:var(--muted);transition:all .12s;text-align:center;line-height:1.3}
.ct-tool .ti{font-size:17px;line-height:1}
.ct-tool:hover{background:var(--s3);border-color:var(--border2);color:var(--text)}
.ct-tool.on{background:rgba(0,255,136,.07);border-color:var(--accent);color:var(--accent)}
.ct-tool.wide{grid-column:span 2;flex-direction:row;gap:8px;padding:6px 10px;font-size:10px;justify-content:flex-start}
.ct-div{height:1px;background:var(--border);margin:4px 8px}
/* Cabecera plegable: el emoji de cada ficha no decía su color real (y 🟡 era
   a la vez "Arq. Amarillo" y "Cono Plano"), así que ahora la muestra un punto
   pintado con el color con el que se dibuja en la cancha. */
.ct-sbh{display:flex;align-items:center;justify-content:space-between;width:100%;background:none;border:none;cursor:pointer;font-family:'Syne',sans-serif;font-size:9px;font-weight:700;letter-spacing:1.8px;color:var(--muted);text-transform:uppercase;padding:11px 14px 5px}
.ct-sbh:hover{color:var(--text)}
.ct-sbh .caret{font-size:8px;opacity:.7;transition:transform .15s}
.ct-sbh .caret.cerrado{transform:rotate(-90deg)}
.ct-dot{width:15px;height:15px;border-radius:50%;border:2px solid;flex-shrink:0}
.ct-tool-sel{display:flex;align-items:center;gap:8px;margin:10px 8px 4px;padding:9px 11px;background:var(--s2);border:1px solid var(--border);border-radius:8px;cursor:pointer;font-size:11px;font-weight:600;color:var(--muted);transition:all .12s}
.ct-tool-sel:hover{background:var(--s3);border-color:var(--border2);color:var(--text)}
.ct-tool-sel.on{background:rgba(0,255,136,.09);border-color:var(--accent);color:var(--accent)}
.ct-tool-sel .ti{font-size:15px;line-height:1}
.ct-canvas-area{flex:1;display:flex;align-items:center;justify-content:center;background:var(--bg);background-image:radial-gradient(ellipse at 30% 20%,rgba(0,229,255,.04) 0%,transparent 50%);overflow:hidden;position:relative}
@media(max-width:768px){
  .ct-canvas-area{padding-bottom:calc(62px + var(--vc-seguro-abajo,env(safe-area-inset-bottom,12px)))}
  .ct-root{padding-bottom:0}
}
.ct-canvas{border-radius:3px;cursor:crosshair;display:block;box-shadow:0 0 40px rgba(0,0,0,0.5)}
.ct-propbar{width:220px;background:var(--s1);border-left:1px solid var(--border);display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;flex-shrink:0;box-shadow:-4px 0 16px rgba(0,0,0,.2)}
.ct-propbar::-webkit-scrollbar{width:3px}.ct-propbar::-webkit-scrollbar-thumb{background:var(--border2)}
.ct-prop-title{font-size:9px;font-weight:700;letter-spacing:1.8px;color:var(--muted);text-transform:uppercase;padding:15px 14px 10px;border-bottom:1px solid var(--border);background:rgba(255,255,255,.02)}
.ct-prop-row{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;gap:8px;border-bottom:1px solid rgba(37,40,54,.6)}
.ct-prop-lbl{font-size:10px;color:var(--muted);white-space:nowrap;flex-shrink:0}
.ct-pinput{background:var(--s2);border:1px solid var(--border);border-radius:5px;color:var(--text);font-family:'Syne',sans-serif;font-size:10px;padding:4px 7px;width:95px;text-align:right}
.ct-pinput:focus{outline:none;border-color:var(--accentb)}
.ct-pinput.w{width:110px}
.ct-seg{display:flex;gap:2px;flex-wrap:wrap}
.ct-sopt{padding:3px 7px;background:var(--s2);border:1px solid var(--border);border-radius:4px;font-size:9px;cursor:pointer;color:var(--muted);transition:all .1s}
.ct-sopt:hover{border-color:var(--border2);color:var(--text)}
.ct-sopt.on{background:rgba(0,229,255,.08);border-color:var(--accentb);color:var(--accentb)}
.ct-psec{padding:12px 14px 4px}
.ct-psec-title{font-size:8px;font-weight:700;letter-spacing:1.5px;color:var(--muted2);text-transform:uppercase;margin-bottom:5px}
.ct-del-btn{margin:12px 14px;padding:10px;background:rgba(239,68,68,.07);border:1px solid rgba(239,68,68,.2);border-radius:6px;color:var(--red);font-size:10px;font-weight:600;cursor:pointer;width:calc(100% - 28px);transition:all .13s;font-family:'Syne',sans-serif}
.ct-del-btn:hover{background:rgba(239,68,68,.15);border-color:var(--red)}
.ct-empty-prop{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:var(--muted);font-size:10px;padding:20px;text-align:center}
.ct-bottombar{height:52px;background:var(--s1);border-top:1px solid var(--border);display:flex;align-items:center;gap:8px;padding:0 12px;flex-shrink:0;overflow-x:auto}
.ct-play-btn{width:40px;height:40px;border-radius:50%;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:1.1rem;font-weight:bold;transition:.2s;flex-shrink:0}
.ct-frame-chip{min-width:36px;height:36px;border-radius:7px;border:1px solid var(--border);background:var(--s2);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;cursor:pointer;transition:all .12s;position:relative;flex-shrink:0}
.ct-frame-chip:hover{border-color:var(--border2)}
.ct-frame-chip.on{background:var(--accent);border-color:var(--accent);color:#000}
.ct-frame-chip .del-x{position:absolute;top:-7px;right:-7px;background:var(--red);border:none;color:#fff;width:16px;height:16px;border-radius:50%;font-size:.55rem;cursor:pointer;display:flex;align-items:center;justify-content:center}
.ct-tbtn{height:30px;padding:0 10px;background:transparent;border:1px solid transparent;border-radius:5px;color:var(--muted);font-family:'Syne',sans-serif;font-size:11px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:5px;transition:all .13s;white-space:nowrap}
.ct-tbtn:hover{background:var(--s3);border-color:var(--border2);color:var(--text)}
.ct-tbtn.on{background:rgba(0,255,136,.07);border-color:var(--accent);color:var(--accent)}
.ct-tbtn.blue{color:var(--blue)}
.ct-tbtn.blue:hover{border-color:var(--blue);color:var(--blue)}
.ct-save-btn{padding:7px 18px;border:none;border-radius:7px;font-family:'Syne',sans-serif;font-size:12px;font-weight:700;cursor:pointer;transition:all .15s;flex-shrink:0}
.ct-input{padding:7px 10px;background:var(--bg);border:1px solid var(--border2);border-radius:6px;color:var(--text);font-family:'Syne',sans-serif;font-size:.85rem;outline:none}
.ct-status{font-size:9px;color:var(--muted);font-family:'JetBrains Mono',monospace;margin-left:auto;white-space:nowrap}
.ct-mob-bottom-bar{position:fixed;bottom:var(--vc-barra-abajo,0px);left:0;right:0;background:rgba(14,15,20,.98);border-top:1px solid #2e3245;z-index:9000;display:flex;align-items:flex-start;justify-content:space-around;padding:6px 4px var(--vc-seguro-abajo,env(safe-area-inset-bottom,12px));min-height:62px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
.ct-mob-tab{flex:1;height:52px;border:none;background:transparent;color:var(--muted);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-family:'Syne',sans-serif;font-size:9px;font-weight:700;letter-spacing:.5px;cursor:pointer;border-radius:10px;transition:all .15s;padding:0 2px}
.ct-mob-tab .tab-icon{font-size:1.35rem;line-height:1}
.ct-mob-tab:hover{background:rgba(255,255,255,.04);color:var(--text)}
.ct-mob-tab.on{color:var(--accent);background:rgba(0,255,136,.07)}
.ct-mob-tab.on .tab-icon{filter:drop-shadow(0 0 6px rgba(0,255,136,.5))}
.ct-mob-tab.act{color:var(--accentb)}
.ct-mob-sep{width:1px;height:32px;background:var(--border);flex-shrink:0;margin:0 2px}
.ct-mob-sheet{position:fixed;bottom:calc(var(--vc-barra-abajo,0px) + 62px + var(--vc-seguro-abajo,env(safe-area-inset-bottom,12px)));left:0;right:0;background:rgba(16,17,24,.99);border-top:1px solid var(--border2);border-radius:18px 18px 0 0;z-index:8999;padding:0 14px 20px;max-height:55vh;overflow-y:auto;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 -12px 40px rgba(0,0,0,.7);animation:slideUp .2s ease-out}
.ct-mob-sheet::-webkit-scrollbar{width:3px}.ct-mob-sheet::-webkit-scrollbar-thumb{background:var(--border2)}
.ct-mob-sheet-handle{width:36px;height:4px;background:var(--border2);border-radius:2px;margin:10px auto 14px;flex-shrink:0}
.ct-mob-sheet-title{font-size:9px;font-weight:700;letter-spacing:1.8px;color:var(--muted);text-transform:uppercase;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center}
.ct-mob-sheet-close{background:none;border:none;color:var(--muted);font-size:1.1rem;cursor:pointer;padding:0 2px}
.ct-mob-tools-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:4px}
.ct-mob-tool{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:12px 6px;background:var(--s2);border:1px solid var(--border);border-radius:10px;cursor:pointer;font-size:10px;color:var(--muted);transition:all .12s;text-align:center;line-height:1.3;min-height:64px}
.ct-mob-tool .ti{font-size:1.5rem;line-height:1}
.ct-mob-tool:active{transform:scale(.95)}
.ct-mob-tool.on{background:rgba(0,255,136,.08);border-color:var(--accent);color:var(--accent)}
.ct-mob-prop-row{display:flex;align-items:center;justify-content:space-between;padding:9px 0;gap:8px;border-bottom:1px solid rgba(37,40,54,.5)}
.ct-mob-prop-lbl{font-size:11px;color:var(--muted);white-space:nowrap;flex-shrink:0}
.ct-mob-pinput{background:var(--s2);border:1px solid var(--border);border-radius:6px;color:var(--text);font-family:'Syne',sans-serif;font-size:11px;padding:6px 10px;text-align:right;min-width:80px}
.ct-mob-pinput:focus{outline:none;border-color:var(--accentb)}
.ct-mob-seg{display:flex;gap:3px}
.ct-mob-sopt{padding:5px 10px;background:var(--s2);border:1px solid var(--border);border-radius:5px;font-size:10px;cursor:pointer;color:var(--muted);transition:all .1s}
.ct-mob-sopt.on{background:rgba(0,229,255,.08);border-color:var(--accentb);color:var(--accentb)}
.ct-mob-del-btn{margin-top:14px;padding:13px;background:rgba(239,68,68,.07);border:1px solid rgba(239,68,68,.25);border-radius:8px;color:var(--red);font-size:12px;font-weight:600;cursor:pointer;width:100%;font-family:'Syne',sans-serif}
.ct-mob-anim-grid{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:4px 0}
.ct-mob-frame-chip{min-width:42px;height:42px;border-radius:8px;border:1px solid var(--border);background:var(--s2);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;cursor:pointer;transition:all .12s;position:relative;flex-shrink:0}
.ct-mob-frame-chip.on{background:var(--accent);border-color:var(--accent);color:#000}
.ct-mob-frame-chip .del-x{position:absolute;top:-8px;right:-8px;background:var(--red);border:none;color:#fff;width:18px;height:18px;border-radius:50%;font-size:.6rem;cursor:pointer;display:flex;align-items:center;justify-content:center}
.ct-mob-anim-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.ct-mob-anim-btn{padding:12px 8px;border-radius:8px;border:1px solid var(--border);background:var(--s2);color:var(--text);font-family:'Syne',sans-serif;font-size:11px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:all .13s}
.ct-mob-anim-btn:active{transform:scale(.97)}
.ct-mob-play-btn{padding:14px;border-radius:10px;border:none;font-family:'Syne',sans-serif;font-size:13px;font-weight:700;cursor:pointer;width:100%;margin-top:8px;display:flex;align-items:center;justify-content:center;gap:8px}
.ct-mob-config-row{padding:10px 0;border-bottom:1px solid rgba(37,40,54,.5)}
.ct-mob-config-lbl{font-size:9px;font-weight:700;letter-spacing:1.5px;color:var(--muted2);text-transform:uppercase;margin-bottom:6px}
.ct-mob-config-select{width:100%;padding:9px 10px;background:var(--s2);border:1px solid var(--border);border-radius:7px;color:var(--text);font-family:'Syne',sans-serif;font-size:12px;outline:none}
.ct-mob-config-select:focus{border-color:var(--accentb)}
.ct-mob-config-toggles{display:flex;gap:8px;margin-top:6px}
.ct-mob-toggle{flex:1;padding:8px 4px;background:var(--s2);border:1px solid var(--border);border-radius:6px;font-size:10px;color:var(--muted);cursor:pointer;text-align:center;font-family:'Syne',sans-serif;font-weight:600;transition:all .12s}
.ct-mob-toggle.on{background:rgba(0,229,255,.08);border-color:var(--accentb);color:var(--accentb)}
.ct-overlay{position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}
.ct-modal{background:var(--panel);width:100%;max-width:800px;border:2px solid var(--accent);border-radius:12px;padding:28px;max-height:95vh;max-height:95dvh;overflow-y:auto}
.ct-modal.blue-border{border-color:var(--blue)}
.ct-modal h2{margin:0;color:var(--accent);font-size:1.4rem;text-transform:uppercase}
.ct-modal h2.blue{color:var(--blue)}
.ct-btn-primary{min-height:44px;padding:11px 20px;background:var(--accent);color:#000;border:none;border-radius:7px;font-size:12px;font-weight:700;cursor:pointer;font-family:'Syne',sans-serif}
.ct-btn-sec{min-height:44px;padding:11px 16px;background:transparent;border:1px solid var(--border2);border-radius:7px;color:var(--text);font-size:12px;cursor:pointer;font-family:'Syne',sans-serif}
@keyframes fadeIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
@keyframes slideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
.ct-modal{animation:fadeIn .2s}
.ct-mob-overlay-panel{animation:slideUp .2s ease-out}
`

const CreadorTareas = () => {
  /* La piel nueva (ui/pantallas.css, .ct-moderna) con la interfaz moderna. */
  const moderna = useVistaModerna();
  const location  = useLocation()
  const navigate  = useNavigate()
  const volver = useVolver()
  const { showToast } = useToast()
  
  const { perfil } = useAuth()
  const misCategorias = perfil?.categorias_asignadas || []

  const tareaAEditar = location.state?.editando
  /* Desde el Libro táctico ("Nueva jugada") llega con la naturaleza puesta. */
  const paraLibro = !tareaAEditar && location.state?.libroTactico
  const [tareaIdEditando, setTareaIdEditando] = useState(tareaAEditar?.id || null)

  const [categoriasClub, setCategoriasClub] = useState([])
  useEffect(() => {
    const fetchCategorias = async () => {
      const club_id = localStorage.getItem('club_id') || 'club_default'
      if (club_id === 'club_default') return
      const { data } = await supabase.from('jugadores').select('categoria').eq('club_id', club_id)
      if (data) {
        const unicas = [...new Set(data.map(j => j.categoria).filter(Boolean))].sort()
        setCategoriasClub(unicas)
      }
    }
    fetchCategorias()
  }, [])

  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categoriasDisponibles = segunClub([...new Set([...misCategorias, ...categoriasClub])].sort(), configClub, { soloLasDeDatos: misCategorias.length > 0 })

  const [veniaDePlanificar, setVeniaDePlanificar] = useState(false)
  useEffect(() => {
    setVeniaDePlanificar(!!sessionStorage.getItem('borradorSesion'))
  }, [])

  const [board, dispatchBoard] = useReducer(boardReducer, INIT_BOARD)
  const [tool, setTool] = useState('select')

  /* Los valores por defecto salen de PITCH_CFG_DEFAULT (tactica/pizarra) para
     que el creador y las vistas previas no puedan divergir. Son exactamente
     los mismos que estaban escritos acá. */
  const [pitchCfg, setPitchCfg] = useState({
    ...PITCH_CFG_DEFAULT,
    variant:   'selected' in (tareaAEditar?.editor_data?.cancha || {}) ? tareaAEditar.editor_data.cancha.tamaño : '40x20',
  })

  const [frames, setFrames] = useState([{ id:'frame-0', elements:[], arrows:[] }])
  const [frameIdx, setFrameIdx] = useState(0)
  const isPlayingRef = useRef(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [animSnapshot, setAnimSnapshot] = useState(null)
  /* Posición dentro de la jugada, de 0 a 1. Antes sólo existía play/stop y no
     había forma de pararse en la mitad a mirar un movimiento. */
  const [avance, setAvance] = useState(0)

  const tempRef = useRef({ arrow:null, zone:null })
  const ixRef   = useRef({ dragging:false, dOffX:0, dOffY:0, drawingArrow:null, drawingZone:null, tempTextPos:null, bowId:null, bowDesde:null })

  const canvasRef  = useRef(null)
  const areaRef    = useRef(null)
  const [cvSize, setCvSize] = useState({ w:800, h:500 })
  const [dpr, setDpr] = useState(() => getDPR())
  const [,forceUpdate] = useReducer(x=>x+1,0)

  const [showModal, setShowModal]   = useState(false)
  const esMovil = useEsMovil()
  const [rotarCancha, setRotarCancha] = useState(false)
  const [view, setView] = useState({ zoom:1, panX:0, panY:0 })
  const viewRef = useRef({ zoom:1, panX:0, panY:0 })
  const pointersRef = useRef(new Map())
  const gestureRef = useRef(null)
  const resetVista = () => { const v={zoom:1,panX:0,panY:0}; viewRef.current=v; setView(v) }
  const [panelMovil, setPanelMovil] = useState(null)

  /* Qué secciones del menú quedan abiertas. Antes estaban las cuatro
     desplegadas siempre: 21 herramientas en una columna. */
  const [seccionesAbiertas, setSeccionesAbiertas] = useState(() => {
    try {
      const g = JSON.parse(localStorage.getItem('ct_secciones') || 'null')
      if (g) return g
    } catch { /* modo privado o json roto */ }
    return { formaciones: false, jugadores: true, materiales: true, anotaciones: true }
  })
  const toggleSeccion = (k) => setSeccionesAbiertas(prev => {
    const n = { ...prev, [k]: !prev[k] }
    try { localStorage.setItem('ct_secciones', JSON.stringify(n)) } catch { /* modo privado */ }
    return n
  })

  /* Papel cebolla: se ve mientras editás, nunca al reproducir ni en el PNG
     exportado. La preferencia se recuerda porque es de las que cada CT deja
     fija. */
  const [verCebolla, setVerCebolla] = useState(() => {
    try { return localStorage.getItem('ct_cebolla') !== '0' } catch { return true }
  })
  const toggleCebolla = () => setVerCebolla(v => {
    const n = !v
    try { localStorage.setItem('ct_cebolla', n ? '1' : '0') } catch { /* modo privado */ }
    return n
  })
  /* Imán: guías de alineación al arrastrar materiales (como en Canva). Se
     apaga con el botón o, en la compu, manteniendo Alt o Shift mientras se
     arrastra. Las guías se ven sólo mientras se arrastra: nunca en el PNG ni
     en lo que se guarda. */
  const [iman, setIman] = useState(() => {
    try { return localStorage.getItem('ct_iman') !== '0' } catch { return true }
  })
  const toggleIman = () => setIman(v => {
    const n = !v
    try { localStorage.setItem('ct_iman', n ? '1' : '0') } catch { /* modo privado */ }
    return n
  })
  const [guias, setGuias] = useState(null)
  const [nombreTarea, setNombreTarea] = useState(tareaAEditar?.titulo||'')
  const [textModal, setTextModal]   = useState(false)
  const [textValue, setTextValue]   = useState('')

  // ESTADO NUEVO: SUBIDA DE VIDEO DIRECTA DESDE EL CREADOR
  const [isUploading, setIsUploading] = useState(false)
  const [videoFile, setVideoFile] = useState(null)
  const [videoPreview, setVideoPreview] = useState(tareaAEditar?.video_mp4_url || null)

  const [fichaTecnica, setFichaTecnica] = useState({
    categoria_recomendada: tareaAEditar?.categoria_recomendada || 'Todas',
    categoria_ejercicio: tareaAEditar?.categoria_ejercicio || (paraLibro ? 'Libro Táctico' : 'Táctico'),
    fase_juego:          tareaAEditar?.fase_juego          || (paraLibro ? 'Balón Parado' : 'Ataque'),
    subfase_juego:       tareaAEditar?.subfase_juego       || '',
    formato_tarea:       tareaAEditar?.formato_tarea       || 'Reducido',
    duracion_estimada:   tareaAEditar?.duracion_estimada   || 15,
    intensidad_rpe:      tareaAEditar?.intensidad_rpe      || 6,
    jugadores_involucrados: tareaAEditar?.jugadores_involucrados || '',
    objetivo_principal:  tareaAEditar?.objetivo_principal  || '',
    descripcion:         tareaAEditar?.descripcion         || '',
    video_url:           tareaAEditar?.video_url           || '',
  })

  /* Si la tarea que se está editando trae una naturaleza que ya no está en
     la lista, la agregamos igual para no pisarla en silencio. */
  const idsNaturaleza = NATURALEZAS.map(n => n.id)
  const naturalezasOpts = idsNaturaleza.includes(fichaTecnica.categoria_ejercicio)
    ? NATURALEZAS
    : [{ id: fichaTecnica.categoria_ejercicio, label: fichaTecnica.categoria_ejercicio }, ...NATURALEZAS]

  useEffect(() => {
    let vp = document.querySelector('meta[name=viewport]')
    if (vp && !vp.content.includes('viewport-fit')) {
      vp.content += ', viewport-fit=cover'
    }
    if (document.getElementById('ct-styles')) return
    const s = document.createElement('style'); s.id='ct-styles'; s.textContent=CSS
    document.head.appendChild(s)
  }, [])

  useEffect(() => {
    if (!tareaAEditar?.editor_data) return
    const ed = tareaAEditar.editor_data
    let loadedFrames = []
    if (ed.frames?.length) {
      loadedFrames = ed.frames.map(f => ({
        id:       f.id || uid(),
        elements: f.elements || f.elementos?.map(convertOldEl) || [],
        arrows:   f.arrows   || f.lineas?.map(convertOldLine)  || [],
        duracion: f.duracion,
      }))
    } else {
      loadedFrames = [{
        id:'frame-0',
        elements: ed.elements || ed.elementos?.map(convertOldEl) || [],
        arrows:   ed.arrows   || ed.lineas?.map(convertOldLine)  || [],
      }]
    }
    setFrames(loadedFrames)
    const f0 = loadedFrames[0]
    dispatchBoard({ type:'LOAD', elements:f0.elements, arrows:f0.arrows })
    if (ed.cancha) setPitchCfg(p=>({...p, variant: ed.cancha.tamaño||'40x20', material: ed.cancha.material||'azul',
      ...(ed.cancha.goals ? { goals: ed.cancha.goals } : {}), ...(ed.cancha.areas ? { areas: ed.cancha.areas } : {}),
      ...(typeof ed.cancha.showZones === 'boolean' ? { showZones: ed.cancha.showZones } : {}) }))
  }, [])

  useEffect(() => {
    function measure() {
      const mob = esMovil
      if (!areaRef.current) return
      const safeBottom = mob ? (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 74) : 0
      const mW = areaRef.current.clientWidth - (mob ? 8 : 40)
      const mH = areaRef.current.clientHeight - (mob ? 80 + safeBottom : 40)
      const vrt = PITCH_VARIANTS[pitchCfg.variant]||PITCH_VARIANTS['40x20']
      const rotar = mH > mW
      setRotarCancha(rotar)
      const ratio = rotar ? (vrt.mH / vrt.mW) : (vrt.mW / vrt.mH)
      let w = Math.min(mW, mH * ratio), h = w / ratio
      if (h > mH) { h = mH; w = h * ratio }
      setCvSize({w: Math.round(w), h: Math.round(h)})
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    const t = setTimeout(measure,150)
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('orientationchange', measure); clearTimeout(t) }
  }, [pitchCfg.variant, panelMovil, esMovil])

  useEffect(() => { resetVista() }, [cvSize.w, cvSize.h, rotarCancha])

  /* El DPR puede cambiar en caliente: zoom del navegador, o mover la
     ventana de un monitor comun a uno retina. */
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    let mq = null
    const onChange = () => { setDpr(getDPR()); escuchar() }
    function escuchar() {
      if (mq) mq.removeEventListener('change', onChange)
      mq = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)')
      mq.addEventListener('change', onChange)
    }
    escuchar()
    return () => { if (mq) mq.removeEventListener('change', onChange) }
  }, [])

  /* El fotograma anterior es la referencia de todo: el fantasma y los caminos
     salen de compararlo con lo que hay ahora en la pizarra. Sólo mientras se
     edita: al reproducir estorbarían. */
  const elementosPrevios = useMemo(
    () => ((!isPlaying && !animSnapshot && frameIdx > 0) ? (frames[frameIdx - 1]?.elements || []) : []),
    [isPlaying, animSnapshot, frameIdx, frames]
  )
  const trayectos = useMemo(
    () => (elementosPrevios.length ? trayectosEntre(elementosPrevios, board.elements) : []),
    [elementosPrevios, board.elements]
  )
  /* El arrastre del tirador vive en un ref: lee la lista sin re-suscribir los
     manejadores de puntero en cada cuadro. */
  const trayectosRef = useRef(trayectos)
  trayectosRef.current = trayectos

  /* Px de pantalla por unidad logica. Con la cancha rotada el ancho logico
     (BASE_W) se dibuja sobre el ALTO del canvas. */
  const escalaPantalla = ((rotarCancha ? cvSize.h : cvSize.w) / BASE_W) * view.zoom
  const escalaRef = useRef(escalaPantalla)
  escalaRef.current = escalaPantalla

  useEffect(() => {
    const cv = canvasRef.current; if(!cv)return
    const ctx = cv.getContext('2d')
    /* La instantánea manda al reproducir Y al mover la barra de avance: en
       los dos casos lo que se ve es un instante calculado, no la pizarra. */
    const displayEls  = animSnapshot ? animSnapshot.elements : board.elements
    const displayArrs = animSnapshot ? animSnapshot.arrows   : board.arrows

    const baseH = getBaseH(pitchCfg.variant)

    /* El backing store mide cvSize * dpr, pero todo el dibujo de abajo
       sigue razonando en px CSS: la escala por dpr va primero y el resto
       del pipeline queda igual que antes. */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cvSize.w, cvSize.h)

    ctx.translate(view.panX, view.panY)
    ctx.scale(view.zoom, view.zoom)

    if (rotarCancha) {
      ctx.translate(cvSize.w / 2, cvSize.h / 2)
      ctx.rotate(Math.PI / 2)
      ctx.translate(-cvSize.h / 2, -cvSize.w / 2)
      ctx.scale(cvSize.h / BASE_W, cvSize.w / baseH)
    } else {
      ctx.scale(cvSize.w / BASE_W, cvSize.h / baseH)
    }

    renderBoard(ctx, {
      elements: displayEls,
      arrows: displayArrs,
      selected: board.selected,
      pitchCfg,
      tempArrow: tempRef.current.arrow,
      tempZone: tempRef.current.zone,
      isMobile: esMovil,
      cebolla: verCebolla ? elementosPrevios : null,
      trayectos,
      idArrastrado: ixRef.current.bowId,
      escalaPantalla,
    })
    if (guias && !animSnapshot) dibujarGuias(ctx, guias, escalaPantalla)

    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }, [board, cvSize, pitchCfg, animSnapshot, isPlaying, esMovil, rotarCancha, view, dpr,
      verCebolla, elementosPrevios, trayectos, escalaPantalla, guias])

  function syncCurrentFrame(overrideIdx) {
    const idx = overrideIdx ?? frameIdx
    setFrames(prev => {
      const updated = [...prev]
      updated[idx] = { ...updated[idx], elements: JSON.parse(JSON.stringify(board.elements)), arrows: JSON.parse(JSON.stringify(board.arrows)) }
      return updated
    })
  }

  function cambiarFrame(newIdx) {
    if (isPlaying) return
    syncCurrentFrame(frameIdx)
    const f = frames[newIdx]
    dispatchBoard({ type:'LOAD', elements: f.elements||[], arrows: f.arrows||[] })
    setFrameIdx(newIdx)
  }

  function agregarFrameVacio() {
    if (isPlaying) return
    syncCurrentFrame(frameIdx)
    const newFrame = { id:`frame-${Date.now()}`, elements:[], arrows:[] }
    setFrames(prev => { const a=[...prev]; a.push(newFrame); return a })
    dispatchBoard({ type:'LOAD', elements:[], arrows:[] })
    setFrameIdx(prev => prev+1) 
  }

  function duplicarFrameActual() {
    if (isPlaying) return
    syncCurrentFrame(frameIdx)
    /* El fotograma nuevo arranca sin curvas: cada camino es del tramo que
       termina en su fotograma. La pizarra también se recarga con esa copia;
       si no, la ficha conserva la curva vieja y la hereda al moverla. */
    const elementos = JSON.parse(JSON.stringify(board.elements)).map(el=>{ const copia={...el}; delete copia.bow; return copia })
    const flechas = JSON.parse(JSON.stringify(board.arrows))
    setFrames(prev => {
      const a=[...prev]
      a[frameIdx] = {...a[frameIdx], elements:JSON.parse(JSON.stringify(board.elements)), arrows:JSON.parse(JSON.stringify(board.arrows))}
      a.splice(frameIdx+1, 0, { id:`frame-${Date.now()}`, elements:elementos, arrows:flechas })
      return a
    })
    dispatchBoard({ type:'LOAD', elements: JSON.parse(JSON.stringify(elementos)), arrows: JSON.parse(JSON.stringify(flechas)) })
    setFrameIdx(prev=>prev+1)
  }

  const duplicarSeleccion = () => {
    if (isPlaying || !board.selected || board.selected.isArrow) return
    dispatchBoard({ type:'DUP_SEL', id: uid() })
  }

  /* La duración vive en el fotograma de DESTINO: dice cuánto tarda en
     llegar hasta él, igual que el recorrido curvo. */
  const cambiarDuracion = (ms) => {
    if (isPlaying || frameIdx === 0) return
    setFrames(prev => prev.map((f,i)=> i===frameIdx ? {...f, duracion: ms} : f))
  }

  const ponerFormacion = (clave, deQuien) => {
    if (isPlaying) return
    const els = elementosDeFormacion(clave, {
      ancho: BASE_W, alto: getBaseH(pitchCfg.variant),
      equipo: deQuien === 'rival' ? 'away' : 'home',
      arquero: deQuien === 'rival' ? 'gk-vio' : 'gk-ama',
      comoRival: deQuien === 'rival',
      nuevoId: uid,
    })
    if (!els.length) return
    dispatchBoard({ type:'ADD_VARIOS', els })
    setTool('select')
    if (esMovil) setPanelMovil(null)
    showToast(`${FORMACIONES[clave].label} puesto${deQuien === 'rival' ? ' para el rival' : ''}.`, 'success')
  }

  const espejarJugada = (eje = 'horizontal') => {
    if (isPlaying) return
    if (!board.elements.length && !board.arrows.length) {
      showToast('No hay nada para espejar en este fotograma.', 'warning'); return
    }
    dispatchBoard({ type:'MIRROR', eje, ancho: BASE_W, alto: getBaseH(pitchCfg.variant) })
    showToast(eje === 'horizontal' ? 'Jugada espejada de izquierda a derecha.' : 'Jugada espejada de arriba a abajo.', 'success')
  }

  function eliminarFrame(idx) {
    if (isPlaying) return
    if (frames.length<=1) { showToast("No podés borrar el único fotograma.","warning"); return }
    if (!window.confirm("¿Borrar este fotograma?")) return
    const newFrames = frames.filter((_,i)=>i!==idx)
    setFrames(newFrames)
    const newIdx = frameIdx>=newFrames.length ? newFrames.length-1 : frameIdx
    dispatchBoard({ type:'LOAD', elements:newFrames[newIdx].elements||[], arrows:newFrames[newIdx].arrows||[] })
    setFrameIdx(newIdx)
  }

  /* La jugada entera como una sola línea de tiempo de 0 a 1: el tramo N va
     de N/(cantidad-1) a (N+1)/(cantidad-1). Lo usan el play y la barra de
     avance, así que las dos muestran exactamente lo mismo. */
  const cuadroEn = useCallback((avance, listaFrames) => {
    const fs = listaFrames || frames
    if (fs.length < 2) return { elements: fs[0]?.elements || [], arrows: fs[0]?.arrows || [] }
    const tramos = fs.length - 1
    const t = Math.max(0, Math.min(1, avance)) * tramos
    const i = Math.min(Math.floor(t), tramos - 1)
    const p = t - i
    const ease = p < .5 ? 2*p*p : 1 - Math.pow(-2*p + 2, 2) / 2
    const fA = fs[i], fB = fs[i+1]
    const interpolados = (fA.elements||[]).map(elA => {
      const elB = (fB.elements||[]).find(b => b.id === elA.id)
      if (!elB) return elA
      const q = puntoEnTrayecto(elA, elB, elB.bow, ease)
      return { ...elA, x:q.x, y:q.y }
    })
    const nuevos = (fB.elements||[]).filter(b => !(fA.elements||[]).find(a => a.id === b.id))
    return { elements: [...interpolados, ...(p > .8 ? nuevos : [])], arrows: fA.arrows || [], tramo: i }
  }, [frames])

  /* Mover la barra de avance con la jugada parada: mirar un instante puntual
     sin tener que reproducir todo de nuevo. */
  const irAAvance = (avance) => {
    if (isPlayingRef.current) { isPlayingRef.current = false; setIsPlaying(false) }
    setAvance(avance)
    setAnimSnapshot(cuadroEn(avance))
  }

  const salirDelScrub = () => { setAnimSnapshot(null); setAvance(0) }

  const togglePlay = async () => {
    if (isPlayingRef.current) {
      isPlayingRef.current=false; setIsPlaying(false); setAnimSnapshot(null); return
    }
    if (frames.length<2) { showToast("Necesitás al menos 2 fotogramas para reproducir una jugada.","warning"); return }

    syncCurrentFrame(frameIdx)

    isPlayingRef.current=true; setIsPlaying(true); setTool('select')
    if(esMovil) setPanelMovil(null)

    const PAUSE=400

    const allFrames = [...frames]
    allFrames[frameIdx] = { ...allFrames[frameIdx], elements:JSON.parse(JSON.stringify(board.elements)), arrows:JSON.parse(JSON.stringify(board.arrows)) }

    for (let i=0; i<allFrames.length-1; i++) {
      if (!isPlayingRef.current) break
      const fA = allFrames[i], fB = allFrames[i+1]
      /* Cada tramo dura lo que diga su fotograma de destino. */
      const DURATION = Number(fB.duracion) > 0 ? Number(fB.duracion) : 800

      setAnimSnapshot({ elements: fA.elements||[], arrows: fA.arrows||[] })

      await new Promise(resolve => {
        let startTime=null
        const animate = (ts) => {
          if (!isPlayingRef.current) return resolve()
          if (!startTime) startTime=ts
          const elapsed=ts-startTime
          let progress=elapsed/DURATION; if(progress>1)progress=1

          /* Mismo cálculo que la barra de avance: una sola fuente de verdad
             sobre dónde está cada ficha en cada instante. */
          const global = (i + progress) / (allFrames.length - 1)
          setAvance(global)
          setAnimSnapshot(cuadroEn(global, allFrames))

          if(progress<1) requestAnimationFrame(animate)
          else resolve()
        }
        requestAnimationFrame(animate)
      })

      if (!isPlayingRef.current) break
      setAnimSnapshot({ elements: fB.elements||[], arrows: fB.arrows||[] })
      await new Promise(res=>setTimeout(res,PAUSE))
    }

    isPlayingRef.current=false; setIsPlaying(false); setAnimSnapshot(null); setAvance(0)
    const lastIdx=allFrames.length-1
    dispatchBoard({ type:'LOAD', elements:allFrames[lastIdx].elements||[], arrows:allFrames[lastIdx].arrows||[] })
    setFrameIdx(lastIdx)
  }

  const rawFromEvent = (e) => {
    const r = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const getPos = useCallback((e) => {
    const r = canvasRef.current.getBoundingClientRect()
    const src = (e.touches && e.touches.length > 0) ? e.touches[0] : (e.changedTouches && e.changedTouches.length > 0) ? e.changedTouches[0] : e
    const rawXraw = src.clientX - r.left
    const rawYraw = src.clientY - r.top
    const _v = viewRef.current
    const rawX = (rawXraw - _v.panX) / _v.zoom
    const rawY = (rawYraw - _v.panY) / _v.zoom

    if (rotarCancha) {
      const baseH = getBaseH(pitchCfg.variant)
      const vx = (rawY / r.height) * BASE_W
      const vy = ((r.width - rawX) / r.width) * baseH
      return { x: vx, y: vy }
    }

    const scaleX = r.width ? BASE_W / r.width : 1
    const scaleY = r.height ? getBaseH(pitchCfg.variant) / r.height : 1
    return { x: rawX * scaleX, y: rawY * scaleY }
  }, [pitchCfg.variant, rotarCancha])

  const onPointerDown = useCallback((e) => {
    e.preventDefault()
    /* Con la jugada parada en un instante (barra de avance) lo que se ve es
       un cálculo, no el fotograma: tocar ahí movería fichas que no son las
       que se están mostrando. */
    if (isPlaying || animSnapshot) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* dato opcional: si falla, se sigue sin él */ }
    pointersRef.current.set(e.pointerId, rawFromEvent(e))
    if (pointersRef.current.size >= 2) {
      const ixg=ixRef.current
      ixg.dragging=false; ixg.hasDragged=false
      if (ixg.drawingArrow){ ixg.drawingArrow=null; tempRef.current.arrow=null; forceUpdate() }
      if (ixg.drawingZone){ ixg.drawingZone=null; tempRef.current.zone=null; forceUpdate() }
      const pts=[...pointersRef.current.values()]
      const gdx=pts[0].x-pts[1].x, gdy=pts[0].y-pts[1].y
      const v=viewRef.current
      gestureRef.current={ startDist:Math.hypot(gdx,gdy)||1, startMidX:(pts[0].x+pts[1].x)/2, startMidY:(pts[0].y+pts[1].y)/2, startZoom:v.zoom, startPanX:v.panX, startPanY:v.panY }
      return
    }
    if (esMovil && panelMovil) setPanelMovil(null)
    const p=getPos(e); const ix=ixRef.current

    /* El tirador de la trayectoria gana sobre todo lo demás: está encima de la
       cancha y suele caer cerca de otras fichas. Anda con cualquier
       herramienta, así no hay que volver a Seleccionar sólo para curvar. */
    const tir = tiradorEn(trayectosRef.current, p.x, p.y, 22 / (escalaRef.current || 1))
    if (tir) {
      ix.bowId = tir.id; ix.bowDesde = tir.desde
      return
    }

    if (tool==='select') {
      const arr=hitArrow(board.arrows,p.x,p.y)
      if(arr){dispatchBoard({type:'SELECT',sel:{id:arr.id,isArrow:true}});return}
      const el=hitEl(board.elements, p.x, p.y, BASE_W)
      if(el){
        dispatchBoard({type:'SELECT',sel:{id:el.id,isArrow:false}})
        ix.dragging=true; ix.dOffX=p.x-el.x; ix.dOffY=p.y-el.y
        ix.pointerDownX=p.x; ix.pointerDownY=p.y; ix.hasDragged=false
      }
      else dispatchBoard({type:'SELECT',sel:null})
      return
    }

    const placeables=['home','away','verde','blanco','gk-ama','gk-vio','staff','ball','cono_alto','cono_plato','valla','mini_arco','arco','cono']
    if(placeables.includes(tool)){
      const count=board.elements.filter(e=>e.type===tool).length+1
      dispatchBoard({type:'ADD_EL',el:{id:uid(),type:tool,x:p.x,y:p.y,rotation:0,label:['ball','cono_alto','cono_plato','valla','mini_arco','arco','cono'].includes(tool)?'':String(count)}})
      return
    }
    if(tool.startsWith('arrow-')){
      ix.drawingArrow={x1:p.x,y1:p.y,cx:p.x,cy:p.y,style:tool}
      tempRef.current.arrow=ix.drawingArrow; return
    }
    if(tool==='zone-rect'||tool==='zone-ellipse'){
      ix.drawingZone={type:tool,x:p.x,y:p.y,sx:p.x,sy:p.y,w:0,h:0}
      tempRef.current.zone=ix.drawingZone; return
    }
    if(tool==='text'){ix.tempTextPos=p;setTextModal(true)}
  },[tool, board, isPlaying, animSnapshot, esMovil, panelMovil, getPos])

  const onPointerMove = useCallback((e) => {
    if(isPlaying || animSnapshot) return
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, rawFromEvent(e))
    if (pointersRef.current.size >= 2 && gestureRef.current) {
      const pts=[...pointersRef.current.values()]
      const dx=pts[0].x-pts[1].x, dy=pts[0].y-pts[1].y
      const dist=Math.hypot(dx,dy)||1
      const midX=(pts[0].x+pts[1].x)/2, midY=(pts[0].y+pts[1].y)/2
      const g=gestureRef.current
      let zoom=g.startZoom*(dist/g.startDist)
      const worldX=(g.startMidX-g.startPanX)/g.startZoom
      const worldY=(g.startMidY-g.startPanY)/g.startZoom
      let panX=midX-worldX*zoom, panY=midY-worldY*zoom
      zoom=Math.max(1, Math.min(4, zoom))
      const minPanX=cvSize.w*(1-zoom), minPanY=cvSize.h*(1-zoom)
      panX=Math.max(minPanX, Math.min(0, panX)); panY=Math.max(minPanY, Math.min(0, panY))
      const next={zoom,panX,panY}; viewRef.current=next; setView(next)
      return
    }
    const p=getPos(e); const ix=ixRef.current
    if(ix.bowId){
      const el=board.elements.find(x=>x.id===ix.bowId)
      if(el) dispatchBoard({type:'UPDATE_SEL',id:ix.bowId,isArrow:false,bow:bowDesdeTirador(ix.bowDesde,el,p)})
      return
    }
    if(ix.dragging&&board.selected){
      if(!ix.hasDragged){
        const dist=Math.hypot(p.x-(ix.pointerDownX||p.x), p.y-(ix.pointerDownY||p.y))
        if(dist>5){
          ix.hasDragged=true
          if(esMovil){ setPanelMovil(null); dispatchBoard({type:'SELECT',sel:{id:board.selected.id,isArrow:board.selected.isArrow,hideProps:true}}) }
        }
      }
      let nx=p.x-ix.dOffX, ny=p.y-ix.dOffY
      const movido=board.elements.find(x=>x.id===board.selected.id)
      if(iman && !e.altKey && !e.shiftKey && esAlineable(movido)){
        const r=imantar({...movido,x:nx,y:ny}, board.elements, {
          cW: BASE_W, cH: getBaseH(pitchCfg.variant),
          umbral: 7 / (escalaRef.current || 1), // ~7 px de pantalla, con o sin zoom
        })
        nx=r.x; ny=r.y; setGuias(r.guias)
      } else setGuias(null)
      dispatchBoard({type:'MOVE_EL',id:board.selected.id,x:nx,y:ny});return
    }
    if(ix.drawingArrow){ix.drawingArrow.cx=p.x;ix.drawingArrow.cy=p.y;tempRef.current.arrow={...ix.drawingArrow};forceUpdate();return}
    if(ix.drawingZone){ix.drawingZone.w=p.x-ix.drawingZone.sx;ix.drawingZone.h=p.y-ix.drawingZone.sy;tempRef.current.zone={...ix.drawingZone};forceUpdate()}
  },[board.selected, board.elements, isPlaying, animSnapshot, getPos, esMovil, cvSize, iman, pitchCfg.variant])

  const onPointerUp = useCallback((e) => {
    pointersRef.current.delete(e.pointerId)
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* dato opcional: si falla, se sigue sin él */ }
    if (pointersRef.current.size < 2) gestureRef.current=null
    if (pointersRef.current.size >= 1) return
    const p=getPos(e); const ix=ixRef.current
    if(ix.bowId){ ix.bowId=null; ix.bowDesde=null; return }
    if(ix.dragging && !ix.hasDragged && board.selected){
      dispatchBoard({type:'SELECT',sel:{id:board.selected.id,isArrow:board.selected.isArrow}})
    }
    ix.dragging=false; ix.hasDragged=false
    setGuias(null)
    if(ix.drawingArrow){
      if(Math.hypot(p.x-ix.drawingArrow.x1,p.y-ix.drawingArrow.y1)>18){
        const st=ARROW_STYLES[ix.drawingArrow.style]
        dispatchBoard({type:'ADD_ARR',arr:{id:uid(),x1:ix.drawingArrow.x1,y1:ix.drawingArrow.y1,x2:p.x,y2:p.y,style:ix.drawingArrow.style,color:st.color,curve:0}})
      }
      ix.drawingArrow=null;tempRef.current.arrow=null;forceUpdate()
    }
    if(ix.drawingZone){
      if(Math.abs(ix.drawingZone.w)>16&&Math.abs(ix.drawingZone.h)>16){
        const x=ix.drawingZone.w<0?ix.drawingZone.sx+ix.drawingZone.w:ix.drawingZone.sx
        const y=ix.drawingZone.h<0?ix.drawingZone.sy+ix.drawingZone.h:ix.drawingZone.sy
        dispatchBoard({type:'ADD_EL',el:{id:uid(),type:ix.drawingZone.type,x,y,w:Math.abs(ix.drawingZone.w),h:Math.abs(ix.drawingZone.h),rotation:0,fill:ix.drawingZone.type==='zone-ellipse'?'#ff3860':'#00e5ff',stroke:ix.drawingZone.type==='zone-ellipse'?'#ff3860':'#00e5ff',opacity:.18,dashed:false,lineW:1.8}})
      }
      ix.drawingZone=null;tempRef.current.zone=null;forceUpdate()
    }
  },[getPos, board.selected])

  useEffect(()=>{
    function onKey(e){
      const tag = e.target.tagName.toUpperCase()
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable
      if (isInput) return

      if (e.key === 'Delete' || e.key === 'Backspace') {
        dispatchBoard({type:'DEL_SEL'})
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        dispatchBoard({type:'UNDO'})
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault()   // en el navegador Ctrl+D es "agregar a favoritos"
        /* Este efecto se registra una sola vez, así que no puede llamar a
           duplicarSeleccion(): quedaría mirando el board del primer render.
           El reducer ya sabe qué hay seleccionado; isPlaying sale del ref. */
        if (!isPlayingRef.current) dispatchBoard({ type:'DUP_SEL', id: uid() })
      }
      if (e.key === 'Escape') {
        setTool('select')
        dispatchBoard({type:'SELECT', sel:null})
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  },[])

  function confirmText(){
    const ix=ixRef.current
    if(textValue.trim()&&ix.tempTextPos){
      dispatchBoard({type:'ADD_EL',el:{id:uid(),type:'text',x:ix.tempTextPos.x,y:ix.tempTextPos.y,rotation:0,label:textValue.trim(),color:'#fff',fontSize:13,bold:false,bg:true}})
    }
    setTextModal(false);setTextValue('');ix.tempTextPos=null
  }

  const handleVideoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.type !== 'video/mp4' && file.type !== 'video/webm') {
        showToast("Solo MP4 o WebM cortos mostro.", "warning"); return;
      }
      if (file.size > 20 * 1024 * 1024) { 
        showToast("El video es muy pesado. Máximo 20MB.", "warning"); return;
      }
      setVideoFile(file);
      setVideoPreview(URL.createObjectURL(file));
    }
  };

  function exportarPNG(escala) {
    const s = escala || 2
    const baseH = getBaseH(pitchCfg.variant)
    const off = document.createElement('canvas')
    off.width = Math.round(BASE_W * s)
    off.height = Math.round(baseH * s)
    const octx = off.getContext('2d')
    octx.setTransform(s, 0, 0, s, 0, 0)
    /* selected en null y sin temp: el PNG no se lleva el halo de seleccion
       ni la flecha a medio dibujar. Tampoco se pasan cebolla ni trayectos:
       el fantasma y los caminos son ayudas de edicion, no parte del grafico. */
    renderBoard(octx, {
      elements: board.elements,
      arrows: board.arrows,
      selected: null,
      pitchCfg,
      tempArrow: null,
      tempZone: null,
      isMobile: false,
    })
    return off.toDataURL('image/png')
  }

  const confirmarGuardado = async () => {
    if (!nombreTarea.trim()) { showToast("Poné un nombre a la tarea antes de guardar.","warning"); return }

    setIsUploading(true);

    const finalFrames=[...frames]
    finalFrames[frameIdx]={...finalFrames[frameIdx],elements:JSON.parse(JSON.stringify(board.elements)),arrows:JSON.parse(JSON.stringify(board.arrows))}

    /* Antes se exportaba canvasRef.toDataURL(): salia con la resolucion,
       el zoom, el pan y la rotacion de la pantalla del que guardaba. Ahora
       se pinta en un canvas aparte, siempre apaisado y a 2x, para que el
       grafico de la tarea sea igual en cualquier dispositivo. */
    const dataURL = exportarPNG(2)
    const club_id = localStorage.getItem('club_id')||'club_default'

    let url_video_mp4 = tareaAEditar?.video_mp4_url || null;

    try {
      if (videoFile) {
        const fileExt = videoFile.name.split('.').pop();
        const fileName = `ct_${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('videos_tareas').upload(fileName, videoFile, { cacheControl: '31536000' });
        if (uploadError) throw uploadError;
        const { data: { publicUrl } } = supabase.storage.from('videos_tareas').getPublicUrl(fileName);
        url_video_mp4 = publicUrl;
      }

      const payload = {
        club_id, titulo:nombreTarea,
        espacio: pitchCfg.variant,
        url_grafico: dataURL,
        editor_data: { frames:finalFrames, cancha:{ tamaño:pitchCfg.variant, material:pitchCfg.material, goals:pitchCfg.goals, areas:pitchCfg.areas||'both', showZones:pitchCfg.showZones } },
        categoria_recomendada: fichaTecnica.categoria_recomendada,
        categoria_ejercicio:   fichaTecnica.categoria_ejercicio,
        fase_juego:            fichaTecnica.fase_juego,
        subfase_juego:         fichaTecnica.subfase_juego || null,
        formato_tarea:         fichaTecnica.formato_tarea,
        duracion_estimada:     parseInt(fichaTecnica.duracion_estimada)||0,
        intensidad_rpe:        parseInt(fichaTecnica.intensidad_rpe)||0,
        jugadores_involucrados:fichaTecnica.jugadores_involucrados,
        objetivo_principal:    fichaTecnica.objetivo_principal,
        descripcion:           fichaTecnica.descripcion,
        video_url:             fichaTecnica.video_url,
        video_mp4_url:         url_video_mp4,
      }

      if (tareaIdEditando) {
        const {error}=await supabase.from('tareas').update(payload).eq('id',tareaIdEditando)
        if(error)throw error
        showToast("¡Tarea ACTUALIZADA con éxito!","success")
        navigate('/banco-tareas')
      } else {
        const {data:tareaNueva,error}=await supabase.from('tareas').insert([payload]).select('id').single()
        if(error)throw error

        const borradorStr = sessionStorage.getItem('borradorSesion')
        if (borradorStr && tareaNueva?.id) {
          try {
            const borrador = JSON.parse(borradorStr)
            const idsPrev = Array.isArray(borrador.tareas_ids) ? borrador.tareas_ids : []
            borrador.tareas_ids = [...new Set([...idsPrev, tareaNueva.id])]
            sessionStorage.setItem('borradorSesion', JSON.stringify(borrador))
            showToast("¡Tarea creada y agregada a la sesión!","success")
            navigate(borrador.returnTo || '/planificador-semanal')
            return
          } catch(e) {
            console.error("No se pudo enganchar la tarea al borrador:", e)
          }
        }

        showToast("¡Nueva Ficha Táctica guardada!","success")
        setShowModal(false)
        setFrames([{id:'frame-0',elements:[],arrows:[]}])
        dispatchBoard({type:'LOAD',elements:[],arrows:[]})
        setFrameIdx(0); setNombreTarea(''); setVideoFile(null); setVideoPreview(null);
      }
    } catch(err) { 
      showToast("Error al guardar: "+err.message,"error") 
    } finally {
      setIsUploading(false);
    }
  }

  const upPitch = (patch) => setPitchCfg(p=>({...p,...patch}))

  const TOOLS_PLAYERS = [
    {id:'home',    icon:<Punto c={TEAM_COLORS['home']} />, label:'Local'},
    {id:'away',    icon:<Punto c={TEAM_COLORS['away']} />, label:'Visit.'},
    {id:'verde',   icon:<Punto c={TEAM_COLORS['verde']} />, label:'Verde'},
    {id:'blanco',    icon:<Punto c={TEAM_COLORS['blanco']} />, label:'Blanco'},
    {id:'gk-ama',  icon:<Punto c={TEAM_COLORS['gk-ama']} />, label:'Arq. Ama'},
    {id:'gk-vio',  icon:<Punto c={TEAM_COLORS['gk-vio']} />, label:'Arq. Vio'},
    {id:'staff',   icon:<Punto c={TEAM_COLORS['staff']} />, label:'Staff'},
  ]
  const TOOLS_MAT = [
    {id:'ball',       icon:<Icono nombre="pelota" size="1em" />, label:'Pelota'},
    {id:'cono_alto',  icon:<Icono nombre="triangulo" size="1em" style={{color:'#f97316'}} relleno="propio" />, label:'Cono Alto'},
    {id:'cono_plato', icon:<Punto c={{fill:'#facc15',stroke:'#fde047'}} plano />, label:'Cono Plano'},
    {id:'valla',      icon:<Icono nombre="valla" size="1em" />, label:'Valla'},
    {id:'mini_arco',  icon:<Icono nombre="arco" size="0.85em" />, label:'Mini Arco'},
    {id:'arco',       icon:<Icono nombre="arco" size="1em" />, label:'Arco'},
  ]
  const TOOLS_ANNOT = [
    {id:'arrow-pase',       icon:<MuestraFlecha estilo="arrow-pase" />, label:'Pase',       color:ARROW_STYLES['arrow-pase'].color},
    {id:'arrow-conduccion', icon:<MuestraFlecha estilo="arrow-conduccion" />, label:'Conducción', color:ARROW_STYLES['arrow-conduccion'].color},
    {id:'arrow-disparo',    icon:<MuestraFlecha estilo="arrow-disparo" />, label:'Disparo',    color:ARROW_STYLES['arrow-disparo'].color},
    {id:'arrow-presion',    icon:<MuestraFlecha estilo="arrow-presion" />, label:'Presión',    color:ARROW_STYLES['arrow-presion'].color},
    {id:'zone-rect',        icon:<Icono nombre="cuadrado" size="1em" />, label:'Zona Rect.'},
    {id:'zone-ellipse',     icon:<Icono nombre="circulo" size="1em" />, label:'Zona Elipse'},
    {id:'text',             icon:'T',  label:'Texto'},
  ]

  const selData = board.selected
    ? (board.selected.isArrow ? board.arrows.find(a=>a.id===board.selected.id) : board.elements.find(e=>e.id===board.selected.id))
    : null

  const upSel = (patch) => { if(!board.selected)return; dispatchBoard({type:'UPDATE_SEL',id:board.selected.id,isArrow:board.selected.isArrow,...patch}) }

  const PLAYER_TYPES=['home','away','verde','blanco','gk-ama','gk-vio','staff']
  const isPlayer = selData && PLAYER_TYPES.includes(selData.type)
  const isZone   = selData && (selData.type==='zone-rect'||selData.type==='zone-ellipse')
  const isArrow  = board.selected?.isArrow

  function toHexSafe(c){
    if(!c) return '#ffffff'
    if(c.startsWith('#')) {
      if (c.length === 4) return '#' + c[1]+c[1]+c[2]+c[2]+c[3]+c[3]
      return c.slice(0,7)
    }
    if(c.startsWith('rgb')){
      const m=c.match(/\d+/g);
      if(m && m.length >= 3) return '#'+[m[0],m[1],m[2]].map(x=>(+x).toString(16).padStart(2,'0')).join('')
    }
    return '#ffffff'
  }

  const vrtLabel = PITCH_VARIANTS[pitchCfg.variant]?.label || ''

  return (
    <div className={`${moderna ? 'ct-root ct-moderna' : 'ct-root'}${showModal || textModal ? ' con-ventana' : ''}`}>

      {!esMovil && (
        <div className={`ct-header${tareaIdEditando?' edit-mode':''}`}>
          <button className="ct-tbtn" onClick={volver} title="Volver a la pantalla anterior" style={{flexShrink:0}}><Icono nombre="volver" size="1.1em" relleno="propio" style={{ marginRight: 4 }} />Volver</button>
          <div style={{width:1,height:26,background:'var(--border)',flexShrink:0}}/>

          {tareaIdEditando && <div style={{background:'var(--blue)',color:'#fff',padding:'4px 10px',borderRadius:'6px',fontSize:'0.75rem',fontWeight:'bold',flexShrink:0}}>MODO EDICIÓN</div>}

          <input
            className="ct-input" placeholder="Título de la tarea..."
            value={nombreTarea} onChange={e=>setNombreTarea(e.target.value)}
            disabled={isPlaying} style={{width:250}}
          />

          <button className="ct-tbtn" onClick={()=>dispatchBoard({type:'UNDO'})} disabled={isPlaying}><Icono nombre="deshacer" size="1.1em" relleno="propio" style={{ marginRight: 4 }} />Deshacer</button>
          <button className="ct-tbtn" style={{color:'var(--red)'}} onClick={()=>{if(confirm('¿Limpiar todo?'))dispatchBoard({type:'CLEAR'})}}><Icono nombre="cerrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Limpiar</button>
          <button className="ct-tbtn" onClick={toggleIman} aria-pressed={iman}
            title="Guías de alineación al mover conos, vallas, arcos y zonas. Mantené Alt o Shift para soltar libre."
            style={iman?{color:'#ff2bd6',borderColor:'rgba(255,43,214,.5)'}:undefined}>
            <Icono nombre="mira" size="1.1em" relleno="propio" style={{ marginRight: 4 }} />Imán {iman?'sí':'no'}
          </button>

          <div style={{flex:1}}/>

          <button
            className="ct-save-btn"
            style={{background:tareaIdEditando?'var(--blue)':'var(--accent)',color:tareaIdEditando?'#fff':'#000'}}
            onClick={()=>setShowModal(true)}
          >
            <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tareaIdEditando?'ACTUALIZAR':'GUARDAR TAREA'}
          </button>
        </div>
      )}

      <div className="ct-workspace">

        {!esMovil && (
          <aside className="ct-sidebar">
            {/* Seleccionar es la herramienta que más se usa y estaba al fondo
                de todo, bajo un título "Modos". Ahora abre el menú. */}
            <div className={`ct-tool-sel${tool==='select'?' on':''}`} onClick={()=>setTool('select')}>
              <span className="ti"><Icono nombre="seleccionar" size="1em" /></span> Seleccionar / Mover
            </div>

            <SeccionSidebar titulo="Formaciones" abierta={seccionesAbiertas.formaciones} onToggle={()=>toggleSeccion('formaciones')}>
              <div className="ct-grid s1">
                {CLAVES_FORMACION.map(k=>(
                  <div key={k} className="ct-tool wide" title={FORMACIONES[k].ayuda} onClick={()=>ponerFormacion(k,'propio')}>
                    <span className="ti"><Icono nombre="formacion" size="1em" /></span>{FORMACIONES[k].label}
                  </div>
                ))}
                <div className="ct-tool wide" style={{color:'var(--red)',borderColor:'rgba(239,68,68,.35)'}}
                     title="Pone el 3-1 del rival, enfrentado y en su color"
                     onClick={()=>ponerFormacion('3-1','rival')}>
                  <span className="ti"><Icono nombre="formacion" size="1em" /></span>3-1 del rival
                </div>
              </div>
            </SeccionSidebar>

            <div className="ct-div"/>
            <SeccionSidebar titulo="Jugadores" abierta={seccionesAbiertas.jugadores} onToggle={()=>toggleSeccion('jugadores')}>
              <div className="ct-grid">
                {TOOLS_PLAYERS.map(t=>(
                  <div key={t.id} className={`ct-tool${tool===t.id?' on':''}`} onClick={()=>setTool(t.id)}>
                    <span className="ct-dot" style={{background:TEAM_COLORS[t.id].fill,borderColor:TEAM_COLORS[t.id].stroke}}/>
                    {t.label}
                  </div>
                ))}
              </div>
            </SeccionSidebar>

            <div className="ct-div"/>
            <SeccionSidebar titulo="Materiales" abierta={seccionesAbiertas.materiales} onToggle={()=>toggleSeccion('materiales')}>
              <div className="ct-grid">
                {TOOLS_MAT.map(t=>(
                  <div key={t.id} className={`ct-tool${tool===t.id?' on':''}`} onClick={()=>setTool(t.id)}>
                    <span className="ti">{t.icon}</span>{t.label}
                  </div>
                ))}
              </div>
            </SeccionSidebar>

            <div className="ct-div"/>
            <SeccionSidebar titulo="Anotaciones" abierta={seccionesAbiertas.anotaciones} onToggle={()=>toggleSeccion('anotaciones')}>
              <div className="ct-grid">
                {TOOLS_ANNOT.map(t=>(
                  <div key={t.id} className={`ct-tool${tool===t.id?' on':''}`} onClick={()=>setTool(t.id)}>
                    <span className="ti" style={t.color?{color:t.color}:undefined}>{t.icon}</span>{t.label}
                  </div>
                ))}
              </div>
            </SeccionSidebar>
          </aside>
        )}

        <div className="ct-canvas-area" ref={areaRef}>
          {esMovil && (
            <>
              <div style={{position:'absolute',top:0,left:0,right:0,height:'calc(env(safe-area-inset-top, 0px) + 60px)',background:'linear-gradient(to bottom,rgba(0,0,0,.85),transparent)',zIndex:10,pointerEvents:'none'}}/>
              <button aria-label="Volver" onClick={volver} style={{position:'absolute',top:'calc(env(safe-area-inset-top, 0px) + 10px)',left:12,zIndex:20,background:'rgba(0,0,0,.7)',border:'1px solid #3a3f55',color:'#fff',width:38,height:38,borderRadius:'50%',fontSize:'1.1rem',display:'flex',alignItems:'center',justifyContent:'center',backdropFilter:'blur(8px)',WebkitBackdropFilter:'blur(8px)'}}><Icono nombre="volver" size="1.1em" /></button>
              {tareaIdEditando && <div style={{position:'absolute',top:'calc(env(safe-area-inset-top, 0px) + 14px)',left:60,zIndex:20,background:'var(--blue)',color:'#fff',padding:'4px 8px',borderRadius:5,fontSize:'0.7rem',fontWeight:'bold'}}>EDICIÓN</div>}
              <button onClick={()=>setShowModal(true)} style={{position:'absolute',top:'calc(env(safe-area-inset-top, 0px) + 10px)',right:12,zIndex:20,background:tareaIdEditando?'var(--blue)':'var(--accent)',color:tareaIdEditando?'#fff':'#000',border:'none',padding:'0 16px',height:38,borderRadius:18,fontSize:'.82rem',fontWeight:'bold',display:'flex',alignItems:'center',justifyContent:'center',backdropFilter:'blur(8px)',WebkitBackdropFilter:'blur(8px)'}}>
                <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tareaIdEditando?'ACT.':'GUARDAR'}
              </button>
            </>
          )}

          <canvas
            ref={canvasRef}
            className="ct-canvas"
            width={Math.round(cvSize.w * dpr)} height={Math.round(cvSize.h * dpr)}
            style={{touchAction:'none', width: cvSize.w + 'px', height: cvSize.h + 'px'}}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {esMovil && (
            <button onClick={toggleIman} aria-pressed={iman} aria-label="Guías de alineación"
              title="Guías de alineación al mover materiales"
              style={{position:'absolute',bottom:'96px',right:12,zIndex:20,background:'rgba(0,0,0,.72)',border:`1px solid ${iman?'#ff2bd6':'#3a3f55'}`,color:iman?'#ff2bd6':'#9ca3af',height:38,padding:'0 12px',borderRadius:19,fontSize:'.78rem',fontWeight:'bold',display:'flex',alignItems:'center',gap:6,backdropFilter:'blur(8px)',WebkitBackdropFilter:'blur(8px)'}}>
              <Icono nombre="mira" size="1.1em" relleno="propio" />Imán {iman?'sí':'no'}
            </button>
          )}
          {view.zoom > 1.01 && (
            <button onClick={resetVista} title="Restablecer zoom"
              style={{position:'absolute',bottom:esMovil?'96px':'16px',left:12,zIndex:20,background:'rgba(0,0,0,.72)',border:'1px solid #3a3f55',color:'#fff',height:38,padding:'0 12px',borderRadius:19,fontSize:'.78rem',fontWeight:'bold',display:'flex',alignItems:'center',gap:6,backdropFilter:'blur(8px)',WebkitBackdropFilter:'blur(8px)'}}>
              <Icono nombre="buscar" size="1.1em" relleno="propio" />{view.zoom.toFixed(1)}× · Reset
            </button>
          )}

        </div>

        {!esMovil && (
          <aside className="ct-propbar">
            <div className="ct-prop-title">{!selData ? 'Ajustes de Pista' : 'Propiedades'}</div>
            
            {!selData ? (
              <>
                <div className="ct-psec"><div className="ct-psec-title">Dimensiones</div></div>
                <div className="ct-prop-row">
                  <select className="ct-pinput" value={pitchCfg.variant} disabled={isPlaying} style={{width:'100%',textAlign:'left'}}
                    onChange={e=>upPitch({variant:e.target.value})}>
                    {Object.entries(PITCH_VARIANTS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>

                <div className="ct-psec"><div className="ct-psec-title">Superficie</div></div>
                <div className="ct-prop-row">
                  <select className="ct-pinput" value={pitchCfg.material} onChange={e=>upPitch({material:e.target.value})} style={{width:'100%',textAlign:'left'}}>
                    {Object.entries(MATERIAL_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
                  </select>
                </div>

                <div className="ct-psec"><div className="ct-psec-title">Porterías</div></div>
                <div className="ct-prop-row">
                  <select className="ct-pinput" value={pitchCfg.goals} onChange={e=>upPitch({goals:e.target.value})} style={{width:'100%',textAlign:'left'}}>
                    <option value="both">Ambas (Partido)</option>
                    <option value="left">Izquierda</option>
                    <option value="right">Derecha</option>
                    <option value="none">Ninguna</option>
                  </select>
                </div>

                {pitchCfg.showZones && pitchCfg.variant !== '20x20_central' && (
                  <>
                    <div className="ct-psec"><div className="ct-psec-title">Áreas</div></div>
                    <div className="ct-prop-row">
                      <select className="ct-pinput" value={pitchCfg.areas || 'both'} onChange={e=>upPitch({areas:e.target.value})} style={{width:'100%',textAlign:'left'}}>
                        <option value="both">Ambas</option>
                        <option value="left">Izquierda</option>
                        <option value="right">Derecha</option>
                      </select>
                    </div>
                  </>
                )}

                {frames.length > 1 && frameIdx > 0 && (
                  <>
                    <div className="ct-psec"><div className="ct-psec-title">Duración de este tramo</div></div>
                    <div className="ct-prop-row">
                      <span className="ct-prop-lbl">Llegar acá en</span>
                      <div style={{display:'flex',alignItems:'center',gap:6}}>
                        <input className="ct-pinput" type="range" min={300} max={3000} step={100}
                          value={frames[frameIdx]?.duracion ?? 800}
                          onChange={e=>cambiarDuracion(Number(e.target.value))} style={{width:74}} />
                        <span style={{fontSize:10,color:'var(--text)',width:34,textAlign:'right'}}>
                          {((frames[frameIdx]?.duracion ?? 800)/1000).toFixed(1)}s
                        </span>
                      </div>
                    </div>
                    <div style={{fontSize:9,color:'var(--muted)',padding:'0 14px 8px',lineHeight:1.4}}>
                      Un pase corto y una corrida de 30 metros no duran lo mismo.
                    </div>
                  </>
                )}

                <div className="ct-psec"><div className="ct-psec-title">Espejar la jugada</div></div>
                <div className="ct-prop-row">
                  <span className="ct-prop-lbl">Este fotograma</span>
                  <div className="ct-seg">
                    <div className="ct-sopt" title="La misma jugada por la otra punta de la cancha" onClick={()=>espejarJugada('horizontal')}><Icono nombre="espejarH" size="1.2em" /></div>
                    <div className="ct-sopt" title="La misma jugada por el otro lado" onClick={()=>espejarJugada('vertical')}><Icono nombre="espejarV" size="1.2em" /></div>
                  </div>
                </div>

                <div className="ct-psec"><div className="ct-psec-title">Mostrar elementos</div></div>
                <div className="ct-prop-row">
                  <span className="ct-prop-lbl">Áreas y Puntos</span>
                  <div className="ct-seg">
                    <div className={`ct-sopt${pitchCfg.showZones?' on':''}`} onClick={()=>upPitch({showZones:true})}>Sí</div>
                    <div className={`ct-sopt${!pitchCfg.showZones?' on':''}`} onClick={()=>upPitch({showZones:false})}>No</div>
                  </div>
                </div>
                <div className="ct-prop-row">
                  <span className="ct-prop-lbl">MicroZonas (Grilla)</span>
                  <div className="ct-seg">
                    <div className={`ct-sopt${pitchCfg.showGrid?' on':''}`} onClick={()=>upPitch({showGrid:true})}>Sí</div>
                    <div className={`ct-sopt${!pitchCfg.showGrid?' on':''}`} onClick={()=>upPitch({showGrid:false})}>No</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="ct-psec"><div className="ct-psec-title">Tipo</div></div>
                <div className="ct-prop-row"><span className="ct-prop-lbl">Elemento</span><span style={{fontSize:10,color:'var(--accentb)',fontWeight:'bold'}}>{isArrow?(ARROW_STYLES[selData.style]?.label||selData.style):selData.type.toUpperCase()}</span></div>

                {!isArrow && (
                  <>
                    <div className="ct-psec"><div className="ct-psec-title">Transformación</div></div>
                    <div className="ct-prop-row">
                      <span className="ct-prop-lbl">Rotación</span>
                      <div style={{display:'flex', alignItems:'center', gap:5}}>
                        <input className="ct-pinput" type="range" min={0} max={359} step={5} value={selData.rotation||0} onChange={e=>upSel({rotation:+e.target.value})} style={{width:80}} />
                        <span style={{fontSize:10, color:'var(--text)', width:25, textAlign:'right'}}>{selData.rotation||0}°</span>
                      </div>
                    </div>
                  </>
                )}

                {isPlayer && <>
                  <div className="ct-psec"><div className="ct-psec-title">Jugador</div></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Etiqueta / N°</span><input className="ct-pinput" value={selData.label||''} maxLength={3} onChange={e=>upSel({label:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Color</span><input type="color" style={{width:50,height:26,borderRadius:5,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||TEAM_COLORS[selData.type]?.fill)} onChange={e=>upSel({color:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Tamaño</span><div className="ct-seg">{[['sm','S'],['md','M'],['lg','L']].map(([v,l])=><div key={v} className={`ct-sopt${(selData.size||'md')===v?' on':''}`} onClick={()=>upSel({size:v})}>{l}</div>)}</div></div>
                </>}

                {selData.type==='text' && <>
                  <div className="ct-psec"><div className="ct-psec-title">Texto</div></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Contenido</span><input className="ct-pinput w" value={selData.label||''} onChange={e=>upSel({label:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Tamaño</span><input className="ct-pinput" type="number" value={selData.fontSize||13} min={8} max={60} onChange={e=>upSel({fontSize:+e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Color</span><input type="color" style={{width:50,height:26,borderRadius:5,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||'#fff')} onChange={e=>upSel({color:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Negrita</span><div className="ct-seg"><div className={`ct-sopt${selData.bold?' on':''}`} onClick={()=>upSel({bold:!selData.bold})}>B</div></div></div>
                </>}

                {isZone && <>
                  <div className="ct-psec"><div className="ct-psec-title">Zona</div></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Color</span><input type="color" style={{width:50,height:26,borderRadius:5,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.fill||'#00e5ff')} onChange={e=>upSel({fill:e.target.value,stroke:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Opacidad</span><input className="ct-pinput" type="range" min={0.03} max={0.6} step={0.01} value={selData.opacity??0.18} onChange={e=>upSel({opacity:+e.target.value})} style={{width:80}} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Borde</span><input className="ct-pinput" type="range" min={0.5} max={5} step={0.5} value={selData.lineW??1.8} onChange={e=>upSel({lineW:+e.target.value})} style={{width:80}} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Punteado</span><div className="ct-seg"><div className={`ct-sopt${selData.dashed?' on':''}`} onClick={()=>upSel({dashed:true})}>Sí</div><div className={`ct-sopt${!selData.dashed?' on':''}`} onClick={()=>upSel({dashed:false})}>No</div></div></div>
                </>}

                {isArrow && <>
                  <div className="ct-psec"><div className="ct-psec-title">Flecha</div></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Color</span><input type="color" style={{width:50,height:26,borderRadius:5,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||'#fff')} onChange={e=>upSel({color:e.target.value})} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Curvatura</span><input className="ct-pinput" type="range" min={-0.5} max={0.5} step={0.05} value={selData.curve||0} onChange={e=>upSel({curve:+e.target.value})} style={{width:80}} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Grosor</span><input className="ct-pinput" type="range" min={1} max={6} step={0.5} value={selData.lineW||2} onChange={e=>upSel({lineW:+e.target.value})} style={{width:80}} /></div>
                  <div className="ct-prop-row"><span className="ct-prop-lbl">Punteado</span><div className="ct-seg"><div className={`ct-sopt${selData.dashed?' on':''}`} onClick={()=>upSel({dashed:true})}>Sí</div><div className={`ct-sopt${!selData.dashed?' on':''}`} onClick={()=>upSel({dashed:false})}>No</div></div></div>
                </>}

                {!isArrow && (
                  <div className="ct-psec">
                    <div className="ct-psec-title">Copiar</div>
                    <div className="ct-sopt" style={{textAlign:'center',padding:'6px'}} onClick={duplicarSeleccion}>
                      ⧉ Duplicar <span style={{opacity:.55}}>(Ctrl+D)</span>
                    </div>
                  </div>
                )}

                <div className="ct-psec">
                  <div className="ct-psec-title">Capas</div>
                  <div style={{display:'flex',gap:3,paddingBottom:4}}>
                    <div className="ct-sopt" style={{flex:1,textAlign:'center'}} onClick={()=>dispatchBoard({type:'LAYER',dir:'front'})}><Icono nombre="subirFlecha" size="1em" style={{ marginRight: 4 }} />Arriba</div>
                    <div className="ct-sopt" style={{flex:1,textAlign:'center'}} onClick={()=>dispatchBoard({type:'LAYER',dir:'back'})}><Icono nombre="bajarFlecha" size="1em" style={{ marginRight: 4 }} />Abajo</div>
                  </div>
                </div>
                <button className="ct-del-btn" onClick={()=>dispatchBoard({type:'DEL_SEL'})}><Icono nombre="borrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Eliminar Elemento</button>
              </>
            )}
          </aside>
        )}
      </div>

      {!esMovil && (
        <div className="ct-bottombar">
          <TimelineBar
            avance={avance} onAvance={irAAvance} onSalirScrub={salirDelScrub}
            enScrub={!!animSnapshot && !isPlaying}
            verCebolla={verCebolla} onToggleCebolla={toggleCebolla}
            frames={frames} frameIdx={frameIdx} isPlaying={isPlaying}
            onPlay={togglePlay} onGo={cambiarFrame} onDup={duplicarFrameActual}
            onAdd={agregarFrameVacio} onDel={eliminarFrame}
          />
          <span className="ct-status">{vrtLabel} · Editor Pro</span>
        </div>
      )}

      {esMovil && panelMovil==='elementos' && (
        <div className="ct-mob-sheet">
          <div className="ct-mob-sheet-handle"/>
          <div className="ct-mob-sheet-title">
            <span>Jugadores &amp; Materiales</span>
            <button aria-label="Cerrar" className="ct-mob-sheet-close" onClick={()=>setPanelMovil(null)}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
          </div>
          <div style={{fontSize:'9px',fontWeight:700,letterSpacing:'1.5px',color:'var(--muted2)',textTransform:'uppercase',marginBottom:8}}>Jugadores</div>
          <div className="ct-mob-tools-grid" style={{marginBottom:12}}>
            {TOOLS_PLAYERS.map(t=>(
              <div key={t.id} className={`ct-mob-tool${tool===t.id?' on':''}`} onClick={()=>{setTool(t.id);setPanelMovil(null)}}>
                <span className="ti">{t.icon}</span>{t.label}
              </div>
            ))}
          </div>
          <div style={{fontSize:'9px',fontWeight:700,letterSpacing:'1.5px',color:'var(--muted2)',textTransform:'uppercase',marginBottom:8}}>Materiales</div>
          <div className="ct-mob-tools-grid">
            {TOOLS_MAT.map(t=>(
              <div key={t.id} className={`ct-mob-tool${tool===t.id?' on':''}`} onClick={()=>{setTool(t.id);setPanelMovil(null)}}>
                <span className="ti">{t.icon}</span>{t.label}
              </div>
            ))}
          </div>
        </div>
      )}
      {esMovil && panelMovil==='trazos' && (
        <div className="ct-mob-sheet">
          <div className="ct-mob-sheet-handle"/>
          <div className="ct-mob-sheet-title">
            <span>Anotaciones y Zonas</span>
            <button aria-label="Cerrar" className="ct-mob-sheet-close" onClick={()=>setPanelMovil(null)}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
          </div>
          <div className="ct-mob-tools-grid">
            {TOOLS_ANNOT.map(t=>(
              <div key={t.id} className={`ct-mob-tool${tool===t.id?' on':''}`} onClick={()=>{setTool(t.id);setPanelMovil(null)}}>
                <span className="ti">{t.icon}</span>{t.label}
              </div>
            ))}
          </div>
        </div>
      )}
      {esMovil && panelMovil==='anim' && (
        <div className="ct-mob-sheet">
          <div className="ct-mob-sheet-handle"/>
          <div className="ct-mob-sheet-title">
            <span>Línea de Tiempo</span>
            <button aria-label="Cerrar" className="ct-mob-sheet-close" onClick={()=>setPanelMovil(null)}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
          </div>
          <div className="ct-mob-anim-grid">
            {frames.map((f,i)=>(
              <div key={f.id} className={`ct-mob-frame-chip${i===frameIdx?' on':''}`} onClick={()=>{cambiarFrame(i);setPanelMovil(null)}}>
                {i+1}
                {i===frameIdx&&frames.length>1&&(
                  <button aria-label="Eliminar" className="del-x" onClick={e=>{e.stopPropagation();eliminarFrame(i)}}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                )}
              </div>
            ))}
          </div>
          <div className="ct-mob-anim-actions">
            <button className="ct-mob-anim-btn" style={{background:'rgba(59,130,246,.08)',borderColor:'var(--blue)',color:'var(--blue)'}} onClick={()=>{duplicarFrameActual();setPanelMovil(null)}}><Icono nombre="siguiente" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Continuar</button>
            <button className="ct-mob-anim-btn" onClick={()=>{agregarFrameVacio();setPanelMovil(null)}}><Icono nombre="agregar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Vacío</button>
          </div>
          <button className="ct-mob-play-btn" style={{background:isPlaying?'#ef4444':'var(--accent)',color:isPlaying?'#fff':'#000'}} onClick={()=>{togglePlay();if(!isPlaying)setPanelMovil(null)}}>
            <Icono nombre={isPlaying?'detener':'reproducir'} size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{isPlaying?'Detener':'Reproducir Jugada'}
          </button>
        </div>
      )}
      {esMovil && panelMovil==='config' && (
        <div className="ct-mob-sheet">
          <div className="ct-mob-sheet-handle"/>
          <div className="ct-mob-sheet-title">
            <span>Ajustes de Pista</span>
            <button aria-label="Cerrar" className="ct-mob-sheet-close" onClick={()=>setPanelMovil(null)}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
          </div>
          <div className="ct-mob-config-row">
            <div className="ct-mob-config-lbl">Dimensiones</div>
            <select className="ct-mob-config-select" value={pitchCfg.variant} onChange={e=>upPitch({variant:e.target.value})}>
              {Object.entries(PITCH_VARIANTS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div className="ct-mob-config-row">
            <div className="ct-mob-config-lbl">Superficie</div>
            <select className="ct-mob-config-select" value={pitchCfg.material} onChange={e=>upPitch({material:e.target.value})}>
              {Object.entries(MATERIAL_LABELS).map(([k,l])=><option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="ct-mob-config-row">
            <div className="ct-mob-config-lbl">Porterías</div>
            <select className="ct-mob-config-select" value={pitchCfg.goals} onChange={e=>upPitch({goals:e.target.value})}>
              <option value="both">Ambas (Partido)</option>
              <option value="left">Izquierda</option>
              <option value="right">Derecha</option>
              <option value="none">Ninguna</option>
            </select>
          </div>
          {pitchCfg.showZones && pitchCfg.variant !== '20x20_central' && (
            <div className="ct-mob-config-row">
              <div className="ct-mob-config-lbl">Áreas</div>
              <select className="ct-mob-config-select" value={pitchCfg.areas || 'both'} onChange={e=>upPitch({areas:e.target.value})}>
                <option value="both">Ambas</option>
                <option value="left">Izquierda</option>
                <option value="right">Derecha</option>
              </select>
            </div>
          )}
          <div className="ct-mob-config-row">
            <div className="ct-mob-config-lbl">Áreas y Puntos</div>
            <div className="ct-mob-config-toggles">
              <button className={`ct-mob-toggle${pitchCfg.showZones?' on':''}`} onClick={()=>upPitch({showZones:true})}>Sí</button>
              <button className={`ct-mob-toggle${!pitchCfg.showZones?' on':''}`} onClick={()=>upPitch({showZones:false})}>No</button>
            </div>
          </div>
          <div className="ct-mob-config-row">
            <div className="ct-mob-config-lbl">MicroZonas (Grilla)</div>
            <div className="ct-mob-config-toggles">
              <button className={`ct-mob-toggle${pitchCfg.showGrid?' on':''}`} onClick={()=>upPitch({showGrid:true})}>Sí</button>
              <button className={`ct-mob-toggle${!pitchCfg.showGrid?' on':''}`} onClick={()=>upPitch({showGrid:false})}>No</button>
            </div>
          </div>
        </div>
      )}
      {esMovil && selData && panelMovil===null && !board.selected?.hideProps && (
        <div className="ct-mob-sheet" style={{maxHeight:'50vh'}}>
          <div className="ct-mob-sheet-handle"/>
          <div className="ct-mob-sheet-title">
            <span>{isArrow?(ARROW_STYLES[selData.style]?.label||'Flecha'):selData.type.toUpperCase()}</span>
            <button aria-label="Cerrar" className="ct-mob-sheet-close" onClick={()=>dispatchBoard({type:'SELECT',sel:null})}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
          </div>
          {!isArrow && (
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Rotación</span>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <input type="range" min={0} max={359} step={5} value={selData.rotation||0} onChange={e=>upSel({rotation:+e.target.value})} style={{width:100}} />
                <span style={{fontSize:11,color:'var(--text)',width:28,textAlign:'right'}}>{selData.rotation||0}°</span>
              </div>
            </div>
          )}
          {isPlayer && <>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Etiqueta</span>
              <input className="ct-mob-pinput" value={selData.label||''} maxLength={3} onChange={e=>upSel({label:e.target.value})} style={{width:60,textAlign:'center'}} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Color</span>
              <input type="color" style={{width:46,height:30,borderRadius:6,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||TEAM_COLORS[selData.type]?.fill)} onChange={e=>upSel({color:e.target.value})} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Tamaño</span>
              <div className="ct-mob-seg">{[['sm','S'],['md','M'],['lg','L']].map(([v,l])=><div key={v} className={`ct-mob-sopt${(selData.size||'md')===v?' on':''}`} onClick={()=>upSel({size:v})}>{l}</div>)}</div>
            </div>
          </>}
          {selData.type==='text' && <>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Contenido</span>
              <input className="ct-mob-pinput" value={selData.label||''} onChange={e=>upSel({label:e.target.value})} style={{width:150,textAlign:'left'}} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Tamaño</span>
              <input className="ct-mob-pinput" type="number" value={selData.fontSize||13} min={8} max={60} onChange={e=>upSel({fontSize:+e.target.value})} style={{width:60}} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Color</span>
              <input type="color" style={{width:46,height:30,borderRadius:6,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||'#fff')} onChange={e=>upSel({color:e.target.value})} />
            </div>
          </>}
          {isZone && <>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Color</span>
              <input type="color" style={{width:46,height:30,borderRadius:6,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.fill||'#00e5ff')} onChange={e=>upSel({fill:e.target.value,stroke:e.target.value})} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Opacidad</span>
              <input type="range" min={0.03} max={0.6} step={0.01} value={selData.opacity??0.18} onChange={e=>upSel({opacity:+e.target.value})} style={{width:100}} />
            </div>
          </>}
          {isArrow && <>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Color</span>
              <input type="color" style={{width:46,height:30,borderRadius:6,border:'1px solid var(--border2)',cursor:'pointer'}} value={toHexSafe(selData.color||'#fff')} onChange={e=>upSel({color:e.target.value})} />
            </div>
            <div className="ct-mob-prop-row">
              <span className="ct-mob-prop-lbl">Curvatura</span>
              <input type="range" min={-0.5} max={0.5} step={0.05} value={selData.curve||0} onChange={e=>upSel({curve:+e.target.value})} style={{width:100}} />
            </div>
          </>}
          <button className="ct-mob-del-btn" onClick={()=>dispatchBoard({type:'DEL_SEL'})}><Icono nombre="borrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Eliminar Elemento</button>
        </div>
      )}

      {esMovil && (
        <div className="ct-mob-bottom-bar">
          <button className={`ct-mob-tab${tool==='select'&&!panelMovil?' on':''}`} onClick={()=>{setTool('select');setPanelMovil(null);dispatchBoard({type:'SELECT',sel:null})}}>
            <span className="tab-icon"><Icono nombre="mano" size="1.2em" relleno="propio" /></span>MOVER
          </button>
          <button className="ct-mob-tab" onClick={()=>dispatchBoard({type:'UNDO'})}>
            <span className="tab-icon"><Icono nombre="deshacer" size="1em" /></span>DESHACER
          </button>
          <div className="ct-mob-sep"/>
          <button className={`ct-mob-tab${panelMovil==='elementos'?' on':''}`} onClick={()=>setPanelMovil(p=>p==='elementos'?null:'elementos')}>
            <span className="tab-icon"><Icono nombre="paquete" size="1.2em" relleno="propio" /></span>FICHA
          </button>
          <button className={`ct-mob-tab${panelMovil==='trazos'?' on':''}`} onClick={()=>setPanelMovil(p=>p==='trazos'?null:'trazos')}>
            <span className="tab-icon"><Icono nombre="jugada" size="1.2em" relleno="propio" /></span>TRAZOS
          </button>
          <button className={`ct-mob-tab${panelMovil==='anim'?' on':''}`} onClick={()=>setPanelMovil(p=>p==='anim'?null:'anim')}>
            <span className="tab-icon"><Icono nombre={isPlaying?'detener':'video'} size="1em" /></span>JUGADA
          </button>
          <div className="ct-mob-sep"/>
          <button className={`ct-mob-tab${panelMovil==='config'?' on':''}`} onClick={()=>setPanelMovil(p=>p==='config'?null:'config')}>
            <span className="tab-icon"><Icono nombre="ajustes" size="1.2em" relleno="propio" /></span>PISTA
          </button>
        </div>
      )}

      {textModal && (
        <div className="ct-overlay">
          <div style={{background:'var(--s2)',border:'1px solid var(--border2)',borderRadius:10,padding:20,width:280,boxShadow:'0 24px 60px rgba(0,0,0,.7)'}}>
            <h3 style={{fontSize:13,marginBottom:12,fontWeight:700}}>Agregar texto</h3>
            <input className="campo" value={textValue} placeholder="Ej: Zona de presión alta" maxLength={60} autoFocus
              onChange={e=>setTextValue(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter')confirmText();if(e.key==='Escape'){setTextModal(false);setTextValue('')}}}
            />
            <div style={{display:'flex',gap:6,justifyContent:'flex-end',marginTop:4}}>
              <button className="ct-btn-sec" onClick={()=>{setTextModal(false);setTextValue('')}}>Cancelar</button>
              <button className="ct-btn-primary" onClick={confirmText}>Agregar</button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="ct-overlay">
          <div className={`ct-modal${tareaIdEditando?' blue-border':''}`}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,borderBottom:'1px solid #333',paddingBottom:15}}>
              <div>
                <h2 className={tareaIdEditando?'blue':''}>{tareaIdEditando?'Actualizar Ficha Técnica':'Ficha Técnica de la Tarea'}</h2>
                <span style={{color:'var(--muted)',fontSize:'0.8rem'}}>{vrtLabel}</span>
              </div>
              <button aria-label="Cerrar" onClick={() => {setShowModal(false); setVideoFile(null); setVideoPreview(tareaAEditar?.video_mp4_url || null)}} style={{background:'transparent',border:'none',color:'#fff',fontSize:'1.5rem',cursor:'pointer'}}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            </div>

            <div style={{marginBottom:20}}>
              <label className="campo-rotulo" style={{color:'var(--accent)'}}>Nombre de la Tarea *</label>
              <input type="text" className="campo" style={{borderColor:'var(--accent)'}} placeholder="Ej: Rondo 4v2 con finalización..." value={nombreTarea} onChange={e=>setNombreTarea(e.target.value)} />
            </div>

            {veniaDePlanificar && !tareaIdEditando && (
              <div style={{marginBottom:18,padding:'12px 14px',borderRadius:8,background:'rgba(0,230,118,0.08)',border:'1px solid rgba(0,230,118,0.4)',display:'flex',alignItems:'center',gap:10}}>
                <Icono nombre="deshacer" size={20} relleno="propio" style={{ color: 'var(--accent)' }} />
                <span style={{color:'var(--accent)',fontSize:'0.82rem',fontWeight:'bold'}}>Al guardar, esta tarea se agrega a la sesión y volvés al Planificador.</span>
              </div>
            )}

            <div style={{ marginBottom: 20, padding: '15px', border: '1px dashed #333', borderRadius: '8px', background: 'rgba(255,255,255,0.02)' }}>
              <label className="campo-rotulo" style={{ color: 'var(--info)' }}>Subir Video (Opcional - Reemplaza animación en el visor)</label>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <label style={{ padding: '8px 15px', background: '#1e3a8a', color: '#fff', borderRadius: '6px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 'bold' }}>
                  {videoFile || videoPreview ? 'Cambiar MP4' : 'Seleccionar MP4'}
                  <input type="file" accept="video/mp4,video/webm" style={{ display: 'none' }} onChange={handleVideoChange} />
                </label>
                {(videoFile || videoPreview) && (
                  <button onClick={() => {setVideoFile(null); setVideoPreview(null);}} style={{ background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', padding: '7px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem' }}>
                    Quitar
                  </button>
                )}
              </div>
              {videoPreview && (
                <div style={{ marginTop: '10px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #333', width: '200px' }}>
                  <video src={videoPreview} controls style={{ width: '100%', display: 'block' }} />
                </div>
              )}
            </div>

            <div style={{display:'grid',gridTemplateColumns:esMovil?'1fr':'1fr 1fr',gap:15,marginBottom:15}}>
              <div>
                <label className="campo-rotulo" style={{color: 'var(--amarillo)'}}>Categoría de la Tarea</label>
                <select className="campo" style={{borderColor: 'var(--amarillo)'}} value={fichaTecnica.categoria_recomendada} onChange={e=>setFichaTecnica({...fichaTecnica,categoria_recomendada:e.target.value})}>
                  <option value="Todas">Todas las Categorías</option>
                  {categoriasDisponibles.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="campo-rotulo">Naturaleza · Contenido</label>
                <select className="campo" value={fichaTecnica.categoria_ejercicio} onChange={e=>setFichaTecnica({...fichaTecnica,categoria_ejercicio:e.target.value})}>
                  {naturalezasOpts.map(n=><option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
                <span style={{display:'block',fontSize:'0.62rem',color:'var(--muted)',marginTop:4}}>Qué capacidad entrena</span>
              </div>
              <div>
                <label className="campo-rotulo">Fase del Juego · El Qué</label>
                <select className="campo" value={fichaTecnica.fase_juego}
                        onChange={e=>setFichaTecnica({...fichaTecnica,fase_juego:e.target.value,subfase_juego:''})}>
                  {FASES.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
                <span style={{display:'block',fontSize:'0.62rem',color:'var(--muted)',marginTop:4}}>Qué momento del juego</span>
              </div>
              <div>
                <label className="campo-rotulo">Situación</label>
                <select className="campo" value={fichaTecnica.subfase_juego}
                        onChange={e=>setFichaTecnica({...fichaTecnica,subfase_juego:e.target.value})}>
                  <option value="">— sin especificar —</option>
                  {subfasesDe(fichaTecnica.fase_juego).map(v=><option key={v}>{v}</option>)}
                </select>
                <span style={{display:'block',fontSize:'0.62rem',color:'var(--muted)',marginTop:4}}>Dentro de esa fase</span>
              </div>
              <div>
                <label className="campo-rotulo" style={{color:'var(--frio)'}}>Formato · El Cómo</label>
                <select className="campo campo-frio" value={fichaTecnica.formato_tarea} onChange={e=>setFichaTecnica({...fichaTecnica,formato_tarea:e.target.value})}>
                  {FORMATOS.map(f=><option key={f.id} value={f.id}>{f.label}{f.ayuda ? ` — ${f.ayuda}` : ''}</option>)}
                </select>
                <span style={{display:'block',fontSize:'0.62rem',color:'var(--muted)',marginTop:4}}>Cómo se estructura la práctica</span>
              </div>
              <div>
                <label className="campo-rotulo">Duración (min)</label>
                <input type="number" className="campo" value={fichaTecnica.duracion_estimada} onChange={e=>setFichaTecnica({...fichaTecnica,duracion_estimada:e.target.value})} />
              </div>
              <div>
                <label className="campo-rotulo">Intensidad RPE (1-10)</label>
                <input type="number" min="1" max="10" className="campo" value={fichaTecnica.intensidad_rpe} onChange={e=>setFichaTecnica({...fichaTecnica,intensidad_rpe:e.target.value})} />
              </div>
              <div>
                <label className="campo-rotulo">Jugadores Involucrados</label>
                <input type="text" placeholder="Ej: 4v4 + 2 Comodines" className="campo" value={fichaTecnica.jugadores_involucrados} onChange={e=>setFichaTecnica({...fichaTecnica,jugadores_involucrados:e.target.value})} />
              </div>
              <div style={{gridColumn: esMovil ? 'span 1' : 'span 2'}}>
                <label className="campo-rotulo">Objetivo Específico</label>
                <input type="text" placeholder="Ej: Mantener posesión bajo presión" className="campo" value={fichaTecnica.objetivo_principal} onChange={e=>setFichaTecnica({...fichaTecnica,objetivo_principal:e.target.value})} />
              </div>
            </div>

            <div style={{marginBottom:15}}>
              <label className="campo-rotulo">Reglas y Desarrollo</label>
              <textarea rows={4} className="campo" style={{height:'auto',resize:'vertical'}} placeholder="Describí paso a paso el desarrollo de la tarea..." value={fichaTecnica.descripcion} onChange={e=>setFichaTecnica({...fichaTecnica,descripcion:e.target.value})}/>
            </div>
            <div style={{marginBottom:25}}>
              <label className="campo-rotulo">URL Externa (YouTube etc.) Opcional</label>
              <input type="text" placeholder="https://youtube.com/..." className="campo" value={fichaTecnica.video_url} onChange={e=>setFichaTecnica({...fichaTecnica,video_url:e.target.value})} />
            </div>

            <button onClick={confirmarGuardado} disabled={isUploading} className="ct-btn-primary" style={{width:'100%',padding:15,fontSize:'1.1rem',borderRadius:8, opacity: isUploading ? 0.7 : 1, cursor: isUploading ? 'not-allowed' : 'pointer'}}>
              <Icono nombre={isUploading ? 'cargando' : 'guardar'} girar={isUploading} size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{isUploading ? 'SUBIENDO VIDEO...' : (tareaIdEditando ? 'ACTUALIZAR TAREA' : (veniaDePlanificar ? 'GUARDAR Y VOLVER A LA SESIÓN' : 'GUARDAR EN EL BANCO'))}
            </button>
          </div>
        </div>
      )}

    </div>
  )
}

// Muestra de una flecha de anotación en la paleta: el mismo color, grosor y
// punteado que la flecha en la pizarra (la conducción va ondulada).
function MuestraFlecha({ estilo }) {
  const st = ARROW_STYLES[estilo];
  const d = estilo === 'arrow-conduccion' ? 'M2 7c2.5-4 4.5 4 7 0s4.5 4 7 0' : 'M2 7h14';
  return (
    <svg width="1.4em" height="0.8em" viewBox="0 0 24 14" fill="none" aria-hidden="true" style={{ verticalAlign: 'middle' }}>
      <path d={d} stroke={st.color} strokeWidth={st.width} strokeDasharray={st.dash.length ? st.dash.map((x) => x / 2).join(' ') : undefined} strokeLinecap="round" />
      <path d="M16 3l6 4-6 4z" fill={st.color} />
    </svg>
  );
}

// Muestra de color de una ficha en la paleta: el mismo relleno y borde que la
// ficha en la pizarra. `plano` es el cono plato, más ancho que alto.
function Punto({ c, plano = false }) {
  return (
    <span style={{
      display: 'inline-block', width: '0.9em', height: plano ? '0.45em' : '0.9em',
      borderRadius: '50%', background: c.fill, border: `2px solid ${c.stroke}`,
      boxSizing: 'border-box', verticalAlign: 'middle',
    }} />
  );
}

function SeccionSidebar({ titulo, abierta, onToggle, children }) {
  return (
    <>
      <button className="ct-sbh" onClick={onToggle} aria-expanded={abierta}>
        {titulo}<span className={`caret${abierta?'':' cerrado'}`}><Icono nombre="expandir" size={11} /></span>
      </button>
      {abierta && <div className="ct-sbb">{children}</div>}
    </>
  )
}

function TimelineBar({ frames, frameIdx, isPlaying, onPlay, onGo, onDup, onAdd, onDel,
                       verCebolla, onToggleCebolla, avance, onAvance, onSalirScrub, enScrub }) {
  return (
    <>
      <button className="ct-play-btn"
        style={{background:isPlaying?'#ef4444':'var(--accent)',color:isPlaying?'#fff':'#000'}}
        onClick={onPlay} title={isPlaying?'Detener':'Reproducir animación'}>
        <Icono nombre={isPlaying?'detener':'reproducir'} size="1em" />
      </button>
      <div style={{width:1,height:30,background:'var(--border)',flexShrink:0}}/>
      <div style={{display:'flex',gap:8,alignItems:'center',opacity:isPlaying?.5:1,pointerEvents:isPlaying?'none':'auto'}}>
        {frames.map((f,i)=>(
          <div key={f.id} className={`ct-frame-chip${i===frameIdx?' on':''}`} onClick={()=>onGo(i)}>
            {i+1}
            {i===frameIdx&&frames.length>1&&(
              <button aria-label="Eliminar" className="del-x" onClick={e=>{e.stopPropagation();onDel(i)}}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
            )}
          </div>
        ))}
      </div>
      <div style={{width:1,height:30,background:'var(--border)',flexShrink:0}}/>
      <button className="ct-tbtn" style={{background:'var(--blue)',color:'#fff',borderColor:'var(--blue)'}} onClick={onDup} title="Continuar jugada"><Icono nombre="siguiente" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Continuar</button>
      <button className="ct-tbtn" style={{background:'#222',borderColor:'#333'}} onClick={onAdd}><Icono nombre="agregar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Vacío</button>
      <div style={{width:1,height:30,background:'var(--border)',flexShrink:0}}/>
      <button
        className={`ct-tbtn${verCebolla?' on':''}`}
        onClick={onToggleCebolla}
        title="Mostrar el fotograma anterior en transparencia, para ver de dónde viene cada ficha"
      >
        <Icono nombre="fantasma" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Fantasma
      </button>
      {/* Barra de avance: parar la jugada en cualquier instante y mirarla.
          Antes era play o nada. */}
      {frames.length>1 && (
        <>
          <div style={{width:1,height:30,background:'var(--border)',flexShrink:0}}/>
          <input
            type="range" min={0} max={1} step={0.002} value={avance}
            onChange={e=>onAvance(Number(e.target.value))}
            title="Mover para ver la jugada en cualquier instante"
            style={{width:150,flexShrink:0,accentColor:'var(--accent)',cursor:'pointer'}}
          />
          <span style={{fontSize:9,color:'var(--muted)',fontFamily:"'JetBrains Mono',monospace",width:32,flexShrink:0}}>
            {Math.round(avance*100)}%
          </span>
          {enScrub && (
            <button className="ct-tbtn" onClick={onSalirScrub} title="Volver a editar el fotograma"><Icono nombre="editar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Editar</button>
          )}
        </>
      )}
      {frameIdx>0 && !enScrub && (
        <span style={{fontSize:9,color:'var(--muted)',fontFamily:"'JetBrains Mono',monospace",whiteSpace:'nowrap'}}>
          arrastrá el punto del camino para curvarlo
        </span>
      )}
    </>
  )
}

export default CreadorTareas