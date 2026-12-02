import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  LoaderCircle,
  MapPin,
  UserRound,
} from 'lucide-react'

const baseFields = [
  { key: 'businessName', label: 'Business Name', icon: Building2 },
  { key: 'businessType', label: 'Business Type', icon: BriefcaseBusiness },
  { key: 'businessAddress', label: 'Business Address', icon: MapPin },
  { key: 'panNumber', label: 'PAN Number', icon: BadgeCheck },
]

const ownerField = { key: 'ownerName', label: 'Owner Name', icon: UserRound }

export default function BusinessInfoCard({
  business,
  loading,
  showOwner = false,
  className = '',
}) {
  const fields = showOwner ? [ownerField, ...baseFields] : baseFields

  if (loading) {
    return (
      <div className="documents-card documents-info-card documents-info-card--loading" role="status">
        <LoaderCircle size={18} aria-hidden="true" />
        Loading business information…
      </div>
    )
  }

  return (
    <div className="documents-card documents-info-card">
      <dl className={`documents-info-grid ${className}`.trim()}>
        {fields.map(({ key, label, icon: Icon }) => (
          <div className="documents-info-item" key={key}>
            <dt>
              <Icon size={15} aria-hidden="true" />
              {label}
            </dt>
            <dd>{business?.[key] || 'Not provided'}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
