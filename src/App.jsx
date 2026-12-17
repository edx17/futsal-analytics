import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useEsMovil } from './utils/useEsMovil';
import { BrowserRouter as Router, Routes, Route, NavLink, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ToastProvider } from './components/ToastContext';
import SelectorRama from './components/club/SelectorRama';
import ShellModerno from './ui/ShellModerno';
import { useInterfazModerna, useTemaAplicado, cambiarInterfaz } from './ui/interfaz';

// ==========================================
// PAGES
//
// Landing, Login e Inicio quedan con import estatico.
//
// Landing y Login son la primera pantalla de alguien sin sesion.
// Inicio es la primera de toda sesion con login: mandarla a un chunk
// aparte obliga a una segunda ida y vuelta de red despues de resolver
// la sesion, y con datos moviles esa espera se nota. Se paga el peso
// una vez en el bundle en lugar de una latencia en cada arranque.
//
// Todo el resto va por React.lazy, asi el bundle inicial deja de
// arrastrar el canvas tactico, konva, recharts y html2canvas.
// ==========================================
import Landing from './pages/Landing';
import Login from './pages/Login';
import Inicio from './pages/Inicio';

const NuevoPartido        = lazy(() => import('./pages/NuevoPartido'));
const Bienvenida          = lazy(() => import('./pages/Bienvenida'));
import { estadoSuscripcion } from './utils/planes';
const ContinuarPartido    = lazy(() => import('./pages/ContinuarPartido'));
const TomaDatos           = lazy(() => import('./pages/TomaDatos'));
const Resumen             = lazy(() => import('./pages/Resumen'));
const JugadorPerfil       = lazy(() => import('./pages/JugadorPerfil'));
const Temporada           = lazy(() => import('./pages/Temporada'));
const Configuracion       = lazy(() => import('./pages/Configuracion'));
const MiSuscripcion       = lazy(() => import('./pages/MiSuscripcion'));
const Rendimiento         = lazy(() => import('./pages/Rendimiento'));
const Registro            = lazy(() => import('./pages/Registro'));
const Plantel             = lazy(() => import('./pages/Plantel'));
const Torneos             = lazy(() => import('./pages/Torneos'));
const ScoutingRivales     = lazy(() => import('./pages/ScoutingRivales'));
const OrigenGoles         = lazy(() => import('./pages/OrigenGoles'));
const CreadorTareas       = lazy(() => import('./pages/CreadorTareas'));
const CreadorArquero      = lazy(() => import('./pages/CreadorArquero'));
const SesionArqueros      = lazy(() => import('./pages/SesionArqueros'));
const CreadorFisico       = lazy(() => import('./pages/CreadorFisico'));
const BancoTareas         = lazy(() => import('./pages/BancoTareas'));
const CargaWellness       = lazy(() => import('./pages/CargaWellness'));
const PlanificadorSemanal = lazy(() => import('./pages/PlanificadorSemanal'));
const Citacion            = lazy(() => import('./pages/Citacion'));
const Enfermeria          = lazy(() => import('./pages/Enfermeria'));
const Presentismo         = lazy(() => import('./pages/Presentismo'));
const Tesoreria           = lazy(() => import('./pages/Tesoreria'));
const Sponsors            = lazy(() => import('./pages/Sponsors'));
const Usuarios            = lazy(() => import('./pages/Usuarios'));
const AdmSuscripciones    = lazy(() => import('./pages/AdmSuscripciones'));
const LibroTactico        = lazy(() => import('./pages/LibroTactico'));
const LoginKiosco         = lazy(() => import('./pages/LoginKiosco'));
const Novedades           = lazy(() => import('./pages/Novedades'));
const MiStaff             = lazy(() => import('./pages/MiStaff'));
const Empleados           = lazy(() => import('./pages/Empleados'));
const AceptarTerminos     = lazy(() => import('./pages/AceptarTerminos'));
const Disciplina          = lazy(() => import('./pages/Disciplina'));
const Transferencias      = lazy(() => import('./pages/Transferencias'));
const ResumenPlantel      = lazy(() => import('./pages/Resumenplantel'));
const MiQuinteto          = lazy(() => import('./pages/MiQuinteto'));
const Sobres              = lazy(() => import('./pages/Sobres'));
const VDraft              = lazy(() => import('./pages/VDraft'));
const Juegos              = lazy(() => import('./pages/Juegos'));
const PenalesJuego        = lazy(() => import('./pages/PenalesJuego'));
const Duelos              = lazy(() => import('./pages/Duelos'));
const EntrarAlJuego       = lazy(() => import('./pages/EntrarAlJuego'));
const Reportes            = lazy(() => import('./pages/Reportes'));
const God                 = lazy(() => import('./pages/God'));
const Pruebas             = lazy(() => import('./pages/Pruebas'));

// MySquad es para jugar con el plantel: lo ven superuser, manager, administrador y cuerpo técnico.
const ROLES_JUEGO = ['superuser', 'manager', 'admin', 'ct'];
const Comparar            = lazy(() => import('./pages/Comparar'));
const Agenda              = lazy(() => import('./pages/Agenda'));
const Videoanalisis       = lazy(() => import('./pages/Videoanalisis'));
const Notas               = lazy(() => import('./pages/Notas'));
const KioscoTorneo        = lazy(() => import('./pages/KioscoTorneo'));
const KioscoMisDatos      = lazy(() => import('./pages/KioscoMisDatos'));
const KioscoMisPagos      = lazy(() => import('./pages/KioscoMisPagos'));
const OtrasCompetencias   = lazy(() => import('./pages/OtrasCompetencias'));
// Sin link en ningún menú: sólo el superusuario, escribiendo la dirección.
const VideoAnalytics      = lazy(() => import('./pages/VideoAnalytics'));

import './App.css';
import LimiteDeError from './components/LimiteDeError';
import BarraKiosco from './components/BarraKiosco';
import LayoutJuegos from './juegos/LayoutJuegos';
import BarraCuentaJuego from './juegos/BarraCuentaJuego';
import { errorDeEntrada } from './utils/cuentasJuego';
import VisorManual from './components/VisorManual';
import { ROLES_PLATA, manejaPlata } from './analytics/tesoreria';
import Anotador from './components/notas/Anotador';
import { Icono } from './iconos';

