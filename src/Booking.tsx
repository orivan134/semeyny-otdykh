import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import {
  addDays, availability, createBooking, isDate, nights, occupancy, quote,
  statusLabels, today, updateBooking, useStore,
} from './domain'
import type { Booking, Store } from './domain'
import './booking.css'

type Range = { start: string; end: string }
type Criteria = Range & { property: string; guests: number }
type IconName = 'arrow' | 'close' | 'left' | 'right' | 'down' | 'calendar' | 'check'

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    arrow: <path d="M3 12h17m-6-6 6 6-6 6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    left: <path d="m14 5-7 7 7 7" />,
    right: <path d="m10 5 7 7-7 7" />,
    down: <path d="m6 9 6 6 6-6" />,
    calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="1" /><path d="M7.5 3v4m9-4v4M4 10h16" /></>,
    check: <path d="m4 12 5 5L20 6" />,
  }
  return <svg className="bk-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const emptyRange = (): Range => ({ start: '', end: '' })
const emptyCriteria = (): Criteria => ({ ...emptyRange(), property: 'all', guests: 2 })
const draftKey = 'retreat-os.search-draft'
function loadDraft(): Criteria {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || 'null')
    if (saved && typeof saved.property === 'string' && Number.isInteger(saved.guests) && saved.guests >= 1 && saved.guests <= 30) {
      const current = isDate(saved.start) && saved.start >= today()
      return { property: saved.property, guests: saved.guests,
        start: current ? saved.start : '', end: current && isDate(saved.end) && saved.end > saved.start ? saved.end : '' }
    }
  } catch { /* Private browsing can still use the in-memory draft. */ }
  return emptyCriteria()
}
let homeDraft = loadDraft()
const draftListeners = new Set<() => void>()
function saveDraft(next: Criteria) {
  homeDraft = next
  try { sessionStorage.setItem(draftKey, JSON.stringify(next)) } catch { /* Keep the current tab usable. */ }
  for (const listener of draftListeners) listener()
}
function subscribeDraft(listener: () => void) {
  draftListeners.add(listener)
  return () => { draftListeners.delete(listener) }
}
const getDraft = () => homeDraft
const formatMoney = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 })
const dateShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dateLong = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekdayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const rateNames = { base: 'Будни', weekend: 'Выходной', special: 'Особая дата' }
const dateObject = (date: string) => new Date(date + 'T12:00:00Z')
const iso = (date: Date) => date.toISOString().slice(0, 10)
const short = (date: string) => dateShort.format(dateObject(date)).replace(/\.$/, '')
const full = (date: string) => dateLong.format(dateObject(date))
const money = (amount: number) => formatMoney.format(amount)
const dateSpan = (range: Range) => range.start && range.end ? short(range.start) + ' — ' + short(range.end) : 'Выберите даты'

function noun(n: number, forms: [string, string, string]) {
  const end = n % 10, lastTwo = n % 100
  const index = lastTwo >= 11 && lastTwo <= 14 ? 2 : end === 1 ? 0 : end >= 2 && end <= 4 ? 1 : 2
  return n + ' ' + forms[index]
}
const guestText = (n: number) => noun(n, ['гость', 'гостя', 'гостей'])
const nightsText = (n: number) => noun(n, ['ночь', 'ночи', 'ночей'])

function query() {
  return new URLSearchParams(location.hash.split('?')[1] || '')
}
function readCriteria(): Criteria {
  const params = query()
  const start = params.get('in'), end = params.get('out'), guests = Number(params.get('guests') || 2)
  return {
    start: start && isDate(start) ? start : '', end: end && isDate(end) ? end : '',
    property: params.get('property') || 'all',
    guests: Number.isInteger(guests) && guests >= 1 && guests <= 30 ? guests : 2,
  }
}
function searchUrl(c: Criteria) {
  return '#/search?' + new URLSearchParams({ in: c.start, out: c.end, guests: String(c.guests), property: c.property })
}
function cottageUrl(id: string, c: Criteria) {
  return '#/cottage/' + encodeURIComponent(id) + '?' + new URLSearchParams({ in: c.start, out: c.end, guests: String(c.guests), property: c.property })
}
function firstOfMonth(date: string) { return date.slice(0, 7) + '-01' }
function moveMonth(date: string, amount: number) {
  const d = dateObject(firstOfMonth(date))
  d.setUTCMonth(d.getUTCMonth() + amount)
  return iso(d)
}
function errorText(err: unknown) { return err instanceof Error ? err.message : 'Изменение не сохранено. Попробуйте ещё раз.' }

