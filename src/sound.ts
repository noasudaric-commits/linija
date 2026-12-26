// Zvukovi nastaju ovdje: kratak udarac drva za poteze i mekani tonovi za ishod.
// Ako na ovom računalu postoji src/private-sounds (nije u javnom kodu), potezi i kraj partije zvuče tim snimkama.
let audio: AudioContext | undefined
let output: GainNode
/** Pojačanje svih zvukova; 1 vraća glasnoću prije 26. 12. 2026. Najglasnija snimka uz 1,2 ima vrh 0,95, pa više od toga izobličuje. */
const volume = 1.2
let noise: AudioBuffer | undefined
let muted = localStorage.getItem('linija:muted') === '1'

export const isMuted = () => muted
export function toggleMuted() {
  muted = !muted
  try { localStorage.setItem('linija:muted', muted ? '1' : '0') } catch { /* vrijedi do osvježavanja */ }
  return muted
}

type Clip = 'move' | 'capture' | 'castle' | 'check' | 'end'
const files = import.meta.glob<string>('./private-sounds/*.wav', { eager: true, query: '?url', import: 'default' })
const clips: Partial<Record<Clip, AudioBuffer>> = {}
// Dekodira se unaprijed, da prvi potez ne kasni; dok snimka nije spremna, čuje se ugrađeni zvuk.
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').at(-1)!.replace('.wav', '') as Clip
  void fetch(url).then((r) => r.arrayBuffer()).then((data) => new OfflineAudioContext(2, 1, 48000).decodeAudioData(data)).then((clip) => { clips[name] = clip }, () => { /* ostaje ugrađeni zvuk */ })
}

function play(name: Clip, delay = 0): boolean {
  const clip = clips[name]
  if (!clip) return false
  const ctx = context()
  if (!ctx) return true
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = clip
  gain.gain.value = 0.9
  source.connect(gain).connect(output)
  source.start(ctx.currentTime + delay)
  return true
}

function context() {
  // Preglednik dopušta zvuk tek nakon prvog klika ili tipke.
  if (muted || navigator.userActivation?.hasBeenActive === false) return
  if (!audio) {
    audio = new AudioContext()
    output = audio.createGain()
    output.gain.value = volume
    output.connect(audio.destination)
  }
  void audio.resume()
  return audio
}

/** Glasnoća koja brzo naraste i još brže nestane. */
function fade(ctx: AudioContext, at: number, level: number, length: number) {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  gain.connect(output)
  return gain
}

/** Figura na drvenoj ploči: šum udarca kroz uski pojas i kratka rezonancija drva. */
function knock(pitch: number, level: number, delay = 0) {
  const ctx = context()
  if (!ctx) return
  const at = ctx.currentTime + 0.005 + delay
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate / 10, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const hit = ctx.createBufferSource()
  const band = ctx.createBiquadFilter()
  hit.buffer = noise
  band.type = 'bandpass'
  band.frequency.value = pitch * 6
  band.Q.value = 1.2
  hit.connect(band).connect(fade(ctx, at, level, 0.035))
  hit.start(at)
  hit.stop(at + 0.05)
  for (const [ratio, share, length] of [[1, 0.9, 0.09], [2.7, 0.35, 0.045]]) {
    const body = ctx.createOscillator()
    body.frequency.setValueAtTime(pitch * ratio * 1.15, at)
    body.frequency.exponentialRampToValueAtTime(pitch * ratio, at + 0.03)
    body.connect(fade(ctx, at, level * share, length))
    body.start(at)
    body.stop(at + length + 0.02)
  }
}

function tones(frequencies: number[], step: number, level = 0.12, delay = 0) {
  const ctx = context()
  if (!ctx) return
  frequencies.forEach((frequency, i) => {
    const at = ctx.currentTime + 0.005 + delay + i * step
    const tone = ctx.createOscillator()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    tone.connect(fade(ctx, at, level, 0.28))
    tone.start(at)
    tone.stop(at + 0.3)
  })
}

export const wrong = () => tones([233, 175], 0.11, 0.16)
export const fanfare = () => tones([587, 880], 0.09)
export const notify = () => tones([659], 0, 0.1)
export const gameOver = (result: 'win' | 'loss' | 'draw') => play('end', 0.15) || tones(result === 'win' ? [523, 659, 784, 1047] : result === 'loss' ? [392, 330, 262] : [523, 523], 0.12, 0.12, 0.15)

export function playMove(san: string) {
  if (san.includes('=')) tones([784], 0, 0.08, 0.06)
  // Kao na šahovskim stranicama, šah ima prednost pred uzimanjem i rokadom.
  const kind: Clip = /[+#]/.test(san) ? 'check' : san.startsWith('O-O') ? 'castle' : san.includes('x') ? 'capture' : 'move'
  if (play(kind)) return
  if (san.includes('x')) { knock(330, 0.5); knock(210, 0.45, 0.05) } else knock(230, 0.5)
  if (san.startsWith('O-O')) knock(260, 0.4, 0.11) // rokada: kralj pa top
  if (kind === 'check') tones([988], 0, 0.09, 0.05)
}
