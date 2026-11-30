import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useToast } from '../components/UI'

const blankClient = { name: '', country: '', currency: 'USD', email: '', contract: '', rate: 50 }

export default function Onboarding() {
  const app = useApp()
  const navigate = useNavigate()
  const notify = useToast()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({ ...app.profile, activity: app.profile.activity || 'IT-фрилансер', currency: app.profile.currency || 'USD', syncMonobank: app.profile.syncMonobank || false })
  const [firstClient, setFirstClient] = useState(blankClient)
  const [error, setError] = useState('')
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const continueStep = (event) => {
    event.preventDefault()
    setError('')
    if (step === 2) {
      if (!form.fullName?.trim()) return setError('Вкажіть ім’я та прізвище.')
      if (form.rnokpp && !/^\d{10}$/.test(form.rnokpp.trim())) return setError('РНОКПП має містити рівно 10 цифр.')
      const iban = String(form.iban || '').replace(/\s/g, '').toUpperCase()
      if (iban && (!iban.startsWith('UA') || iban.length !== 29)) return setError('IBAN має починатися з UA та містити 29 символів.')
      if (iban) set('iban', iban)
    }
    if (step < 4) setStep(step + 1)
    else finish()
  }
  const finish = () => {
    app.updateProfile({ ...form, fullName: form.fullName.trim(), onboarded: true })
    if (firstClient.name.trim()) {
      app.addClient({ ...firstClient, name: firstClient.name.trim(), rate: Number(firstClient.rate) })
    }
    notify('Профіль збережено. Вітаємо у ФОПілоті!')
    let destination = '/app'
    try {
      const requestedPath = sessionStorage.getItem('fopilot:auth-next')
      if (requestedPath?.startsWith('/app/') && !requestedPath.startsWith('//')) destination = requestedPath
      sessionStorage.removeItem('fopilot:auth-next')
      localStorage.removeItem('fopilot:pending-plan')
    } catch (error) {
      console.error('Не вдалося відновити запитаний маршрут', error)
    }
    navigate(destination)
  }
  const skipFirstClient = () => {
    setFirstClient(blankClient)
    finish()
  }
  const title = ['Оберіть тип діяльності', 'Реквізити ФОП', 'Банк і валюта', 'Перший клієнт']
  const description = [
    'Вкажіть групу оподаткування — ставки й ліміти розраховуються для вашого профілю.',
    'Ці дані знадобляться для рахунків та податкових розрахунків.',
    'Налаштуйте реквізити й валюту, яку використовуєте найчастіше.',
    'Додайте першого клієнта або завершіть налаштування пізніше.',
  ]

  return <main className="onboarding-screen"><div className="onboarding-card onboarding-wide"><Link className="brand onboarding-brand" to="/"><span className="brand-mark"><img src="/fopilot-mark.svg" alt="" /></span><span>ФОПілот</span></Link>
    <div className="steps onboarding-steps" aria-label={`Крок ${step} з 4`}>{[1, 2, 3, 4].map((number) => <span key={number} className={step >= number ? 'current' : ''}>{number}</span>)}</div><div className="onboarding-progress"><i style={{ width: `${step / 4 * 100}%` }} /></div>
    <p className="step-count">КРОК {step} З 4</p><form onSubmit={continueStep}><h1>{title[step - 1]}</h1><p className="form-description">{description[step - 1]}</p>
      {step === 1 && <><label>Тип діяльності<select value={form.activity} onChange={(event) => set('activity', event.target.value)}><option>IT-фрилансер</option><option>Розробник програмного забезпечення</option><option>Дизайнер / консультант</option><option>Інше</option></select></label><label>Група ФОП<select value={form.group} onChange={(event) => set('group', Number(event.target.value))}><option value="3">3 група · єдиний податок</option></select></label><div className="ready-panel"><span><Check size={20} /></span><div><b>Розрахунки для ФОП 3 групи</b><p>ЄП, військовий збір та ЄСВ рахуватимуться з ваших доходів.</p></div></div></>}
      {step === 2 && <><label>ПІБ<input required value={form.fullName || ''} onChange={(event) => set('fullName', event.target.value)} placeholder="Олександр Петренко" /></label><label>РНОКПП<input value={form.rnokpp || ''} onChange={(event) => set('rnokpp', event.target.value)} placeholder="10 цифр" inputMode="numeric" /></label><div className="form-grid"><label>IBAN<input value={form.iban || ''} onChange={(event) => set('iban', event.target.value.toUpperCase())} placeholder="UA00 0000 0000 0000 0000 0000 0000" /></label><label>КВЕД<input value={form.kved || ''} onChange={(event) => set('kved', event.target.value)} placeholder="62.01" /></label></div><label>Адреса реєстрації<input value={form.address || ''} onChange={(event) => set('address', event.target.value)} placeholder="Місто, вулиця" /></label><label className="check-label"><input type="checkbox" checked={Boolean(form.receivesFx)} onChange={(event) => set('receivesFx', event.target.checked)} /> Отримую оплату в іноземній валюті</label><label className="check-label"><input type="checkbox" checked={Boolean(form.syncMonobank)} onChange={(event) => set('syncMonobank', event.target.checked)} /> Увімкнути демонстраційний імпорт Monobank</label><label className="check-label"><input type="checkbox" checked={Boolean(form.vatPayer)} onChange={(event) => set('vatPayer', event.target.checked)} /> Я є платником ПДВ</label></>}
      {step === 3 && <><label>Банк / назва рахунку<input value={form.bankName || ''} onChange={(event) => set('bankName', event.target.value)} placeholder="Назва банку (необов’язково)" /></label><div className="form-grid"><label>SWIFT / BIC<input value={form.swift || ''} onChange={(event) => set('swift', event.target.value.toUpperCase())} placeholder="Код банку" /></label><label>Основна валюта<select value={form.currency} onChange={(event) => set('currency', event.target.value)}>{['USD', 'EUR', 'GBP', 'UAH'].map((currency) => <option key={currency}>{currency}</option>)}</select></label></div><div className="ready-panel"><span><Check size={20} /></span><div><b>Курс фіксується на дату надходження</b><p>Для іноземної валюти буде використано збережений курс НБУ.</p></div></div></>}
      {step === 4 && <><label>Назва клієнта<input value={firstClient.name} onChange={(event) => setFirstClient({ ...firstClient, name: event.target.value })} placeholder="Компанія або ім’я" /></label><div className="form-grid"><label>Країна<input value={firstClient.country} onChange={(event) => setFirstClient({ ...firstClient, country: event.target.value })} placeholder="Україна" /></label><label>Валюта<select value={firstClient.currency} onChange={(event) => setFirstClient({ ...firstClient, currency: event.target.value })}>{['USD', 'EUR', 'GBP', 'UAH'].map((currency) => <option key={currency}>{currency}</option>)}</select></label></div><div className="form-grid"><label>Email для рахунків<input type="email" value={firstClient.email} onChange={(event) => setFirstClient({ ...firstClient, email: event.target.value })} placeholder="finance@example.com" /></label><label>Погодинна ставка<input type="number" min="0" step="0.01" value={firstClient.rate} onChange={(event) => setFirstClient({ ...firstClient, rate: event.target.value })} /></label></div><p className="field-note">Клієнта можна додати або змінити в розділі «Клієнти».</p></>}
      {error && <p className="error-text onboarding-error" role="alert">{error}</p>}
      <div className="onboarding-actions">{step > 1 && <button className="button button-secondary" type="button" onClick={() => { setError(''); setStep(step - 1) }}><ArrowLeft size={16} /> Назад</button>}{step === 4 && <button className="button button-quiet" type="button" onClick={skipFirstClient}>Пропустити</button>}<button className="button button-primary" type="submit">{step === 4 ? 'Завершити' : 'Продовжити'} <ArrowRight size={16} /></button></div>
    </form><small className="onboarding-note">Дані зберігаються лише на вашому пристрої.</small>
  </div></main>
}
