import { useEffect, useState } from 'react'
import { desktop } from './storage'

/** Chrome and Edge's install prompt event; not in the DOM typings. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const isBrowser = !desktop && location.protocol.startsWith('http')

export const isStandalone =
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isPhone = matchMedia('(pointer: coarse)').matches

/** Whether to offer "Add to Home Screen": the browser build, not already opened from the home screen. */
export const canAddToHomeScreen = isBrowser && !isStandalone

let deferred: InstallPromptEvent | undefined
const listeners = new Set<() => void>()
if (isBrowser) {
  // Chrome fires this once, early, so it is captured at module load rather than when a component mounts.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    listeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferred = undefined
    listeners.forEach((l) => l())
  })
}

/** The browser's own install dialog, when it offers one (Chrome, Edge, Android). Safari never does. */
export function useInstallPrompt(): (() => Promise<boolean>) | undefined {
  const [, rerender] = useState(0)
  useEffect(() => {
    const l = () => rerender((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  if (!deferred) return undefined
  const ev = deferred
  return async () => {
    await ev.prompt()
    const { outcome } = await ev.userChoice
    deferred = undefined
    listeners.forEach((l) => l())
    return outcome === 'accepted'
  }
}

export function registerServiceWorker() {
  if (!isBrowser || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
