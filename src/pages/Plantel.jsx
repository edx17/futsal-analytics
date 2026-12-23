import React, { useState, useEffect, useMemo } from 'react';
import { reducirImagen } from '../utils/cartasFotos';
import { TablaResponsive } from '../components/TablaResponsive';
import { supabase } from '../supabase';
import { puedeUsarCategoria, categoriasDe } from '../utils/planes';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../context/AuthContext'; // <-- IMPORTAMOS EL CONTEXTO DE AUTENTICACIÓN
import { estaActivo, textoBaja } from '../utils/plantelActivo';
import { segunClub } from '../club/configClub';
import { useCategorias } from '../utils/useCategorias';
import { unirCategorias, LISTA_BASE } from '../utils/categorias';
import TutoresJugador from '../components/TutoresJugador';
import CargaPlanilla from '../components/plantel/CargaPlanilla';
import SolicitudesCambio from '../components/plantel/SolicitudesCambio';
import { useSolicitudesPendientes } from '../utils/useSolicitudesPendientes';
import { descargarPlanilla } from '../utils/planillaExcel';
import { coincideBusqueda } from '../utils/buscarJugador';
import { linkWhatsApp } from '../utils/telefono';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import PlantelModerno from '../ui/pantallas/PlantelModerno';

/* Centinela del selector: no es una categoría, es "quiero escribir una". */
const OTRA = '__otra__';

