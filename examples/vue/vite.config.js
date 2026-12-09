import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tactile from 'tactile-dev/vite'

export default defineConfig({
  plugins: [tactile(), vue()],
})
