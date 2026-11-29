import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import coachPlugin from './server/coachPlugin.ts'

export default defineConfig({
  plugins: [react(), coachPlugin()],
})