function Plantel() {
  const { perfil } = useAuth(); // <-- OBTENEMOS EL PERFIL
  const [jugadores, setJugadores] = useState([]);
  const [mostrarModalAlta, setMostrarModalAlta] = useState(false);
  const [jugadorSeleccionado, setJugadorSeleccionado] = useState(null);
  
  const [ordenColumna, setOrdenColumna] = useState('dorsal');
  const [ordenAscendente, setOrdenAscendente] = useState(true);

  // --- NUEVO ESTADO PARA EL FILTRO ---
  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [busqueda, setBusqueda] = useState('');
  const [subiendoFoto, setSubiendoFoto] = useState(false);

  /* Los dados de baja no se ven salvo que los pidas. El plantel es para
     trabajar con los que están; los que se fueron se consultan aparte. */
  const [verBajas, setVerBajas] = useState(false);
  const [bajaEnCurso, setBajaEnCurso] = useState(null); // id del jugador

  const [motivoBaja, setMotivoBaja] = useState('');

  /* La planilla (bajar / subir el plantel entero) es del área administrativa:
     un CT ve sólo sus categorías, y una planilla parcial subida por él se
     prestaría a confusión. */
  const [mostrarPlanilla, setMostrarPlanilla] = useState(false);
  const [bajandoPlanilla, setBajandoPlanilla] = useState(false);
  const puedeAdministrar = ['superuser', 'manager', 'admin'].includes(String(perfil?.rol || '').toLowerCase());

  const clubId = localStorage.getItem('club_id');
  const moderna = useVistaModerna();

  /* Correcciones que los jugadores mandaron desde "Mis datos" del kiosco. */
  const { pendientes: solicitudes, recargar: recargarSolicitudes } = useSolicitudesPendientes(clubId, puedeAdministrar);
  const [verSolicitudes, setVerSolicitudes] = useState(false);
  const { showToast } = useToast(); 

  // --- VARIABLES DEL GRAN FILTRO ---
  const misCategorias = perfil?.categorias_asignadas || [];

  const estadoInicial = {
    nombre: '', apellido: '', apodo: '', dorsal: '', posicion: 'Ala', categoria: 'Primera',
    pierna: 'Diestro', fechanac: '', dni: '', contacto: '',
    peso: '', altura: '', grupo_sanguineo: '', vencimiento_apto: '',
    obra_social: '', contacto_emergencia: '', talla_ropa: '', talla_calzado: '', foto: ''
  };
  const [formData, setFormData] = useState(estadoInicial);

  /* La categoría del jugador es EL dato que define las divisiones del club:
     si acá entra texto libre aparecen "Reserva", "1ra" y "Primera" como si
     fueran cosas distintas, y todas las pantallas que las listan se
     desalinean. Por eso se elige de la lista; crear una división nueva es
     posible, pero es un acto deliberado y no un error de tipeo.

     VA DESPUÉS DE formData a propósito: el array de dependencias del useMemo
     se evalúa durante el render, así que declararlo más arriba lo lee antes
     de que exista y la pantalla entera se cae con un ReferenceError. */
  const [categoriaLibre, setCategoriaLibre] = useState(false);
  const { todas: categoriasClub, configurado: hayConfigClub, config: configClub } = useCategorias({ incluirHistoricas: true });
  const opcionesCategoria = useMemo(
    // Con el configurador del club, se ofrecen las del club (no la lista de siempre).
    () => (hayConfigClub ? [...new Set([...categoriasClub, ...(formData?.categoria ? [formData.categoria] : [])])]
      : unirCategorias(categoriasClub, LISTA_BASE, [formData?.categoria])),
    [categoriasClub, hayConfigClub, formData?.categoria]
  );

  useEffect(() => {
    if (clubId) fetchJugadores();
  }, [clubId]);

  const fetchJugadores = async () => {
    // 1. Armamos la consulta base
    let query = supabase.from('jugadores').select('*').eq('club_id', clubId);

    // 2. ¡EL GRAN FILTRO DE CATEGORÍAS!
    if (misCategorias.length > 0) {
      query = query.in('categoria', misCategorias);
    }

    // 3. Ejecutamos la consulta con el ordenamiento
    const { data } = await query.order('dorsal', { ascending: true });
    setJugadores(data || []);
  };

  // --- FUNCIÓN PARA SUBIR LA IMAGEN A SUPABASE STORAGE ---
  const handleSubirFoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setSubiendoFoto(true);
    
    try {
      // 1. La achicamos (las del celular pesan varios MB y salen en todas las cartas) y la subimos
      let subir = file;
      let fileExt = file.name.split('.').pop();
      let tipo = file.type;
      if (/^image\//.test(file.type) && !/svg/i.test(file.type)) {
        const r = await reducirImagen(file);
        subir = r.blob; fileExt = r.ext; tipo = r.tipo;
      }
      const filePath = `jugador_${Date.now()}.${fileExt}`;
      const { error } = await supabase.storage.from('foto').upload(filePath, subir, { cacheControl: '31536000', contentType: tipo });
      if (error) throw error;

      // 2. Obtenemos la URL pública
      const { data: publicUrlData } = supabase.storage.from('foto').getPublicUrl(filePath);
      const urlFinal = publicUrlData.publicUrl;

      // 3. Actualizamos la pantalla de forma segura
      setFormData(prev => ({ ...prev, foto: urlFinal }));

      // 4. GUARDADO AUTOMÁTICO CON DETECCIÓN DE BLOQUEO RLS
      if (formData.id) {
        const { data: updateData, error: updateError } = await supabase
          .from('jugadores')
          .update({ foto: urlFinal })
          .eq('id', formData.id)
          .select(); 

        if (updateError) throw updateError;
        
        if (!updateData || updateData.length === 0) {
          throw new Error("Fallo silencioso: La política RLS de tu base de datos bloqueó la actualización.");
        }
      }

      showToast("¡Foto subida y guardada en la base!", "success");
      fetchJugadores(); 

    } catch (error) {
      console.error("Error completo:", error);
      showToast("Error al guardar: " + error.message, "error");
    } finally {
      setSubiendoFoto(false);
    }
  };

  /* Guarda; si la base todavía no tiene la columna `apodo`, vuelve a guardar sin el apodo y avisa. */
  const sinApodoSiFalta = async (payload, guardar) => {
    const r = await guardar(payload);
    const faltaApodo = r.error && 'apodo' in payload && (['PGRST204', '42703'].includes(r.error.code) || /apodo/i.test(r.error.message || ''));
    if (!faltaApodo) return r;
    const { apodo, ...sinApodo } = payload;
    const r2 = await guardar(sinApodo);
    if (!r2.error && apodo) showToast('Se guardó sin el apodo: falta correr la migración 20260925130000 en Supabase.', 'warning');
    return r2;
  };

  const handleGuardarJugador = async () => {
    if (!formData.nombre || !formData.dorsal) {
      showToast("El nombre y el dorsal son obligatorios.", "warning");
      return;
    }

    /* Límite de categorías del plan. Sólo frena cuando la categoría es NUEVA
       para el club: mover un jugador entre las que ya tiene nunca se bloquea.
       Al editar, el propio jugador sale de la cuenta, porque si es el único de
       su categoría moverlo no suma una categoría, la cambia. */
    const jugadoresParaConteo = formData.id
      ? jugadores.filter(j => String(j.id) !== String(formData.id))
      : jugadores;
    const chequeoPlan = puedeUsarCategoria({
      club: perfil?.clubes,
      categoriasActuales: categoriasDe(jugadoresParaConteo),
      categoriaNueva: formData.categoria,
    });
    if (!chequeoPlan.permitido) {
      showToast(chequeoPlan.motivo, 'warning');
      return;
    }

    let payload = { ...formData, club_id: clubId };

    /* `apodo` es de la migración 20260925130000. Antes se adivinaba si la
       columna existía mirando los jugadores ya cargados, y eso fallaba (club
       sin jugadores, página abierta de antes, caché de Supabase sin
       refrescar): no dejaba dar de alta. Ahora se intenta guardar con el
       apodo y, si la base no reconoce la columna, se guarda igual sin él. */
    if (payload.apodo === '') payload.apodo = null;

    /* Al abrir la ficha, los campos vacíos (null) pasan a '' para los inputs.
       Al guardar vuelven a null: si no, una columna de número, fecha o sí/no
       recibe '' y la base rechaza todo ("invalid input syntax for type boolean"). */
    Object.keys(payload).forEach(campo => {
      if (payload[campo] === '' && campo !== 'nombre' && campo !== 'apellido') payload[campo] = null;
    });

    if (formData.id) {
      // --- MODO EDICIÓN ---
      const { error } = await sinApodoSiFalta(payload, (p) => supabase.from('jugadores').update(p).eq('id', formData.id));
      if (!error) {
        showToast("Jugador actualizado con éxito", "success");
        setMostrarModalAlta(false);
        fetchJugadores();
      } else {
        showToast("Error al actualizar: " + error.message, "error");
      }
    } else {
      // --- MODO CREACIÓN (ALTA NUEVA) - SIN AUTH ---
      try {
        showToast("Creando jugador y generando PIN...", "info");
        
        // 1. Generamos un PIN de 4 dígitos aleatorio
        const nuevoPin = Math.floor(1000 + Math.random() * 9000).toString();
        
        // 2. Armamos un username base a prueba de duplicados
        let baseUsername = `${payload.apellido || payload.nombre}_${payload.dorsal}_${nuevoPin}`.toLowerCase().replace(/\s+/g, '');

        // 3. Agregamos los datos de Kiosco al payload
        payload.username = baseUsername;
        payload.pin_kiosco = nuevoPin;
        payload.user_id = null; // Aún no tiene cuenta de Auth asociada

        // 4. Guardamos la ficha en la tabla jugadores
        const { error: dbError } = await sinApodoSiFalta(payload, (p) => supabase.from('jugadores').insert([p]));
        
        if (dbError) throw new Error("Error guardando ficha técnica: " + dbError.message);

        showToast(`Jugador creado. PIN de acceso: ${nuevoPin}`, "success");
        setMostrarModalAlta(false);
        fetchJugadores();

      } catch (err) {
        showToast(err.message, "error");
      }
    }
  };

  const abrirEdicion = (jugador) => {
    const dataSegura = { ...jugador };
    Object.keys(dataSegura).forEach(key => {
      if (dataSegura[key] === null) dataSegura[key] = '';
    });
    setFormData(dataSegura);
    setMostrarModalAlta(true);
  };

  const abrirNuevo = () => {
    setFormData(estadoInicial);
    setMostrarModalAlta(true);
  };

  const abrirBaja = (jugador) => {
    setBajaEnCurso(jugador.id);
    setMotivoBaja('');
  };

  const confirmarBaja = async (id) => {
    const hoy = new Date();
    const fecha_baja = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    const cambios = { activo: false, fecha_baja, motivo_baja: motivoBaja.trim() || null };

    const { error } = await supabase.from('jugadores').update(cambios).eq('id', id);
    if (error) {
      /* Si la columna todavía no existe, el mensaje de PostgREST no dice qué
         hacer. Mejor decirlo: falta correr el SQL. */
      const falta = /activo|column/i.test(error.message || '');
      return showToast(
        falta
          ? 'Falta correr la migración 20260904120000_baja_jugadores.sql en Supabase.'
          : 'No se pudo dar de baja: ' + error.message,
        'error');
    }
    setJugadores(prev => prev.map(j => (j.id === id ? { ...j, ...cambios } : j)));
    setBajaEnCurso(null);
    showToast('Jugador dado de baja. Su historial queda intacto.', 'success');
  };

  /* Pase de categoría de varios jugadores juntos (por edad o a mano).
     cambios: [{ id, categoria }]. Respeta el límite de categorías del plan. */
  const pasarCategoria = async (cambios) => {
    const porCat = {};
    cambios.forEach(({ id, categoria }) => { (porCat[categoria] = porCat[categoria] || []).push(id); });
    const movidos = new Set(cambios.map(c => String(c.id)));
    const quedan = jugadores.filter(j => !movidos.has(String(j.id)));
    let actuales = categoriasDe(quedan);
    for (const categoria of Object.keys(porCat)) {
      const chequeo = puedeUsarCategoria({ club: perfil?.clubes, categoriasActuales: actuales, categoriaNueva: categoria });
      if (!chequeo.permitido) { showToast(chequeo.motivo, 'warning'); return false; }
      actuales = [...new Set([...actuales, categoria])];
    }
    for (const [categoria, ids] of Object.entries(porCat)) {
      const { error } = await supabase.from('jugadores').update({ categoria }).in('id', ids);
      if (error) { showToast('No se pudo cambiar de categoría: ' + error.message, 'error'); fetchJugadores(); return false; }
    }
    const nueva = Object.fromEntries(cambios.map(c => [String(c.id), c.categoria]));
    setJugadores(prev => prev.map(j => (nueva[String(j.id)] ? { ...j, categoria: nueva[String(j.id)] } : j)));
    showToast(cambios.length === 1 ? '1 jugador cambió de categoría.' : `${cambios.length} jugadores cambiaron de categoría.`, 'success');
    return true;
  };

  const reactivarJugador = async (id) => {
    const cambios = { activo: true, fecha_baja: null, motivo_baja: null };
    const { error } = await supabase.from('jugadores').update(cambios).eq('id', id);
    if (error) return showToast('No se pudo reactivar: ' + error.message, 'error');
    setJugadores(prev => prev.map(j => (j.id === id ? { ...j, ...cambios } : j)));
    showToast('Jugador reincorporado al plantel', 'success');
  };

  const eliminarJugador = async (id) => {
    if(window.confirm("Eliminar borra al jugador y su historial de partidos, y no se puede deshacer.\n\nSi dejó de venir al club, usá DAR DE BAJA en su lugar: sale de las listas del día a día y conserva todo lo que aportó.\n\n¿Eliminar igual?")){
      const { error } = await supabase.from('jugadores').delete().eq('id', id);
      if(!error) {
        showToast("Jugador eliminado", "info");
        fetchJugadores();
      }
      else showToast("Error al eliminar: " + error.message, "error");
    }
  };

  const manejarOrden = (columna) => {
    if (ordenColumna === columna) setOrdenAscendente(!ordenAscendente);
    else { setOrdenColumna(columna); setOrdenAscendente(true); }
  };

  // URL del Kiosco unificada
  const URL_KIOSCO = "https://www.virtual-club.ar/kiosco";

  // ==========================================
  // 1. COPIAR TODOS (USO INTERNO DEL CUERPO TÉCNICO)
  // ==========================================
  const copiarTodosLosPINs = () => {
    let texto = "🔐 *PINES DEL KIOSCO — SOLO STAFF, NO REENVIAR A LOS JUGADORES*\n\n";
    texto += `🌐 *ACCESO WEB:* ${URL_KIOSCO}\n`;
    texto += `📍 *CÓDIGO DE CLUB (UUID):* \n\`${clubId}\`\n\n`;
    texto += `--------------------------------------------\n\n`;
    
    jugadoresOrdenados.forEach(j => {
      const nombreCompleto = `${j.nombre} ${j.apellido || ''}`.trim().toUpperCase();
      texto += `👤 *${nombreCompleto}* (#${j.dorsal})\n`;
      texto += `🔢 PIN: \`${j.pin_kiosco || 'S/P'}\`\n\n`;
    });

    navigator.clipboard.writeText(texto)
      .then(() => showToast(`Lista de PINes copiada (${jugadoresOrdenados.length} jugadores). Es sólo para el staff.`, "success"))
      .catch(err => showToast("Error al copiar", "error"));
  };


  // ==========================================
  // 2. COPIAR TODOS SEPARADOS (PARA IR REPARTIENDO)
  // ==========================================
  const copiarTodosSeparados = () => {
    let textoGrande = "📋 *MENSAJES DE ACCESO LISTOS PARA ENVIAR*\n";
    textoGrande += "_Copiá cada bloque individualmente de tu block de notas y mandaselo a cada jugador._\n\n";
    textoGrande += "============================================\n\n";

    jugadoresOrdenados.forEach((j, index) => {
      const nombreCompleto = `${j.nombre} ${j.apellido || ''}`.trim().toUpperCase();
      
      textoGrande += `👉 *ENVIAR A: ${nombreCompleto}* 👈\n\n`;
      textoGrande += `🔐 *ACCESO AL KIOSCO - VIRTUAL.CLUB*\n\n`;
      textoGrande += `Hola *${j.nombre.toUpperCase()}*, acá tenés tu acceso para ingresar al sistema desde tu celu o la tablet del club:\n\n`;
      textoGrande += `🌐 *1. ENTRÁ ACÁ:* \n${URL_KIOSCO}\n\n`;
      textoGrande += `📍 *2. CÓDIGO DE CLUB:* \n\`${clubId}\`\n\n`;
      textoGrande += `🔢 *3. TU PIN PERSONAL:* \n\`${j.pin_kiosco || 'No generado'}\`\n\n`;
      textoGrande += `_(Tip: Podés mantener apretado el código largo o el PIN para copiarlos rápido)_\n\n`;
      
      if (index < jugadoresOrdenados.length - 1) {
        textoGrande += "============================================\n\n";
      }
    });

    navigator.clipboard.writeText(textoGrande)
      .then(() => showToast(`${jugadoresOrdenados.length} mensajes copiados: pegalos y mandale a cada uno el suyo.`, "success"))
      .catch(err => showToast("Error al copiar los mensajes", "error"));
  };


  // ==========================================
  // 3. COPIAR PIN INDIVIDUAL (UN SOLO CLIC)
  // ==========================================
  const copiarPinIndividual = (j) => {
    let texto = `🔐 *ACCESO AL KIOSCO - VIRTUAL.CLUB*\n\n`;
    texto += `Hola *${j.nombre.toUpperCase()}*, acá tenés tus datos para ingresar al sistema desde tu celu o la tablet del club:\n\n`;
    texto += `🌐 *1. ENTRÁ ACÁ:* \n${URL_KIOSCO}\n\n`;
    texto += `📍 *2. CÓDIGO DE CLUB:* \n\`${clubId}\`\n\n`;
    texto += `🔢 *3. TU PIN PERSONAL:* \n\`${j.pin_kiosco || 'No generado'}\`\n\n`;
    texto += `_Copiá el código largo, pegalo en el inicio y luego ingresá tu PIN._`;

    navigator.clipboard.writeText(texto)
      .then(() => showToast(`¡Acceso de ${j.nombre} copiado!`, "success"))
      .catch(err => showToast("Error al copiar", "error"));
  };


  // ==========================================
  // 4. ENVIAR DIRECTO POR WHATSAPP (SÚPER COMODIDAD)
  // ==========================================
  const enviarPorWhatsApp = (j) => {
    // 1. Mensaje personalizado para el jugador
    let texto = `🔐 *ACCESO AL KIOSCO - VIRTUAL.CLUB*\n\n`;
    texto += `Hola *${j.nombre.toUpperCase()}*, acá tenés tus datos para ingresar al sistema desde tu celu o la tablet del club:\n\n`;
    texto += `🌐 *1. ENTRÁ ACÁ:* \n${URL_KIOSCO}\n\n`;
    texto += `📍 *2. CÓDIGO DE CLUB:* \n\`${clubId}\`\n\n`;
    texto += `🔢 *3. TU PIN PERSONAL:* \n\`${j.pin_kiosco || 'No generado'}\`\n\n`;
    texto += `_Copiá el código largo, pegalo en el inicio y luego ingresá tu PIN._`;

    /* Con el celular cargado abre su chat directo; sin él, WhatsApp deja
       elegir el contacto. linkWhatsApp completa el 549: con "11 5555-5555"
       tal cual, WhatsApp decía que el número no existe. */
    window.open(linkWhatsApp(j.contacto, texto), "_blank");
  };

  // Extraemos categorías únicas para los botones de filtro
  const categoriasExistentes = ['Todas', ...segunClub([...new Set(jugadores.map(j => j.categoria).filter(Boolean))], configClub, { soloLasDeDatos: true })];

  const cantidadBajas = jugadores.filter(j => !estaActivo(j)).length;

  const jugadoresOrdenados = [...jugadores]
    /* verBajas alterna entre las dos listas en vez de sumarlas: mezclar
       activos y dados de baja en la misma tabla es justo lo que hace que
       después convoques a alguien que ya no viene. */
    .filter(j => (verBajas ? !estaActivo(j) : estaActivo(j)))
    .filter(j => filtroCategoria === 'Todas' || j.categoria === filtroCategoria)
    .filter(j => coincideBusqueda(j, busqueda))
    .sort((a, b) => {
      let valorA = a[ordenColumna] || '';
      let valorB = b[ordenColumna] || '';
      if (ordenColumna === 'nombre') {
        valorA = `${a.apellido || ''} ${a.nombre}`.trim().toLowerCase();
        valorB = `${b.apellido || ''} ${b.nombre}`.trim().toLowerCase();
      } else if (typeof valorA === 'string') {
        valorA = valorA.toLowerCase();
        valorB = valorB.toLowerCase();
      }
      if (valorA < valorB) return ordenAscendente ? -1 : 1;
      if (valorA > valorB) return ordenAscendente ? 1 : -1;
      if (valorA > b) return 1;
      return 0;
    });

  const getSortIcon = (columna) => {
    if (ordenColumna !== columna) return <Icono nombre="ordenar" size="1em" style={{ opacity: 0.3 }} />;
    return <Icono nombre={ordenAscendente ? 'subirFlecha' : 'bajarFlecha'} size="1em" style={{ color: 'var(--accent)' }} />;
  };

  if (!clubId) {
    return <div style={{ color: '#ef4444', textAlign: 'center', marginTop: '50px' }}>Debes configurar tu club primero.</div>;
  }

  const bajarPlanilla = async () => {
    setBajandoPlanilla(true);
    try {
      await descargarPlanilla(jugadores.filter(estaActivo), localStorage.getItem('mi_club') || 'club');
    } catch (err) {
      console.error('Bajando planilla:', err);
      showToast('No se pudo generar la planilla.', 'error');
    } finally {
      setBajandoPlanilla(false);
    }
  };

  if (moderna) {
    return (
      <>
        <PlantelModerno v={{
          jugadores, jugadoresOrdenados, busqueda, setBusqueda, categoriasExistentes, filtroCategoria, setFiltroCategoria, verBajas, setVerBajas,
          cantidadBajas, abrirNuevo, abrirEdicion, setJugadorSeleccionado, jugadorSeleccionado, enviarPorWhatsApp, copiarPinIndividual,
          copiarTodosLosPINs, copiarTodosSeparados, puedeAdministrar, bajarPlanilla, bajandoPlanilla, setMostrarPlanilla, solicitudes,
          setVerSolicitudes, bajaEnCurso, setBajaEnCurso, motivoBaja, setMotivoBaja, confirmarBaja, abrirBaja, reactivarJugador, eliminarJugador,
          clubId, misCategorias, fetchJugadores, mostrarModalAlta, setMostrarModalAlta, formData, setFormData, handleSubirFoto, subiendoFoto,
          opcionesCategoria, categoriaLibre, setCategoriaLibre, OTRA, handleGuardarJugador, ordenColumna, ordenAscendente,
          configClub, categoriasClub, pasarCategoria,
          manejarOrden: (k) => { if (k === ordenColumna) setOrdenAscendente(!ordenAscendente); else { setOrdenColumna(k); setOrdenAscendente(true); } },
        }} />
        {verSolicitudes && (
          <SolicitudesCambio key={solicitudes.map((x) => x.id).join('-')} pendientes={solicitudes} jugadores={jugadores} showToast={showToast}
            onResuelta={() => { recargarSolicitudes(); fetchJugadores(); }} onCerrar={() => setVerSolicitudes(false)} />
        )}
        {mostrarPlanilla && (
          <CargaPlanilla jugadores={jugadores} clubId={clubId} showToast={showToast} onGuardado={fetchJugadores} onCerrar={() => setMostrarPlanilla(false)} />
        )}
      </>
    );
  }

  const GRUPOS_PLANTEL = { gen: 'var(--text-dim)', acc: 'var(--text-dim)' };
  const GRUPOS_PLANTEL_LABEL = { gen: 'DATOS', acc: 'ACCIONES' };

  /* Los botones de la tarjeta del celular: grilla de 3 × 2, todos del mismo
     tamaño. Arriba lo de todos los días (avisar, PIN, mirar), abajo lo que
     cambia la ficha, con lo destructivo al final. */
  const btnAccion = (color, fondo = 'transparent') => ({
    background: fondo, border: `1px solid ${color}`, color: fondo === 'transparent' ? color : '#000',
    borderRadius: '8px', minHeight: '46px', padding: '6px 4px', cursor: 'pointer',
    fontSize: '0.72rem', fontWeight: 900, letterSpacing: '0.3px', fontFamily: 'inherit',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', textAlign: 'center', lineHeight: 1.1,
  });
  const COLS_PLANTEL = [
    { k: 'dorsal', t: 'DORSAL', g: 'gen', r: j => j.dorsal ?? '—' },
    /* Sólo cuando mirás las bajas: en el plantel activo esta columna estaría
       vacía en todas las filas. */
    ...(verBajas ? [{ k: 'baja', t: 'BAJA', g: 'gen', r: j => (
      <div>
        <div style={{ color: 'var(--aviso)', fontWeight: 800, fontSize: '0.75rem' }}>{textoBaja(j)}</div>
        {j.motivo_baja && <div style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>{j.motivo_baja}</div>}
      </div>
    ) }] : []),
    { k: 'posicion', t: 'POSICIÓN', g: 'gen', r: j => j.posicion?.toUpperCase() || '—' },
    { k: 'categoria', t: 'CATEGORÍA', g: 'gen', r: j => j.categoria?.toUpperCase() || '—' },
    { k: 'acciones', t: 'ACCIONES', g: 'acc', bloque: true, r: j => (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
        <button onClick={(e) => { e.stopPropagation(); enviarPorWhatsApp(j); }} style={btnAccion('#25D366', '#25D366')}><Icono nombre="whatsapp" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />WHATSAPP</button>
        <button onClick={(e) => { e.stopPropagation(); copiarPinIndividual(j); }} style={btnAccion('var(--border)')}><span style={{ color: 'var(--text)' }}><Icono nombre="copiar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />PIN</span></button>
        {/* VER abre la ficha completa en un modal, sin riesgo de tocar nada.
            Tocar el nombre hacía lo mismo, pero en el celular no se notaba. */}
        <button onClick={(e) => { e.stopPropagation(); setJugadorSeleccionado(j); }} style={btnAccion('var(--accent)')}><Icono nombre="ver" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VER</button>
        <button onClick={(e) => { e.stopPropagation(); abrirEdicion(j); }} style={btnAccion('var(--border)')}><span style={{ color: 'var(--text)' }}><Icono nombre="editar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />EDITAR</span></button>
        {estaActivo(j) ? (
          <button onClick={(e) => { e.stopPropagation(); abrirBaja(j); }}
            title="Sale de las listas del día a día y conserva todo su historial"
            style={btnAccion('var(--aviso)')}><Icono nombre="pausa" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />BAJA</button>
        ) : (
          <button onClick={(e) => { e.stopPropagation(); reactivarJugador(j.id); }}
            style={btnAccion('var(--ok)')}><Icono nombre="deshacer" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />VOLVER</button>
        )}
        <button onClick={(e) => { e.stopPropagation(); eliminarJugador(j.id); }} style={btnAccion('#ef4444')}><Icono nombre="cerrar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ELIMINAR</button>
      </div>
    ) },
  ];

  return (
    <div style={{ animation: 'fadeIn 0.3s', paddingBottom: '80px' }}>
      <div className="bento-card">
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div className="stat-label" style={{ fontSize: '1.2rem', color: 'var(--text)' }}>
              {verBajas ? `DADOS DE BAJA (${jugadoresOrdenados.length})` : `MI PLANTEL (${jugadoresOrdenados.length})`}
            </div>
            {(cantidadBajas > 0 || verBajas) && (
              <button
                onClick={() => setVerBajas(v => !v)}
                style={{
                  minHeight: '40px', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer',
                  background: verBajas ? 'var(--aviso)' : 'transparent',
                  border: `1px solid ${verBajas ? 'var(--aviso)' : 'var(--border)'}`,
                  color: verBajas ? '#000' : 'var(--text-dim)',
                  fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.04em',
                }}
              >
                {verBajas ? <><Icono nombre="volver" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />VOLVER AL PLANTEL</> : `VER BAJAS (${cantidadBajas})`}
              </button>
            )}
          </div>
          {/* Acciones del plantel, ordenadas: la principal sola y ancha, las
              demás en una grilla pareja (2 por fila en el celular). */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: '1 1 320px', maxWidth: '640px' }}>
            <button onClick={abrirNuevo} className="btn-action" style={{ background: 'var(--accent)', color: '#000', minHeight: '46px', fontSize: '0.85rem', width: '100%' }}>+ NUEVO JUGADOR</button>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))', gap: '8px' }}>
              {/* Los dos copian los accesos al kiosco de los jugadores que se
                  están viendo (respetan categoría y búsqueda). */}
              <button onClick={copiarTodosLosPINs} style={btnPlantel}
                title="Una sola lista con el PIN de cada jugador. Es para el cuerpo técnico: no la reenvíes a los jugadores.">
                <Icono nombre="lista" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />LISTA DE PINES (STAFF)
              </button>
              <button onClick={copiarTodosSeparados} style={btnPlantel}
                title="Un mensaje de acceso por jugador, uno abajo del otro, para ir mandándole a cada uno el suyo.">
                <Icono nombre="lista" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />MENSAJES PARA CADA JUGADOR
              </button>
              {puedeAdministrar && (
                <>
                  <button
                    onClick={async () => {
                      setBajandoPlanilla(true);
                      try {
                        await descargarPlanilla(jugadores.filter(estaActivo), localStorage.getItem('mi_club') || 'club');
                      } catch (err) {
                        console.error('Bajando planilla:', err);
                        showToast('No se pudo generar la planilla.', 'error');
                      } finally {
                        setBajandoPlanilla(false);
                      }
                    }}
                    disabled={bajandoPlanilla}
                    style={btnPlantel}
                  >
                    {bajandoPlanilla ? 'GENERANDO…' : <><Icono nombre="descargar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />BAJAR PLANILLA</>}
                  </button>
                  <button onClick={() => setMostrarPlanilla(true)} style={btnPlantel}><Icono nombre="subir" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SUBIR PLANILLA</button>
                </>
              )}
            </div>
          </div>
        </div>

        {puedeAdministrar && solicitudes.length > 0 && (
          <button onClick={() => setVerSolicitudes(true)} style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px',
            padding: '12px 14px', marginBottom: '16px', borderRadius: '8px', cursor: 'pointer', textAlign: 'left',
            background: 'rgba(59,130,246,0.1)', border: '1px solid #3b82f6', color: 'var(--text)', fontWeight: 800, fontSize: '0.85rem',
          }}>
            <span><Icono nombre="nota" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{solicitudes.length} {solicitudes.length === 1 ? 'jugador pidió' : 'jugadores pidieron'} corregir sus datos</span>
            <span style={{ color: '#3b82f6', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>REVISAR <Icono nombre="siguientePag" size="1em" /></span>
          </button>
        )}

        {/* --- BUSCADOR --- */}
        <div style={{ position: 'relative', marginBottom: '14px' }}>
          <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '1rem', pointerEvents: 'none' }}><Icono nombre="buscar" size="1.2em" relleno="propio" /></span>
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, apellido o apodo"
            aria-label="Buscar jugador"
            style={{ ...inputIndustrial, boxSizing: 'border-box', fontSize: '16px', marginTop: 0, paddingLeft: '40px', paddingRight: busqueda ? '44px' : '12px', minHeight: '46px' }}
          />
          {busqueda && (
            <button onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"
              style={{ position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '1.2rem', cursor: 'pointer', width: '36px', height: '36px' }}>
              <Icono nombre="cerrar" size="1.2em" relleno="propio" />
            </button>
          )}
        </div>

        {/* --- BOTONES DE FILTRO --- */}
        <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', marginBottom: '20px', paddingBottom: '5px' }}>
          {categoriasExistentes.map(cat => {
            const activo = filtroCategoria === cat;
            return (
              <button
                key={cat}
                onClick={() => setFiltroCategoria(cat)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '20px',
                  border: activo ? '1px solid var(--accent)' : '1px solid var(--border)',
                  background: activo ? 'var(--accent)' : 'var(--panel)',
                  color: activo ? '#000' : 'var(--text-dim)',
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s ease',
                }}
              >
                {cat.toUpperCase()}
              </button>
            );
          })}
        </div>

        {/* Confirmar la baja pidiendo el motivo. Es texto libre porque los
            motivos reales no entran en una lista: se fue a otro club, dejó de
            venir, lesión larga, se mudó. */}
        {bajaEnCurso && (() => {
          const j = jugadores.find(x => x.id === bajaEnCurso);
          if (!j) return null;
          return (
            <div style={{ margin: '0 0 18px 0', padding: '14px', background: 'var(--bg)', border: '1px solid var(--aviso)', borderRadius: '8px' }}>
              <div style={{ fontWeight: 900, marginBottom: '4px' }}>
                Dar de baja a {(j.apellido || '').toUpperCase()} {(j.nombre || '')}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', marginBottom: '12px', lineHeight: 1.5 }}>
                Sale del plantel y de las listas del día a día: pasar lista, convocatorias y el
                pedido de wellness. <strong>Sus goles, asistencias, minutos y tarjetas del año
                siguen contando</strong> en los resúmenes. Se puede reincorporar cuando quieras.
              </div>
              <label className="campo-rotulo">Motivo (opcional)</label>
              <input type="text" className="campo" autoFocus maxLength={120}
                placeholder="Ej: se fue a otro club / dejó de venir / se mudó"
                value={motivoBaja}
                onChange={(e) => setMotivoBaja(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmarBaja(j.id); if (e.key === 'Escape') setBajaEnCurso(null); }} />
              <div className="modal-acciones" style={{ display: 'flex', gap: '10px', marginTop: '12px', justifyContent: 'flex-end' }}>
                <button onClick={() => setBajaEnCurso(null)} className="btn-fantasma">CANCELAR</button>
                <button onClick={() => confirmarBaja(j.id)} className="btn-primario"
                  style={{ background: 'var(--aviso)', color: '#000' }}><Icono nombre="pausa" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />CONFIRMAR BAJA</button>
              </div>
            </div>
          );
        })()}

        <TablaResponsive
          filas={jugadoresOrdenados}
          columnas={COLS_PLANTEL}
          colsClave={['dorsal', 'posicion', 'categoria']}
          grupos={GRUPOS_PLANTEL}
          gruposLabel={GRUPOS_PLANTEL_LABEL}
          titulo="PLANTEL"
          vacio={busqueda ? `Nadie coincide con "${busqueda}".` : 'No hay jugadores cargados en esta categoría.'}
          getId={(j) => j.id}
          getTitulo={(j) => `${j.apellido ? j.apellido.toUpperCase() + ' ' : ''}${(j.nombre || '').toUpperCase()}${j.apodo ? ` "${j.apodo}"` : ''}`}
          onRowClick={(j) => setJugadorSeleccionado(j)}
          renderBadges={(j) => (<div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--accent)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>{j.foto ? <img src={j.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: '0.6rem', color: 'var(--accent)' }}>{j.apellido ? j.apellido.charAt(0) : ''}{j.nombre ? j.nombre.charAt(0) : ''}</span>}</div>)}
        >
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th onClick={() => manejarOrden('dorsal')} style={{ cursor: 'pointer' }}># {getSortIcon('dorsal')}</th>
                <th onClick={() => manejarOrden('nombre')} style={{ textAlign: 'left', cursor: 'pointer' }}>JUGADOR {getSortIcon('nombre')}</th>
                <th onClick={() => manejarOrden('posicion')} style={{ cursor: 'pointer' }}>POSICIÓN {getSortIcon('posicion')}</th>
                <th onClick={() => manejarOrden('categoria')} style={{ cursor: 'pointer' }}>CAT. {getSortIcon('categoria')}</th>
                {/* Esta tabla de escritorio está escrita a mano, aparte de
                    COLS_PLANTEL (que maneja las tarjetas de móvil), así que la
                    columna de baja hay que agregarla en los dos lados. */}
                {verBajas && <th style={{ textAlign: 'left' }}>BAJA</th>}
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              {jugadoresOrdenados.map(j => (
                <tr key={j.id} style={{ textAlign: 'center' }}>
                  <td className="mono-accent">{j.dorsal}</td>
                  <td style={{ textAlign: 'left', fontWeight: 700, cursor: 'pointer', color: 'var(--text)', display: 'flex', alignItems: 'center', gap: '10px' }} onClick={() => setJugadorSeleccionado(j)}>
                    <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--accent)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                       {j.foto ? <img src={j.foto} alt="Foto" style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span style={{fontSize:'0.6rem', color:'var(--accent)'}}>{j.apellido ? j.apellido.charAt(0) : ''}{j.nombre ? j.nombre.charAt(0) : ''}</span>}
                    </div>
                    <span style={{ textDecoration: 'underline', textUnderlineOffset: '4px' }}>
                      {j.apellido ? j.apellido.toUpperCase() + ' ' : ''}{j.nombre.toUpperCase()}
                    </span>
                    {j.apodo && <span style={{ color: 'var(--text-dim)', fontWeight: 600, fontSize: '0.8rem' }}>"{j.apodo}"</span>}
                  </td>
                  <td style={{ color: 'var(--text-dim)' }}>{j.posicion?.toUpperCase()}</td>
                  <td style={{ color: 'var(--text-dim)' }}>{j.categoria?.toUpperCase()}</td>
                  {verBajas && (
                    <td style={{ textAlign: 'left' }}>
                      <div style={{ color: 'var(--aviso)', fontWeight: 800, fontSize: '0.75rem' }}>{textoBaja(j)}</div>
                      {j.motivo_baja && <div style={{ color: 'var(--text-dim)', fontSize: '0.7rem' }}>{j.motivo_baja}</div>}
                    </td>
                  )}
                  <td>
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center' }}>
                      {/* Enviar PIN directo WhatsApp */}
                      <button 
                        onClick={() => enviarPorWhatsApp(j)} 
                        title={j.contacto ? "Enviar directo por WhatsApp" : "Enviar (Elegir contacto en WhatsApp)"}
                        style={{ background: j.contacto ? '#25D366' : '#128C7E', border: 'none', color: 'var(--text)', padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', fontSize: '0.85rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icono nombre="whatsapp" size="1.2em" relleno="propio" />
                      </button>
                      {/* Copiar PIN individual */}
                      <button 
                        onClick={() => copiarPinIndividual(j)} 
                        title="Copiar mensaje de acceso"
                        style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', fontSize: '0.85rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icono nombre="copiar" size="1.2em" relleno="propio" />
                      </button>
                      <span style={{ color: 'var(--border)', fontSize: '0.85rem' }}>|</span>
                      <button onClick={() => setJugadorSeleccionado(j)} title="Ver ficha completa" style={{ ...btnGhost, color: 'var(--accent)', borderColor: 'var(--accent)' }}><Icono nombre="ver" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />VER</button>
                      <button onClick={() => abrirEdicion(j)} style={btnGhost}>EDITAR</button>
                      {estaActivo(j) ? (
                        <button onClick={() => abrirBaja(j)} title="Dar de baja (conserva su historial)"
                          style={{ ...btnGhost, color: 'var(--aviso)', borderColor: 'var(--aviso)' }}><Icono nombre="pausa" size="1.2em" relleno="propio" /></button>
                      ) : (
                        <button onClick={() => reactivarJugador(j.id)} title="Reincorporar al plantel"
                          style={{ ...btnGhost, color: 'var(--ok)', borderColor: 'var(--ok)' }}><Icono nombre="deshacer" size="1.1em" /></button>
                      )}
                      <button onClick={() => eliminarJugador(j.id)} title="Eliminar definitivamente (borra su historial)" style={{ ...btnGhost, color: '#ef4444', borderColor: '#ef4444' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {jugadoresOrdenados.length === 0 && <tr><td colSpan={verBajas ? 6 : 5} style={{ padding: '20px', color: 'var(--text-dim)' }}>{busqueda ? `Nadie coincide con "${busqueda}".` : verBajas ? 'No hay jugadores dados de baja.' : 'No hay jugadores cargados en esta categoría.'}</td></tr>}
            </tbody>
          </table>
        </div>
        </TablaResponsive>
      </div>

      {jugadorSeleccionado && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setJugadorSeleccionado(null); }}>
          <div className="bento-card modal-content" style={{ maxWidth: '600px', background: 'var(--panel)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '20px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'var(--panel)', border: '2px solid var(--accent)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                   {jugadorSeleccionado.foto ? <img src={jugadorSeleccionado.foto} alt="Foto" style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span style={{fontSize:'1.2rem', fontWeight:800, color:'var(--accent)'}}>{jugadorSeleccionado.apellido ? jugadorSeleccionado.apellido.charAt(0) : ''}{jugadorSeleccionado.nombre.charAt(0)}</span>}
                </div>
                <div style={{ fontSize: 'clamp(2.2rem, 9vw, 3.5rem)', fontWeight: 900, color: 'var(--accent)', lineHeight: 1 }}>{jugadorSeleccionado.dorsal}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 'clamp(1.1rem, 4.5vw, 1.5rem)', fontWeight: 800, color: 'var(--text)', wordBreak: 'break-word' }}>{jugadorSeleccionado.apellido ? jugadorSeleccionado.apellido.toUpperCase() + ' ' : ''}{jugadorSeleccionado.nombre.toUpperCase()}</div>
                  {jugadorSeleccionado.apodo && <div style={{ color: 'var(--accent)', fontWeight: 800, marginTop: '2px' }}>"{jugadorSeleccionado.apodo}"</div>}
                  <div style={{ color: 'var(--text-dim)', fontWeight: 600, marginTop: '5px' }}>{jugadorSeleccionado.posicion?.toUpperCase()} // {jugadorSeleccionado.categoria?.toUpperCase()}</div>
                </div>
              </div>
              <button aria-label="Cerrar" onClick={() => setJugadorSeleccionado(null)} className="close-btn"><Icono nombre="cerrar" size="1em" /></button>
            </div>

            {/* Dos columnas en pantalla ancha, una sola en el celular. */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(230px, 100%), 1fr))', gap: '20px' }}>
              <div>
                <div className="section-title">PERFIL TÉCNICO Y FÍSICO</div>
                <div style={fichaRow}><span>Pierna Hábil:</span> <strong>{jugadorSeleccionado.pierna || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Peso:</span> <strong>{jugadorSeleccionado.peso ? `${jugadorSeleccionado.peso} kg` : 'N/A'}</strong></div>
                <div style={fichaRow}><span>Altura:</span> <strong>{jugadorSeleccionado.altura ? `${jugadorSeleccionado.altura} cm` : 'N/A'}</strong></div>
                <div style={fichaRow}><span>Talla Ropa:</span> <strong>{jugadorSeleccionado.talla_ropa || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Talla Calzado:</span> <strong>{jugadorSeleccionado.talla_calzado || 'N/A'}</strong></div>
              </div>
              <div>
                <div className="section-title">DATOS PERSONALES Y MÉDICOS</div>
                <div style={fichaRow}><span>Fecha Nac.:</span> <strong>{jugadorSeleccionado.fechanac || 'N/A'}</strong></div>
                <div style={fichaRow}><span>DNI:</span> <strong>{jugadorSeleccionado.dni || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Teléfono:</span> <strong>{jugadorSeleccionado.contacto || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Emergencia:</span> <strong style={{color: '#ef4444'}}>{jugadorSeleccionado.contacto_emergencia || 'N/A'}</strong></div>
                <div style={fichaRow}><span>G. Sanguíneo:</span> <strong style={{color: '#ef4444'}}>{jugadorSeleccionado.grupo_sanguineo || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Obra Social:</span> <strong>{jugadorSeleccionado.obra_social || 'N/A'}</strong></div>
                <div style={fichaRow}><span>Venc. Apto:</span> <strong style={{ color: 'var(--accent)' }}>{jugadorSeleccionado.vencimiento_apto || 'N/A'}</strong></div>
              </div>
            </div>

            {/* Quién está a cargo del chico y qué tiene permitido el club.
                Antes esto vivía en el WhatsApp del entrenador de turno. */}
            <TutoresJugador
              jugador={jugadorSeleccionado}
              clubId={clubId}
              puedeEditar={misCategorias.length === 0 || misCategorias.includes(jugadorSeleccionado.categoria)}
              onCambioPermisos={fetchJugadores}
            />

            {/* SECCIÓN DE ACCESO RÁPIDO (KIOSCO) - REDISEÑADO CON BOTÓN WHATSAPP */}
            <div style={{ background: 'rgba(0, 255, 136, 0.05)', border: '1px solid var(--accent)', padding: '15px', borderRadius: '8px', marginTop: '20px' }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
                 <div className="section-title" style={{ margin: 0, color: 'var(--accent)' }}>ACCESO RÁPIDO</div>
                 <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                   {/* WhatsApp Directo */}
                   <button 
                    onClick={() => enviarPorWhatsApp(jugadorSeleccionado)} 
                    style={{ background: jugadorSeleccionado.contacto ? '#25D366' : '#128C7E', border: 'none', color: 'var(--text)', padding: '6px 12px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px' }}
                   >
                    <Icono nombre="whatsapp" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ENVIAR WHATSAPP
                   </button>
                   {/* Copiar Portapapeles */}
                   <button 
                    onClick={() => copiarPinIndividual(jugadorSeleccionado)} 
                    style={{ background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', padding: '6px 12px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 800, cursor: 'pointer', transition: '0.2s', display: 'flex', alignItems: 'center', gap: '5px' }}
                    onMouseOver={(e) => { e.currentTarget.style.background = 'var(--accent)'; e.currentTarget.style.color = '#000'; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--accent)'; }}
                   >
                    <Icono nombre="copiar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />COPIAR TEXTO
                   </button>
                 </div>
               </div>
               
               <div style={fichaRow}>
                <span>Código de Club (UUID):</span> 
                <strong style={{ color: 'var(--text)', fontSize: '0.75rem', fontFamily: 'monospace', wordBreak: 'break-all', textAlign: 'right' }}>{clubId}</strong>
               </div>
               
               <div style={fichaRow}>
                <span>PIN Jugador:</span> 
                <strong style={{ fontSize: '1.2rem', color: 'var(--accent)', letterSpacing: '3px' }}>{jugadorSeleccionado.pin_kiosco || 'N/A'}</strong>
               </div>

               <p style={{ fontSize: '0.65rem', color: 'var(--text-dim)', marginTop: '10px', marginBottom: 0, fontStyle: 'italic', textAlign: 'center' }}>
                * Presioná los botones de arriba para enviar los datos por WhatsApp o copiarlos al portapapeles.
               </p>
            </div>

            <div style={{ display: 'flex', gap: '15px', marginTop: '30px' }}>
              <button onClick={() => { abrirEdicion(jugadorSeleccionado); setJugadorSeleccionado(null); }} className="btn-action" style={{ flex: 1 }}>EDITAR DATOS</button>
            </div>
          </div>
        </div>
      )}

      {verSolicitudes && (
        <SolicitudesCambio
          key={solicitudes.map((x) => x.id).join('-')}
          pendientes={solicitudes}
          jugadores={jugadores}
          showToast={showToast}
          onResuelta={() => { recargarSolicitudes(); fetchJugadores(); }}
          onCerrar={() => setVerSolicitudes(false)}
        />
      )}

      {mostrarPlanilla && (
        <CargaPlanilla
          jugadores={jugadores}
          clubId={clubId}
          showToast={showToast}
          onGuardado={fetchJugadores}
          onCerrar={() => setMostrarPlanilla(false)}
        />
      )}

      {mostrarModalAlta && (
        <div className="modal-overlay">
          <div className="bento-card modal-content" style={{ maxWidth: '800px' }}>
            <div className="modal-header">
              <div className="stat-label" style={{ fontSize: '1.2rem', color: 'var(--text)' }}>
                {formData.id ? 'EDITAR FICHA MÉDICA Y TÉCNICA' : 'NUEVA FICHA DE JUGADOR'}
              </div>
              <button aria-label="Cerrar" onClick={() => setMostrarModalAlta(false)} className="close-btn"><Icono nombre="cerrar" size="1em" /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                <div className="section-title" style={{ marginTop: 0 }}>IDENTIFICACIÓN Y CANCHA</div>
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '15px' }}>
                    <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'var(--panel)', border: '1px solid var(--accent)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                      {formData.foto ? <img src={formData.foto} alt="Preview" style={{width:'100%', height:'100%', objectFit:'cover'}}/> : <span style={{fontSize:'0.7rem', color:'var(--text-dim)', fontWeight:800}}>FOTO</span>}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="section-title" style={{ marginBottom: '5px' }}>FOTO DE PERFIL (Cargar Archivo)</div>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={handleSubirFoto} 
                        style={inputIndustrial} 
                        disabled={subiendoFoto}
                      />
                      {subiendoFoto && <span style={{fontSize: '0.8rem', color: 'var(--accent)', marginTop: '5px', display: 'block'}}>Subiendo imagen, aguardá un segundo...</span>}
                      {formData.foto && !subiendoFoto && <span style={{fontSize: '0.8rem', color: '#10b981', marginTop: '5px', display: 'block'}}>¡Foto cargada! (Podés elegir otra para reemplazarla)</span>}
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '15px', marginBottom: '15px', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 140px' }}>
                     <div className="section-title">NOMBRE</div>
                     <input type="text" value={formData.nombre} onChange={e => setFormData({...formData, nombre: e.target.value})} style={inputIndustrial} placeholder="Ej: Lionel" />
                  </div>
                  <div style={{ flex: '1 1 140px' }}>
                     <div className="section-title">APELLIDO</div>
                     <input type="text" value={formData.apellido} onChange={e => setFormData({...formData, apellido: e.target.value})} style={inputIndustrial} placeholder="Ej: Messi" />
                  </div>
                  <div style={{ flex: '1 1 140px' }}>
                     <div className="section-title">APODO</div>
                     <input type="text" value={formData.apodo || ''} onChange={e => setFormData({...formData, apodo: e.target.value})} style={inputIndustrial} placeholder="Opcional. Ej: Pulga" />
                  </div>
                  <div style={{ width: '100px' }}>
                     <div className="section-title">DORSAL</div>
                     <input type="number" value={formData.dorsal} onChange={e => setFormData({...formData, dorsal: e.target.value})} style={{ ...inputIndustrial, color: 'var(--accent)', fontWeight: 800 }} placeholder="#" />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px' }}>
                  <div>
                    <div className="section-title">POSICIÓN</div>
                    <select value={formData.posicion} onChange={e => setFormData({...formData, posicion: e.target.value})} style={inputIndustrial}>
                      <option value="Arquero">Arquero</option><option value="Cierre">Cierre</option>
                      <option value="Ala">Ala</option><option value="Ala Pivot">Ala Pivot</option><option value="Pivot">Pivot</option>
                    </select>
                  </div>
                  <div>
                    <div className="section-title">CATEGORÍA</div>
                    <select
                      value={categoriaLibre ? OTRA : formData.categoria}
                      onChange={e => {
                        if (e.target.value === OTRA) { setCategoriaLibre(true); setFormData({...formData, categoria: ''}); }
                        else { setCategoriaLibre(false); setFormData({...formData, categoria: e.target.value}); }
                      }}
                      style={inputIndustrial}
                    >
                      {opcionesCategoria.map(c => <option key={c} value={c}>{c}</option>)}
                      <option value={OTRA}>+ Otra categoría…</option>
                    </select>
                    {categoriaLibre && (
                      <input
                        autoFocus
                        value={formData.categoria}
                        onChange={e => setFormData({...formData, categoria: e.target.value})}
                        placeholder="Nombre de la categoría nueva"
                        style={{...inputIndustrial, marginTop: '6px'}}
                      />
                    )}
                  </div>
                  <div>
                    <div className="section-title">PIERNA HÁBIL</div>
                    <select value={formData.pierna} onChange={e => setFormData({...formData, pierna: e.target.value})} style={inputIndustrial}>
                      <option value="Diestro">Diestro</option><option value="Zurdo">Zurdo</option><option value="Ambidiestro">Ambidiestro</option>
                    </select>
                  </div>
                </div>
              </div>

              <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                <div className="section-title" style={{ marginTop: 0 }}>FICHA MÉDICA Y FÍSICA</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(120px, 100%), 1fr))', gap: '15px', marginBottom: '15px' }}>
                  <div><div className="section-title">NACIMIENTO</div><input type="date" value={formData.fechanac} onChange={e => setFormData({...formData, fechanac: e.target.value})} style={inputIndustrial} /></div>
                  <div><div className="section-title">DNI</div><input type="number" value={formData.dni} onChange={e => setFormData({...formData, dni: e.target.value})} style={inputIndustrial} placeholder="Sin puntos" /></div>
                  <div><div className="section-title">PESO (KG)</div><input type="number" step="0.1" value={formData.peso} onChange={e => setFormData({...formData, peso: e.target.value})} style={inputIndustrial} placeholder="Ej: 75.5" /></div>
                  <div><div className="section-title">ALTURA (CM)</div><input type="number" value={formData.altura} onChange={e => setFormData({...formData, altura: e.target.value})} style={inputIndustrial} placeholder="Ej: 178" /></div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '15px' }}>
                  <div><div className="section-title">G. SANGUÍNEO</div><input type="text" value={formData.grupo_sanguineo} onChange={e => setFormData({...formData, grupo_sanguineo: e.target.value})} style={inputIndustrial} placeholder="Ej: O+" /></div>
                  <div><div className="section-title">OBRA SOCIAL</div><input type="text" value={formData.obra_social} onChange={e => setFormData({...formData, obra_social: e.target.value})} style={inputIndustrial} placeholder="Ej: OSDE" /></div>
                  <div><div className="section-title">VENC. APTO FÍSICO</div><input type="date" value={formData.vencimiento_apto} onChange={e => setFormData({...formData, vencimiento_apto: e.target.value})} style={{...inputIndustrial, borderColor: 'var(--accent)'}} /></div>
                </div>
              </div>

              <div style={{ background: 'var(--panel)', padding: '15px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                <div className="section-title" style={{ marginTop: 0 }}>CONTACTO E INDUMENTARIA</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
                  <div><div className="section-title">TELÉFONO</div><input type="number" value={formData.contacto} onChange={e => setFormData({...formData, contacto: e.target.value})} style={inputIndustrial} placeholder="Ej: 1123456789" /></div>
                  <div><div className="section-title">EMERGENCIA</div><input type="text" value={formData.contacto_emergencia} onChange={e => setFormData({...formData, contacto_emergencia: e.target.value})} style={{...inputIndustrial, borderColor: '#ef4444'}} placeholder="Nombre y Número" /></div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                  <div><div className="section-title">TALLE ROPA</div><input type="text" value={formData.talla_ropa} onChange={e => setFormData({...formData, talla_ropa: e.target.value})} style={inputIndustrial} placeholder="Ej: M / L / XL" /></div>
                  <div><div className="section-title">NRO. CALZADO</div><input type="number" value={formData.talla_calzado} onChange={e => setFormData({...formData, talla_calzado: e.target.value})} style={inputIndustrial} placeholder="Ej: 42" /></div>
                </div>
              </div>

              <button onClick={handleGuardarJugador} disabled={subiendoFoto} className="btn-action" style={{ padding: '20px', fontSize: '1.2rem', marginTop: '10px', opacity: subiendoFoto ? 0.5 : 1 }}>
                {subiendoFoto ? 'ESPERANDO IMAGEN...' : 'GUARDAR FICHA EN BASE DE DATOS'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .inputFiltro { padding: 12px 15px; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; color: var(--text); fontSize: 0.9rem; min-width: 250px; outline: none; }
        .inputIndustrial { background: transparent; border: 1px solid var(--border); width: 100%; padding: 12px; color: var(--text); border-radius: 4px; outline: none; }
        .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); z-index: 1020; display: flex; justify-content: center; align-items: center; backdrop-filter: blur(5px); padding: 20px; }
        .modal-content { width: 100%; border: 1px solid var(--accent); animation: scaleIn 0.2s; max-height: 90vh; overflow-y: auto; }
        .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid var(--border); padding-bottom: 15px; }
        .close-btn { background: transparent; border: none; color: var(--text); font-size: 1.8rem; cursor: pointer; line-height: 1; }
        .close-btn:hover { color: var(--accent); }
        .section-title { color: var(--text-dim); font-size: 0.8rem; font-weight: 800; margin-bottom: 15px; letter-spacing: 1px; padding-top: 10px; }
        @keyframes scaleIn { from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>
    </div>
  );
}

const inputIndustrial = { width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none' };
const btnGhost = { background: 'transparent', border: '1px solid var(--border)', color: 'var(--text)', padding: '6px 12px', cursor: 'pointer', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 800 };
const btnPlantel = {
  background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', borderRadius: '6px',
  minHeight: '44px', padding: '8px 10px', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', letterSpacing: '0.03em',
};
const fichaRow = { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '10px 0', borderBottom: '1px dashed var(--border)', color: 'var(--text-dim)', fontSize: '0.9rem' };

export default Plantel;