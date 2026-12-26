// Zvukovi figura od nule: zbroj prigušenih titraja, kao drvo nakon udarca. Ne čita nijednu snimku.
// Pokretanje: node tools/sounds.mjs   (isti broj sjemena uvijek daje isti zvuk)
import { writeFileSync } from 'node:fs'

const RATE = 48000
const BANDS = [80, 125, 200, 315, 500, 800, 1250, 2000, 3150, 5000, 8000, 12500]

function random(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Glasnoća (dB) na frekvenciji, između zadanih pojasa. */
function level(table, f) {
  const x = Math.log(f / BANDS[0]) / Math.log(BANDS[11] / BANDS[0]) * 11
  const i = Math.max(0, Math.min(10, Math.floor(x)))
  return table[i] + (table[i + 1] - table[i]) * Math.max(0, Math.min(1, x - i))
}

/** Jedan udarac: gust, vrlo kratak dodir i rjeđi, dulji odjek drva te po želji nekoliko jasnih tonova. */
function hit(out, { hit, body, modes = [], decay = 0.3, touch = 3.5, pitch = 1, bright = 0, gain = 0, at = 0, rise = 0.6, seed }) {
  const next = random(seed)
  const start = Math.round(at * RATE / 1000)
  const add = (f, db, ms, attack) => {
    if (f > 18000) return
    const a = 10 ** ((db + gain) / 20), phase = next() * 2 * Math.PI, w = 2 * Math.PI * f / RATE, k = 1000 / RATE
    const n = Math.min(out.length - start, Math.round(ms * 8 / k))
    for (let i = 0; i < n; i++) out[start + i] += a * Math.sin(phase + w * i) * Math.exp(-i * k / ms) * Math.min(1, i * k / attack)
  }
  const tilt = (f) => bright * Math.log2(Math.max(f, 300) / 1000)
  for (let i = 0; i < 360; i++) { const f = 70 * 200 ** next(); add(f * pitch, level(hit, f) + tilt(f), touch * (0.6 + 0.8 * next()), rise) }
  for (let i = 0; i < 150; i++) { const f = 70 * 200 ** next(); add(f * pitch, level(body, f) + tilt(f), 8.7 / decay * (0.7 + 0.6 * next()), rise) }
  for (const [f, db, ms] of modes) add(f * pitch, db, ms, rise)
}

const wood = {
  move: {
    hit: [-26, -22, -22, -18, -3, 1, 0, -3, -10, -20, -31, -37], body: [-22, -20, -25, -23, -17, -16, -15, -21, -32, -37, -41, -43],
    decay: 0.31, modes: [[505, 2, 14], [710, 1, 9], [1240, -3, 7]],
  },
  capture: {
    hit: [-24, -24, -23, -14, -4, 0, 0, -6, -16, -31, -32, -45], body: [-24, -22, -22, -20, -15, -16, -17, -22, -31, -37, -39, -42],
    decay: 0.27, modes: [[242, -9, 16], [560, -2, 12], [865, -3, 9], [1130, -7, 7]],
  },
  castle: {
    hit: [-36, -26, -24, -18, -7, 0, -1, -4, -18, -22, -27, -29], body: [-33, -28, -30, -27, -21, -16, -13, -25, -35, -43, -47, -49],
    decay: 0.2, modes: [[670, -5, 13], [935, -4, 11], [1370, -7, 12]],
  },
  check: {
    hit: [-38, -30, -18, -8, -16, -11, -1, -7, -10, -20, -24, -31], body: [-48, -42, -24, -23, -30, -30, -23, -26, -30, -38, -46, -48],
    decay: 0.2, modes: [[288, -7, 15], [1330, 0, 14], [2230, -12, 8]],
  },
  end: {
    hit: [-30, -26, -26, -30, -32, -24, -23, -32, -32, -40, -38, -44], body: [-34, -28, -26, -40, -46, -48, -50, -52, -54, -56, -58, -60],
    decay: 0.36, touch: 5, rise: 9, modes: [[196, 14, 21], [131, 2, 18]],
  },
}

const contact = { rise: 0.6, touch: 4, modes: [], pitch: 1.1, gain: 9 } // sam dodir, prije tona

// trajanje u ms, glasnoća najglasnijih 50 ms (dB) i udarci
const sounds = {
  move: [150, -28, [{ seed: 12, pitch: 0.92, bright: -3, decay: 0.38, touch: 3, rise: 1.2 }]],
  capture: [230, -23, [{ seed: 1119, at: 5 }, { seed: 1120, gain: -20 }]],
  castle: [340, -23, [{ seed: 33, pitch: 0.74, bright: -2 }, { seed: 36, at: 125, gain: -1, pitch: 0.82, bright: -2 }]],
  check: [235, -22, [{ seed: 1084 }]],
  end: [480, -22, [{ seed: 52, pitch: 1.33, gain: -1 }, { ...contact, seed: 56, at: 7 }, { seed: 53, at: 170 }, { ...contact, seed: 57, at: 178 }]],
}

function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(x.length * 2, 40)
  x.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + i * 2))
  return b
}

function render(name, [ms, loud, hits]) {
  const x = new Float64Array(Math.round(ms * RATE / 1000))
  for (const h of hits) hit(x, { ...wood[name], ...h })
  const w = RATE / 20
  let sum = 0, best = 0
  x.forEach((v, i) => { sum += v * v - (i >= w ? x[i - w] ** 2 : 0); best = Math.max(best, sum / w) })
  const peak = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
  // Vrh do 0,75: aplikacija još pojačava 1,08 puta, pa ostaje rezerve do izobličenja.
  const scale = Math.min(10 ** (loud / 20) / Math.sqrt(best), 0.75 / peak)
  const tail = RATE * 0.02
  return Array.from(x, (v, i) => v * scale * Math.min(1, (x.length - 1 - i) / tail))
}

for (const [name, sound] of Object.entries(sounds)) writeFileSync(new URL(`../src/sounds/${name}.wav`, import.meta.url), wav(render(name, sound)))
