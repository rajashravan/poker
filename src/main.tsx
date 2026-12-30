import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/playfair-display/600.css'
import '@fontsource/playfair-display/700.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { registerServiceWorker } from './state/install'
import { desktop } from './state/storage'

// Scopes the phone layout to the browser build, so the desktop app never picks it up.
if (!desktop) document.documentElement.classList.add('is-web')

registerServiceWorker()
createRoot(document.getElementById('root')!).render(<App />)
