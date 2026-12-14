import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { plans } from '../config/plans'

function PricingToggle({ billing, onChange }) {
  const options = [
    { value: 'monthly', label: 'Щомісяця' },
    { value: 'yearly', label: 'Рік', discount: '−20%' },
  ]
  const handleKeyDown = (event, index) => {
    const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
    const targetIndex = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + direction + options.length) % options.length
    if (!direction && !['Home', 'End'].includes(event.key)) return
    event.preventDefault()
    onChange(options[targetIndex].value)
    event.currentTarget.parentElement.querySelectorAll('[role="radio"]')[targetIndex].focus()
  }

  return <div className="billing-toggle" role="radiogroup" aria-label="Період оплати">
    {options.map(({ value, label, discount }, index) => <button
      key={value}
      type="button"
      role="radio"
      aria-label={discount ? `${label}, знижка ${discount}` : label}
      aria-checked={billing === value}
      tabIndex={billing === value ? 0 : -1}
      className={billing === value ? 'selected' : ''}
      onClick={() => onChange(value)}
      onKeyDown={(event) => handleKeyDown(event, index)}
    >{label}{discount && <span className="billing-discount">{discount}</span>}</button>)}
  </div>
}

function PlanCard({ plan, billing }) {
  const price = billing === 'yearly' ? plan.priceYearly : plan.priceMonthly

  return <article className={`pricing-card pricing-card-${plan.id} ${plan.badge ? 'featured' : ''}`}>
    {plan.badge && <span className="plan-tag">{plan.badge}</span>}
    <h2>{plan.name}</h2>
    <p>{plan.tagline}</p>
    <div className="plan-price">
      {billing === 'yearly' && plan.priceMonthly > 0 && <del>{plan.priceMonthly}</del>}
      <strong key={billing} className="plan-price-value">{price}</strong>
      <span>грн / міс</span>
    </div>
    {billing === 'yearly' && plan.priceYearly > 0 && <small className="plan-yearly-total">Сплата за рік: {plan.priceYearly * 12} грн</small>}
    <div className="plan-features">{plan.features.map(({ text, soon }) => <div key={text}>
      <Check size={16} />
      <span className="plan-feature-text">{text}</span>
      {soon && <small className="plan-soon">Скоро</small>}
    </div>)}</div>
    <div className="plan-card-footer">
      <Link className={`button ${plan.badge ? 'button-primary' : 'button-secondary'}`} to={`/register?plan=${plan.id}&billing=${billing}`}>Обрати {plan.name}</Link>
      <small>{plan.id === 'free' ? 'Без картки' : '14 днів безкоштовно, без картки'}</small>
    </div>
  </article>
}

export default function PricingPlans({ showHeading = false }) {
  const [billing, setBilling] = useState('monthly')

  return <>
    {showHeading && <div className="pricing-heading">
      <span className="eyebrow">ПРОЗОРО І БЕЗ СЮРПРИЗІВ</span>
      <h2>Тариф для кожного етапу</h2>
      <p>Почніть із безкоштовного обліку. Оберіть план, коли знадобиться більше.</p>
    </div>}
    <PricingToggle billing={billing} onChange={setBilling} />
    <div className="pricing-cards">{plans.map((plan) => <PlanCard key={plan.id} plan={plan} billing={billing} />)}</div>
    <p className="pricing-disclaimer">Ціни вказано у гривнях. Скасувати підписку можна в будь-який момент.</p>
  </>
}
