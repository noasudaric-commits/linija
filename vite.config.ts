import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Dodaje sw.js s točnim popisom datoteka ovog builda; svaka promjena daje novu predmemoriju. */
function offline(): Plugin {
  return {
    name: 'linija-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const fixed = readdirSync('public', { withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => f.name)
      const files = ['./', ...fixed, ...Object.keys(bundle).filter((f) => f !== 'index.html')]
      const template = readFileSync('src/sw.js', 'utf8')
      const hash = createHash('sha256').update(template)
      for (const file of fixed) hash.update(readFileSync(`public/${file}`))
      for (const item of Object.values(bundle)) hash.update(item.fileName).update(item.type === 'asset' ? item.source : item.code)
      const source = template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Relativne putanje: build radi i u podmapi domene.
  base: './',
  plugins: [react(), offline()],
  build: { target: 'es2022' },
  // Podaci su vezani uz adresu: na drugom portu repertoar bi izgledao prazno.
  server: { port: 5173, strictPort: true },
})
