import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { Modal } from './UI'

export default function BusinessPaywall({ feature, onClose }) {
  const navigate = useNavigate()
  return <Modal title="Функція тарифу Business" onClose={onClose} className="business-paywall-modal">
    <div className="modal-form">
      <div className="business-paywall-icon"><LockKeyhole size={20} /></div>
      <h3>{feature}</h3>
      <p>Керуйте кількома ФОП в одному кабінеті та надавайте бухгалтеру безпечний доступ лише для перегляду.</p>
      <ul><li>До 5 профілів ФОП</li><li>Окремі фінанси для кожного профілю</li><li>Спільна робота з бухгалтером без права редагування</li></ul>
      <button className="button button-primary full-width" type="button" onClick={() => { onClose(); navigate('/pricing') }}>
        <ArrowUpRight size={16} /> Перейти на Business (629 грн/міс)
      </button>
    </div>
  </Modal>
}
