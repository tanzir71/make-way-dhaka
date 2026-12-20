// A worker can be active before it controls this tab. Wait for both the controller and the current bundle.
export function watchOffline(report: (message: string) => void) {
  const unavailable = () => report('Offline copy unavailable')
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return unavailable()
  const sw = navigator.serviceWorker
  const check = async () => {
    const worker = sw.controller
    if (!worker) return
    if (worker.state !== 'activated') {
      worker.addEventListener('statechange', check, { once: true })
      return
    }
    try {
      const cached = await caches.match(import.meta.url, { ignoreVary: true })
      if (cached && worker === sw.controller) report('Ready offline')
    } catch {
      unavailable()
    }
  }
  sw.addEventListener('controllerchange', check)
  sw.register('./sw.js')
    .then((reg) => {
      function observe() {
        const installing = reg.installing
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'redundant' && !sw.controller) unavailable()
        })
      }
      reg.addEventListener('updatefound', observe)
      observe()
      void check()
    })
    .catch(unavailable)
}
