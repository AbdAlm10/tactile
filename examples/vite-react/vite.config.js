import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import tactile from 'tactile-dev/vite'

export default defineConfig({
  plugins: [tactile(), react(), tailwindcss()],
})
