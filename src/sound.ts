// Zvukovi: Lichess "sfx" set (Enigmahack, AGPL-3.0+). Fanfara i pogreška su sintetizirani.
import move from './sounds/Move.mp3?inline'
import capture from './sounds/Capture.mp3?inline'
import check from './sounds/Check.mp3?inline'
import victory from './sounds/Victory.mp3?inline'
import defeat from './sounds/Defeat.mp3?inline'
import notify from './sounds/GenericNotify.mp3?inline'

const files = { move, capture, check, victory, defeat, notify }
let audio: AudioContext | undefined
let muted = localStorage.getItem('linija:muted') === '1'
const buffers = new Map<string, Promise<AudioBuffer>>()

export const isMuted = () => muted
export function toggleMuted() {
  muted = !muted
  try { localStorage.setItem('linija:muted', muted ? '1' : '0') } catch { /* vrijedi do osvježavanja */ }
  return muted
}

function context() {
  // Preglednik dopušta zvuk tek nakon prvog klika ili tipke.
  if (muted || navigator.userActivation?.hasBeenActive === false) return
  audio ??= new AudioContext()
  void audio.resume()
  return audio
}

export async function play(name: keyof typeof files, delay = 0) {
  const ctx = context()
  if (!ctx) return
  let buffer = buffers.get(name)
  if (!buffer) {
    const data = files[name]
    buffer = ctx.decodeAudioData(Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer)
    buffers.set(name, buffer)
  }
  const source = ctx.createBufferSource()
  source.buffer = await buffer
  source.connect(ctx.destination)
  source.start(ctx.currentTime + delay)
}

function tones(frequencies: number[], step: number, type: OscillatorType) {
  const ctx = context()
  if (!ctx) return
  frequencies.forEach((frequency, i) => {
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    const at = ctx.currentTime + i * step
    tone.type = type
    tone.frequency.value = frequency
    gain.gain.setValueAtTime(0.12, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + step * 2)
    tone.connect(gain).connect(ctx.destination)
    tone.start(at)
    tone.stop(at + step * 2)
  })
}
export const wrong = () => tones([220, 165], 0.1, 'square')
export const fanfare = () => tones([523, 659, 784, 1047], 0.09, 'triangle')

export function playMove(san: string) {
  if (san.includes('#')) return void play('victory')
  if (san.includes('+')) return void play('check')
  if (san.includes('=')) return void play('notify')
  void play(san.includes('x') ? 'capture' : 'move')
  if (san.startsWith('O-O')) void play('move', 0.12) // rokada: kralj pa top
}
