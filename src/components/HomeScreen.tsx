import { useState } from 'react'
import { isIOS, useInstallPrompt } from '../state/install'
import { Modal } from './Modals'

export function HomeScreenIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <rect x="2" y="2" width="12" height="12" rx="3" />
      <path d="M8 5.5v5M5.5 8h5" />
    </svg>
  )
}

function ShareIcon() {
  return (
    <svg className="inline-icon" width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-label="Share">
      <path d="M7 10V1.5M4 4.5l3-3 3 3M4.5 7H2.5v7.5h9V7h-2" />
    </svg>
  )
}

export function HomeScreenModal({ onClose }: { onClose: () => void }) {
  const install = useInstallPrompt()
  const [added, setAdded] = useState(false)
  return (
    <Modal title="Add to Home Screen" onClose={onClose}>
      <p className="muted">River opens full screen from its own icon, like an app, and works without a connection.</p>
      {added ? (
        <p className="home-done">Added. Open River from your home screen.</p>
      ) : install ? (
        <div className="modal-actions">
          <button className="btn btn-gold" onClick={async () => setAdded(await install())}>
            Add River
          </button>
        </div>
      ) : isIOS ? (
        <ol className="home-steps">
          <li>
            Tap <b>Share</b> <ShareIcon /> in the browser's toolbar. If you only see <b>•••</b>, tap that first.
          </li>
          <li>
            Scroll down and tap <b>Add to Home Screen</b>.
          </li>
          <li>
            Tap <b>Add</b>.
          </li>
        </ol>
      ) : (
        <ol className="home-steps">
          <li>
            <b>Chrome or Edge:</b> open the browser menu and choose <b>Add to Home screen</b> or <b>Install</b>.
          </li>
          <li>
            <b>Safari on a Mac:</b> choose <b>File → Add to Dock</b>.
          </li>
        </ol>
      )}
      {isIOS && !added && <p className="muted small">On iPhone, the home screen app keeps its own stack and progress, separate from this browser tab.</p>}
    </Modal>
  )
}