// ==========================================
// 🌍 CATÁLOGO OPERATIVO DE ACCIONES RÁPIDAS
// Desde acá el sistema sabe qué opciones mutables existen en la app
// ==========================================
const CATALOGO_ACCIONES_FAB = [
  { id: 'nuevo-partido', label: 'Nuevo Partido', path: '/nuevo-partido', icon: 'nuevoPartido', roles: ['superuser', 'manager', 'ct'] },
  { id: 'presentismo', label: 'Tomar Presentismo', path: '/presentismo', icon: 'presentismo', roles: ['superuser', 'manager', 'ct'] },
  { id: 'wellness', label: 'Estado Wellness', path: '/wellness', icon: 'wellness', roles: ['superuser', 'manager', 'ct', 'jugador'] },
  { id: 'microciclo', label: 'Planificador Semanal', path: '/microciclo', icon: 'microciclo', roles: ['superuser', 'manager', 'ct'] },
  { id: 'torneos', label: 'Mis Torneos', path: '/torneos', icon: 'torneos', roles: ['superuser', 'manager', 'admin'] },
  { id: 'rivales', label: 'Scouting Rivales', path: '/scouting-rivales', icon: 'rivales', roles: ['superuser', 'manager', 'ct'] },
  { id: 'plantel', label: 'Gestionar Plantel', path: '/plantel', icon: 'plantel', roles: ['superuser', 'manager', 'admin', 'ct'] },
  { id: 'tesoreria', label: 'Caja de Tesorería', path: '/tesoreria', icon: 'tesoreria', roles: ROLES_PLATA },
  { id: 'transferencias', label: 'Transferencias', path: '/transferencias', icon: 'transferencias', roles: ['superuser', 'manager', 'admin', 'ct'] },
];

// ==========================================
// ESTILOS ESTÁTICOS
// ==========================================
const navMobileStyle = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyItems: 'center', flex: 1, height: '100%', cursor: 'pointer', color: 'var(--text-dim)', textDecoration: 'none', fontWeight: 800, padding: '8px 0', transition: 'color 0.2s' };

const getSidebarLinkStyle = (isCollapsed) => ({
  padding: '12px 20px', 
  display: 'flex', 
  alignItems: 'center', 
  justifyContent: isCollapsed ? 'center' : 'flex-start', 
  gap: isCollapsed ? '0' : '15px', 
  textAlign: 'left',
  transition: 'all 0.3s ease'
});

const getSidebarGroupTitle = (isCollapsed) => ({ 
  padding: isCollapsed ? '20px 0 5px 0' : '20px 20px 5px 20px', 
  fontSize: '0.65rem', 
  color: 'var(--text-dim)', 
  fontWeight: 900, 
  letterSpacing: '1px', 
  cursor: 'pointer', 
  display: 'flex', 
  justifyContent: isCollapsed ? 'center' : 'space-between', 
  alignItems: 'center',
  textAlign: 'center'
});

const fabStyle = { position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: '44px', height: '44px', borderRadius: '50%', background: 'var(--accent)', color: '#000', border: 'none', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContext: 'center', justifyContent: 'center', boxShadow: '0 4px 15px rgba(0,255,136,0.3)', zIndex: 1002, transition: 'transform 0.2s' };

// ==========================================
// COMPONENTES DE ENRUTAMIENTO Y LAYOUT
// ==========================================

/* Fallback mientras baja el chunk de la pantalla. Deliberadamente sobrio:
   en conexion buena se ve unos pocos ms y un spinner que aparece y
   desaparece de golpe molesta mas de lo que ayuda. */
function CargandoPantalla() {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight: '50vh', color: 'var(--text-dim)',
      fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1.5px'
    }}>
      Cargando
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/inicio" element={<ProtectedRoute><Inicio /></ProtectedRoute>} />
      {/* /analisis-offline: dado de baja (08/12/2026), cae en el comodín y vuelve al inicio. */}
      <Route path="/nuevo-partido" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><NuevoPartido /></ProtectedRoute>} />
      <Route path="/continuar-partido" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><ContinuarPartido /></ProtectedRoute>} />
      <Route path="/presentismo" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><Presentismo /></ProtectedRoute>} />
      <Route path="/plantel" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Plantel /></ProtectedRoute>} />
      <Route path="/transferencias" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Transferencias /></ProtectedRoute>} />
      <Route path="/microciclo" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><PlanificadorSemanal /></ProtectedRoute>} />
      <Route path="/citacion" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><Citacion /></ProtectedRoute>} />
      <Route path="/creador-tareas" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><CreadorTareas /></ProtectedRoute>} />
      <Route path="/creador-arquero" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><CreadorArquero /></ProtectedRoute>} />
      <Route path="/arqueros" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><SesionArqueros /></ProtectedRoute>} />
      <Route path="/creador-fisico" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><CreadorFisico /></ProtectedRoute>} />
      <Route path="/novedades" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Novedades /></ProtectedRoute>} />
      <Route path="/videoanalisis" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Videoanalisis /></ProtectedRoute>} />
      <Route path="/notas" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Notas /></ProtectedRoute>} />

      <Route path="/tesoreria" element={<ProtectedRoute allowedRoles={ROLES_PLATA}><Tesoreria /></ProtectedRoute>} />
      <Route path="/sponsors" element={<ProtectedRoute allowedRoles={ROLES_PLATA}><Sponsors /></ProtectedRoute>} />
      <Route path="/configuracion" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin']}><Configuracion /></ProtectedRoute>} /> 
      <Route path="/mi-suscripcion" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin']}><MiSuscripcion /></ProtectedRoute>} />
      <Route path="/mi-staff" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin']}><MiStaff /></ProtectedRoute>} />
      <Route path="/empleados" element={<ProtectedRoute allowedRoles={ROLES_PLATA}><Empleados /></ProtectedRoute>} />
      
      <Route path="/usuarios" element={<ProtectedRoute allowedRoles={['superuser']}><Usuarios /></ProtectedRoute>} />
      <Route path="/admin/suscripciones" element={<ProtectedRoute allowedRoles={['superuser']}><AdmSuscripciones /></ProtectedRoute>} />
      
      {/* JUEGO: superuser, manager, administrador y cuerpo técnico. */}
      <Route path="/mysquad" element={<ProtectedRoute allowedRoles={ROLES_JUEGO}><LayoutJuegos><MiQuinteto /></LayoutJuegos></ProtectedRoute>} />
      {/* Configurador GOD: todo lo que se administra de Juegos. El manager ve sólo el alta de cartas de premio y las placas. */}
      <Route path="/god" element={<ProtectedRoute allowedRoles={['superuser', 'manager']}><God /></ProtectedRoute>} />
      {/* La primera versión se llamó "Mi Quinteto": el link viejo sigue andando. */}
      <Route path="/mi-quinteto" element={<Navigate to="/mysquad" replace />} />
      {/* El superusuario entra al Modo GOD del club que tenga elegido. */}
      <Route path="/sobres" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><LayoutJuegos><Sobres /></LayoutJuegos></ProtectedRoute>} />
      <Route path="/vdraft" element={<ProtectedRoute allowedRoles={['manager', 'admin', 'ct']}><LayoutJuegos><VDraft /></LayoutJuegos></ProtectedRoute>} />
      <Route path="/juegos" element={<ProtectedRoute allowedRoles={ROLES_JUEGO}><LayoutJuegos><Juegos /></LayoutJuegos></ProtectedRoute>} />
      <Route path="/penales" element={<ProtectedRoute allowedRoles={ROLES_JUEGO}><LayoutJuegos><PenalesJuego /></LayoutJuegos></ProtectedRoute>} />
      <Route path="/duelos" element={<ProtectedRoute allowedRoles={['manager', 'admin', 'ct']}><LayoutJuegos><Duelos /></LayoutJuegos></ProtectedRoute>} />
      {/* Pruebas de jugadores: ven superuser, manager, admin y ct; cargan y configuran superuser, manager y ct (lo controla la RLS). */}
      <Route path="/pruebas" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Pruebas /></ProtectedRoute>} />
      <Route path="/plantel-resumen" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><ResumenPlantel /></ProtectedRoute>} />
      <Route path="/reportes" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Reportes /></ProtectedRoute>} />
      <Route path="/comparar" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Comparar /></ProtectedRoute>} />
      <Route path="/agenda" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'admin', 'ct']}><Agenda /></ProtectedRoute>} />
      <Route path="/temporada" element={<ProtectedRoute><Temporada /></ProtectedRoute>} />
      <Route path="/resumen" element={<ProtectedRoute><Resumen /></ProtectedRoute>} />
      <Route path="/resumen/:id" element={<ProtectedRoute><Resumen /></ProtectedRoute>} />
      <Route path="/torneos" element={<ProtectedRoute><Torneos /></ProtectedRoute>} />
      <Route path="/scouting-rivales" element={<ProtectedRoute><ScoutingRivales /></ProtectedRoute>} />
      <Route path="/otras-competencias" element={<ProtectedRoute><OtrasCompetencias /></ProtectedRoute>} />
      
      <Route path="/jugador" element={<ProtectedRoute><JugadorPerfil /></ProtectedRoute>} />
      <Route path="/jugador-perfil" element={<ProtectedRoute><JugadorPerfil /></ProtectedRoute>} />
      <Route path="/perfil-jugador" element={<ProtectedRoute><JugadorPerfil /></ProtectedRoute>} />
      
      <Route path="/rendimiento" element={<ProtectedRoute><Rendimiento /></ProtectedRoute>} />
      <Route path="/origen-goles" element={<ProtectedRoute><OrigenGoles /></ProtectedRoute>} />
      <Route path="/disciplina" element={<ProtectedRoute><Disciplina /></ProtectedRoute>} />
      <Route path="/wellness" element={<ProtectedRoute><CargaWellness /></ProtectedRoute>} />
      <Route path="/enfermeria" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct', 'jugador']}><Enfermeria /></ProtectedRoute>} />
      <Route path="/banco-tareas" element={<ProtectedRoute><BancoTareas /></ProtectedRoute>} /> 
      <Route path="/libro-tactico" element={<ProtectedRoute><LibroTactico /></ProtectedRoute>} />
      <Route path="/aceptar-terminos" element={<ProtectedRoute><AceptarTerminos /></ProtectedRoute>} />
      

      <Route path="*" element={<Navigate to="/inicio" replace />} />
    </Routes>
  );
}

