import { createHash } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'

/** Draws the app icon in code: a probe leaving a ring. Returns a PNG. */
function icon(size: number): Buffer {
  const px = Buffer.alloc((size * 4 + 1) * size)
  const crc32 = (b: Buffer) => {
    let c = ~0
    for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0) }
    return ~c >>> 0
  }
  const at = (x: number, y: number): number[] => {
    const r = Math.hypot(x, y)
    const inShip = (() => {
      const half = (y + 0.34) * 0.5
      return y > -0.34 && y < 0.3 - 0.45 * (0.32 - Math.abs(x)) * 0.8 && Math.abs(x) < half
    })()
    if (inShip) return [116, 223, 178]
    const angle = Math.atan2(y, x)
    if (Math.abs(r - 0.58) < 0.022 && !(angle < -1.15 && angle > -2)) return [143, 165, 179]
    return [12, 18, 24]
  }
  const n = 3
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const sum = [0, 0, 0]
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      at(((i + (a + 0.5) / n) / size) * 2 - 1, ((j + (b + 0.5) / n) / size) * 2 - 1).forEach((v, k) => { sum[k] += v })
    }
    const o = j * (size * 4 + 1) + 1 + i * 4
    for (let k = 0; k < 3; k++) px[o + k] = sum[k] / (n * n)
    px[o + 3] = 255
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))])
}

const manifest = {
  name: 'OUTBOUND', short_name: 'Outbound', start_url: './', scope: './', display: 'standalone', orientation: 'any',
  background_color: '#0c1218', theme_color: '#0c1218', description: 'Spread, copy yourself, and finish the Gate before the Hush arrives.',
  icons: [192, 512].map(n => ({ src: `./icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })),
}

/** Every file is stored at install, so the game needs no network after the first visit. */
const worker = (files: string[], version: string) => `const CACHE = 'outbound-${version}'
const FILES = ${JSON.stringify(files)}
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('outbound-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true, ignoreVary: true })) ?? (e.request.mode === 'navigate' ? await c.match('./', { ignoreVary: true }) : undefined) ?? fetch(e.request)))
})
`

function pwa(): Plugin {
  return {
    name: 'outbound-pwa',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const emit = (fileName: string, source: string | Buffer) => this.emitFile({ type: 'asset', fileName, source })
        const hash = createHash('sha256')
        for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source)
        const built = Object.keys(bundle).filter(f => f !== 'index.html').map(f => `./${f}`)
        for (const n of [180, 192, 512]) emit(`icon-${n}.png`, icon(n))
        emit('manifest.webmanifest', JSON.stringify(manifest))
        const files = ['./', ...built, './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png']
        emit('sw.js', worker(files, hash.digest('hex').slice(0, 10)))
      },
    },
  }
}

// `npm run phone` is opened by this Mac's .local name, which Vite refuses unless listed.
export default defineConfig({ base: './', plugins: [pwa()], preview: { allowedHosts: ['.local'] } })
