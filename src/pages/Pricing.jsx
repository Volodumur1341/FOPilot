import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useState } from 'react'

const plans = [
  { name: 'Free', price: 0, description: 'Для тих, хто тільки починає', features: ['Облік клієнтів', 'До 3 інвойсів на місяць', 'Трекер часу', 'Податковий календар'] },
  { name: 'Pro', price: 199, description: 'Для регулярної роботи з клієнтами', featured: true, features: ['Необмежені інвойси', 'Повна книга доходів', 'Розширені звіти', 'Експорт даних'] },
  { name: 'Business', price: 499, description: 'Для більшого обсягу роботи', features: ['Усе з Pro', 'Більше автоматизацій', 'Пріоритетна підтримка', 'Спільна робота'] },
]

export default function Pricing() {
  const [annual, setAnnual] = useState(false)
  return <main className="marketing pricing-page">
    <nav className="marketing-nav"><Link className="brand" to="/"><span className="brand-mark"><img src="/fopilot-mark.svg" alt="" /></span><span>ФОПілот</span></Link><div className="marketing-links"><Link to="/">Можливості</Link><Link to="/pricing">Тарифи</Link></div><Link className="button button-quiet" to="/">На головну</Link></nav>
    <section className="pricing-heading"><span className="eyebrow">ПРОЗОРО І БЕЗ СЮРПРИЗІВ</span><h1>Тариф для кожного етапу</h1><p>Почніть із безкоштовного обліку. Оберіть план, коли знадобиться більше.</p><div className="billing-toggle" role="group" aria-label="Період оплати"><button className={!annual ? 'selected' : ''} onClick={() => setAnnual(false)}>Щомісяця</button><button className={annual ? 'selected' : ''} onClick={() => setAnnual(true)}>Річний <span>-20%</span></button></div></section>
    <div className="pricing-cards">{plans.map((plan) => {
      const price = annual ? Math.round(plan.price * 0.8) : plan.price
      return <article className={`pricing-card ${plan.featured ? 'featured' : ''}`} key={plan.name}>{plan.featured && <span className="plan-tag">ПОПУЛЯРНИЙ</span>}<h2>{plan.name}</h2><p>{plan.description}</p><div className="plan-price"><strong>{price === 0 ? '0' : price}</strong><span>грн / місяць{annual && plan.price > 0 ? ' · оплата за рік' : ''}</span></div><Link className={`button ${plan.featured ? 'button-primary' : 'button-secondary'}`} to={plan.name === 'Free' ? '/register' : `/register?plan=${plan.name.toLowerCase()}`}>Обрати {plan.name}</Link><div className="plan-features">{plan.features.map((feature) => <div key={feature}><Check size={16} />{feature}</div>)}</div></article>
    })}</div>
    <footer className="marketing-footer"><Link className="brand" to="/"><span className="brand-mark"><img src="/fopilot-mark.svg" alt="" /></span><span>ФОПілот</span></Link><span>Тариф Free доступний для знайомства із сервісом.</span></footer>
  </main>
}
