import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import VisorFutsal from './VisorFutsal.jsx'

document.body.style.margin = '0'
document.body.style.background = '#000'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <VisorFutsal />
  </StrictMode>,
)
