import { useState } from 'react'
import { Building2, Check, ChevronDown, LockKeyhole, Plus } from 'lucide-react'
import { useFop } from '../context/FopContext'
import { useToast } from './UI'
import BusinessPaywall from './BusinessPaywall'
import { Modal } from './UI'

const currencies = ['UAH', 'USD', 'EUR', 'GBP']

function NewFopForm({ onClose }) {
  const { addFop } = useFop()
  const notify = useToast()
  const [form, setForm] = useState({ fullName: '', rnokpp: '', group: '3', kved: '62.01', iban: '', currency: 'UAH' })

  const save = (event) => {
    event.preventDefault()
    try {
      addFop(form)
      notify('Профіль ФОП додано')
      onClose()
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  return <Modal title="Додати профіль ФОП" onClose={onClose} className="new-fop-modal">
    <form className="modal-form" onSubmit={save}>
      <label>ПІБ<input required minLength={2} value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder="Олександр Петренко" autoComplete="name" /></label>
      <label>РНОКПП<input required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={form.rnokpp} onChange={(event) => setForm({ ...form, rnokpp: event.target.value.replace(/\D/g, '').slice(0, 10) })} placeholder="10 цифр" /></label>
      <div className="form-grid">
        <label>Група оподаткування<select value={form.group} onChange={(event) => setForm({ ...form, group: event.target.value })}><option value="2">2 група</option><option value="3">3 група</option></select></label>
        <label>Основний КВЕД<input required pattern="[0-9]{2}\.[0-9]{2}" value={form.kved} onChange={(event) => setForm({ ...form, kved: event.target.value })} placeholder="62.01" /></label>
      </div>
      <label>IBAN<input value={form.iban} onChange={(event) => setForm({ ...form, iban: event.target.value.toUpperCase() })} placeholder="UA…" autoComplete="off" /></label>
      <label>Основна валюта<select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}>{currencies.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
      <button className="button button-primary full-width"><Plus size={15} /> Додати ФОП</button>
    </form>
  </Modal>
}

export default function FopSwitcher({ placement = 'sidebar' }) {
  const {
    activeFop, fops, allowedFops, isBusiness, isAccountantView,
    profileLabel, switchFop,
  } = useFop()
  const notify = useToast()
  const [open, setOpen] = useState(false)
  const [paywallOpen, setPaywallOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const visibleFops = isAccountantView ? allowedFops : fops
  const atLimit = fops.length >= 5

  const activate = (fopId) => {
    try {
      switchFop(fopId)
      setOpen(false)
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  return <>
    <div className={`fop-switcher fop-switcher-${placement}`}>
      <button
        className="fop-switcher-trigger"
        type="button"
        aria-haspopup={isBusiness ? 'listbox' : 'dialog'}
        aria-expanded={isBusiness ? open : paywallOpen}
        aria-label={isBusiness ? `Поточний ФОП: ${profileLabel(activeFop)}, ${fops.length} з 5` : 'Перемикач ФОП доступний у тарифі Business'}
        onClick={() => isBusiness ? setOpen((value) => !value) : setPaywallOpen(true)}
      >
        <span className="fop-switcher-icon"><Building2 size={17} /></span>
        <span className="fop-switcher-copy"><b>{profileLabel(activeFop)}</b><small>{activeFop.group} група</small></span>
        {!isBusiness && <><LockKeyhole className="fop-switcher-lock" size={13} /><span className="fop-business-badge">Business</span></>}
        {isBusiness && !isAccountantView && <small className="fop-switcher-count">{fops.length}/5</small>}
        {isBusiness && <ChevronDown className={`fop-switcher-chevron ${open ? 'is-open' : ''}`} size={15} />}
      </button>
      {open && isBusiness && <div className="fop-switcher-menu" role="listbox" aria-label="Профілі ФОП">
        <div className="fop-switcher-menu-heading"><span>Профілі ФОП</span><b>{visibleFops.length} / 5</b></div>
        {visibleFops.map((fop) => <button key={fop.id} type="button" role="option" aria-selected={fop.id === activeFop.id} className="fop-switcher-option" onClick={() => activate(fop.id)}>
          <span><b>{profileLabel(fop)}</b><small>{fop.group} група · {fop.currency}</small></span>{fop.id === activeFop.id && <Check size={16} />}
        </button>)}
        {!isAccountantView && <button className="fop-switcher-add" type="button" disabled={atLimit} title={atLimit ? 'Досягнуто ліміт тарифу Business (5 ФОП)' : undefined} onClick={() => { setOpen(false); setAddOpen(true) }}><Plus size={15} /> Додати новий ФОП</button>}
        {atLimit && !isAccountantView && <small className="fop-switcher-limit">Досягнуто ліміт тарифу Business (5 ФОП)</small>}
      </div>}
    </div>
    {paywallOpen && <BusinessPaywall feature="Кілька профілів ФОП в одному акаунті" onClose={() => setPaywallOpen(false)} />}
    {addOpen && <NewFopForm onClose={() => setAddOpen(false)} />}
  </>
}
