import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))

function htmlInclude() {
  return {
    name: 'html-include',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        let out = html
        for (let i = 0; i < 8; i += 1) {
          const next = out.replace(/<include\s+src="([^"]+)"\s*\/>/g, (_, src) =>
            readFileSync(resolve(root, src), 'utf8'),
          )
          if (next === out) break
          out = next
        }
        return out
      },
    },
  }
}

const pagesBase = process.env.GITHUB_PAGES === 'true' ? '/muindo-map/' : '/'

function rebasePublicUrls() {
  return {
    name: 'rebase-public-urls',
    generateBundle(_, bundle) {
      if (pagesBase === '/') return
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || typeof file.source !== 'string' || !file.fileName.endsWith('.css')) continue
        file.source = file.source.replaceAll("url('/", `url('${pagesBase}`).replaceAll('url("/', `url("${pagesBase}`)
      }
    },
  }
}

export default defineConfig({
  base: pagesBase,
  plugins: [htmlInclude(), rebasePublicUrls()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        door: resolve(root, 'index.html'),
        type1: resolve(root, 'type1.html'),
        type2: resolve(root, 'type2.html'),
        type3: resolve(root, 'type3.html'),
      },
    },
  },
})
