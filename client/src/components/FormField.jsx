import { useState } from 'react'
import { AlertCircle, ChevronDown, Eye, EyeOff } from 'lucide-react'

export default function FormField({
  label,
  name,
  type = 'text',
  value,
  onChange,
  onBlur,
  error,
  touched,
  icon: Icon,
  placeholder,
  autoComplete,
  required = false,
  options,
  multiline = false,
  hint,
  disabled = false,
  full = false,
}) {
  const [isVisible, setIsVisible] = useState(false)
  const inputId = `field-${name}`
  const errorId = `${inputId}-error`
  const hintId = `${inputId}-hint`
  const showError = Boolean(touched && error)
  const describedBy = showError ? errorId : hint ? hintId : undefined
  const inputClasses = [
    'auth-input',
    Icon ? 'auth-input--with-icon' : '',
    type === 'password' ? 'auth-input--with-action' : '',
    options ? 'auth-input--with-action' : '',
    showError ? 'auth-input--error' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const controlProps = {
    id: inputId,
    name,
    value,
    onChange,
    onBlur,
    disabled,
    required,
    className: inputClasses,
    'aria-invalid': showError,
    'aria-describedby': describedBy,
  }

  return (
    <div className={`auth-field${full ? ' auth-field--full' : ''}`}>
      <label className="auth-label" htmlFor={inputId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>

      <div className="auth-input-wrap">
        {Icon ? <Icon className="auth-input__icon" size={18} aria-hidden="true" /> : null}

        {multiline ? (
          <textarea {...controlProps} placeholder={placeholder} rows={3} />
        ) : options ? (
          <>
            <select {...controlProps}>
              <option value="" disabled>
                {placeholder || 'Select an option'}
              </option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <ChevronDown className="auth-input__chevron" size={18} aria-hidden="true" />
          </>
        ) : (
          <input
            {...controlProps}
            type={type === 'password' ? (isVisible ? 'text' : 'password') : type}
            placeholder={placeholder}
            autoComplete={autoComplete}
          />
        )}

        {type === 'password' ? (
          <button
            type="button"
            className="auth-input__toggle"
            onClick={() => setIsVisible((previous) => !previous)}
            aria-label={`${isVisible ? 'Hide' : 'Show'} ${label}`}
            aria-pressed={isVisible}
            aria-controls={inputId}
          >
            {isVisible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        ) : null}
      </div>

      {showError ? (
        <p className="auth-field__error" id={errorId}>
          <AlertCircle size={14} aria-hidden="true" />
          {error}
        </p>
      ) : hint ? (
        <p className="auth-field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}
