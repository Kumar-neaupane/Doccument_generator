import { useEffect, useState } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole, Mail } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import Notification from '../components/Notification'
import useAuth from '../hooks/useAuth'
import useForm from '../hooks/useForm'
import { getAuthErrorMessage } from '../services/authService'
import { validateLogin } from '../services/validation'

const initialValues = {
  email: '',
  password: '',
}

const statusMessages = {
  401: 'Invalid email or password.',
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [returnTo] = useState(() => location.state?.from || '/documents')
  const [notice, setNotice] = useState(() => {
    if (!location.state?.notice) return null
    return {
      type: location.state.noticeType === 'success' ? 'success' : 'info',
      message: location.state.notice,
    }
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { values, errors, touched, handleChange, handleBlur, touchAll, isValid } = useForm(
    initialValues,
    validateLogin,
  )

  useEffect(() => {
    if (location.state?.notice || location.state?.from) {
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setNotice(null)
    touchAll()

    if (!isValid) {
      setNotice({ type: 'error', message: 'Please correct the highlighted fields.' })
      return
    }

    setIsSubmitting(true)
    try {
      await login({
        email: values.email.trim().toLowerCase(),
        password: values.password,
      })
      navigate(returnTo, { replace: true })
    } catch (error) {
      setNotice({
        type: 'error',
        message: getAuthErrorMessage(
          error,
          "We couldn't sign you in. Please try again.",
          statusMessages,
        ),
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to your SecureBiz workspace."
      footer={
        <>
          Need an account? <Link to="/register">Create one</Link>
        </>
      }
    >
      <Notification type={notice?.type} message={notice?.message} onClose={() => setNotice(null)} />

      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <FormField
          label="Email Address"
          name="email"
          type="email"
          value={values.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.email}
          touched={touched.email}
          icon={Mail}
          placeholder="you@company.com"
          autoComplete="email"
          required
        />

        <div className="auth-login-meta">
          <button
            type="button"
            className="auth-text-link"
            disabled
            title="Password recovery is not available yet."
          >
            Forgot password?
          </button>
        </div>

        <FormField
          label="Password"
          name="password"
          type="password"
          value={values.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.password}
          touched={touched.password}
          icon={LockKeyhole}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
        />

        <div className="auth-actions">
          <button className="auth-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle size={18} aria-hidden="true" />
                Signing in…
              </>
            ) : (
              <>
                Sign in
                <ArrowRight size={17} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </AuthLayout>
  )
}