function AppLayout() {
  const { perfil, user, logout, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  const esMovil = useEsMovil();
  const [sidebarAbierta, setSidebarAbierta] = useState(true);
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [verManual, setVerManual] = useState(false);
  const [fabAbierto, setFabAbierto] = useState(false);
  
  // Estado para controlar el modo edición de los atajos desde el celular
  const [modoEdicionFab, setModoEdicionFab] = useState(false);

  const [menusAbiertos, setMenusAbiertos] = useState({
    operaciones: true,
    competicion: false,
    analisis: false,
    planificacion: false,
    plantel: false,
    administracion: false,
    sistema: false
  });

/* LA BARRA DE LA APP
   Se ve en todas las pantallas del staff menos en la toma de datos en vivo,
   que va a pantalla completa (ver isTomaDatos, más abajo). En la compu, en
   el Inicio aparece desplegada y en cualquier otra pantalla, achicada a
   íconos al entrar (después cada uno la abre o la cierra).

   HERRAMIENTAS: el análisis offline y el creador táctico ocupan todo el alto
   del área de trabajo, sin el margen de las demás pantallas. */
const RUTAS_HERRAMIENTA = ['/creador-tareas'];
const esHerramienta = RUTAS_HERRAMIENTA.includes(location.pathname);

useEffect(() => {
  if (!esMovil) setSidebarAbierta(location.pathname === '/inicio');
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [location.pathname, esMovil]);

/* Dónde están las barras, para las pantallas que se dibujan con
   position:fixed (el creador táctico): así quedan al lado de la barra
   lateral en la compu y arriba de la barra de abajo en el celular. */
useEffect(() => {
  const raiz = document.documentElement.style;
  raiz.setProperty('--vc-barra', esMovil ? '0px' : (sidebarAbierta ? '250px' : '70px'));
  raiz.setProperty('--vc-barra-abajo', esMovil ? 'calc(70px + env(safe-area-inset-bottom, 0px))' : '0px');
  // Con la barra de abajo, el borde seguro del iPhone ya lo cubre ella.
  raiz.setProperty('--vc-seguro-abajo', esMovil ? '6px' : 'env(safe-area-inset-bottom, 12px)');
}, [esMovil, sidebarAbierta]);

  useEffect(() => {
    if (esMovil) {
      setDrawerAbierto(false);
      setFabAbierto(false);
      setModoEdicionFab(false);
    }
  }, [location.pathname, esMovil]);

  const permisos = useMemo(() => {
    const rol = (perfil?.rol || '').toLowerCase();
    return {
      rolActual: rol,
      esSuperUser: rol === 'superuser',
      esJugador: rol === 'jugador',
      puedeEscribirDeportivo: ['superuser', 'manager', 'ct'].includes(rol),
      puedeVerDeportivo: ['superuser', 'manager', 'admin', 'ct', 'jugador'].includes(rol),
      puedeControlarAdmin: ['superuser', 'manager', 'admin'].includes(rol),
      manejaPlata: manejaPlata(rol),
      puedeConfigurar: ['superuser', 'manager', 'admin'].includes(rol),
      puedeJugar: ROLES_JUEGO.includes(rol),
    };
  }, [perfil]);

  // 1. Obtener todas las acciones que este rol tiene permitido usar del catálogo global
  const accionesPermitidasDelCatalogo = useMemo(() => {
    return CATALOGO_ACCIONES_FAB.filter(acc => acc.roles.includes(permisos.rolActual));
  }, [permisos.rolActual]);

  // 2. Cargar del localStorage las acciones específicas que el usuario eligió mostrar
  const [misAccionesIds, setMisAccionesIds] = useState([]);

  useEffect(() => {
    if (perfil?.id) {
      const guardado = localStorage.getItem(`acciones_fab_${perfil.id}`);
      if (guardado) {
        setMisAccionesIds(JSON.parse(guardado));
      } else {
        // Configuraciones iniciales por defecto si no guardó nada todavía
        const iniciales = permisos.esJugador 
          ? ['wellness'] 
          : ['nuevo-partido', 'presentismo', 'wellness'];
        setMisAccionesIds(iniciales);
      }
    }
  }, [perfil, permisos.esJugador]);

  // 3. Cruzar los datos para obtener los objetos completos de las acciones activas
  const accionesActivasUsuario = useMemo(() => {
    return accionesPermitidasDelCatalogo.filter(acc => misAccionesIds.includes(acc.id));
  }, [accionesPermitidasDelCatalogo, misAccionesIds]);

  // 4. Función operativa para guardar o sacar atajos con un toque
  const toggleAccionFab = (id) => {
    setMisAccionesIds(prev => {
      const nuevo = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      localStorage.setItem(`acciones_fab_${perfil.id}`, JSON.stringify(nuevo));
      return nuevo;
    });
  };

  /* INTERFAZ MODERNA: la de todos (ver src/ui/interfaz.js); el superusuario
     puede volver a la de siempre en su dispositivo. Sólo en las pantallas
     con la barra: login, kiosco, toma de datos y juegos con Gmail siguen
     como siempre. */
  const moderna = useInterfazModerna(permisos.esSuperUser);
  const rutaSinBarra = ['/', '/login', '/registro', '/toma-datos', '/kiosco', '/video-analytics'].includes(location.pathname)
    || location.pathname.startsWith('/kiosco/') || location.pathname.startsWith('/unirse/');
  const conBarra = !!perfil && !rutaSinBarra && String(perfil?.rol || '').toLowerCase() !== 'juego' && localStorage.getItem('kiosco_mode') !== 'true';
  // El registro también va con la interfaz nueva (colores de Virtual.Club: todavía no hay club).
  const temaModerno = useTemaAplicado(moderna && (conBarra || (!perfil && location.pathname === '/registro')), localStorage.getItem('club_id') || perfil?.club_id);

  if (loading) return null;

  const isLanding = location.pathname === '/'; 
  const isLogin = location.pathname === '/login';
  const isRegistro = location.pathname === '/registro'; 
  // La única pantalla del staff sin la barra de la app: la toma de datos en vivo.
  const isTomaDatos = location.pathname === '/toma-datos';
  // El Visor del análisis de video: pantalla completa, privada (ver pages/VideoAnalytics).
  const isVideoAnalytics = location.pathname === '/video-analytics';
  const isKioscoAuth = location.pathname === '/kiosco';
  const isKioscoPath = location.pathname.startsWith('/kiosco/');
  const isSuscripcionPath = location.pathname === '/mi-suscripcion'; 
  const isAceptarTerminosPath = location.pathname === '/aceptar-terminos';

  const isKioscoMode = localStorage.getItem('kiosco_mode') === 'true';

  /* JUEGOS CON GMAIL: el jugador que vinculó su Gmail y el hincha que entró
     por un link ven sólo los juegos (sin MySquad ni nada del club). Los
     atajos del ícono instalado (/kiosco/sobres…) van a lo mismo. */
  if (String(perfil?.rol || '').toLowerCase() === 'juego') {
    const atajoJuego = location.pathname.match(/^\/kiosco\/(sobres|vdraft|penales|duelos|juegos)$/);
    if (atajoJuego) return <Navigate to={`/${atajoJuego[1]}`} replace />;
    return (
      <main className="app-content-fullscreen">
        <BarraCuentaJuego />
        <LimiteDeError>
        <Suspense fallback={<CargandoPantalla />}>
          <Routes>
            <Route path="/juegos" element={<LayoutJuegos soloJuego><Juegos /></LayoutJuegos>} />
            <Route path="/sobres" element={<LayoutJuegos soloJuego><Sobres /></LayoutJuegos>} />
            <Route path="/vdraft" element={<LayoutJuegos soloJuego><VDraft /></LayoutJuegos>} />
            <Route path="/penales" element={<LayoutJuegos soloJuego><PenalesJuego /></LayoutJuegos>} />
            <Route path="/duelos" element={<LayoutJuegos soloJuego><Duelos /></LayoutJuegos>} />
            <Route path="*" element={<Navigate to="/juegos" replace />} />
          </Routes>
        </Suspense>
        </LimiteDeError>
      </main>
    );
  }

  /* Volvió de Google y no pudo entrar al juego: a la pantalla de entrada, con el motivo. */
  const isUnirse = location.pathname.startsWith('/unirse/');
  const errorJuego = !isUnirse ? errorDeEntrada() : null;
  if (errorJuego) return <Navigate to={`/unirse/${errorJuego.codigo || 'error'}`} replace />;

  /* Los atajos del ícono instalado (Sobres, V-Draft) abren /kiosco/…: sin la
     sesión del jugador, el staff va a su pantalla del juego y el resto entra
     por el kiosco y sigue de largo al juego. */
  const atajo = location.pathname.match(/^\/kiosco\/(sobres|vdraft|penales|duelos|juegos)$/);
  if (atajo && !isKioscoMode) {
    const esStaff = perfil && !['kiosco', 'jugador'].includes(String(perfil.rol || '').toLowerCase());
    return <Navigate to={esStaff ? `/${atajo[1]}` : `/kiosco?ir=${atajo[1]}`} replace />;
  }

  /* Suscripción: vencida no bloquea (7 días de gracia y después solo lectura,
     con el cartel de AvisoSuscripcion y la base que no deja cargar). Sólo la
     suspensión a mano de Virtual.Club manda a Mi suscripción. */
  const club = perfil?.clubes;
  if (perfil && !permisos.esSuperUser && club && estadoSuscripcion(club).estado === 'suspendida' && !isSuscripcionPath) {
    return <Navigate to="/mi-suscripcion" replace />;
  }

  if (perfil && perfil.terminos_aceptados === false && !isAceptarTerminosPath && !isLanding && !isLogin && !isRegistro && !isKioscoMode && !isKioscoAuth && !isUnirse) {
    return <Navigate to="/aceptar-terminos" replace />;
  }

  if (isLanding || isLogin || isRegistro || isTomaDatos || isVideoAnalytics || isKioscoAuth || isUnirse) {
    return (
      <main className="app-content-fullscreen">
        <LimiteDeError>
        <Suspense fallback={<CargandoPantalla />}>
          <Routes>
            {/* Con sesión, el Landing, el login y el registro llevan al Centro de mando: así "atrás" nunca vuelve a ellos. */}
            <Route path="/" element={perfil || user ? <Navigate to="/inicio" replace /> : <Landing />} />
            <Route path="/login" element={perfil || user ? <Navigate to="/inicio" replace /> : <Login />} />
            <Route path="/registro" element={perfil || user ? <Navigate to="/inicio" replace /> : <Registro />} />
            <Route path="/kiosco" element={<LoginKiosco />} />
            <Route path="/unirse/:codigo" element={<EntrarAlJuego />} />
            <Route path="/toma-datos" element={<ProtectedRoute allowedRoles={['superuser', 'manager', 'ct']}><TomaDatos /></ProtectedRoute>} />
            <Route path="/video-analytics" element={<VideoAnalytics />} />
          </Routes>
        </Suspense>
        </LimiteDeError>
      </main>
    );
  }

  /* SIN CLUB: entró (por ejemplo con Google) y todavía no es de ningún club.
     Antes veía "El club aún no está configurado" sin salida; ahora elige crear
     su club (prueba) o pedirle acceso al suyo. */
  // También la cuenta que quedó sin perfil (no tiene permisos, pero tampoco tiene que caer en el Landing).
  if (((perfil && !perfil.club_id && !permisos.esSuperUser) || (user && !perfil)) && !isKioscoMode && !isKioscoAuth && !isKioscoPath && !isUnirse) {
    return (
      <main className="app-content-fullscreen">
        <LimiteDeError><Suspense fallback={<CargandoPantalla />}><Bienvenida /></Suspense></LimiteDeError>
      </main>
    );
  }

  /* En modo kiosco, cualquier ruta del staff (un link viejo, una fila que
     navega a /jugador, una recarga) vuelve al menú del jugador. Antes caía en
     /kiosco/home, una bienvenida vieja con botones que llevaban a sí misma. */
  if (isKioscoMode && !isKioscoPath) return <Navigate to="/kiosco" replace />;
  if (isKioscoMode && isKioscoPath) {
    return (
      <main className="app-content-fullscreen">
        <BarraKiosco />
        <LimiteDeError>
        <Suspense fallback={<CargandoPantalla />}>
          <Routes>
            <Route path="/kiosco/wellness" element={<CargaWellness />} />
            <Route path="/kiosco/enfermeria" element={<Enfermeria />} />
            <Route path="/kiosco/rendimiento" element={<Rendimiento />} />
            <Route path="/kiosco/resumen" element={<Resumen />} />
            <Route path="/kiosco/resumen/:id" element={<Resumen />} />
            <Route path="/kiosco/temporada" element={<Temporada />} />
            <Route path="/kiosco/jugador-perfil" element={<JugadorPerfil />} />
            <Route path="/kiosco/perfil-jugador" element={<JugadorPerfil />} />
            <Route path="/kiosco/libro-tactico" element={<LibroTactico />} />
            <Route path="/kiosco/videoanalisis" element={<Videoanalisis />} />
            <Route path="/kiosco/torneo" element={<KioscoTorneo />} />
            <Route path="/kiosco/mis-datos" element={<KioscoMisDatos />} />
            <Route path="/kiosco/mis-pagos" element={<KioscoMisPagos />} />
            <Route path="/kiosco/sobres" element={<LayoutJuegos kiosco><Sobres /></LayoutJuegos>} />
            <Route path="/kiosco/vdraft" element={<LayoutJuegos kiosco><VDraft /></LayoutJuegos>} />
            <Route path="/kiosco/juegos" element={<LayoutJuegos kiosco><Juegos kiosco /></LayoutJuegos>} />
            <Route path="/kiosco/penales" element={<LayoutJuegos kiosco><PenalesJuego /></LayoutJuegos>} />
            <Route path="/kiosco/duelos" element={<LayoutJuegos kiosco><Duelos /></LayoutJuegos>} />
            <Route path="/kiosco/afa-stats" element={<OtrasCompetencias kiosco />} />
            <Route path="/kiosco/*" element={<Navigate to="/kiosco" replace />} />
          </Routes>
        </Suspense>
        </LimiteDeError>
      </main>
    );
  }

  const toggleMenu = (seccion) => {
    if (!sidebarAbierta && !esMovil) {
      setSidebarAbierta(true);
    }
    setMenusAbiertos(prev => ({ ...prev, [seccion]: !prev[seccion] }));
  };

  const renderNavLinks = (isCollapsed = false) => {
    const linkStyle = getSidebarLinkStyle(isCollapsed);
    const titleStyle = getSidebarGroupTitle(isCollapsed);

    return (
      <>
        {/* Rama (MASC / FEM): global, filtra las categorías de toda la app. Sólo si el club tiene las dos. */}
        {!isCollapsed && !permisos.esJugador && <SelectorRama compacto style={{ margin: '4px 12px 10px' }} />}
        <NavLink to="/inicio" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle} title={isCollapsed ? "Inicio" : ""}>
          <Icono nombre="inicio" size={22} /> {!isCollapsed && <span>{permisos.esJugador ? 'MI INICIO' : 'CENTRO DE MANDO'}</span>}
        </NavLink>

        {permisos.puedeEscribirDeportivo && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('operaciones')} title={isCollapsed ? "Operaciones" : ""}>
              {isCollapsed ? <Icono nombre="operaciones" size={22} /> : <><span>OPERACIONES</span> <Icono nombre={menusAbiertos.operaciones ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.operaciones && !isCollapsed && (
              <>
                <NavLink to="/nuevo-partido" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="nuevoPartido" /> <span>NUEVO PARTIDO</span></NavLink>
                <NavLink to="/continuar-partido" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="continuarPartido" /> <span>CONTINUAR PARTIDO</span></NavLink>
              </>
            )}
          </>
        )}

        {!permisos.esJugador && permisos.puedeVerDeportivo && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('competicion')} title={isCollapsed ? "Competición" : ""}>
              {isCollapsed ? <Icono nombre="competicion" size={22} /> : <><span>COMPETICIÓN</span> <Icono nombre={menusAbiertos.competicion ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.competicion && !isCollapsed && (
              <>
                <NavLink to="/torneos" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="torneos" /> <span>MIS TORNEOS</span></NavLink>
                <NavLink to="/scouting-rivales" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="rivales" /> <span>RIVALES</span></NavLink>
                <NavLink to="/otras-competencias" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="medalla" /> <span>OTRAS COMPETENCIAS</span></NavLink>
              </>
            )}
          </>
        )}

        {/* La liga la ve todo el mundo: quien no tiene el grupo Competición
            (jugadores, tesorería) la tiene suelta. */}
        {!(!permisos.esJugador && permisos.puedeVerDeportivo) && (
          <NavLink to="/otras-competencias" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle} title={isCollapsed ? "Otras competencias" : ""}>
            <Icono nombre="medalla" size={22} /> {!isCollapsed && <span>OTRAS COMPETENCIAS</span>}
          </NavLink>
        )}

        {permisos.puedeVerDeportivo && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('analisis')} title={isCollapsed ? "Análisis" : ""}>
              {isCollapsed ? <Icono nombre="analisis" size={22} /> : <><span>ANÁLISIS</span> <Icono nombre={menusAbiertos.analisis ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.analisis && !isCollapsed && (
              <>
                {!permisos.esJugador && <NavLink to="/temporada" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="temporada" /> <span>RESUMEN TEMPORADA</span></NavLink>}
                <NavLink to="/resumen" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="resumenPartido" /> <span>RESUMEN POR PARTIDO</span></NavLink>
                <NavLink to="/jugador" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="jugador" /> <span>{permisos.esJugador ? 'MI PERFIL' : 'RESUMEN POR JUGADOR'}</span></NavLink>
                {!permisos.esJugador && <NavLink to="/origen-goles" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="origenGoles" /> <span>ORIGEN DE GOLES</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/disciplina" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="disciplina" /> <span>DISCIPLINA</span></NavLink>}
              </>
            )}
          </>
        )}

        {permisos.puedeVerDeportivo && !permisos.esJugador && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('planificacion')} title={isCollapsed ? "Planificación" : ""}>
              {isCollapsed ? <Icono nombre="planificacion" size={22} /> : <><span>PLANIFICACIÓN</span> <Icono nombre={menusAbiertos.planificacion ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.planificacion && !isCollapsed && (
              <>
                <NavLink to="/agenda" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="agenda" /> <span>AGENDA</span></NavLink>
                {permisos.puedeEscribirDeportivo && (
                  <>
                    <NavLink to="/citacion" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="citacion" /> <span>CITACIÓN</span></NavLink>
                    <NavLink to="/microciclo" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="microciclo" /> <span>MICROCICLO</span></NavLink>
                    <NavLink to="/creador-tareas" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="creadorTactico" /> <span>CREADOR TÁCTICO</span></NavLink>
                    <NavLink to="/creador-fisico" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="creadorFisico" /> <span>CREADOR FÍSICO</span></NavLink>
                  </>
                )}
                <NavLink to="/banco-tareas" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="bancoTareas" /> <span>BANCO DE TAREAS</span></NavLink>
                <NavLink to="/libro-tactico" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="libroTactico" /> <span>LIBRO TÁCTICO</span></NavLink>
                <NavLink to="/videoanalisis" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="videoanalisis" /> <span>VIDEOANÁLISIS</span></NavLink>
              </>
            )}
          </>
        )}

        {permisos.puedeVerDeportivo && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('plantel')} title={isCollapsed ? "Plantel" : ""}>
              {isCollapsed ? <Icono nombre="plantelGrupo" size={22} /> : <><span>PLANTEL</span> <Icono nombre={menusAbiertos.plantel ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.plantel && !isCollapsed && (
              <>
                {!permisos.esJugador && <NavLink to="/plantel" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="plantel" /> <span>MI PLANTEL</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/plantel-resumen" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="resumenPlantel" /> <span>RESUMEN PLANTEL</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/pruebas" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="objetivo" /> <span>PRUEBAS</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/reportes" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="reportes" /> <span>REPORTES</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/comparar" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="comparar" /> <span>COMPARAR</span></NavLink>}
                {!permisos.esJugador && <NavLink to="/transferencias" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="transferencias" /> <span>TRANSFERENCIAS</span></NavLink>}
                {permisos.puedeEscribirDeportivo && <NavLink to="/presentismo" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="presentismo" /> <span>PRESENTISMO</span></NavLink>}
                <NavLink to="/enfermeria" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="enfermeria" /> <span>{permisos.esJugador ? 'MI ESTADO FÍSICO' : 'ENFERMERÍA'}</span></NavLink>
                <NavLink to="/wellness" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="wellness" /> <span>WELLNESS</span></NavLink>
                <NavLink to="/rendimiento" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="fisiologia" /> <span>FISIOLOGÍA</span></NavLink>
                <NavLink to="/novedades" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="novedades" /> <span>NOVEDADES</span></NavLink>
              </>
            )}
          </>
        )}

        {/* JUEGOS: un solo botón, a la pantalla con un botón grande por juego.
            Queda marcado también adentro de cada juego. */}
        {permisos.puedeJugar && (
          <NavLink to="/juegos" style={linkStyle} title={isCollapsed ? "Juegos" : ""}
            className={() => (/^\/(juegos|mysquad|sobres|vdraft|penales|duelos)(\/|$)/.test(location.pathname) ? 'nav-item active' : 'nav-item')}>
            <Icono nombre="juego" size={22} /> {!isCollapsed && <span>JUEGOS</span>}
          </NavLink>
        )}
        {(permisos.esSuperUser || permisos.rolActual === 'manager') && (
          <NavLink to="/god" style={linkStyle} title={isCollapsed ? "Configurador GOD" : ""} className={({ isActive }) => isActive ? "nav-item active" : "nav-item"}>
            <Icono nombre="rayo" size={22} /> {!isCollapsed && <span>CONFIGURADOR GOD</span>}
          </NavLink>
        )}

        {!permisos.esJugador && (permisos.puedeControlarAdmin || permisos.manejaPlata) && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('administracion')} title={isCollapsed ? "Administración" : ""}>
              {isCollapsed ? <Icono nombre="administracion" size={22} /> : <><span>ADMINISTRACIÓN</span> <Icono nombre={menusAbiertos.administracion ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.administracion && !isCollapsed && (
              <>
                {permisos.puedeControlarAdmin && <NavLink to="/mi-staff" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="staff" /> <span>MI STAFF</span></NavLink>}
                <NavLink to="/empleados" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="empleados" /> <span>EMPLEADOS</span></NavLink>
                <NavLink to="/tesoreria" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="tesoreria" /> <span>TESORERÍA</span></NavLink>
                <NavLink to="/sponsors" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="sponsors" /> <span>SPONSORS</span></NavLink>
                {permisos.puedeConfigurar && (
                  <>
                    <NavLink to="/mi-suscripcion" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="suscripcion" /> <span>MI SUSCRIPCIÓN</span></NavLink>
                    <NavLink to="/configuracion" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="configuracion" /> <span>CONFIG. DE CLUB</span></NavLink>
                  </>
                )}
              </>
            )}
          </>
        )}

        {permisos.esSuperUser && (
          <>
            <div style={titleStyle} onClick={() => toggleMenu('sistema')} title={isCollapsed ? "Sistema" : ""}>
              {isCollapsed ? <Icono nombre="sistema" size={22} /> : <><span>SISTEMA</span> <Icono nombre={menusAbiertos.sistema ? 'grupoAbierto' : 'grupoCerrado'} size={14} /></>}
            </div>
            {menusAbiertos.sistema && !isCollapsed && (
              <>
                <NavLink to="/usuarios" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="gestionMaster" /> <span>GESTIÓN MASTER</span></NavLink>
                <NavLink to="/admin/suscripciones" className={({ isActive }) => isActive ? "nav-item active" : "nav-item"} style={linkStyle}><Icono nombre="suscripciones" /> <span>SUSCRIPCIONES</span></NavLink>
              </>
            )}
          </>
        )}

        {/* Volver a la interfaz moderna: sólo el superusuario puede haberla apagado. */}
        {permisos.esSuperUser && (
          <button onClick={() => cambiarInterfaz(true)} className="nav-item" title={isCollapsed ? 'Volver a la interfaz nueva' : ''}
            style={{ marginTop: 'auto', background: 'transparent', color: 'var(--accent)', border: 'none', borderTop: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer',
              padding: isCollapsed ? '16px 0' : '16px 20px', display: 'flex', alignItems: 'center', justifyContent: isCollapsed ? 'center' : 'flex-start', gap: isCollapsed ? '0' : '15px' }}>
            <Icono nombre="estrella" size={22} /> {!isCollapsed && <span style={{ fontWeight: 'bold' }}>VOLVER A LA INTERFAZ NUEVA</span>}
          </button>
        )}

        {/* El manual, para todos: el CT no entra a Configuración. */}
        <button
          onClick={() => { setDrawerAbierto(false); setVerManual(true); }}
          className="nav-item"
          title={isCollapsed ? "Manual de uso" : ""}
          style={{
            marginTop: permisos.esSuperUser ? 0 : 'auto', background: 'transparent', color: 'var(--text-dim)', border: 'none',
            borderTop: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer',
            padding: isCollapsed ? '16px 0' : '16px 20px', display: 'flex', alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'flex-start', gap: isCollapsed ? '0' : '15px',
          }}
        >
          <Icono nombre="manual" size={22} /> {!isCollapsed && <span style={{ fontWeight: 'bold' }}>MANUAL DE USO</span>}
        </button>

        <button 
          onClick={logout} 
          className="nav-item" 
          title={isCollapsed ? "Cerrar Sesión" : ""}
          style={{ 
            background: 'transparent', 
            color: '#ef4444', 
            borderTop: '1px solid var(--border)', 
            borderBottom: 'none',
            borderRight: 'none',
            borderLeft: 'none',
            textAlign: 'left', 
            cursor: 'pointer', 
            padding: isCollapsed ? '20px 0' : '20px', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: isCollapsed ? 'center' : 'flex-start', 
            gap: isCollapsed ? '0' : '15px' 
          }}
        >
          <Icono nombre="cerrarSesion" size={22} /> {!isCollapsed && <span style={{fontWeight: 'bold'}}>CERRAR SESIÓN</span>}
        </button>
      </>
    );
  };

  if (moderna) {
    return (
      <>
        <ShellModerno perfil={perfil} permisos={permisos} esMovil={esMovil} esHerramienta={esHerramienta}
          acciones={accionesActivasUsuario} onSalir={logout} onManual={() => setVerManual(true)} tema={temaModerno}>
          <LimiteDeError>
            <Suspense fallback={<CargandoPantalla />}>
              <AppRoutes />
            </Suspense>
          </LimiteDeError>
        </ShellModerno>
        {/* En el celular el anotador se abre desde el "+" de la barra de abajo. */}
        <Anotador esMovil={esMovil} sinBoton={esMovil} />
        {verManual && <VisorManual onCerrar={() => setVerManual(false)} />}
      </>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100dvh', backgroundColor: 'var(--bg)', overflow: 'hidden' }}>
      
      {/* DESKTOP SIDEBAR */}
      {!esMovil && (
        <aside style={{ width: sidebarAbierta ? '250px' : '70px', backgroundColor: 'var(--panel)', borderRight: '1px solid var(--border)', transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)', display: 'flex', flexDirection: 'column', flexShrink: 0, zIndex: 10 }}>
          <div style={{ padding: '20px', display: 'flex', alignItems: 'center', justifyContent: sidebarAbierta ? 'space-between' : 'center', borderBottom: '1px solid var(--border)' }}>
            {sidebarAbierta && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                <img src="/favicon-32x32.png" alt="VS" style={{ height: '26px', objectFit: 'contain' }} onError={(e) => { e.target.style.display = 'none' }} />
                <div style={{ fontWeight: 900, fontSize: '1.2rem', letterSpacing: '1px', color: 'var(--text)' }}>VIRTUAL<span style={{ color: 'var(--accent)' }}>.CLUB</span></div>
              </div>
            )}
            <button aria-label={sidebarAbierta ? 'Cerrar barra lateral' : 'Abrir barra lateral'} onClick={() => setSidebarAbierta(!sidebarAbierta)} style={{ background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer', fontSize: '1.2rem', padding: 0 }}>
              <Icono nombre={sidebarAbierta ? 'barraAbierta' : 'barraCerrada'} size={18} />
            </button>
          </div>
          <nav style={{ display: 'flex', flexDirection: 'column', padding: '10px 0 0 0', gap: '2px', overflowY: 'auto', overflowX: 'hidden', flex: 1 }}>
            {renderNavLinks(!sidebarAbierta)}
          </nav>
        </aside>
      )}

      {/* ÁREA PRINCIPAL DE CONTENIDO */}
      <main style={{ flex: 1, overflowY: esHerramienta && !esMovil ? 'hidden' : 'auto', padding: esHerramienta && !esMovil ? 0 : (esMovil ? '0px 0px 85px 0px' : '40px'), position: 'relative' }}>
        <div style={{ padding: esMovil ? '20px 15px' : '0' }}>
          <LimiteDeError>
        <Suspense fallback={<CargandoPantalla />}>
            <AppRoutes />
          </Suspense>
        </LimiteDeError>
        </div>
      </main>

      {/* EL ANOTADOR: el botón flotante para tomar notas desde cualquier pantalla (sólo el cuerpo técnico). */}
      <Anotador esMovil={esMovil} />

      {/* MOBILE BOTTOM NAVIGATION */}
      {esMovil && (
        <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: '70px', background: 'var(--panel)', borderTop: '1px solid var(--border)', display: 'flex', zIndex: 1000, paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <NavLink to="/inicio" style={({isActive}) => ({...navMobileStyle, color: isActive ? 'var(--accent)' : 'var(--text-dim)', boxShadow: isActive ? 'inset 0 2px 0 var(--accent)' : 'none'})}>
            <Icono nombre="inicio" size={24} style={{ marginBottom: '2px' }} />
            <span style={{fontSize: '11px'}}>Inicio</span>
          </NavLink>
          
          {permisos.puedeVerDeportivo && !permisos.esJugador && (
            <NavLink to="/microciclo" style={({isActive}) => ({...navMobileStyle, color: isActive ? 'var(--accent)' : 'var(--text-dim)', boxShadow: isActive ? 'inset 0 2px 0 var(--accent)' : 'none'})}>
              <Icono nombre="hoy" size={24} style={{ marginBottom: '2px' }} />
              <span style={{fontSize: '11px'}}>Hoy</span>
            </NavLink>
          )}

          <div style={{ flex: 1, display: 'flex', justifyContent: 'center', position: 'relative' }}>
            <button aria-label={fabAbierto ? 'Cerrar acciones rápidas' : 'Acciones rápidas'} 
              onClick={() => { setFabAbierto(!fabAbierto); setDrawerAbierto(false); setModoEdicionFab(false); }}
              style={fabStyle}
            >
              <Icono nombre={fabAbierto ? 'cerrar' : 'agregar'} size={20} />
            </button>
          </div>

          <NavLink to="/resumen" style={({isActive}) => ({...navMobileStyle, color: isActive ? 'var(--accent)' : 'var(--text-dim)', boxShadow: isActive ? 'inset 0 2px 0 var(--accent)' : 'none'})}>
            <Icono nombre="analisis" size={24} style={{ marginBottom: '2px' }} />
            <span style={{fontSize: '11px'}}>Stats</span>
          </NavLink>

          <div onClick={() => { setDrawerAbierto(true); setFabAbierto(false); }} style={{...navMobileStyle, color: drawerAbierto ? 'var(--accent)' : 'var(--text-dim)'}}>
            <Icono nombre="menu" size={24} style={{ marginBottom: '2px' }} />
            <span style={{fontSize: '11px'}}>Menú</span>
          </div>
        </nav>
      )}

      {/* MOBILE FAB ACCIONES RÁPIDAS WITH BACKDROP BLUR & DESIRED DESIGN */}
      {esMovil && fabAbierto && (
        <>
          <div 
            onClick={() => { setFabAbierto(false); setModoEdicionFab(false); }} 
            style={{ 
              position: 'fixed', 
              inset: 0, 
              background: 'rgba(0,0,0,0.7)', 
              backdropFilter: 'blur(6px)', 
              WebkitBackdropFilter: 'blur(6px)', 
              zIndex: 1000 
            }} 
          />
          <div style={{ position: 'fixed', bottom: '90px', left: '50%', transform: 'translateX(-50%)', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '16px', padding: '15px', display: 'flex', flexDirection: 'column', gap: '10px', zIndex: 1001, width: '240px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)', animation: 'fadeIn 0.2s' }}>
            
            {/* INTERFAZ EN MODO VISTA NORMAL */}
            {!modoEdicionFab ? (
              <>
                <div style={{fontSize: '0.7rem', color: 'var(--text-dim)', textAlign: 'center', fontWeight: 'bold', marginBottom: '5px'}}>ACCIONES RÁPIDAS</div>
                
                {accionesActivasUsuario.length === 0 ? (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', textAlign: 'center', padding: '10px' }}>No tenés atajos activos.</div>
                ) : (
                  accionesActivasUsuario.map((acc) => (
                    <button 
                      key={acc.id} 
                      onClick={() => { navigate(acc.path); setFabAbierto(false); }} 
                      style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', padding: '12px', borderRadius: '8px', textAlign: 'left', fontWeight: 'bold', display: 'flex', gap: '10px', alignItems: 'center' }}
                    >
                      <Icono nombre={acc.icon} size={18} /> {acc.label}
                    </button>
                  ))
                )}
                
                <button 
                  onClick={() => setModoEdicionFab(true)}
                  style={{ background: 'transparent', color: 'var(--accent)', border: '1px dashed var(--accent)', padding: '10px', borderRadius: '8px', fontWeight: 'bold', fontSize: '0.75rem', marginTop: '5px', cursor: 'pointer' }}
                >
                  <Icono nombre="personalizar" size={14} style={{ verticalAlign: '-2px', marginRight: '6px' }} />Personalizar Atajos
                </button>
              </>
            ) : (
              /* INTERFAZ DINÁMICA EN MODO EDICIÓN */
              <>
                <div style={{fontSize: '0.7rem', color: 'var(--accent)', textAlign: 'center', fontWeight: 'bold', marginBottom: '5px'}}>SELECCIONÁ TUS ATAJOS</div>
                
                <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '4px' }} className="custom-scroll">
                  {accionesPermitidasDelCatalogo.map((acc) => {
                    const isActive = misAccionesIds.includes(acc.id);
                    return (
                      <div 
                        key={acc.id}
                        onClick={() => toggleAccionFab(acc.id)}
                        style={{ background: isActive ? 'rgba(0, 255, 136, 0.05)' : 'var(--bg)', color: isActive ? 'var(--text)' : 'var(--text-dim)', border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`, padding: '10px', borderRadius: '8px', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', fontSize: '0.8rem' }}
                      >
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <Icono nombre={acc.icon} size={18} /> <span>{acc.label}</span>
                        </div>
                        <span style={{ color: isActive ? 'var(--accent)' : 'var(--text-dim)', fontSize: '0.9rem' }}>
                          <Icono nombre={isActive ? 'ok' : 'circulo'} size={16} relleno="propio" />
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button 
                  onClick={() => setModoEdicionFab(false)}
                  style={{ background: 'var(--accent)', color: '#000', border: 'none', padding: '10px', borderRadius: '8px', fontWeight: '900', fontSize: '0.75rem', marginTop: '5px', cursor: 'pointer' }}
                >
                  <Icono nombre="listo" size={14} style={{ verticalAlign: '-2px', marginRight: '6px' }} />Listo, Guardar
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* MOBILE DRAWER LATERAL */}
      {esMovil && (
        <>
          {drawerAbierto && <div onClick={() => setDrawerAbierto(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1005, animation: 'fadeIn 0.3s' }} />}
          
          <div style={{
            position: 'fixed', top: 0, right: 0, bottom: '70px', width: '80%', maxWidth: '300px',
            background: 'var(--panel)', borderLeft: '1px solid var(--border)', zIndex: 1010,
            transform: drawerAbierto ? 'translateX(0)' : 'translateX(100%)',
            transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            display: 'flex', flexDirection: 'column', overflowY: 'auto',
            paddingBottom: 'env(safe-area-inset-bottom)'
          }}>
            <div style={{ padding: '20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 900, color: 'var(--accent)', letterSpacing: '1px' }}>VIRTUAL.CLUB</span>
              <button aria-label="Cerrar" onClick={() => setDrawerAbierto(false)} style={{ background: 'none', border: 'none', color: 'var(--text)', fontSize: '1.5rem', padding: 0, display: 'flex' }}><Icono nombre="cerrar" size={22} /></button>
            </div>
            <nav style={{ flex: 1, paddingBottom: '20px', display: 'flex', flexDirection: 'column' }}>
              {renderNavLinks(false)}
            </nav>
          </div>
        </>
      )}

      {verManual && <VisorManual onCerrar={() => setVerManual(false)} />}
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <Router>
            <AppLayout />
          </Router>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;