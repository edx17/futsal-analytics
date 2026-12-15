import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // rutas relativas: el visor se puede abrir desde cualquier carpeta o subdominio
  base: './',
})
