import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock3, FileText, ShieldCheck, Sparkles } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { useToast } from '../components/UI'
import { useNbuRate } from '../hooks/useNbuRate'
import { calcMonth, getTaxConfigForGroup } from '../lib/taxes'
import { formatMoney } from '../lib/format'
import { taxConfig } from '../config/taxConfig'
import PricingPlans from '../components/PricingPlans'
import { invoiceStatus, invoiceTotal } from '../lib/invoices'
import Logo from '../components/Logo'

const copy = {
  UA: { features: 'Можливості', pricing: 'Тарифи', login: 'Увійти', start: 'Спробувати безкоштовно', title: 'Працюйте над', subtitle: 'цікавими проєктами.', avoid: 'Не над таблицями.', calculator: 'Податковий калькулятор', calculate: 'Створити інвойс на', language: 'English' },
  EN: { features: 'Features', pricing: 'Pricing', login: 'Log in', start: 'Try for free', title: 'Work on', subtitle: 'interesting projects.', avoid: 'Not spreadsheets.', calculator: 'Tax calculator', calculate: 'Create an invoice for', language: 'Українська' },
}

export default function Landing() {
  const app = useApp()
  const { formatDisplayMoney, formatDisplayTotals } = useCurrency()
  const notify = useToast()
  const [language, setLanguage] = useState('UA')
  const [amount, setAmount] = useState('2000')
  const [currency, setCurrency] = useState('USD')
  const today = useMemo(() => new Date(), [])
  const { rate, loading, error } = useNbuRate(currency, today, notify)
  const text = copy[language]
  const taxSettings = getTaxConfigForGroup(app.profile.group)
  const conversionRate = currency === 'UAH' ? 1 : rate
  const amountUAH = Number(amount) * (conversionRate || 0)
  const estimate = calcMonth(amountUAH, taxSettings)
  const monthIncome = app.incomes.filter((income) => {
    const date = new Date(`${income.date}T12:00:00`)
    const now = new Date()
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()
  }).reduce((sum, income) => sum + Number(income.amountUAH || 0), 0)
  const annualIncome = app.incomes.filter((income) => new Date(`${income.date}T12:00:00`).getFullYear() === taxConfig.year)
    .reduce((sum, income) => sum + Number(income.amountUAH || 0), 0)
  const unpaidInvoices = app.invoices.filter((invoice) => ['sent', 'overdue'].includes(invoiceStatus(invoice)))
  const unpaidAmount = formatDisplayTotals(unpaidInvoices, invoiceTotal)
  const previewInvoice = app.invoices[0]
  const previewClient = app.clients.find((client) => client.id === previewInvoice?.clientId)

  return <main className="marketing">
    <nav className="marketing-nav"><Link className="brand" to="/"><Logo /></Link><div className="marketing-links"><a href="#features">{text.features}</a><Link to="/pricing">{text.pricing}</Link></div><div className="marketing-nav-actions"><button className="button button-quiet language-toggle" onClick={() => setLanguage(language === 'UA' ? 'EN' : 'UA')} aria-label="Змінити мову">{text.language}</button><Link className="button button-quiet" to="/login">{text.login}</Link><Link className="button button-primary" to="/register">{text.start} <ArrowRight size={16} /></Link></div></nav>
    <section className="hero"><div className="hero-copy"><span className="eyebrow"><Sparkles size={14} /> Фінанси ФОП без хаосу</span><h1>{text.title}<br /><span>{text.subtitle}</span><br />{text.avoid}</h1><p>Час, інвойси та податки вашого IT-ФОП — в одному зрозумілому просторі. Менше рутини, більше фокусу.</p><div className="hero-actions"><Link className="button button-primary button-large" to="/register">Почати безкоштовно <ArrowRight size={18} /></Link><Link className="button button-quiet button-large" to="/pricing">Переглянути тарифи</Link></div><div className="hero-proof"><span><Check size={14} /> Без картки</span><span><Check size={14} /> Налаштування за 2 хв</span></div></div>
      <div className="hero-preview"><div className="preview-window"><div className="preview-bar"><span /><span /><span /><small>мій дашборд</small></div><div className="preview-inner"><div className="preview-welcome">Вітаємо{app.profile.fullName ? `, ${app.profile.fullName.split(' ')[0]}` : ''} 👋</div><div className="preview-metrics"><div><small>ДОХІД ЗА РІК</small><b>{formatDisplayMoney(annualIncome, 'UAH')}</b><em>↗ {app.incomes.length} надходжень</em></div><div><small>ОЧІКУЮТЬ ОПЛАТИ</small><b>{unpaidAmount}</b><em className="amber-text">{unpaidInvoices.length} інвойсів на оплату</em></div></div><div className="preview-chart"><div className="chart-label">Дохід за останні 6 місяців</div><div className="bars">{app.incomes.slice(0, 12).map((income) => <i key={income.id} style={{ height: `${Math.min(100, 25 + (Number(income.amountUAH || 0) / Math.max(1, ...app.incomes.map((item) => Number(item.amountUAH || 0)))) * 75)}%` }} />)}</div><div className="preview-months"><span>Надходження</span><span>за період</span></div></div><div className="preview-invoice"><span className="preview-document"><FileText size={17} /></span><span><b>{previewInvoice?.number || 'Інвойсів ще немає'}</b><small>{previewClient?.name || 'Додайте першого клієнта'}</small></span><strong>{previewInvoice ? formatDisplayMoney(invoiceTotal(previewInvoice), previewInvoice.currency) : '—'}</strong><span className="preview-paid">{previewInvoice ? ({ draft: 'Чернетка', sent: 'Надіслано', paid: 'Оплачено' })[previewInvoice.status] : '—'}</span></div></div></div><div className="floating-tax"><span className="stat-icon green"><ShieldCheck size={17} /></span><div><small>ПОДАТКИ ЗА МІСЯЦЬ</small><b>{formatMoney(calcMonth(monthIncome, taxSettings).total)}</b><small>З доходу {formatMoney(monthIncome)}</small></div></div></div>
    </section>
    <section className="feature-strip" id="features"><div><span className="feature-icon indigo"><Clock3 size={20} /></span><h3>Час під контролем</h3><p>Фіксуйте години та конвертуйте їх у рахунки клієнтам.</p></div><div><span className="feature-icon green"><FileText size={20} /></span><h3>Інвойси за хвилину</h3><p>Професійні рахунки українською та англійською мовами.</p></div><div><span className="feature-icon amber"><ShieldCheck size={20} /></span><h3>Податки без сюрпризів</h3><p>Розрахунки за налаштованою групою ФОП та нагадування про терміни.</p></div></section>
    <section className="marketing-section problem-section"><span className="eyebrow">ЗНАЙОМА РУТИНА?</span><h2>Проблеми не мають з'їдати ваш робочий день.</h2><div className="marketing-cards"><article><b>Де рахунок?</b><p>Інвойси, клієнти та оплати розкидані між таблицями й листуванням.</p></article><article><b>Скільки відкласти?</b><p>Податки та курси складно звіряти вручну в кожному періоді.</p></article><article><b>Куди поділися години?</b><p>Записуйте час одразу й пов'язуйте його з рахунками.</p></article></div></section>
    <section className="marketing-section how-section"><span className="eyebrow">ЯК ЦЕ ПРАЦЮЄ</span><h2>Три кроки до фінансів без хаосу</h2><div className="marketing-cards how-cards"><article><span>01</span><b>Налаштуйте профіль</b><p>Додайте реквізити ФОП і перших клієнтів.</p></article><article><span>02</span><b>Фіксуйте роботу</b><p>Запускайте таймер та створюйте інвойси з годин.</p></article><article><span>03</span><b>Стежте за цифрами</b><p>Доходи, податки й дедлайни зібрані в одному місці.</p></article></div></section>
    <section className="marketing-section landing-pricing" id="pricing"><PricingPlans showHeading /></section>
    <section className="tax-preview"><div><span className="eyebrow">{text.calculator.toUpperCase()}</span><h2>Порахуйте податки<br />до виставлення рахунку.</h2><p>Орієнтовний помісячний розрахунок для ФОП {taxSettings.group} групи та актуальним курсом НБУ.</p><Link className="text-link" to="/register">Почати облік <ArrowRight size={16} /></Link></div><div className="tax-card tax-calculator"><div className="calculator-fields"><label>Сума доходу<input type="number" min="0" step="100" value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label>Валюта<select value={currency} onChange={(event) => setCurrency(event.target.value)}>{['USD', 'EUR', 'UAH'].map((value) => <option key={value}>{value}</option>)}</select></label></div><input className="income-slider" aria-label="Сума доходу" type="range" min="0" max={Math.max(20000, Number(amount) || 0)} step="100" value={Number(amount) || 0} onChange={(event) => setAmount(event.target.value)} /><div className="tax-card-title">Дохід у гривні · {loading && currency !== 'UAH' ? 'курс завантажується' : conversionRate ? `${conversionRate.toFixed(4)} UAH/${currency}` : 'курс недоступний'}</div>{error && currency !== 'UAH' && <p className="error-text">{error}</p>}<strong>{formatMoney(amountUAH)}</strong><div className="tax-line"><span>Єдиний податок ({taxSettings.singleTax.mode === 'fixed' ? `${taxSettings.singleTax.minWageRate * 100}% мін. зарплати/міс.` : `${taxSettings.singleTax.rate * 100}% доходу`})</span><b>{formatMoney(estimate.single)}</b></div><div className="tax-line"><span>Військовий збір ({taxSettings.warTax.mode === 'fixed' ? `${taxSettings.warTax.minWageRate * 100}% мін. зарплати/міс.` : `${taxSettings.warTax.rate * 100}% доходу`})</span><b>{formatMoney(estimate.war)}</b></div><div className="tax-line"><span>ЄСВ за місяць</span><b>{formatMoney(estimate.esv)}</b></div><div className="tax-total"><span>Податки · {amountUAH ? (estimate.total / amountUAH * 100).toFixed(1) : '—'}%</span><b>{formatMoney(estimate.total)}</b></div><div className="calculator-net"><span>Чистий прибуток</span><b>{formatMoney(amountUAH - estimate.total)}</b></div><Link className="button button-primary full-width" to="/register">{text.calculate} {currency === 'USD' ? '$' : currency === 'EUR' ? '€' : ''}{Number(amount || 0).toLocaleString('uk-UA')} {currency === 'UAH' ? 'грн' : ''}</Link></div></section>
    <section className="marketing-section testimonials-section"><span className="eyebrow">ПРИКЛАДИ ВІДГУКІВ</span><h2>Менше адміністрування, більше фокусу</h2><div className="marketing-cards"><blockquote>«Нарешті години та інвойси не живуть у різних файлах».<cite>Приклад відгуку · IT-фрилансер</cite></blockquote><blockquote>«Податковий календар допомагає не відкладати важливі дати».<cite>Приклад відгуку · Розробниця</cite></blockquote><blockquote>«Зручно бачити заборгованість і доходи по клієнтах».<cite>Приклад відгуку · Дизайнер</cite></blockquote></div></section>
    <section className="marketing-section faq-section"><span className="eyebrow">FAQ</span><h2>Часті запитання</h2><details><summary>Чи потрібен банківський акаунт?</summary><p>Ні. Дані обліку зберігаються у вашому браузері; інтеграції в демо-режимі.</p></details><details><summary>Чи подає сервіс декларації замість мене?</summary><p>Ні. Сервіс готує інформаційні підсумки, які необхідно перевірити перед поданням.</p></details><details><summary>Як фіксується курс валюти?</summary><p>Курс НБУ зберігається на дату надходження й не змінює вже записані доходи.</p></details></section>
    <section className="marketing-cta"><div><span className="eyebrow">onlyFOP</span><h2>Почніть із безкоштовного обліку</h2><p>Налаштуйте простір і додайте перший інвойс.</p></div><Link className="button button-primary button-large" to="/register">Спробувати безкоштовно <ArrowRight size={17} /></Link></section>
    <footer className="marketing-footer"><Link className="brand" to="/"><Logo /></Link><span>Фінансова рутина — на автопілоті.</span><small>Податкові суми є інформаційними та не замінюють консультацію бухгалтера.</small></footer>
  </main>
}
