import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock3, LockKeyhole, Plus, Users, UserPlus } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Modal, useToast } from '../components/UI'
import { formatDate, toDateInput } from '../lib/format'

const taskStatuses = [
  { value: 'todo', label: 'До виконання' },
  { value: 'in_progress', label: 'В роботі' },
  { value: 'done', label: 'Готово' },
]
const memberRoles = [
  { value: 'admin', label: 'Власник (Admin)' },
  { value: 'member', label: 'Учасник (Member)' },
  { value: 'viewer', label: 'Бухгалтер (Viewer)' },
]
const emptyTeamForm = { name: '', description: '', clientId: '' }
const emptyInviteForm = { email: '', role: 'member' }
const emptyTaskForm = { title: '', assigneeId: '', deadline: '', status: 'todo', estimatedHours: '1' }

function getPeriodRange(period) {
  const now = new Date()
  if (period === 'week') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    return { start, end }
  }
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  }
}

function entryDuration(entry) {
  if (entry.durationMs !== undefined && Number.isFinite(Number(entry.durationMs))) return Number(entry.durationMs)
  return Math.max(0, new Date(entry.end).getTime() - new Date(entry.start).getTime() - (Number(entry.pausedMs) || 0))
}

function BusinessPaywall() {
  return <section className="teams-paywall panel">
    <span className="teams-paywall-icon"><LockKeyhole size={21} /></span>
    <span className="teams-business-label">Business · 629 грн/міс</span>
    <h2>Команди та облік часу команди доступні в тарифі Business</h2>
    <ul>
      <li><Users size={16} />До 5 учасників у команді</li>
      <li><CalendarDays size={16} />Призначення завдань</li>
      <li><Clock3 size={16} />Спільний трекінг годин</li>
    </ul>
    <Link className="button button-primary" to="/pricing">Перейти на Business (629 грн/міс)</Link>
  </section>
}

function TeamCreationModal({ activeClients, teamForm, setTeamForm, onSubmit, onClose }) {
  return <Modal title="Створити команду" className="teams-modal" backdropClassName="teams-modal-backdrop" onClose={onClose}>
    <form className="teams-form" onSubmit={onSubmit}>
      <label>Назва команди<input required autoFocus maxLength={70} value={teamForm.name} onChange={(event) => setTeamForm({ ...teamForm, name: event.target.value })} placeholder="Наприклад, Продуктова команда" /></label>
      <label>Опис<textarea rows="3" maxLength={240} value={teamForm.description} onChange={(event) => setTeamForm({ ...teamForm, description: event.target.value })} placeholder="Коротко про команду та її завдання" /></label>
      <label>Клієнт / проєкт<select required value={teamForm.clientId} onChange={(event) => setTeamForm({ ...teamForm, clientId: event.target.value })}><option value="">Оберіть клієнта</option>{activeClients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button className="button button-primary full-width"><Plus size={16} /> Створити команду</button>
    </form>
  </Modal>
}

function TaskCreationModal({ team, taskForm, setTaskForm, onSubmit, onClose }) {
  return <Modal title="Нове завдання" className="teams-modal" backdropClassName="teams-modal-backdrop" onClose={onClose}>
    <form className="teams-form" onSubmit={onSubmit}>
      <label>Назва завдання<input required autoFocus maxLength={100} value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} placeholder="Наприклад, Підготувати реліз" /></label>
      <label>Відповідальний<select required value={taskForm.assigneeId || team.members[0]?.id || ''} onChange={(event) => setTaskForm({ ...taskForm, assigneeId: event.target.value })}>{team.members.map((member) => <option key={member.id} value={member.id}>{member.name} · {memberRoles.find((role) => role.value === member.role)?.label}</option>)}</select></label>
      <div className="team-task-form-grid">
        <label>Дедлайн<input required type="date" value={taskForm.deadline} onChange={(event) => setTaskForm({ ...taskForm, deadline: event.target.value })} /></label>
        <label>Оцінка, год<input required type="number" min="0.1" step="0.1" value={taskForm.estimatedHours} onChange={(event) => setTaskForm({ ...taskForm, estimatedHours: event.target.value })} /></label>
      </div>
      <label>Статус<select value={taskForm.status} onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value })}>{taskStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select></label>
      <button className="button button-primary full-width"><Plus size={16} /> Створити завдання</button>
    </form>
  </Modal>
}

