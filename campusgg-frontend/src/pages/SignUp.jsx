import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import './SignIn.css'
import './SignUp.css'

const PENDING_EMAIL_KEY = 'campusgg-pending-email'

const initialValues = {
  email: '',
  username: '',
  password: '',
  confirmPassword: '',
}

const fields = [
  {
    name: 'email',
    label: '.edu Email',
    type: 'email',
    autoComplete: 'email',
    placeholder: 'you@university.edu',
    className: 'signup-field-wide',
  },
  {
    name: 'username',
    label: 'Username',
    type: 'text',
    autoComplete: 'username',
    placeholder: 'campusplayer',
    className: 'signup-field-wide',
  },
  {
    name: 'password',
    label: 'Password',
    type: 'password',
    autoComplete: 'new-password',
    placeholder: 'Create a password',
  },
  {
    name: 'confirmPassword',
    label: 'Confirm Password',
    type: 'password',
    autoComplete: 'new-password',
    placeholder: 'Re-enter your password',
  },
]

function validate(values) {
  const errors = {}
  const email = values.email.trim()

  if (!email) {
    errors.email = 'Enter your .edu email address.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.'
  } else if (!email.toLowerCase().endsWith('.edu')) {
    errors.email = 'Use an email address that ends in .edu.'
  }

  if (!values.username.trim()) errors.username = 'Enter a username.'
  if (!values.password) errors.password = 'Enter a password.'

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.'
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  return errors
}

function SignUp() {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const from = useLocation().state?.from
  const [isSubmitting, setIsSubmitting] = useState(false)

  const normalizedEmail = values.email.trim().toLowerCase()

  function handleChange(event) {
    const { name, value } = event.target

    setValues((currentValues) => ({ ...currentValues, [name]: value }))
    setErrors((currentErrors) => {
      if (!currentErrors[name]) return currentErrors

      const nextErrors = { ...currentErrors }
      delete nextErrors[name]
      return nextErrors
    })
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const nextErrors = validate(values)
    setErrors(nextErrors)

    const firstInvalidField = fields.find((field) => nextErrors[field.name])
    if (firstInvalidField) {
      event.currentTarget.elements.namedItem(firstInvalidField.name)?.focus()
      return
    }

    if (!acceptedTerms) { setFormError('Confirm your student eligibility and accept the Terms of Service.'); return }
    setFormError('')
    setIsSubmitting(true)

    try {
      await signUp({
        email: normalizedEmail,
        username: values.username,
        password: values.password,
      })

      // Keep only the pending email in this browser tab, never the password or OTP.
      sessionStorage.setItem(PENDING_EMAIL_KEY, normalizedEmail)
      navigate('/verify-email', { state: { email: normalizedEmail, from } })
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to create account. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="signin-page signup-page page-enter">
      <section className="signin-card signup-card" aria-labelledby="signup-title">
        <p className="signin-brand">
          Campus<span>GG</span>
        </p>
        <h1 id="signup-title">Create Account</h1>
        <p className="signin-intro">
          Join your campus gaming community and find your next squad.
        </p>

        <form className="signup-form" noValidate onSubmit={handleSubmit}>
          <div className="signup-form-grid">
            {fields.map((field) => {
              const errorId = `signup-${field.name}-error`

              return (
                <div
                  className={`signin-field ${field.className ?? ''}`.trim()}
                  key={field.name}
                >
                  <label htmlFor={`signup-${field.name}`}>{field.label}</label>
                  <input
                    id={`signup-${field.name}`}
                    name={field.name}
                    type={field.type}
                    autoComplete={field.autoComplete}
                    autoCapitalize={field.name === 'email' || field.name === 'username' ? 'none' : undefined}
                    spellCheck={field.name === 'email' || field.name === 'username' ? 'false' : undefined}
                    placeholder={field.placeholder}
                    value={values[field.name]}
                    onChange={handleChange}
                    aria-invalid={errors[field.name] ? 'true' : undefined}
                    aria-describedby={errors[field.name] ? errorId : undefined}
                    required
                  />
                  {errors[field.name] && (
                    <span className="signup-field-error" id={errorId}>
                      {errors[field.name]}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <label className="signup-terms-consent">
            <input type="checkbox" checked={acceptedTerms} required disabled={isSubmitting} onChange={event => { setAcceptedTerms(event.target.checked); setFormError('') }} />
            <span>I confirm that I am a currently enrolled college or university student and agree to the <a href="/terms.html" target="_blank" rel="noopener noreferrer">CampusGG Terms of Service</a>.</span>
          </label>
          {formError && (
            <p className="signin-error" id="signup-error" role="alert">
              {formError}
            </p>
          )}

          <button
            className="signin-submit signup-submit"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <p className="auth-switch">
          Already started signing up?{' '}
          <Link to="/verify-email" state={{ email: normalizedEmail, from }}>
            Continue Email Verification
          </Link>
        </p>
        <p className="auth-switch">
          Already have an account? <Link to="/signin" state={{ from }}>Sign In</Link>
        </p>
      </section>
    </div>
  )
}

export default SignUp
