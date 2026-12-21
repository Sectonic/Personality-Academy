import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/*.sqlite*', '**/.git/**', '**/.review.local/**', '**/.r2-staging/**'] },
  },
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), tanstackStart(), viteReact(), nitro({ vercel: { functions: { maxDuration: 240 } } })],
})

export default config
