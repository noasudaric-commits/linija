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