export default function Teams() {
  const app = useApp()
  const notify = useToast()
  const teams = app.teams || []
  const activeClients = (app.clients || []).filter((client) => client.status === 'active')
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id || '')
  const [period, setPeriod] = useState('week')
  const [teamModal, setTeamModal] = useState(false)
  const [taskModal, setTaskModal] = useState(false)
  const [teamForm, setTeamForm] = useState(emptyTeamForm)
  const [inviteForm, setInviteForm] = useState(emptyInviteForm)
  const [taskForm, setTaskForm] = useState(emptyTaskForm)
  const team = teams.find((item) => item.id === selectedTeamId) || null
  const client = (app.clients || []).find((item) => item.id === team?.clientId)
  const range = useMemo(() => getPeriodRange(period), [period])

  useEffect(() => {
    if (!teams.some((item) => item.id === selectedTeamId)) setSelectedTeamId(teams[0]?.id || '')
  }, [teams, selectedTeamId])

  const memberHours = useMemo(() => {
    if (!team) return []
    return team.members.map((member) => {
      const entriesMs = (app.timeEntries || [])
        .filter((entry) => entry.teamId === team.id
          && entry.teamMemberId === member.id
          && new Date(entry.start) >= range.start
          && new Date(entry.start) < range.end)
        .reduce((sum, entry) => sum + entryDuration(entry), 0)
      const runningMs = app.runningTimer?.teamId === team.id
        && app.runningTimer?.teamMemberId === member.id
        && new Date(app.runningTimer.startedAt) >= range.start
        && new Date(app.runningTimer.startedAt) < range.end
        ? app.timerMs
        : 0
      return { member, hours: (entriesMs + runningMs) / 3600000 }
    })
  }, [team, app.timeEntries, app.runningTimer, app.timerMs, range])

  const createTeam = (event) => {
    event.preventDefault()
    try {
      const teamId = app.createTeam({
        name: teamForm.name.trim(),
        description: teamForm.description.trim(),
        clientId: teamForm.clientId,
      })
      setSelectedTeamId(teamId)
      setTeamForm(emptyTeamForm)
      setTeamModal(false)
      notify('Команду створено')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const inviteMember = (event) => {
    event.preventDefault()
    try {
      app.inviteTeamMember(team.id, inviteForm.email, inviteForm.role)
      setInviteForm(emptyInviteForm)
      notify('Запрошення збережено в демо-команді')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const createTask = (event) => {
    event.preventDefault()
    try {
      app.addTeamTask(team.id, {
        ...taskForm,
        title: taskForm.title.trim(),
        assigneeId: taskForm.assigneeId || team.members[0]?.id,
      })
      setTaskForm(emptyTaskForm)
      setTaskModal(false)
      notify('Завдання створено')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const updateTaskStatus = (taskId, status) => {
    try {
      app.updateTeamTaskStatus(team.id, taskId, status)
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  const startTaskTimer = (task) => {
    if (app.runningTimer) return notify('Спочатку завершіть поточний таймер', 'error')
    if (!client) return notify('До команди не прив’язано активного клієнта', 'error')
    try {
      app.updateTeamTaskStatus(team.id, task.id, 'in_progress')
      app.startTimer(client.id, `Команда · ${task.title}`, client.rate, {
        teamId: team.id,
        teamTaskId: task.id,
        teamMemberId: task.assigneeId,
      })
      notify('Таймер завдання запущено')
    } catch (error) {
      notify(error.message, 'error')
    }
  }

  if (app.profile.plan !== 'business') return <BusinessPaywall />

  if (!team) return <div className="teams-page">
    <div className="teams-page-heading">
      <div><span className="eyebrow">BUSINESS WORKSPACE</span><h2>Команди</h2><p>Керуйте спільними завданнями та обліком часу.</p></div>
      <button className="button button-primary" type="button" onClick={() => setTeamModal(true)} disabled={!activeClients.length}><Plus size={16} /> Створити команду</button>
    </div>
    {!activeClients.length && <p className="teams-inline-note">Щоб створити команду, спочатку додайте активного клієнта.</p>}
    <section className="teams-empty panel"><Users size={25} /><h3>Команд ще немає</h3><p>Створіть команду, оберіть клієнта та запросіть учасників.</p></section>
    {teamModal && <TeamCreationModal activeClients={activeClients} teamForm={teamForm} setTeamForm={setTeamForm} onSubmit={createTeam} onClose={() => setTeamModal(false)} />}
  </div>

  const memberLimitReached = team.members.length >= 5
  const hoursTotal = memberHours.reduce((sum, item) => sum + item.hours, 0)
  const invoiceMonth = toDateInput().slice(0, 7)
  return <div className="teams-page">
    <div className="teams-page-heading">
      <div><span className="eyebrow">BUSINESS WORKSPACE</span><h2>Команди</h2><p>Керуйте спільними завданнями та обліком часу.</p></div>
      <button className="button button-primary" type="button" onClick={() => setTeamModal(true)} disabled={!activeClients.length}><Plus size={16} /> Створити команду</button>
    </div>

    {teams.length > 1 && <label className="teams-picker">Команда<select value={team.id} onChange={(event) => setSelectedTeamId(event.target.value)}>{teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}

    <section className="teams-overview panel">
      <div className="teams-overview-title"><div><h3>{team.name}</h3><p>{team.description || 'Без опису'}{client ? ` · ${client.name}` : ''}</p></div><span className="team-limit-chip"><Users size={14} /> Учасники: {team.members.length} / 5</span></div>
    </section>

    <div className="teams-columns">
      <section className="teams-section panel">
        <div className="teams-section-heading"><div><h3>Учасники команди</h3><p>Запрошення зберігаються у локальному демо</p></div><UserPlus size={18} /></div>
        <form className="team-invite-form" onSubmit={inviteMember}>
          <label>Email учасника<input type="email" required value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} placeholder="name@example.com" /></label>
          <label>Роль<select value={inviteForm.role} onChange={(event) => setInviteForm({ ...inviteForm, role: event.target.value })}>{memberRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}</select></label>
          <button className="button button-secondary" disabled={memberLimitReached} title={memberLimitReached ? 'Досягнуто ліміт тарифу Business (5 осіб)' : undefined}><UserPlus size={15} /> Запросити</button>
        </form>
        {memberLimitReached && <p className="team-limit-note">Досягнуто ліміт тарифу Business (5 осіб)</p>}
        <div className="team-members">{team.members.map((member) => <article className="team-member-card" key={member.id}>
          <span className="team-member-avatar">{member.name?.[0]?.toUpperCase() || 'У'}</span>
          <div><b>{member.name}</b><small>{member.email || 'Власник команди'}</small></div>
          <span className={`team-role role-${member.role}`}>{memberRoles.find((role) => role.value === member.role)?.label || member.role}</span>
          <span className={`team-member-status ${member.status}`}>{member.status === 'invited' ? 'Запрошено' : 'Активний'}</span>
        </article>)}</div>
      </section>

      <section className="teams-section panel">
        <div className="teams-section-heading"><div><h3>Зведення годин</h3><p>{period === 'week' ? 'Поточний тиждень' : 'Поточний місяць'}</p></div><Clock3 size={18} /></div>
        <label className="team-period-select">Період<select value={period} onChange={(event) => setPeriod(event.target.value)}><option value="week">Тиждень</option><option value="month">Місяць</option></select></label>
        <div className="team-hours-list">{memberHours.map(({ member, hours }) => <div className="team-hours-row" key={member.id}><span><i />{member.name}</span><b>{hours.toFixed(1)} год</b></div>)}</div>
        <div className="team-hours-total"><span>Разом за період</span><b>{hoursTotal.toFixed(1)} год</b></div>
            <Link className="button button-primary full-width" to={client ? `/app/invoices/new?clientId=${encodeURIComponent(client.id)}&period=${invoiceMonth}&teamId=${encodeURIComponent(team.id)}` : '/app/invoices/new'}><Plus size={15} /> Виставити спільний інвойс</Link>
      </section>
    </div>

    <section className="teams-section panel teams-tasks-section">
      <div className="teams-section-heading"><div><h3>Завдання команди</h3><p>Створюйте задачі й запускайте таймер прямо з картки.</p></div><button className="button button-secondary" type="button" onClick={() => { setTaskForm({ ...emptyTaskForm, assigneeId: team.members[0]?.id || '' }); setTaskModal(true) }}><Plus size={15} /> Додати завдання</button></div>
      {team.tasks.length
        ? <div className="team-task-list">{team.tasks.map((task) => {
          const assignee = team.members.find((member) => member.id === task.assigneeId)
          const timerActive = app.runningTimer?.teamTaskId === task.id
          return <article className="team-task-card" key={task.id}>
            <div className="team-task-main"><b>{task.title}</b><small>{assignee?.name || 'Учасника не знайдено'} · Дедлайн {formatDate(task.deadline, { short: true })}</small></div>
            <span className="team-task-estimate">{Number(task.estimatedHours).toFixed(1)} год</span>
            <select className={`team-task-status status-${task.status}`} aria-label={`Статус завдання «${task.title}»`} value={task.status} onChange={(event) => updateTaskStatus(task.id, event.target.value)}>{taskStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select>
            {timerActive
              ? <Link className="button button-secondary button-small" to="/app/time"><Clock3 size={14} /> Таймер активний</Link>
              : <button className="button button-secondary button-small" type="button" disabled={Boolean(app.runningTimer) || !client} title={app.runningTimer ? 'Спочатку завершіть поточний таймер' : undefined} onClick={() => startTaskTimer(task)}><Clock3 size={14} /> Запустити таймер</button>}
          </article>
        })}</div>
        : <div className="teams-empty-inline">Завдань поки немає. Додайте перше завдання для команди.</div>}
    </section>

    {teamModal && <TeamCreationModal activeClients={activeClients} teamForm={teamForm} setTeamForm={setTeamForm} onSubmit={createTeam} onClose={() => setTeamModal(false)} />}
    {taskModal && <TaskCreationModal team={team} taskForm={taskForm} setTaskForm={setTaskForm} onSubmit={createTask} onClose={() => setTaskModal(false)} />}
  </div>
}
