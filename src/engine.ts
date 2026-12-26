import { fromMate, mated } from './score.ts'

export type Line = { cp: number; pv: string[] }
export type Evaluation = { cp: number; best: string; lines: Line[]; depth: number; name: string }

let engine: Promise<{ worker: Worker; name: string }> | undefined
let queue: Promise<unknown> = Promise.resolve()
let stopCurrent: (() => void) | undefined

const script = (code: string) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))

/** Pokreće worker i čeka da se javi; inače baca grešku. */
function boot(url: string, name: string) {
  return new Promise<{ worker: Worker; name: string }>((resolve, reject) => {
    const worker = new Worker(url)
    const fail = () => { clearTimeout(timer); worker.terminate(); reject(new Error('The engine did not start.')) }
    const timer = setTimeout(fail, 8000)
    worker.onerror = (event) => { event.preventDefault(); fail() }
    worker.onmessage = ({ data }) => {
      if (String(data) !== 'uciok') return
      clearTimeout(timer)
      resolve({ worker, name })
    }
    worker.postMessage('uci')
  })
}

// Engine se učitava tek kad zatreba, pa se stranica otvara brže. Jednonitni je i ne traži posebna zaglavlja poslužitelja.
async function start() {
  const [{ default: modernSource }, { default: modernWasm }] = await Promise.all([
    import('stockfish/bin/stockfish-19-lite-single.js?raw'), import('stockfish/bin/stockfish-19-lite-single.wasm?url&inline')])
  const bytes = Uint8Array.from(atob(modernWasm.slice(modernWasm.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  const wasm = URL.createObjectURL(new Blob([bytes], { type: 'application/wasm' }))
  // Ako preglednik ili stranica ne dopuštaju WebAssembly, radi stariji engine.
  return boot(`${script(modernSource)}#${encodeURIComponent(wasm)}`, 'Stockfish 19').catch(async () => boot(script((await import('stockfish.js/stockfish.js?raw')).default), 'Stockfish 10'))
}

/** Prekida samo analizu koju korisnik gleda uživo. */
export const stopLive = () => stopCurrent?.()

/** Ocjena iz perspektive strane na potezu. Zahtjevi idu jedan po jedan. */
export function analyse(fen: string, depth = 12, count = 1, skill = 20, onInfo?: (e: Evaluation) => void, elo?: number): Promise<Evaluation> {
  const job = queue.then(async () => {
    engine ??= start()
    const { worker, name } = await engine.catch((error) => { engine = undefined; throw error })
    return new Promise<Evaluation>((resolve, reject) => {
      const lines: Line[] = []
      let reached = 0
      const fail = () => { worker.terminate(); engine = undefined; reject(new Error('The engine is not responding.')) }
      let timer = setTimeout(fail, 20000)
      const result = (best: string) => ({ cp: lines[0]?.cp ?? 0, best, lines: [...lines], depth: reached, name })
      worker.onerror = () => { clearTimeout(timer); fail() }
      worker.onmessage = ({ data }) => {
        const text = String(data)
        clearTimeout(timer)
        const info = /^info depth (\d+)(?:.*? multipv (\d+))?.*? score (cp|mate) (-?\d+)(?!.*bound).* pv (.+)/.exec(text)
        if (info) {
          const value = Number(info[4])
          const index = Number(info[2] ?? 1) - 1
          reached = Number(info[1])
          lines[index] = { cp: info[3] === 'cp' ? value : value ? fromMate(value) : -mated, pv: info[5].split(' ') }
          if (index === count - 1 && reached >= 6) onInfo?.(result(lines[0].pv[0]))
        }
        if (text.startsWith('bestmove')) {
          stopCurrent = undefined
          resolve(result(text.split(' ')[1]))
        } else timer = setTimeout(fail, 20000)
      }
      stopCurrent = onInfo && (() => worker.postMessage('stop'))
      worker.postMessage(`setoption name MultiPV value ${count}`)
      worker.postMessage(`setoption name Skill Level value ${skill}`)
      worker.postMessage(`setoption name UCI_LimitStrength value ${elo !== undefined}`)
      if (elo !== undefined) worker.postMessage(`setoption name UCI_Elo value ${elo}`)
      worker.postMessage(`position fen ${fen}`)
      worker.postMessage(`go depth ${depth}`)
    })
  })
  queue = job.catch(() => {})
  return job
}

/** Ocjena, najbolji potez i druga mogućnost, za oznake poteza. */
export async function see(fen: string, depth: number) {
  const { lines, best } = await analyse(fen, depth, 2)
  return { cp: lines[0]?.cp ?? 0, best, pv: lines[0]?.pv ?? [], second: lines[1]?.cp as number | undefined }
}
