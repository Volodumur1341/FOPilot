import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Pause, Play, Plus, Square, TimerReset } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useCurrency } from '../context/CurrencyContext'
import { Badge, EmptyState, Modal, StatCard, useToast } from '../components/UI'
import { formatDate, formatDuration, toDateInput } from '../lib/format'

const hours = Array.from({ length: 14 }, (_, index) => index + 7)
const entryDuration = (entry) => Number.isFinite(Number(entry.durationMs)) && entry.durationMs !== undefined
  ? Number(entry.durationMs)
  : Math.max(0, new Date(entry.end).getTime() - new Date(entry.start).getTime() - (Number(entry.pausedMs) || 0))
const localKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const mondayOf = (date) => {
  const monday = new Date(date)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7)
  return monday
}
const defaultManualEntry = () => ({ date: toDateInput(), clientId: '', title: '', startTime: '09:00', endTime: '10:00' })

export default function TimeTracker() {
  const app = useApp()
  const notify = useToast()
  const navigate = useNavigate()
  const activeClients = app.clients.filter((client) => client.status === 'active')
  const [clientId, setClientId] = useState(activeClients[0]?.id || '')
  const [title, setTitle] = useState('')
  const [onlyUninvoiced, setOnlyUninvoiced] = useState(false)
  const [weekOffset, setWeekOffset] = useState(0)
  const [calendarMode, setCalendarMode] = useState('day')
  const [selectedDayIndex, setSelectedDayIndex] = useState(() => (new Date().getDay() + 6) % 7)
  const [manualOpen, setManualOpen] = useState(false)
  const [manual, setManual] = useState(defaultManualEntry())
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()))
  const displayedWeek = useMemo(() => {
    const date = new Date(weekStart)
    date.setDate(date.getDate() + weekOffset * 7)
    return date
  }, [weekStart, weekOffset])
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(displayedWeek)
    date.setDate(date.getDate() + index)
    return date
  }), [displayedWeek])
  const weekKeys = new Set(days.map(localKey))
  const weekEntries = app.timeEntries.filter((entry) => weekKeys.has(localKey(new Date(entry.start))))
  const selectedDay = days[selectedDayIndex]
  const selectedDayEntries = selectedDay ? weekEntries
    .filter((entry) => localKey(new Date(entry.start)) === localKey(selectedDay))
    .sort((a, b) => a.start.localeCompare(b.start)) : []
  const sortedWeekEntries = [...weekEntries].sort((a, b) => a.start.localeCompare(b.start))
  const completedThisWeek = weekEntries.reduce((sum, entry) => sum + entryDuration(entry), 0)
  const isCurrentWeek = weekOffset === 0
  const totalMs = completedThisWeek + (isCurrentWeek ? app.timerMs : 0)
  const weekHours = totalMs / 3600000
  const potentialEntries = [...weekEntries, ...(isCurrentWeek && app.runningTimer ? [{
    id: 'running-timer',
    clientId: app.runningTimer.clientId,
    rate: app.runningTimer.rate,
    currency: app.clients.find((client) => client.id === app.runningTimer.clientId)?.currency || 'USD',
    durationMs: app.timerMs,
  }] : [])]
  const { formatDisplayMoney, formatDisplayTotals } = useCurrency()
  const potential = formatDisplayTotals(potentialEntries.map((entry) => ({
    ...entry,
    currency: app.clients.find((client) => client.id === entry.clientId)?.currency || 'USD',
  })), (entry) => entryDuration(entry) / 3600000 * Number(entry.rate || 0))
  const uninvoiced = weekEntries.filter((entry) => !entry.invoiced)
  const uninvoicedByClient = activeClients.map((client) => ({
    client,
    entries: uninvoiced.filter((entry) => entry.clientId === client.id),
  })).filter((group) => group.entries.length)
  const visibleEntries = useMemo(() => [...app.timeEntries]
    .filter((entry) => !onlyUninvoiced || !entry.invoiced)
    .sort((a, b) => b.start.localeCompare(a.start)), [app.timeEntries, onlyUninvoiced])
  const begin = (event) => {
    event.preventDefault()
    const client = activeClients.find((item) => item.id === clientId)
    if (!client || !title.trim()) return notify('Оберіть клієнта та введіть опис роботи', 'error')
    app.startTimer(client.id, title.trim(), client.rate)
    notify('Таймер запущено')
  }
  const finish = () => {
    app.stopTimer()
    setTitle('')
    notify('Робочу сесію збережено')
  }
  const saveManual = (event) => {
    event.preventDefault()
    const start = new Date(`${manual.date}T${manual.startTime}`)
    const end = new Date(`${manual.date}T${manual.endTime}`)
    const client = activeClients.find((item) => item.id === manual.clientId)
    if (!client || !manual.title.trim()) return notify('Оберіть клієнта та введіть опис', 'error')
    if (end <= start) return notify('Час завершення має бути пізніше за початок', 'error')
    app.addTimeEntry({
      clientId: client.id,
      title: manual.title.trim(),
      rate: client.rate,
      start: start.toISOString(),
      end: end.toISOString(),
      durationMs: end.getTime() - start.getTime(),
    })
    setManualOpen(false)
    setManual(defaultManualEntry())
    notify('Запис часу додано')
  }
  const makeInvoice = (clientId) => {
    const month = `${displayedWeek.getFullYear()}-${String(displayedWeek.getMonth() + 1).padStart(2, '0')}`
    navigate(`/app/invoices/new?clientId=${encodeURIComponent(clientId)}&period=${month}`)
  }
  const monthLabel = (date) => new Intl.DateTimeFormat('uk-UA', { month: 'long', year: 'numeric' }).format(date)

  return <div className="time-page">
    <MobileWeekView
      days={days}
      selectedDayIndex={selectedDayIndex}
      setSelectedDayIndex={setSelectedDayIndex}
      selectedDay={selectedDay}
      calendarMode={calendarMode}
      setCalendarMode={setCalendarMode}
      setWeekOffset={setWeekOffset}
      entries={calendarMode === 'day' ? selectedDayEntries : sortedWeekEntries}
      clients={app.clients}
      onAdd={() => { setManual(defaultManualEntry()); setManualOpen(true) }}
    />
    <section className={`timer-panel ${app.runningTimer ? 'timer-running' : ''}`}><div className="timer-panel-title"><span className={`timer-status-dot ${app.runningTimer && !app.runningTimer.pausedAt ? 'pulse' : ''}`} />{app.runningTimer ? (app.runningTimer.pausedAt ? 'ТАЙМЕР НА ПАУЗІ' : 'ТАЙМЕР ЗАПУЩЕНО') : 'ГОТОВІ ДО РОБОТИ?'}</div><div className="timer-clock">{formatDuration(app.timerMs)}<span>:{String(Math.floor((app.timerMs % 60000) / 1000)).padStart(2, '0')}</span></div>{app.runningTimer ? <><div className="running-task"><b>{app.runningTimer.title}</b><span>{app.clients.find((client) => client.id === app.runningTimer.clientId)?.name}</span></div><div className="running-controls"><button className="button button-secondary" onClick={() => app.runningTimer.pausedAt ? app.resumeTimer() : app.pauseTimer()}>{app.runningTimer.pausedAt ? <Play size={15} /> : <Pause size={15} />}{app.runningTimer.pausedAt ? 'Продовжити' : 'Пауза'}</button><button className="button button-danger" onClick={finish}><Square size={15} fill="currentColor" /> Завершити сесію</button></div></> : <form className="timer-form" onSubmit={begin}><label><span>Клієнт</span><select required value={clientId} onChange={(e) => setClientId(e.target.value)}><option value="">Оберіть клієнта</option>{activeClients.map((client) => <option key={client.id} value={client.id}>{client.name} · {formatDisplayMoney(client.rate, client.currency)}/год</option>)}</select></label><label><span>Над чим працюєте?</span><input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Наприклад, розробка API" /></label><button className="button button-primary"><Play size={16} fill="currentColor" /> Почати</button></form>}</section>

    <div className="stats-grid time-stats"><StatCard label="Години цього тижня" value={`${weekHours.toFixed(1)} год`} detail={`Прогрес до норми 40 год · ${Math.min(100, weekHours / 40 * 100).toFixed(0)}%`} icon={Clock3} tone="indigo" /><StatCard label="Потенційний заробіток" value={potential} detail="За записаними годинами цього тижня" icon={TimerReset} tone="green" /><StatCard label="Неінвойсований час" value={`${(uninvoiced.reduce((sum, entry) => sum + entryDuration(entry), 0) / 3600000).toFixed(1)} год`} detail={`${uninvoiced.length} записів за тиждень`} icon={Square} tone="amber" /></div>

    <section className="panel week-calendar"><div className="panel-heading"><div><h3>Тижневий календар</h3><p>{formatDate(localKey(displayedWeek), { short: true })} — {formatDate(localKey(days[6]), { short: true })}</p></div><div className="calendar-controls"><button className="button button-secondary button-small" onClick={() => setWeekOffset((offset) => offset - 1)}><ChevronLeft size={15} /> Попередній</button><button className="button button-secondary button-small" onClick={() => setWeekOffset((offset) => offset + 1)}>Наступний <ChevronRight size={15} /></button><button className="button button-primary button-small" onClick={() => { setManual(defaultManualEntry()); setManualOpen(true) }}><Plus size={15} /> Додати запис</button></div></div><div className="calendar-scroll"><div className="calendar-grid"><div className="calendar-day-head calendar-time-head" /><div className="calendar-day-headers">{days.map((day) => <div key={localKey(day)}><b>{new Intl.DateTimeFormat('uk-UA', { weekday: 'short' }).format(day)}</b><span>{day.getDate()}</span></div>)}</div><div className="calendar-hour-labels">{hours.map((hour) => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}</div><div className="calendar-days">{days.map((day) => {
      const entries = weekEntries.filter((entry) => localKey(new Date(entry.start)) === localKey(day))
      return <div className="calendar-day" key={localKey(day)}>{entries.map((entry) => {
        const start = new Date(entry.start)
        const end = new Date(entry.end)
        const startMinutes = start.getHours() * 60 + start.getMinutes()
        const duration = entryDuration(entry) / 60000
        const top = Math.max(0, ((startMinutes - 7 * 60) / 60) * 42)
        const height = Math.max(22, (duration / 60) * 42)
        const client = app.clients.find((item) => item.id === entry.clientId)
        return <article className={`calendar-entry ${entry.invoiced ? 'calendar-entry-invoiced' : ''}`} key={entry.id} style={{ top: `${top}px`, height: `${height}px` }} title={`${entry.title} · ${client?.name || ''}`}>
          <b>{entry.title}</b><span>{start.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}–{end.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}</span><small>{client?.name}</small>
        </article>
      })}</div>
    })}</div></div></div><div className="calendar-legend"><span><i /> Неінвойсовано</span><span><i /> В інвойсі</span><span>{monthLabel(displayedWeek)}</span></div></section>

    <section className="panel unbilled-panel"><div className="panel-heading"><div><h3>Неінвойсовані години</h3><p>Згруповано за клієнтами для швидкого виставлення рахунку</p></div></div>{uninvoicedByClient.length ? <div className="unbilled-list">{uninvoicedByClient.map(({ client, entries }) => {
      const duration = entries.reduce((sum, entry) => sum + entryDuration(entry), 0)
      return <div className="unbilled-row" key={client.id}><div><b>{client.name}</b><small>{entries.length} записів · {(duration / 3600000).toFixed(2)} год</small></div><strong>{formatDisplayMoney(duration / 3600000 * client.rate, client.currency)}</strong><button className="button button-secondary button-small" onClick={() => makeInvoice(client.id)}>Створити інвойс</button></div>
    })}</div> : <div className="empty-inline">За цей тиждень немає неінвойсованих записів.</div>}</section>

    <section className="panel table-panel"><div className="panel-heading"><div><h3>Усі записи часу</h3><p>Історія ваших робочих сесій</p></div><button className={`button ${onlyUninvoiced ? 'button-primary' : 'button-secondary'}`} onClick={() => setOnlyUninvoiced(!onlyUninvoiced)}>{onlyUninvoiced ? 'Показати всі' : 'Без інвойсу'}</button></div>{visibleEntries.length ? <div className="table-scroll"><table><thead><tr><th>Опис</th><th>Клієнт</th><th>Дата</th><th>Тривалість</th><th>Сума</th><th>Статус</th></tr></thead><tbody>{visibleEntries.map((entry) => { const duration = entryDuration(entry); const client = app.clients.find((item) => item.id === entry.clientId); return <tr key={entry.id}><td data-label="Опис"><b>{entry.title}</b></td><td data-label="Клієнт">{client?.name || '—'}</td><td data-label="Дата">{formatDate(entry.start, { short: true })}</td><td data-label="Тривалість">{(duration / 3600000).toFixed(2)} год</td><td data-label="Сума" className="table-amount">{formatDisplayMoney(duration / 3600000 * Number(entry.rate || 0), client?.currency || 'USD')}</td><td data-label="Статус"><Badge tone={entry.invoiced ? 'green' : 'amber'}>{entry.invoiced ? 'В інвойсі' : 'Не виставлено'}</Badge></td></tr> })}</tbody></table></div> : <EmptyState title="Записів часу поки немає" description="Запустіть таймер або додайте запис вручну." />}</section>

    {manualOpen && <Modal title="Додати запис часу" onClose={() => setManualOpen(false)}><form className="modal-form" onSubmit={saveManual}><label>Клієнт<select required value={manual.clientId} onChange={(e) => setManual({ ...manual, clientId: e.target.value })}><option value="">Оберіть клієнта</option>{activeClients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label>Опис<input required value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} /></label><label>Дата<input type="date" required value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} /></label><div className="form-grid"><label>Початок<input type="time" required value={manual.startTime} onChange={(e) => setManual({ ...manual, startTime: e.target.value })} /></label><label>Завершення<input type="time" required value={manual.endTime} onChange={(e) => setManual({ ...manual, endTime: e.target.value })} /></label></div><button className="button button-primary full-width"><Plus size={15} /> Зберегти запис</button></form></Modal>}
  </div>
}

