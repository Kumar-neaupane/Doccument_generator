import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

export default function Notification({ type = 'error', message, onClose }) {
  if (!message) return null

  const Icon = icons[type] || AlertCircle
  const role = type === 'error' ? 'alert' : 'status'

  return (
    <div className={`auth-notice auth-notice--${type}`} role={role}>
      <Icon size={18} aria-hidden="true" />
      <span>{message}</span>
      {onClose ? (
        <button
          type="button"
          className="auth-notice__close"
          onClick={onClose}
          aria-label="Dismiss notification"
        >
          <X size={15} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}
