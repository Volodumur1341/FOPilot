import { useState } from 'react'
import { Copy, Link2, LockKeyhole, ShieldCheck, UserRoundX } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useFop } from '../context/FopContext'
import { useToast } from './UI'
import BusinessPaywall from './BusinessPaywall'

export default function AccountantAccess() {
  const app = useApp()
  const {
    fops, userPlan, accountantAccess, setAccountantAccess,
    generateGuestLink, startAccountantView,
  } = useFop()
  const notify = useToast()
  const [email, setEmail] = useState(accountantAccess.email || '')
  const [paywallOpen, setPaywallOpen] = useState(false)
  const guestLink = accountantAccess.token
    ? `${window.location.origin}/app?accountant=${accountantAccess.token}`
    : ''

  if (app.isAccountantView) return null

  if (userPlan !== 'business') return <section className="panel settings-card accountant-locked-card">
    <div className="settings-card-heading"><div className="settings-section-icon"><LockKeyhole size={17} /></div><div><h3>Доступ для бухгалтера <span className="fop-business-badge">Business</span></h3><p>Надайте доступ до фінансових даних лише для перегляду.</p></div></div>
    <ul className="accountant-benefits"><li>Бухгалтер бачить тільки вибрані профілі ФОП</li><li>Інвойси, доходи, податки та звіти доступні без редагування</li><li>До 5 профілів ФОП в одному кабінеті</li></ul>
    <button className="button button-primary" type="button" onClick={() => setPaywallOpen(true)}>Перейти на Business (629 грн/міс)</button>
    {paywallOpen && <BusinessPaywall feature="Кабінет бухгалтера" onClose={() => setPaywallOpen(false)} />}
  </section>

  const setFopPermission = (fopId, enabled) => {
    const fopIds = enabled
      ? [...new Set([...accountantAccess.fopIds, fopId])]
      : accountantAccess.fopIds.filter((id) => id !== fopId)
    if (!fopIds.length) return notify('Залиште щонайменше один профіль ФОП для доступу', 'error')
    setAccountantAccess({ fopIds })
  }

  const saveEmail = () => {
    const normalizedEmail = email.trim().toLowerCase()
    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return notify('Введіть коректну email-адресу', 'error')
    setAccountantAccess({ email: normalizedEmail })
    notify(normalizedEmail ? 'Email бухгалтера збережено. Надсилання запрошення потребує серверної інтеграції.' : 'Email очищено')
  }

  const createLink = () => {
    try {
      const link = generateGuestLink()
      notify('Захищене посилання створено. Воно працює в цьому демо-браузері.')
      return link
    } catch (error) {
      notify(error.message, 'error')
      return ''
    }
  }

  const copyLink = async () => {
    if (!guestLink) return
    try {
      await navigator.clipboard.writeText(guestLink)
      notify('Посилання скопійовано')
    } catch (error) {
      console.error('Не вдалося скопіювати посилання бухгалтера', error)
      notify('Не вдалося скопіювати. Перевірте дозволи браузера.', 'error')
    }
  }

  const revoke = () => {
    setAccountantAccess({ active: false, token: '', email: '' })
    setEmail('')
    notify('Доступ бухгалтера відкликано')
  }

  const preview = () => {
    try {
      startAccountantView()
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  return <section className="panel settings-card accountant-access-card">
    <div className="settings-card-heading"><div className="settings-section-icon"><ShieldCheck size={17} /></div><div><h3>Доступ для бухгалтера</h3><p>Read-only доступ до вибраних фінансових профілів</p></div><span className={`plan-badge plan-${userPlan}`}>Business</span></div>
    <div className="accountant-access-grid">
      <section className="accountant-access-section">
        <h4>Доступні профілі ФОП</h4>
        <p>Позначте, які профілі зможе переглядати бухгалтер.</p>
        <div className="accountant-fop-list">{fops.map((fop) => <label key={fop.id} className="accountant-fop-option"><input type="checkbox" checked={accountantAccess.fopIds.includes(fop.id)} onChange={(event) => setFopPermission(fop.id, event.target.checked)} /><span><b>{fop.fullName || 'Мій ФОП'}</b><small>{fop.group} група · {fop.currency}</small></span></label>)}</div>
      </section>
      <section className="accountant-access-section">
        <h4>Запросити бухгалтера</h4>
        <p>Email зберігається для прототипу; автоматичне надсилання запрошень потребує серверної пошти.</p>
        <div className="accountant-email-row"><input type="email" aria-label="Email бухгалтера" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="accountant@example.com" /><button className="button button-secondary" type="button" onClick={saveEmail}>Зберегти email</button></div>
        <div className="accountant-link-row"><button className="button button-secondary" type="button" onClick={createLink}><Link2 size={15} /> Згенерувати захищене посилання</button>{guestLink && <button className="button button-quiet" type="button" onClick={copyLink}><Copy size={15} /> Копіювати посилання</button>}</div>
        {guestLink && <input className="accountant-link-value" aria-label="Захищене посилання бухгалтера" readOnly value={guestLink} />}
        <small className="accountant-local-note">Посилання використовує локальний токен і доступне лише в цьому браузері; для зовнішніх користувачів потрібен серверний акаунт.</small>
      </section>
    </div>
    <div className="accountant-access-footer">
      <div>
        <b>Активний доступ</b>
        <small>{accountantAccess.active ? 'Посилання приймається, поки доступ активний.' : 'Вимкнено — гостьове посилання не відкриває дані.'}</small>
      </div>
      <button className="settings-toggle" type="button" role="switch" aria-label="Активний доступ" aria-checked={Boolean(accountantAccess.active)} onClick={() => setAccountantAccess({ active: !accountantAccess.active })}><span /></button>
    </div>
    <div className="accountant-access-actions">
      <button className="button button-secondary" type="button" onClick={preview}><ShieldCheck size={15} /> Переглянути очима бухгалтера</button>
      <button className="button button-quiet" type="button" onClick={revoke}><UserRoundX size={15} /> Відкликати доступ</button>
    </div>
  </section>
}