function GuestOptions() {
  return <>{Array.from({ length: 30 }, (_, i) => <option key={i + 1} value={i + 1}>{guestText(i + 1)}</option>)}</>
}
function SleepNote({ guests }: { guests: number }) {
  return guests > 10 ? <p className="bk-note">В каждом доме 10 основных спальных мест. Ещё два места можно согласовать с администратором.</p> : null
}

type CalendarProps = {
  value: Range; onChange: (range: Range) => void; store: Store; propertyId: string; guests: number; onApply?: () => void; onClear?: () => void
}
function RangeCalendar({ value, onChange, store, propertyId, guests, onApply, onClear }: CalendarProps) {
  const now = today()
  const firstActive = value.start && value.start >= now ? value.start : now
  const [month, setMonth] = useState(firstOfMonth(firstActive))
  const [activeDay, setActiveDay] = useState(firstActive)
  const [hover, setHover] = useState('')
  const [feedback, setFeedback] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const focusAfterRender = useRef(false)
  const helpId = useId()
  const pickingEnd = Boolean(value.start && !value.end)
  const activeProperties = store.properties.filter(p => p.active && (propertyId === 'all' || p.id === propertyId))
  const suitable = activeProperties.filter(p => guests <= p.capacity)
  const relevant = suitable.length ? suitable : activeProperties
  const blockType = (day: string) => {
    if (!relevant.length) return null
    const kinds = relevant.map(p => occupancy(store, p.id, day))
    return kinds.some(k => !k) ? null : kinds.every(k => k === 'blocked') ? 'blocked' : 'booked'
  }
  // The departure day itself is outside the occupied interval.
  const isExit = (day: string) => pickingEnd && day > value.start &&
    relevant.some(p => !availability(store, p.id, value.start, day, 1))

  useLayoutEffect(() => {
    if (!focusAfterRender.current) return
    focusAfterRender.current = false
    root.current?.querySelector<HTMLButtonElement>('[data-day="' + activeDay + '"]')?.focus()
  }, [activeDay, month])

  function choose(day: string) {
    setActiveDay(day)
    setHover('')
    setFeedback('')
    if (!pickingEnd || day <= value.start) {
      if (blockType(day)) { setFeedback('На эту ночь нет свободных мест. Выберите другой заезд.'); return }
      onChange({ start: day, end: '' })
      return
    }
    if (relevant.length && !relevant.some(p => !availability(store, p.id, value.start, day, 1))) {
      setFeedback(availability(store, relevant[0].id, value.start, day, 1) || 'Внутри периода есть занятые даты.')
      return
    }
    onChange({ ...value, end: day })
  }

  function navigateMonth(direction: number, animate: boolean) {
    root.current?.style.setProperty('--bk-month-x', animate ? direction * 16 + 'px' : '0px')
    const next = moveMonth(month, direction)
    setMonth(next)
    setActiveDay(next < now ? now : next)
    setHover('')
  }
  function moveFocus(e: KeyboardEvent<HTMLButtonElement>, day: string) {
    const wkday = (dateObject(day).getUTCDay() + 6) % 7
    const offset: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -7, ArrowDown: 7, Home: -wkday, End: 6 - wkday }
    let dest: string
    if (e.key in offset) dest = addDays(day, offset[e.key])
    else if (['PageUp', 'PageDown'].includes(e.key)) {
      const monthStart = moveMonth(day, e.key === 'PageDown' ? 1 : -1)
      const last = Number(addDays(moveMonth(monthStart, 1), -1).slice(-2))
      dest = addDays(monthStart, Math.min(Number(day.slice(-2)), last) - 1)
    } else return
    e.preventDefault()
    if (dest < now) dest = now
    const inView = root.current?.querySelector<HTMLButtonElement>('[data-day="' + dest + '"]')
    if (inView?.offsetParent) { setActiveDay(dest); inView.focus(); return }
    focusAfterRender.current = true
    root.current?.style.setProperty('--bk-month-x', '0px')
    setActiveDay(dest)
    setMonth(firstOfMonth(dest))
  }

  function renderMonth(first: string, index: number) {
    const count = Number(addDays(moveMonth(first, 1), -1).slice(-2))
    const before = (dateObject(first).getUTCDay() + 6) % 7
    return <section className={'bk-month bk-month-' + index} key={index + first} aria-label={monthFormat.format(dateObject(first))}>
      <h3>{monthFormat.format(dateObject(first)).replace(/\s*г\.$/, '')}</h3>
      <div className="bk-dates-grid" onMouseLeave={() => setHover('')}>
        {weekdayNames.map(d => <span className="bk-weekday" key={d}>{d}</span>)}
        {Array.from({ length: before }, (_, n) => <span aria-hidden="true" key={'empty' + n} />)}
        {Array.from({ length: count }, (_, n) => {
          const day = addDays(first, n)
          const kind = blockType(day), past = day < now
          const canLeave = Boolean(kind && isExit(day))
          const disabled = past || Boolean(kind && !canLeave)
          const edge = day === value.start || day === value.end
          const between = day > value.start && day < value.end
          const preview = pickingEnd && value.start < day && day <= hover
          const description = [full(day), day === now ? 'сегодня' : '', day === value.start ? 'дата заезда' : '', day === value.end ? 'дата выезда' : '',
            !past && kind ? (kind === 'blocked' ? 'закрыто' : 'занято') : '', canLeave ? 'доступен выезд' : ''].filter(Boolean).join(', ')
          return <button type="button" className={['bk-day', kind && !past ? 'bk-' + kind : '', edge ? 'bk-edge' : '', between ? 'bk-between' : '', preview && !disabled ? 'bk-preview' : '', canLeave ? 'bk-can-leave' : ''].join(' ')}
            key={day} data-day={day} tabIndex={activeDay === day ? 0 : -1}
            aria-label={description} aria-current={day === now ? 'date' : undefined} aria-pressed={edge || between} aria-disabled={disabled}
            onFocus={() => setActiveDay(day)} onKeyDown={e => moveFocus(e, day)}
            onMouseEnter={() => pickingEnd && setHover(day)}
            onClick={() => disabled ? setFeedback(past ? 'Эта дата уже прошла.' : 'Эта ночь занята или закрыта для заезда.') : choose(day)}>{n + 1}</button>
        })}
      </div>
    </section>
  }

  return <div className="bk-calendar" ref={root}>
    <div className="bk-calendar-controls">
      <div className="bk-range-inputs">
        <div><small>Заезд</small><strong>{value.start ? short(value.start) : 'Выберите'}</strong></div>
        <Icon name="arrow" />
        <div><small>Выезд</small><strong>{value.end ? short(value.end) : 'Выберите'}</strong></div>
      </div>
      <div className="bk-month-nav">
        <button type="button" className="bk-icon-button" aria-label="Предыдущий месяц" disabled={month <= firstOfMonth(now)} onClick={event => navigateMonth(-1, event.detail > 0)}><Icon name="left" /></button>
        <button type="button" className="bk-icon-button" aria-label="Следующий месяц" onClick={event => navigateMonth(1, event.detail > 0)}><Icon name="right" /></button>
      </div>
    </div>
    <div className="bk-months" role="group" aria-label="Календарь дат" aria-describedby={helpId}>{renderMonth(month, 1)}{renderMonth(moveMonth(month, 1), 2)}</div>
    <div className="bk-calendar-legend" aria-hidden="true"><span><i className="bk-legend-busy" />Занято</span><span><i className="bk-legend-blocked" />Закрыто</span><span><i className="bk-legend-today" />Сегодня</span></div>
    <p id={helpId} className="bk-sr">Используйте стрелки для перемещения по дням, Enter для выбора. Page Up и Page Down переключают месяцы.</p>
    <div className="bk-calendar-foot">
      <span className="bk-calendar-message" role="status">{feedback || (pickingEnd ? 'Теперь выберите день выезда' : value.end ? nightsText(nights(value.start, value.end)) : 'Выберите день заезда')}</span>
      <button type="button" className="bk-link" onClick={() => { onChange(emptyRange()); onClear?.(); setFeedback(''); setHover('') }}>Сбросить</button>
      {onApply && <button type="button" className="bk-button" onClick={() => {
        if (!value.start || !value.end) { setFeedback('Для поиска нужны даты заезда и выезда.'); return }
        onApply()
      }}>Готово <Icon name="check" /></button>}
    </div>
    {guests > 10 && onApply && <SleepNote guests={guests} />}
  </div>
}

