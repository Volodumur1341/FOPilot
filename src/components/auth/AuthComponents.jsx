import { forwardRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, Github } from 'lucide-react'
import googleIcon from '../../assets/google-icon-logo-svgrepo-com.svg'

export function AuthLayout({ children }) {
  return <main className="auth-page"><div className="auth-container"><AuthLogo />{children}</div></main>
}

export function AuthLogo() {
  return <Link className="auth-logo" to="/" aria-label="ФОПілот — на головну">
    <span className="auth-logo-icon"><img src="/fopilot-mark.svg" alt="" /></span>
    <span className="auth-logo-copy"><b>ФОПілот</b><small>Beta <i /> ФОП 3 група</small></span>
  </Link>
}

export function AuthHeading({ title, subtitle }) {
  return <header className="auth-heading"><h1>{title}</h1><p>{subtitle}</p></header>
}

export function SocialButton({ provider, onClick, loading = false, disabled = false }) {
  const isGoogle = provider === 'google'
  return <button className="auth-button auth-button-outline auth-social-button" type="button" onClick={onClick} disabled={disabled || loading} aria-label={`Продовжити з ${isGoogle ? 'Google' : 'GitHub'}`}>
    {loading ? <span className="auth-spinner" aria-hidden="true" /> : isGoogle ? <img className="auth-google-icon" src={googleIcon} alt="" aria-hidden="true" /> : <Github size={19} aria-hidden="true" />}
    <span>{isGoogle ? 'Google' : 'GitHub'}</span>
  </button>
}

export function Divider({ children = 'або через email' }) {
  return <div className="auth-divider"><span>{children}</span></div>
}

export const TextField = forwardRef(function TextField({ id, label, error, hint, labelAction, className = '', ...inputProps }, ref) {
  const descriptionId = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return <div className={`auth-field ${className}`}>
    <div className="auth-field-label-row"><label htmlFor={id}>{label}</label>{labelAction}</div>
    <input ref={ref} id={id} aria-invalid={Boolean(error)} aria-describedby={descriptionId} {...inputProps} />
    {error && <span className="auth-field-error" id={`${id}-error`} role="alert">{error}</span>}
    {!error && hint && <span className="auth-field-hint" id={`${id}-hint`}>{hint}</span>}
  </div>
})

export function PasswordField({ id, label = 'Пароль', error, hint, labelAction, ...inputProps }) {
  const [visible, setVisible] = useState(false)
  const descriptionId = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return <div className="auth-field">
    <div className="auth-field-label-row"><label htmlFor={id}>{label}</label>{labelAction}</div>
    <div className="auth-password-wrap">
      <input id={id} type={visible ? 'text' : 'password'} aria-invalid={Boolean(error)} aria-describedby={descriptionId} {...inputProps} />
      <button className="auth-password-toggle" type="button" aria-label={visible ? 'Сховати пароль' : 'Показати пароль'} onClick={() => setVisible((current) => !current)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
    {error && <span className="auth-field-error" id={`${id}-error`} role="alert">{error}</span>}
    {!error && hint && <span className="auth-field-hint" id={`${id}-hint`}>{hint}</span>}
  </div>
}

export function PasswordStrength({ password }) {
  const criteria = [
    password.length >= 8,
    /\d/.test(password),
    /[A-Z]/.test(password),
    /[^A-Za-z0-9]/.test(password),
    password.length >= 12,
  ]
  const score = criteria.filter(Boolean).length
  const level = !password || score <= 2 ? 'weak' : score === 3 ? 'medium' : 'strong'
  const strength = {
    weak: { width: '25%', label: 'Слабкий пароль' },
    medium: { width: '60%', label: 'Середній пароль' },
    strong: { width: score === 4 ? '85%' : '100%', label: 'Надійний пароль' },
  }[level]
  return <div className={`auth-strength strength-${level}`} aria-live="polite">
    <div className="auth-strength-track" role="progressbar" aria-label="Надійність пароля" aria-valuemin={0} aria-valuemax={100} aria-valuenow={password ? Number.parseInt(strength.width, 10) : 0}><span style={{ width: password ? strength.width : '0%' }} /></div>
    <div className="auth-strength-caption"><span>{password ? strength.label : 'Введіть пароль'}</span><small>{score}/5 критеріїв</small></div>
  </div>
}

export function Checkbox({ id, checked, onChange, children, error }) {
  return <div className="auth-checkbox-field">
    <label htmlFor={id}><input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-invalid={Boolean(error)} /><span className="auth-checkmark" aria-hidden="true" />{children}</label>
    {error && <span className="auth-field-error" role="alert">{error}</span>}
  </div>
}

export function Button({ children, variant = 'primary', loading = false, disabled = false, type = 'submit', ...props }) {
  return <button className={`auth-button auth-button-${variant}`} type={type} disabled={disabled || loading} {...props}>
    {loading && <span className="auth-spinner" aria-hidden="true" />}
    {children}
  </button>
}

export function FormError({ children }) {
  return children ? <div className="auth-form-error" role="alert">{children}</div> : null
}

