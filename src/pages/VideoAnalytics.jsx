/* VIDEO ANALYTICS (privado)
   El Visor del análisis de video (carpeta visor/ del repo) adentro de VirtualClub.
   No tiene link en ningún menú: se entra escribiendo /video-analytics, y sólo
   lo ve el superusuario. Cualquier otro (o sin sesión) va al inicio, como si la
   pantalla no existiera.

   El partido (partido.json) y el video no se suben a ningún lado: se abren en
   el navegador y la revisión queda guardada en este dispositivo. */
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import VisorFutsal from '../../visor/src/VisorFutsal.jsx';
import ejemplo from '../../visor/public/ejemplo/partido.json?url';

export default function VideoAnalytics() {
  const { user, perfil, loading } = useAuth();
  if (loading) return null;
  if (!user || String(perfil?.rol || '').toLowerCase() !== 'superuser') return <Navigate to="/inicio" replace />;
  return <VisorFutsal ejemplo={ejemplo} />;
}