function DateDialog({ criteria, store, onSave, onClear, onClose }: {
  criteria: Criteria; store: Store; onSave: (r: Range) => void; onClear: () => void; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Range>({ start: criteria.start, end: criteria.end })
  const titleId = useId()
  useLayoutEffect(() => {
    const el = dialog.current
    if (!el) return
    const previous = document.activeElement as HTMLElement | null
    el.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { el.close(); document.body.style.overflow = overflow; previous?.focus({ preventScroll: true }) }
  }, [])
  return <dialog ref={dialog} className="bk-dialog" aria-labelledby={titleId} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose() } }}>
    <div className="bk-dialog-inner">
      <header className="bk-dialog-heading"><h2 id={titleId}>Даты отдыха</h2><button className="bk-icon-button" aria-label="Закрыть календарь" onClick={onClose}><Icon name="close" /></button></header>
      <RangeCalendar value={draft} onChange={setDraft} store={store} propertyId={criteria.property} guests={criteria.guests} onClear={onClear} onApply={() => onSave(draft)} />
    </div>
  </dialog>
}

function SearchFields({ initial, tone, label, shareDraft = false }: { initial: Criteria; tone: 'dark' | 'light'; label?: string; shareDraft?: boolean }) {
  const store = useStore()
  const saved = useSyncExternalStore(subscribeDraft, getDraft, getDraft)
  const [localCriteria, setLocalCriteria] = useState(initial)
  const criteria = shareDraft ? saved : localCriteria
  function setCriteria(next: Criteria) {
    if (shareDraft) saveDraft(next)
    else setLocalCriteria(next)
  }
  const [calendar, setCalendar] = useState<'pick' | 'search' | null>(null)
  const search = (c: Criteria) => { saveDraft(c); location.hash = searchUrl(c) }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!criteria.start || !criteria.end || criteria.start < today() || criteria.end <= criteria.start) { setCalendar('search'); return }
    search(criteria)
  }
  return <>
    <form className={'bk-search bk-search-' + tone} aria-label={label || (tone === 'dark' ? 'Быстрый поиск коттеджей' : 'Поиск свободных коттеджей')} onSubmit={submit}>
      <label className="bk-field"><span className="bk-field-label">Коттедж</span><span className="bk-select-wrap">
        <select value={criteria.property} onChange={e => setCriteria({ ...criteria, property: e.target.value })}><option value="all">Все коттеджи</option>{store.properties.filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><Icon name="down" />
      </span></label>
      <button className="bk-field bk-date-trigger" type="button" aria-haspopup="dialog" aria-expanded={Boolean(calendar)} onClick={() => setCalendar('pick')}>
        <span className="bk-field-label">Даты отдыха</span>
        <span className="bk-trigger-value">
          {criteria.start && criteria.end
            ? <span><span className="bk-date-part">{short(criteria.start)}</span>{' '}<span className="bk-date-part">— {short(criteria.end)}</span></span>
            : <span>Выберите даты</span>}
          <Icon name="calendar" />
        </span>
      </button>
      <label className="bk-field"><span className="bk-field-label">Гости</span><span className="bk-select-wrap">
        <select value={criteria.guests} onChange={e => setCriteria({ ...criteria, guests: Number(e.target.value) })}><GuestOptions /></select><Icon name="down" />
      </span></label>
      <button className="bk-search-submit" type="submit">Найти свободные <Icon name="arrow" /></button>
    </form>
    {calendar && <DateDialog criteria={criteria} store={store} onClose={() => setCalendar(null)} onClear={() => setCriteria({ ...criteria, ...emptyRange() })} onSave={r => {
      const next = { ...criteria, ...r }
      setCriteria(next); setCalendar(null)
      if (calendar === 'search') search(next)
    }} />}
  </>
}

