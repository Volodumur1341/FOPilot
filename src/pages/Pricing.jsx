import { Link } from 'react-router-dom'
import Logo from '../components/Logo'
import PricingPlans from '../components/PricingPlans'

export default function Pricing() {
  return <main className="marketing pricing-page">
    <nav className="marketing-nav"><Link className="brand" to="/"><Logo /></Link><div className="marketing-links"><Link to="/">Можливості</Link><Link to="/pricing">Тарифи</Link></div><Link className="button button-quiet" to="/">На головну</Link></nav>
    <section className="pricing-offers">
      <div className="pricing-heading"><span className="eyebrow">ПРОЗОРО І БЕЗ СЮРПРИЗІВ</span><h1>Тариф для кожного етапу</h1><p>Почніть із безкоштовного обліку. Оберіть план, коли знадобиться більше.</p></div>
      <PricingPlans />
    </section>
    <footer className="marketing-footer"><Link className="brand" to="/"><Logo /></Link><span>Тариф Free доступний для знайомства із сервісом.</span></footer>
  </main>
}
