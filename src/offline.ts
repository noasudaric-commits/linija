/** Rad bez interneta uključuje samo gotovi build. U razvoju gasi ono što je build ostavio na istoj adresi. */
export async function prepareOffline() {
  if (!('serviceWorker' in navigator) || window.claude) return
  try {
    if (import.meta.env.PROD) {
      await navigator.serviceWorker.register('./sw.js')
      return
    }
    for (const worker of await navigator.serviceWorker.getRegistrations()) await worker.unregister()
    for (const name of await caches.keys()) if (name.startsWith('linija-')) await caches.delete(name)
  } catch { /* aplikacija radi i bez predmemorije */ }
}

/** Moli preglednik da podatke ne briše kad mu ponestane mjesta. */
export async function keepStorage() {
  try { if (!(await navigator.storage.persisted())) await navigator.storage.persist() } catch { /* stariji preglednik */ }
}