export function SearchBar({ tone = 'dark', label }: { tone?: 'dark' | 'light'; label?: string }) {
  return <SearchFields initial={homeDraft} shareDraft tone={tone} label={label} />
}

export function Results() {
  const store = useStore()
  const [hash, setHash] = useState(() => location.hash)
  useEffect(() => {
    const change = () => setHash(location.hash)
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const c = readCriteria()
  const ready = c.start >= today() && c.end > c.start
  const properties = store.properties.filter(p => p.active && (c.property === 'all' || c.property === p.id))
  const available = ready ? properties.filter(p => !availability(store, p.id, c.start, c.end, c.guests)) : []
  return <div className="bk-results bk-surface">
    <div className="bk-page-width">
      <a href="#/" className="bk-back">← На главную</a>
      <h1>Свободные коттеджи</h1>
      <SearchFields key={hash} initial={c} tone="light" />
      <div className="bk-results-status" role="status">{ready ? dateSpan(c) + ' · ' + nightsText(nights(c.start, c.end)) + ' · ' + guestText(c.guests) : 'Выберите даты заезда и выезда.'}</div>
      <SleepNote guests={c.guests} />
      {ready && (available.length ? <div className="bk-result-list">{available.map(p => {
        const price = quote(store, p.id, c.start, c.end)
        return <article className="bk-result" key={p.id}>
          {p.images[0] && <figure className="bk-result-photo"><a href={cottageUrl(p.id, c)} tabIndex={-1} aria-hidden="true"><img src={p.images[0]} alt="" width="1672" height="941" loading="eager" decoding="sync" /></a><figcaption>Демо-изображение</figcaption></figure>}
          <div className="bk-result-main"><span className="bk-available">Свободен</span><h2><a href={cottageUrl(p.id, c)}>{p.name}</a></h2><p><span>{p.area} м²</span> <span>до {p.capacity} гостей</span> <span>{p.sleepingPlaces} спальных мест</span></p></div>
          <div className="bk-result-price"><strong>{money(price.total)}</strong><small>за {nightsText(nights(c.start, c.end))}</small></div>
          <a className="bk-button" href={cottageUrl(p.id, c)}>Выбрать коттедж <Icon name="arrow" /></a>
        </article>
      })}</div> : <div className="bk-empty"><h2>{c.guests > Math.max(0, ...properties.map(p => p.capacity)) ? 'Для такой компании нет подходящего дома' : 'На эти даты нет свободных коттеджей'}</h2><p>Измените даты, число гостей или выбор коттеджа в строке поиска.</p></div>)}
      <p className="bk-fineprint">Доступность и посуточный расчёт демонстрационные. Окончательные условия аренды согласуются с администратором.</p>
    </div>
  </div>
}

function Receipt({ booking, propertyName, onAgain }: { booking: Booking; propertyName: string; onAgain: () => void }) {
  const [tick, setTick] = useState(Date.now())
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const hold = booking.status === 'new' || booking.status === 'pending'
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    if (!hold || !booking.reservationExpiresAt) return
    const timer = window.setInterval(() => setTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [hold, booking.reservationExpiresAt])
  const remaining = Math.max(0, Math.ceil(((booking.reservationExpiresAt ? Date.parse(booking.reservationExpiresAt) : tick) - tick) / 1000))
  async function cancel() {
    setBusy(true); setError('')
    try { await updateBooking(booking.id, { status: 'cancelled' }); setConfirmCancel(false) }
    catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <div className="bk-receipt">
    <span className="bk-receipt-sign"><Icon name="check" /></span>
    <h2 tabIndex={-1} ref={title}>{hold ? 'Заявка создана' : statusLabels[booking.status]}</h2>
    <p>{propertyName} · {dateSpan({ start: booking.checkIn, end: booking.checkOut })} · {guestText(booking.guestsCount)}</p>
    <dl><div><dt>Номер заявки</dt><dd>{booking.id}</dd></div><div><dt>Статус</dt><dd>{statusLabels[booking.status]}</dd></div><div><dt>Сумма заявки</dt><dd>{money(booking.price)}</dd></div>
      {hold && booking.reservationExpiresAt && <div><dt>До окончания резерва</dt><dd role="timer">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</dd></div>}
    </dl>
    <p className="bk-note">{hold ? 'Даты временно зарезервированы до подтверждения в демонстрационной админке.' : booking.status === 'expired' || booking.status === 'cancelled' ? 'Резерв снят. Можно снова проверить доступность коттеджа.' : 'Статус обновлён в этом браузере.'}</p>
    <p className="bk-fineprint">Тестовая заявка сохранена в этом браузере. Владелец комплекса её не получает. Оплата не проводится.</p>
    <div className="bk-receipt-actions">
      <a className="bk-link" href="#/">На главную</a>
      {hold ? confirmCancel ? <><button type="button" className="bk-link" disabled={busy} onClick={cancel}>Да, отменить резерв</button><button type="button" className="bk-link" onClick={() => setConfirmCancel(false)}>Оставить резерв</button></> : <button type="button" className="bk-link" onClick={() => setConfirmCancel(true)}>Отменить резерв</button>
        : <button className="bk-link" type="button" onClick={onAgain}>Выбрать даты</button>}
    </div>
    {error && <p className="bk-error" role="alert">{error}</p>}
  </div>
}

function BookingForm({ id, range, guests, onCreated }: { id: string; range: Range; guests: number; onCreated: (b: Booking) => void }) {
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting.current) return
    const fd = new FormData(e.currentTarget)
    submitting.current = true; setBusy(true); setError('')
    try {
      const b = await createBooking({
        propertyId: id, guestName: String(fd.get('guestName')), phone: String(fd.get('phone')),
        comment: String(fd.get('comment') || '').trim(), guestsCount: guests, checkIn: range.start, checkOut: range.end,
      })
      onCreated(b)
    } catch (err) { setError(errorText(err)) } finally { submitting.current = false; setBusy(false) }
  }
  return <form className="bk-application" onSubmit={submit}>
    <h3 ref={heading} tabIndex={-1}>Заявка на бронирование</h3>
    <p>Используйте тестовые контакты. Заявка сохранится только в этом браузере, без оплаты и отправки владельцу.</p>
    <label>Тестовое имя<select name="guestName" defaultValue="Гость Демо"><option>Гость Демо</option><option>Тестовая семья</option><option>Гости выходного дня</option></select></label>
    <label>Тестовый телефон<input name="phone" type="tel" inputMode="tel" defaultValue="0000000000" required pattern="0{10,11}" title="Введите только нули, 10 или 11 цифр" autoComplete="off" /></label>
    <label>Комментарий <span>(по желанию)</span><textarea name="comment" rows={2} maxLength={500} placeholder="Пожелания к тестовой заявке" /></label>
    <button className="bk-button" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Создать тестовую заявку'} <Icon name="arrow" /></button>
    {error && <p className="bk-error" role="alert">{error}</p>}
  </form>
}

function PropertyBookingBody({ id }: { id: string }) {
  const store = useStore()
  const prop = store.properties.find(p => p.id === id)
  const c = query().has('in') || query().has('guests') ? readCriteria() : homeDraft
  const [range, setRange] = useState<Range>({ start: c.start, end: c.end })
  const [guests, setGuests] = useState(c.guests)
  const [form, setForm] = useState(false)
  const [receiptId, setReceiptId] = useState(query().get('request') || '')
  const [hint, setHint] = useState('')
  const calendarEl = useRef<HTMLDivElement>(null)
  const receiptEl = useRef<HTMLDivElement>(null)
  const receipt = store.bookings.find(b => b.id === receiptId && b.propertyId === id)
  const ready = Boolean(range.start && range.end)
  const reason = ready ? availability(store, id, range.start, range.end, guests) : null
  const estimate = ready && !reason ? quote(store, id, range.start, range.end) : null
  if (!prop) return null

  function setReceipt(idToSave: string) {
    const path = location.hash.split('?')[0], params = query()
    if (idToSave) {
      params.set('request', idToSave); params.set('in', range.start); params.set('out', range.end); params.set('guests', String(guests))
    } else params.delete('request')
    history.replaceState(null, '', path + (params.size ? '?' + params : ''))
    setReceiptId(idToSave)
    if (idToSave) requestAnimationFrame(() => receiptEl.current?.scrollIntoView({ block: 'center', behavior: 'instant' }))
  }
  function openForm() {
    if (!ready) {
      setHint('Сначала выберите даты заезда и выезда в календаре.')
      calendarEl.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
      calendarEl.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true })
      return
    }
    setHint(''); setForm(true)
  }
  return <section id="property-booking" className="bk-property bk-surface">
    <div className="bk-page-width">
      {receipt ? <div ref={receiptEl}><Receipt booking={receipt} propertyName={prop.name} onAgain={() => { setReceipt(''); setForm(false); setRange(emptyRange()) }} /></div> : <>
        <div className="bk-property-intro"><h2>Даты и стоимость</h2><p>{prop.name} · до {prop.capacity} гостей</p></div>
        <div className="bk-property-grid">
          <div ref={calendarEl} className="bk-inline-calendar">
            <RangeCalendar value={range} onChange={r => { setRange(r); setForm(false); setHint('') }} store={store} propertyId={id} guests={guests} />
            <p className="bk-fineprint">Демонстрационные условия: заезд с {store.settings.checkInTime}, выезд до {store.settings.checkOutTime}. Минимальный срок — {nightsText(store.settings.minimumNights)}.</p>
          </div>
          <div className="bk-summary">
            <label className="bk-guests">Количество гостей<select value={guests} onChange={e => { setGuests(Number(e.target.value)); setHint(''); setForm(false) }}><GuestOptions /></select></label>
            <SleepNote guests={guests} />
            <div className="bk-estimate" aria-live="polite">
              <span>Предварительная стоимость</span>
              <strong key={estimate?.total ?? '-'}>{estimate ? money(estimate.total) : '—'}</strong>
              <small>{estimate ? 'за ' + nightsText(estimate.lines.length) : 'По выбранным датам'}</small>
            </div>
            {estimate && <details className="bk-breakdown"><summary>Расчёт по ночам</summary><ul>{estimate.lines.map(line => <li key={line.date}><span>{short(line.date)} <small>· {rateNames[line.type]}</small></span><b>{money(line.price)}</b></li>)}</ul></details>}
            {reason ? <p className="bk-error" role="status">{reason}</p> : form && estimate
              ? <BookingForm id={id} range={range} guests={guests} onCreated={b => setReceipt(b.id)} />
              : <button type="button" className="bk-button" onClick={openForm}>Перейти к заявке <Icon name="arrow" /></button>}
            <p className="bk-note" role="status">{hint}</p>
            <p className="bk-fineprint">Доступность и тарифы демонстрационные. Итоговые условия аренды уточняются у администратора.</p>
          </div>
        </div>
      </>}
    </div>
  </section>
}

export function PropertyBooking({ id }: { id: string }) {
  return <PropertyBookingBody key={id + ':' + (query().get('in') || '') + ':' + (query().get('out') || '')} id={id} />
}
