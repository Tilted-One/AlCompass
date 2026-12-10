import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { handleNearbyQuery } from './worker/nearby.ts'

function nearbyApiDevPlugin(): Plugin {
  const attachMiddleware = (
    middlewares: {
      use: (
        route: string,
        handler: (
          req: {
            url?: string
            method?: string
            headers: Record<string, string | string[] | undefined>
          },
          res: {
            statusCode: number
            setHeader: (name: string, value: string) => void
            end: (body: string) => void
          },
          next: () => void,
        ) => void,
      ) => void
    },
  ) => {
    middlewares.use('/api/nearby', (req, res, next) => {
      if (req.method !== 'GET') {
        next()
        return
      }
      const host = typeof req.headers.host === 'string' ? req.headers.host : 'localhost:5173'
      const requestUrl = new URL(`/api/nearby${req.url ?? ''}`, `http://${host}`)
      void handleNearbyQuery({ url: requestUrl })
        .then((result) => {
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('X-Cache-Status', result.cacheHeader)
          res.end(JSON.stringify(result.body))
        })
        .catch((err: unknown) => {
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json')
          res.end(
            JSON.stringify({
              source: 'None',
              count: 0,
              venues: [],
              error: err instanceof Error ? err.message : 'Internal proxy error',
            }),
          )
        })
    })
  }

  return {
    name: 'nearby-api-dev-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares)
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    nearbyApiDevPlugin(),
    VitePWA({
      registerType: 'prompt',
      devOptions: {
        enabled: false,
      },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'AlCompass',
        short_name: 'AlCompass',
        description: 'Tactile compass guiding you to the nearest open bar or alcohol store.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^\/api\//,
            handler: 'NetworkOnly',
          },
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
})
