import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import tactile from 'tactile-dev/vite'

export default defineConfig({
  plugins: [tactile(), svelte(), tailwindcss()],
})