function MobileWeekView({ days, selectedDayIndex, setSelectedDayIndex, selectedDay, calendarMode, setCalendarMode, setWeekOffset, entries, clients, onAdd }) {
  const { formatDisplayMoney } = useCurrency()
  return <section className="panel mobile-week-view">
    <div className="panel-heading">
      <div><h3>Час за тиждень</h3><p>{calendarMode === 'day' && selectedDay ? formatDate(localKey(selectedDay), { short: true }) : 'Усі записи за вибраний тиждень'}</p></div>
      <div className="mobile-week-mode" role="group" aria-label="Вигляд записів часу">
        <button type="button" className={calendarMode === 'day' ? 'active' : ''} aria-pressed={calendarMode === 'day'} onClick={() => setCalendarMode('day')}>День</button>
        <button type="button" className={calendarMode === 'list' ? 'active' : ''} aria-pressed={calendarMode === 'list'} onClick={() => setCalendarMode('list')}>Список</button>
      </div>
    </div>
    <div className="mobile-week-actions">
      <button type="button" className="button button-secondary button-small" onClick={() => setWeekOffset((offset) => offset - 1)}><ChevronLeft size={16} /> Попередній</button>
      <button type="button" className="button button-secondary button-small" onClick={() => setWeekOffset((offset) => offset + 1)}>Наступний <ChevronRight size={16} /></button>
      <button type="button" className="button button-primary button-small" onClick={onAdd}><Plus size={15} /> Додати запис</button>
    </div>
    {calendarMode === 'day' && <div className="mobile-day-strip">{days.map((day, index) => <button type="button" key={localKey(day)} className={selectedDayIndex === index ? 'active' : ''} aria-pressed={selectedDayIndex === index} onClick={() => setSelectedDayIndex(index)}><span>{new Intl.DateTimeFormat('uk-UA', { weekday: 'short' }).format(day)}</span><b>{day.getDate()}</b></button>)}</div>}
    <div className="mobile-time-entry-list">{entries.length ? entries.map((entry) => {
      const client = clients.find((item) => item.id === entry.clientId)
      const start = new Date(entry.start)
      const end = new Date(entry.end)
      const duration = entryDuration(entry)
      return <article className="mobile-time-entry" key={entry.id}><div><b>{entry.title}</b><span>{client?.name || '—'}{calendarMode === 'list' ? ` · ${formatDate(entry.start, { short: true })}` : ''}</span><small>{start.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}–{end.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })} · {(duration / 3600000).toFixed(2)} год</small></div><div><strong>{formatDisplayMoney(duration / 3600000 * Number(entry.rate || 0), client?.currency || 'USD')}</strong><Badge tone={entry.invoiced ? 'green' : 'amber'}>{entry.invoiced ? 'В інвойсі' : 'Не виставлено'}</Badge></div></article>
    }) : <p className="empty-inline">На цей період записів немає.</p>}</div>
  </section>
}
