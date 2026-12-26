// Vlastiti dijalog: objavljena stranica ne prikazuje alert, confirm ni prompt.
export function ask(message: string, options: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    const text = document.createElement('p')
    text.textContent = message
    dialog.append(text)
    for (const option of options) {
      const button = document.createElement('button')
      button.textContent = option
      button.onclick = () => dialog.close(option)
      dialog.append(button)
    }
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue || null)
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}

const choices = { q: 'queen', n: 'knight', r: 'rook', b: 'bishop' }

/** Izbor figure pri promociji: četiri figure odabranog skupa, od polja promocije prema sredini ploče. Escape ili klik sa strane odustaje. */
export function askPromotion(square: string, color: 'w' | 'b'): Promise<string | null> {
  return new Promise((resolve) => {
    const cell = document.querySelector(`.board [data-square="${square}"]`)!
    const box = cell.getBoundingClientRect()
    const board = cell.closest('.board')!.getBoundingClientRect()
    const down = box.top - board.top < board.height / 2
    const dialog = document.createElement('dialog')
    dialog.className = 'promotion'
    dialog.setAttribute('aria-label', 'Promote to')
    dialog.style.cssText = `left: ${box.left}px; top: ${down ? box.top : box.bottom - 4 * box.height}px; width: ${box.width}px; height: ${4 * box.height}px; flex-direction: ${down ? 'column' : 'column-reverse'}`
    for (const [letter, name] of Object.entries(choices)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-label', name[0].toUpperCase() + name.slice(1))
      const piece = document.createElement('span')
      piece.className = `pc ${name} ${color === 'w' ? 'white' : 'black'}`
      button.append(piece)
      button.onclick = () => dialog.close(letter)
      dialog.append(button)
    }
    // Nakon promjene veličine prozora izbor više ne bi stajao na svom polju.
    const cancel = () => dialog.close()
    dialog.onclick = (event) => { if (event.target === dialog) cancel() }
    window.addEventListener('resize', cancel)
    dialog.onclose = () => {
      window.removeEventListener('resize', cancel)
      dialog.remove()
      resolve(dialog.returnValue || null)
    }
    // Skup figura vrijedi samo unutar stranice s pločom.
    cell.closest('main')!.append(dialog)
    dialog.showModal()
  })
}
