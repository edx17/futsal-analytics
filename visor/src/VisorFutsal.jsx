// La entrada del Visor. La usan la versión suelta (main.jsx) y VirtualClub
// (src/pages/VideoAnalytics.jsx). Todos los estilos cuelgan de .visor-futsal,
// así no se mezclan con los de VirtualClub.
import App from './App.jsx'
import './estilos.css'

export default function VisorFutsal({ ejemplo }) {
  return (
    <div className="visor-futsal">
      <App ejemplo={ejemplo} />
    </div>
  )
}
