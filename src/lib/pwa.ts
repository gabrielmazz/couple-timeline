// Registration is separate from the React app and never caches authenticated data.
if (import.meta.env.PROD && import.meta.env.VITE_FIREBASE_EMULATORS !== 'true' && 'serviceWorker' in navigator) {
  const register = () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', {
      scope: import.meta.env.BASE_URL,
    }).catch(() => {
      // The web app remains usable if the browser restricts service workers.
    })
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
