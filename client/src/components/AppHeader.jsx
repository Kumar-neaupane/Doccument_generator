import { FileText, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import './AppHeader.css'

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (!parts.length) return 'U'
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase()
}

export default function AppHeader({
  title,
  subtitle,
  navTo,
  navLabel,
  navIcon: NavIcon = FileText,
  secondaryNavTo,
  secondaryNavLabel,
  secondaryNavIcon: SecondaryNavIcon = FileText,
  user,
  onLogout,
  isLoggingOut = false,
}) {
  const displayName =
    [user?.fullName, user?.name, user?.email].find(Boolean) || 'User'

  return (
    <header className="documents-header">
      <div className="documents-header__inner">
        <div className="documents-brand">
          <span className="documents-brand__mark">
            <FileText size={19} aria-hidden="true" />
          </span>
          SecureBiz
        </div>

        <div className="documents-header__title">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <div className="documents-header__actions">
          <Link className="documents-link" to={navTo}>
            <NavIcon size={16} aria-hidden="true" />
            {navLabel}
          </Link>

          {secondaryNavTo ? (
            <Link className="documents-link" to={secondaryNavTo}>
              <SecondaryNavIcon size={16} aria-hidden="true" />
              {secondaryNavLabel}
            </Link>
          ) : null}

          <div className="documents-user">
            <span className="documents-user__avatar">{getInitials(displayName)}</span>
            <span className="documents-user__meta">
              <small>Signed in as</small>
              <strong title={displayName}>{displayName}</strong>
            </span>
          </div>

          <button
            type="button"
            className="documents-header__logout"
            onClick={onLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            {isLoggingOut ? 'Signing out…' : 'Logout'}
          </button>
        </div>
      </div>
    </header>
  )
}
