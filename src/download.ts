type Downloads = { save(file: { filename: string; data: string }): Promise<unknown> }
declare global {
  interface Window { claude?: { use(name: string): Promise<Downloads | null> } }
}

export async function saveFile(filename: string, data: string) {
  const downloads = await window.claude?.use('downloads')
  if (downloads) {
    // Objavljena stranica ne dopušta svaku ekstenziju, pa PGN dobiva i .txt.
    const name = filename.endsWith('.pgn') ? `${filename}.txt` : filename
    // Odbijeno preuzimanje nije greška koju treba prijaviti.
    await downloads.save({ filename: name, data }).catch(() => {})
    return
  }
  const url = URL.createObjectURL(new Blob([data]))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
