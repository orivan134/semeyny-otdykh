import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import {
  useStore,
  today,
  addDays,
  nights,
  quote,
  availability,
  statusLabels,
  transitions,
  createBooking,
  updateBooking,
  addBlock,
  removeBlock,
  setPropertyActive,
  updateRates,
  addSpecialRate,
  removeSpecialRate,
  updateSettings,
  resetDemo,
} from './domain'
import './admin.css'

type Store = ReturnType<typeof useStore>
type Booking = Store['bookings'][number]
type Property = Store['properties'][number]
type Block = Store['blocks'][number]
type Status = Booking['status']
type Drawer =
  | { kind: 'booking' | 'edit' | 'block-info'; id: string }
  | { kind: 'create' | 'block'; propertyId?: string; start?: string }
type Open = (value: Drawer) => void
type Notify = (message: string) => void
type View = 'calendar' | 'bookings' | 'properties' | 'rates' | 'settings'

const navigation: Record<View, string> = {
  calendar: 'Календарь',
  bookings: 'Бронирования',
  properties: 'Объекты',
  rates: 'Тарифы',
  settings: 'Настройки',
}
const titles: Record<View, string> = { ...navigation, calendar: 'Календарь бронирований' }
const sources = ['Телефон', 'ВКонтакте', 'Telegram', 'Личное обращение', 'Сайт', 'Другое']
const reasons = ['Техническое обслуживание', 'Уборка', 'Ремонт', 'Личные обстоятельства', 'Другое']
const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const activeStatuses: Status[] = ['new', 'pending', 'confirmed', 'checked-in']
const rateNames = { base: 'Базовый', weekend: 'Выходной', special: 'Особый' }
const moneyFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})
const money = (value: number) => moneyFormatter.format(value)
const localDate = (iso: string) => new Date(iso + 'T12:00:00Z')
const dateLabel = (iso: string, full = false) =>
  localDate(iso).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: full ? 'long' : 'short',
    timeZone: 'UTC',
  })
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Yekaterinburg',
  })
const sharesPeriod = (a: string, b: string, c: string, d: string) => a < d && c < b
const propertyName = (store: Store, id: string) => store.properties.find((p) => p.id === id)?.name ?? id

const paths = {
  calendar: 'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h2 M14 14h2 M8 17h2',
  bookings: 'M6 4h12v17l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
  properties: 'M3 19 12 4l9 15z M8 19l4-7 4 7',
  rates: 'M3 6v6l8 8 9-9-8-8H6z M8 8h.1',
  settings: 'M4 6h7 M15 6h5 M4 12h2 M10 12h10 M4 18h10 M18 18h2 M11 4v4 M7 10v4 M15 16v4',
  external: 'M5 19 19 5 M7 5h12v12',
  previous: 'm14 5-7 7 7 7',
  next: 'm10 5 7 7-7 7',
  plus: 'M12 5v14 M5 12h14',
  close: 'm6 6 12 12 M18 6 6 18',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  lock: 'M5 11h14v10H5z M8 11V8a4 4 0 1 1 8 0v3',
  check: 'm4 12 5 5L20 6',
  people:
    'M4 20v-2a5 5 0 0 1 10 0v2 M16 12a5 5 0 0 1 4 5v3 M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M15 4a3 3 0 0 1 0 6',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M15 15l6 6',
  site: 'M3 6h18v13H3z M3 10h18',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
} as const
function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
function StatusTag({ status }: { status: Status }) {
  return (
    <span className={'ros-status st-' + status}>
      <i />
      {statusLabels[status]}
    </span>
  )
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="ros-field">
      <span>{label}</span>
      {children}
    </label>
  )
}
function PropertiesOptions({ store }: { store: Store }) {
  return (
    <>
      {store.properties.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </>
  )
}
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const run = async (action: () => Promise<unknown>, done: () => void) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      done()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Изменения не сохранены. Повторите попытку.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, error, run }
}
function ErrorText({ text }: { text: string }) {
  return text ? (
    <p className="ros-error" role="alert">
      {text}
    </p>
  ) : null
}
function openView(): View {
  const key = location.hash.split('/')[2]?.split('?')[0] ?? 'calendar'
  return Object.prototype.hasOwnProperty.call(navigation, key) ? (key as View) : 'calendar'
}

export default function Admin() {
  const store = useStore()
  const [view, setView] = useState<View>(openView)
  const [menu, setMenu] = useState(false)
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [toast, setToast] = useState('')
  const [fresh, setFresh] = useState('')
  const [period, setPeriod] = useState(today)
  const newCount = store.bookings.filter((b) => b.status === 'new').length
  useEffect(() => {
    const change = () => {
      setView(openView())
      setMenu(false)
      setDrawer(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])
  const openBooking = (b: Booking) => {
    setFresh(b.id)
    setPeriod(b.checkIn)
    setDrawer({ kind: 'booking', id: b.id })
  }
  return (
    <div className="ros">
      <a
        className="ros-skip"
        href="#ros-main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('ros-main')?.focus()
        }}
      >
        К содержанию
      </a>
      <aside className="ros-sidebar">
        <div className="ros-brand-row">
          <a className="ros-brand" href="#/admin" aria-label="RETREAT OS — календарь">
            <svg width="35" height="35" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <rect width="36" height="36" rx="8" fill="#28483d" />
              <path
                d="m6 25 10-17 10 17 M11 25l10-17 10 17 M9 25h19"
                stroke="#f6f7ee"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
            </svg>
            <span>
              RETREAT <em>OS</em>
            </span>
          </a>
          <button
            type="button"
            className="ros-icon ros-menu"
            aria-label={menu ? 'Закрыть меню' : 'Открыть меню'}
            aria-controls="ros-nav"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Icon name={menu ? 'close' : 'menu'} />
          </button>
        </div>
        <nav id="ros-nav" className={menu ? 'is-open' : ''} aria-label="Управление комплексом">
          {Object.entries(navigation).map(([key, label]) => (
            <a
              key={key}
              href={key === 'calendar' ? '#/admin' : '#/admin/' + key}
              aria-current={key === view ? 'page' : undefined}
              onClick={() => setMenu(false)}
            >
              <Icon name={key as View} />
              <span>{label}</span>
              {key === 'bookings' && newCount > 0 && (
                <small aria-label={newCount + ' новых заявок'}>{newCount}</small>
              )}
            </a>
          ))}
        </nav>
        <div className={'ros-profile' + (menu ? ' is-open' : '')}>
          <a href="#/">
            <Icon name="site" />
            Открыть сайт
            <Icon name="external" size={14} />
          </a>
          <div className="ros-profile-name">
            <b>СО</b>
            <span>
              {store.settings.complexName}
              <small>Серов, Свердловская обл.</small>
            </span>
          </div>
        </div>
      </aside>
      <main id="ros-main" tabIndex={-1} className="ros-main">
        <div className="ros-context">
          <span>
            {store.settings.complexName}
            <i>/</i>Управление
          </span>
          <span className="ros-demo">
            <i />
            Деморежим
          </span>
        </div>
        <div className="ros-heading">
          <h1>{titles[view]}</h1>
          {(view === 'calendar' || view === 'bookings') && (
            <button className="ros-btn primary" onClick={() => setDrawer({ kind: 'create' })}>
              <Icon name="plus" />
              Создать бронь
            </button>
          )}
        </div>
        <div className="ros-view" key={view}>
          {view === 'calendar' && (
            <CalendarView
              store={store}
              open={setDrawer}
              period={period}
              setPeriod={setPeriod}
              fresh={fresh}
            />
          )}
          {view === 'bookings' && <BookingsView store={store} open={setDrawer} />}
          {view === 'properties' && <PropertiesView store={store} open={setDrawer} notify={setToast} />}
          {view === 'rates' && <RatesView store={store} notify={setToast} />}
          {view === 'settings' && <SettingsView store={store} notify={setToast} />}
        </div>
      </main>
      {drawer && (
        <AdminDrawer
          drawer={drawer}
          store={store}
          close={() => setDrawer(null)}
          open={setDrawer}
          notify={setToast}
          openBooking={openBooking}
        />
      )}
      <div role="status" aria-live="polite" className={'ros-toast' + (toast ? ' shown' : '')}>
        {toast && (
          <>
            <Icon name="check" />
            {toast}
          </>
        )}
      </div>
    </div>
  )
}

function CalendarView({
  store,
  open,
  period,
  setPeriod,
  fresh,
}: {
  store: Store
  open: Open
  period: string
  setPeriod: (s: string) => void
  fresh: string
}) {
  const [length, setLength] = useState(7)
  const now = today()
  const end = addDays(period, length)
  const dates = Array.from({ length }, (_, i) => addDays(period, i))
  const active = store.bookings.filter((b) => activeStatuses.includes(b.status))
  const counted = store.bookings.filter(
    (b) => activeStatuses.includes(b.status) || b.status === 'completed',
  )
  const daysBooked = store.properties.reduce(
    (sum, p) =>
      sum +
      dates.filter((d) => counted.some((b) => b.propertyId === p.id && b.checkIn <= d && d < b.checkOut))
        .length,
    0,
  )
  const lastDay = addDays(end, -1)
  const firstYear = period.slice(0, 4)
  const lastYear = lastDay.slice(0, 4)
  const stats = [
    ['Новые заявки', active.filter((b) => b.status === 'new').length],
    ['Заезды сегодня', active.filter((b) => b.checkIn === now).length],
    [
      'Выезды сегодня',
      store.bookings.filter(
        (b) => (activeStatuses.includes(b.status) || b.status === 'completed') && b.checkOut === now,
      ).length,
    ],
    ['Подтверждены', active.filter((b) => b.status === 'confirmed').length],
    ['Загрузка периода', Math.round((daysBooked * 100) / (length * store.properties.length)) + '%'],
  ]
  const pending = active
    .filter((b) => b.status === 'new' || b.status === 'pending')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <>
      <div className="ros-stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="ros-timeline-section" aria-label="Шахматка бронирований">
        <div className="ros-toolbar">
          <div className="ros-period">
            <button
              className="ros-icon"
              aria-label="Предыдущий период"
              onClick={() => setPeriod(addDays(period, -length))}
            >
              <Icon name="previous" />
            </button>
            <strong>
              {dateLabel(period)} {firstYear !== lastYear && <small>{firstYear} </small>}—{' '}
              {dateLabel(lastDay)} <small>{lastYear}</small>
            </strong>
            <button className="ros-icon" aria-label="Следующий период" onClick={() => setPeriod(end)}>
              <Icon name="next" />
            </button>
            <button className="ros-btn" onClick={() => setPeriod(now)}>
              Сегодня
            </button>
          </div>
          <div className="ros-toolbar-right">
            <div className="ros-segment" role="group" aria-label="Длина периода">
              {[7, 14, 30].map((n) => (
                <button key={n} aria-pressed={length === n} onClick={() => setLength(n)}>
                  {n} дней
                </button>
              ))}
            </div>
            <button className="ros-btn" onClick={() => open({ kind: 'block' })}>
              <Icon name="lock" size={15} />
              Закрыть даты
            </button>
          </div>
        </div>
        <div
          className="ros-grid-scroll"
          tabIndex={0}
          role="region"
          aria-label="Занятость коттеджей по дням, горизонтальная прокрутка"
        >
          <div className="ros-schedule" style={{ '--days': length } as CSSProperties}>
            <div className="ros-grid-header ros-grid-row">
              <div className="ros-property-label">Коттедж</div>
              {dates.map((d) => (
                <div
                  key={d}
                  className={
                    'ros-day' +
                    (d === now ? ' current' : '') +
                    ([0, 6].includes(localDate(d).getUTCDay()) ? ' weekend' : '')
                  }
                >
                  <span>{weekdays[localDate(d).getUTCDay()]}</span>
                  <b>{Number(d.slice(-2))}</b>
                </div>
              ))}
            </div>
            {store.properties.map((p) => {
              const bookings = store.bookings.filter(
                (b) =>
                  b.propertyId === p.id &&
                  b.status !== 'cancelled' &&
                  b.status !== 'expired' &&
                  sharesPeriod(b.checkIn, b.checkOut, period, end),
              )
              const blocks = store.blocks.filter(
                (b) => b.propertyId === p.id && sharesPeriod(b.startDate, b.endDate, period, end),
              )
              const position = (from: string, to: string): CSSProperties => ({
                gridColumn:
                  nights(period, from < period ? period : from) +
                  2 +
                  ' / ' +
                  (nights(period, to > end ? end : to) + 2),
                gridRow: 1,
              })
              return (
                <div className="ros-grid-row ros-resource" key={p.id}>
                  <div className="ros-property-label">
                    <strong>{p.name}</strong>
                    <small>
                      {p.area} м² · до {p.capacity} гостей
                    </small>
                  </div>
                  {dates.map((d, i) => {
                    const occupied =
                      bookings.some((b) => b.checkIn <= d && d < b.checkOut) ||
                      blocks.some((b) => b.startDate <= d && d < b.endDate)
                    return (
                      <button
                        key={d}
                        style={{ gridColumn: i + 2, gridRow: 1 }}
                        disabled={occupied || d < now || !p.active}
                        className={
                          'ros-cell' +
                          ([0, 6].includes(localDate(d).getUTCDay()) ? ' weekend' : '') +
                          (d === now ? ' current' : '')
                        }
                        aria-label={'Создать бронь, ' + p.name + ', ' + dateLabel(d, true)}
                        onClick={() => open({ kind: 'create', propertyId: p.id, start: d })}
                      >
                        <Icon name="plus" size={16} />
                      </button>
                    )
                  })}
                  {bookings.map((b) => (
                    <button
                      key={b.id}
                      className={'ros-band st-' + b.status + (b.id === fresh ? ' fresh' : '')}
                      style={position(b.checkIn, b.checkOut)}
                      onClick={() => open({ kind: 'booking', id: b.id })}
                      title={[b.guestName, statusLabels[b.status], b.id, money(b.price)].join(' · ')}
                    >
                      <strong>{b.guestName}</strong>
                      <small>
                        {statusLabels[b.status]} · {b.guestsCount} гостей
                      </small>
                    </button>
                  ))}
                  {blocks.map((b) => (
                    <button
                      key={b.id}
                      className="ros-band st-block"
                      style={position(b.startDate, b.endDate)}
                      onClick={() => open({ kind: 'block-info', id: b.id })}
                      title={b.reason}
                    >
                      <strong>Закрыто</strong>
                      <small>{b.reason}</small>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
        <div className="ros-legend">
          {(['new', 'pending', 'confirmed', 'checked-in', 'completed'] as Status[]).map((s) => (
            <StatusTag key={s} status={s} />
          ))}
          <span className="ros-status st-block">
            <i />
            Блокировка
          </span>
        </div>
      </section>
      <section className="ros-queue">
        <div className="ros-section-title">
          <h2>
            Ожидают решения <small>{pending.length}</small>
          </h2>
          <a href="#/admin/bookings">
            Все бронирования <Icon name="next" size={15} />
          </a>
        </div>
        {pending.length ? (
          <BookingTable items={pending.slice(0, 4)} store={store} open={open} compact />
        ) : (
          <p className="ros-empty">Все заявки обработаны.</p>
        )}
      </section>
    </>
  )
}

function BookingTable({
  items,
  store,
  open,
  compact = false,
}: {
  items: Booking[]
  store: Store
  open: Open
  compact?: boolean
}) {
  return (
    <>
      <div className="ros-table-wrap">
        <table className="ros-table">
          <thead>
            <tr>
              {(compact
                ? ['Гость', 'Коттедж', 'Даты', 'Сумма', 'Статус']
                : ['Номер', 'Гость', 'Коттедж', 'Заезд', 'Выезд', 'Гости', 'Стоимость', 'Статус']
              ).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((b) => (
              <tr key={b.id} onClick={() => open({ kind: 'booking', id: b.id })}>
                {!compact && <td className="ros-code">{b.id}</td>}
                <td>
                  <button
                    className="ros-table-link"
                    onClick={(e) => {
                      e.stopPropagation()
                      open({ kind: 'booking', id: b.id })
                    }}
                  >
                    {b.guestName}
                  </button>
                  {compact && <small className="ros-code">{b.id}</small>}
                </td>
                <td>{propertyName(store, b.propertyId)}</td>
                {compact ? (
                  <td>
                    {dateLabel(b.checkIn)} — {dateLabel(b.checkOut)}
                  </td>
                ) : (
                  <>
                    <td>{dateLabel(b.checkIn)}</td>
                    <td>{dateLabel(b.checkOut)}</td>
                    <td>{b.guestsCount}</td>
                  </>
                )}
                <td>{money(b.price)}</td>
                <td>
                  <StatusTag status={b.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ros-book-mobile">
        {items.map((b) => (
          <button key={b.id} onClick={() => open({ kind: 'booking', id: b.id })}>
            <div>
              <strong>{b.guestName}</strong>
              <StatusTag status={b.status} />
            </div>
            <span>
              {propertyName(store, b.propertyId)} · {dateLabel(b.checkIn)} — {dateLabel(b.checkOut)}
            </span>
            <small>
              {b.id} · {b.guestsCount} гостей · {money(b.price)}
            </small>
          </button>
        ))}
      </div>
    </>
  )
}
function BookingsView({ store, open }: { store: Store; open: Open }) {
  const [query, setQuery] = useState(''),
    [property, setProperty] = useState(''),
    [status, setStatus] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [sort, setSort] = useState('recent')
  const q = query.trim().toLocaleLowerCase('ru')
  const selected = store.bookings
    .filter(
      (b) =>
        (!q || [b.guestName, b.id, b.phone].some((v) => v.toLocaleLowerCase('ru').includes(q))) &&
        (!property || b.propertyId === property) &&
        (!status || b.status === status) &&
        (!from || b.checkOut > from) &&
        (!to || b.checkIn <= to),
    )
    .sort((a, b) =>
      sort === 'recent'
        ? b.createdAt.localeCompare(a.createdAt)
        : sort === 'price'
          ? b.price - a.price
          : a.checkIn.localeCompare(b.checkIn),
    )
  const reset = () => {
    setQuery('')
    setProperty('')
    setStatus('')
    setFrom('')
    setTo('')
    setSort('recent')
  }
  return (
    <>
      <div className="ros-tabs">
        {[
          ['', 'Все'],
          ['new', 'Новые'],
          ['pending', 'Ожидают'],
          ['confirmed', 'Подтверждены'],
        ].map(([key, label]) => (
          <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}>
            {label} <small>{store.bookings.filter((b) => !key || b.status === key).length}</small>
          </button>
        ))}
      </div>
      <div className="ros-filters">
        <Field label="Поиск">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Имя, номер или телефон"
          />
        </Field>
        <Field label="Коттедж">
          <select value={property} onChange={(e) => setProperty(e.target.value)}>
            <option value="">Все коттеджи</option>
            <PropertiesOptions store={store} />
          </select>
        </Field>
        <Field label="Статус">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Все статусы</option>
            {Object.entries(statusLabels).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="С даты">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="По дату">
          <input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <div className="ros-list-head">
        <strong>Найдено {selected.length}</strong>
        <label>
          Сортировка{' '}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Сначала новые</option>
            <option value="date">По дате заезда</option>
            <option value="price">По стоимости</option>
          </select>
        </label>
      </div>
      {selected.length ? (
        <BookingTable store={store} items={selected} open={open} />
      ) : (
        <div className="ros-empty">
          <p>Бронирований по этим условиям нет.</p>
          <button className="ros-btn" onClick={reset}>
            Сбросить фильтры
          </button>
        </div>
      )}
    </>
  )
}

function AdminDrawer({
  drawer,
  store,
  close,
  open,
  notify,
  openBooking,
}: {
  drawer: Drawer
  store: Store
  close: () => void
  open: Open
  notify: Notify
  openBooking: (b: Booking) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const previous = document.activeElement as HTMLElement | null
    const old = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog?.close()
      document.body.style.overflow = old
      previous?.focus({ preventScroll: true })
    }
  }, [])
  const b =
    'id' in drawer && drawer.kind !== 'block-info'
      ? store.bookings.find((item) => item.id === drawer.id)
      : undefined
  const block =
    drawer.kind === 'block-info' ? store.blocks.find((item) => item.id === drawer.id) : undefined
  const title =
    drawer.kind === 'booking'
      ? 'Карточка брони'
      : drawer.kind === 'edit'
        ? 'Изменить бронь'
        : drawer.kind === 'block'
          ? 'Закрыть даты'
          : drawer.kind === 'block-info'
            ? 'Блокировка дат'
            : 'Создать бронь'
  return (
    <dialog
      ref={ref}
      className="ros-drawer"
      aria-labelledby="ros-drawer-title"
      onCancel={close}
      onClick={(e) => {
        if (
          e.target === ref.current &&
          (e.clientX < ref.current.getBoundingClientRect().left ||
            e.clientY > ref.current.getBoundingClientRect().bottom)
        )
          close()
      }}
    >
      <div className="ros-drawer-title">
        <h2 id="ros-drawer-title">{title}</h2>
        <button className="ros-icon" onClick={close} aria-label="Закрыть">
          <Icon name="close" />
        </button>
      </div>
      <div className="ros-drawer-body" key={drawer.kind + ('id' in drawer ? drawer.id : '')}>
        {drawer.kind === 'booking' && b && (
          <BookingDetail booking={b} store={store} open={open} notify={notify} />
        )}
        {(drawer.kind === 'create' || drawer.kind === 'edit') && (
          <BookingForm
            store={store}
            booking={b}
            propertyId={drawer.kind === 'create' ? drawer.propertyId : undefined}
            start={drawer.kind === 'create' ? drawer.start : undefined}
            done={(result) => {
              notify(drawer.kind === 'edit' ? 'Бронь обновлена' : 'Бронь создана')
              openBooking(result)
            }}
          />
        )}
        {drawer.kind === 'block' && (
          <BlockForm
            store={store}
            propertyId={drawer.propertyId}
            start={drawer.start}
            done={() => {
              notify('Даты закрыты для бронирования')
              close()
            }}
          />
        )}
        {drawer.kind === 'block-info' && block && (
          <BlockDetails
            store={store}
            block={block}
            done={() => {
              notify('Блокировка снята')
              close()
            }}
          />
        )}
      </div>
    </dialog>
  )
}
function BookingForm({
  store,
  booking,
  propertyId,
  start,
  done,
}: {
  store: Store
  booking?: Booking
  propertyId?: string
  start?: string
  done: (b: Booking) => void
}) {
  const prior = booking
  const [property, setProperty] = useState(prior?.propertyId ?? propertyId ?? store.properties[0].id)
  const [from, setFrom] = useState(prior?.checkIn ?? start ?? today())
  const [to, setTo] = useState(prior?.checkOut ?? addDays(from, store.settings.minimumNights))
  const [count, setCount] = useState(String(prior?.guestsCount ?? 2))
  const [override, setOverride] = useState(prior ? String(prior.price) : '')
  const [status, setStatus] = useState<Status>(prior?.status ?? 'confirmed')
  const task = useAction()
  const validRange = !!from && !!to && from < to
  const cost = validRange ? quote(store, property, from, to) : null
  const conflict =
    activeStatuses.includes(status) && validRange && from >= today()
      ? availability(store, property, from, to, Number(count), prior?.id)
      : null
  const statusOptions = prior
    ? [prior.status, ...transitions[prior.status]].filter((s) => s !== 'expired' && s !== 'cancelled')
    : (['new', 'pending', 'confirmed'] as Status[])
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    const enteredPrepayment = String(values.get('prepayment') ?? '').trim()
    const data = {
      propertyId: property,
      checkIn: from,
      checkOut: to,
      guestsCount: Number(count),
      guestName: String(values.get('name')).trim(),
      phone: String(values.get('phone')),
      source: String(values.get('source')),
      comment: String(values.get('comment')).trim(),
      status,
      ...(override.trim() ? { price: Number(override) } : {}),
      ...(enteredPrepayment || prior?.prepayment ? { prepayment: Number(enteredPrepayment) } : {}),
    }
    let result: Booking
    void task.run(
      async () => {
        result = prior ? await updateBooking(prior.id, data) : await createBooking(data)
      },
      () => done(result),
    )
  }
  return (
    <form className="ros-form" onSubmit={save}>
      <Field label="Коттедж">
        <select
          value={property}
          onChange={(e) => {
            setProperty(e.target.value)
            setOverride('')
          }}
        >
          <PropertiesOptions store={store} />
        </select>
      </Field>
      <div className="ros-pair">
        <Field label="Заезд">
          <input
            type="date"
            required
            min={prior && prior.checkIn < today() ? prior.checkIn : today()}
            value={from}
            onChange={(e) => {
              const d = e.target.value
              setFrom(d)
              if (d && (!to || to <= d)) setTo(addDays(d, store.settings.minimumNights))
              setOverride('')
            }}
          />
        </Field>
        <Field label="Выезд">
          <input
            type="date"
            required
            min={from ? addDays(from, store.settings.minimumNights) : undefined}
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setOverride('')
            }}
          />
        </Field>
      </div>
      <Field label="Количество гостей">
        <input
          type="number"
          step="1"
          min="1"
          max={store.properties.find((p) => p.id === property)?.capacity}
          required
          value={count}
          onChange={(e) => setCount(e.target.value)}
        />
      </Field>
      {conflict && (
        <p className="ros-warning" role="status">
          {conflict}
        </p>
      )}
      <div className="ros-form-section">
        <h3>Гость</h3>
        <p>Используйте вымышленное имя и тестовый номер из нулей.</p>
      </div>
      <Field label="Имя гостя">
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={prior?.guestName ?? 'Демо-гость'}
          autoComplete="off"
        />
      </Field>
      <Field label="Тестовый телефон">
        <input
          type="tel"
          inputMode="tel"
          name="phone"
          required
          defaultValue={prior?.phone ?? '0000000000'}
          pattern="[0]{10,11}"
          title="Введите 10 или 11 нулей"
          autoComplete="off"
        />
      </Field>
      <Field label="Источник обращения">
        <select name="source" defaultValue={prior?.source ?? 'Телефон'}>
          {Array.from(new Set([...sources, ...(prior ? [prior.source] : [])])).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Статус">
        <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {statusOptions.map((s) => (
            <option key={s} value={s}>
              {statusLabels[s]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Комментарий">
        <textarea rows={2} name="comment" maxLength={1000} defaultValue={prior?.comment} />
      </Field>
      <div className="ros-form-section">
        <h3>Стоимость</h3>
        {cost && (
          <p>
            По тарифам · {money(cost.total)} за {nights(from, to)} ноч.
          </p>
        )}
      </div>
      <Field label="Согласованная сумма, ₽">
        <input
          type="number"
          min="0"
          step="1"
          value={override}
          placeholder={String(cost?.total ?? '')}
          onChange={(e) => setOverride(e.target.value)}
        />
      </Field>
      <details className="ros-details" open={prior?.prepayment ? true : undefined}>
        <summary>Внести предоплату вручную</summary>
        <Field label="Учтённая предоплата, ₽">
          <input
            type="number"
            name="prepayment"
            min="0"
            max={override ? Number(override) : cost?.total}
            step="1"
            defaultValue={prior?.prepayment || ''}
          />
        </Field>
        <p className="ros-sub">Демонстрационная запись администратора. Оплата через сайт отключена.</p>
      </details>
      <ErrorText text={task.error} />
      <button className="ros-btn primary wide" disabled={task.busy || !!conflict}>
        {task.busy ? 'Сохранение…' : prior ? 'Сохранить изменения' : 'Сохранить бронь'}
      </button>
    </form>
  )
}
function BookingDetail({
  booking: b,
  store,
  open,
  notify,
}: {
  booking: Booking
  store: Store
  open: Open
  notify: Notify
}) {
  const [confirm, setConfirm] = useState(false)
  const task = useAction()
  const change = (status: Status) =>
    void task.run(
      () => updateBooking(b.id, { status }),
      () => {
        setConfirm(false)
        notify('Бронь обновлена')
      },
    )
  const next =
    b.status === 'new' || b.status === 'pending'
      ? 'confirmed'
      : b.status === 'confirmed'
        ? 'checked-in'
        : b.status === 'checked-in'
          ? 'completed'
          : null
  const history = store.events
    .filter((e) => e.bookingId === b.id)
    .sort((a, c) => c.createdAt.localeCompare(a.createdAt))
  return (
    <>
      <div className="ros-detail-head">
        <span className="ros-code">{b.id}</span>
        <StatusTag status={b.status} />
      </div>
      <h3 className="ros-guest-name">{b.guestName}</h3>
      <p className="ros-sub">
        {b.phone} · {b.source}
      </p>
      <dl className="ros-dl">
        {[
          ['Коттедж', propertyName(store, b.propertyId)],
          ['Заезд', dateLabel(b.checkIn, true) + ' ' + b.checkIn.slice(0, 4)],
          ['Выезд', dateLabel(b.checkOut, true) + ' ' + b.checkOut.slice(0, 4)],
          ['Ночей', nights(b.checkIn, b.checkOut)],
          ['Гостей', b.guestsCount],
          ['Согласованная сумма', money(b.price)],
          ...(b.reservationExpiresAt && ['new', 'pending'].includes(b.status)
            ? [['Резерв до', dateTime(b.reservationExpiresAt)]]
            : []),
        ].map(([label, v]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {b.comment && (
        <div className="ros-note">
          <b>Комментарий</b>
          <p>{b.comment}</p>
        </div>
      )}
      {!!b.prepayment && (
        <dl className="ros-dl">
          <div>
            <dt>Предоплата учтена вручную</dt>
            <dd>{money(b.prepayment)}</dd>
          </div>
        </dl>
      )}
      {!!b.priceBreakdown.length && (
        <details className="ros-details">
          <summary>Расчёт по ночам</summary>
          <dl className="ros-dl">
            {b.priceBreakdown.map((line) => (
              <div key={line.date}>
                <dt>{dateLabel(line.date)}</dt>
                <dd>{money(line.price)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="ros-detail-actions">
        {next && (
          <button className="ros-btn primary" disabled={task.busy} onClick={() => change(next)}>
            {next === 'confirmed'
              ? 'Подтвердить'
              : next === 'checked-in'
                ? 'Отметить заселение'
                : 'Завершить бронь'}
          </button>
        )}
        {activeStatuses.includes(b.status) && (
          <button className="ros-btn" onClick={() => open({ kind: 'edit', id: b.id })}>
            Изменить / перенести
          </button>
        )}
        {transitions[b.status].includes('cancelled') && !confirm && (
          <button className="ros-btn danger" onClick={() => setConfirm(true)}>
            Отменить бронь
          </button>
        )}
      </div>
      {confirm && (
        <div className="ros-confirm" role="group" aria-label="Подтверждение отмены">
          <strong>Отменить бронирование?</strong>
          <p>Даты освободятся для других заявок.</p>
          <div>
            <button className="ros-btn danger" disabled={task.busy} onClick={() => change('cancelled')}>
              Да, отменить
            </button>
            <button className="ros-btn" onClick={() => setConfirm(false)}>
              Сохранить бронь
            </button>
          </div>
        </div>
      )}
      <ErrorText text={task.error} />
      <h3 className="ros-history-title">История изменений</h3>
      <ol className="ros-history">
        {history.map((e) => (
          <li key={e.id}>
            <time>{dateTime(e.createdAt)}</time>
            <strong>{e.eventType}</strong>
            {e.newValue && (
              <span>
                {e.previousValue ? String(e.previousValue) + ' → ' : ''}
                {String(e.newValue)}
              </span>
            )}
          </li>
        ))}
      </ol>
    </>
  )
}

function BlockForm({
  store,
  propertyId,
  start,
  done,
}: {
  store: Store
  propertyId?: string
  start?: string
  done: () => void
}) {
  const [property, setProperty] = useState(propertyId ?? store.properties[0].id)
  const [from, setFrom] = useState(start ?? today())
  const [to, setTo] = useState(addDays(from, 1))
  const [reason, setReason] = useState(reasons[0])
  const task = useAction()
  return (
    <form
      className="ros-form"
      onSubmit={(e) => {
        e.preventDefault()
        void task.run(() => addBlock({ propertyId: property, startDate: from, endDate: to, reason }), done)
      }}
    >
      <Field label="Коттедж">
        <select value={property} onChange={(e) => setProperty(e.target.value)}>
          <PropertiesOptions store={store} />
        </select>
      </Field>
      <div className="ros-pair">
        <Field label="Закрыть с">
          <input
            type="date"
            required
            min={today()}
            value={from}
            onChange={(e) => {
              const d = e.target.value
              setFrom(d)
              if (d && d >= to) setTo(addDays(d, 1))
            }}
          />
        </Field>
        <Field label="Снова доступен с">
          <input
            type="date"
            required
            min={from ? addDays(from, 1) : undefined}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Причина">
        <select value={reason} onChange={(e) => setReason(e.target.value)}>
          {reasons.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </Field>
      <ErrorText text={task.error} />
      <button className="ros-btn primary" disabled={task.busy}>
        Сохранить блокировку
      </button>
    </form>
  )
}
function BlockDetails({ store, block, done }: { store: Store; block: Block; done: () => void }) {
  const task = useAction()
  return (
    <>
      <h3 className="ros-guest-name">{propertyName(store, block.propertyId)}</h3>
      <dl className="ros-dl">
        {[
          ['Причина', block.reason],
          ['Закрыт с', dateLabel(block.startDate, true)],
          ['Снова доступен с', dateLabel(block.endDate, true)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <ErrorText text={task.error} />
      <button
        className="ros-btn"
        disabled={task.busy}
        onClick={() => void task.run(() => removeBlock(block.id), done)}
      >
        Снять блокировку
      </button>
    </>
  )
}
function PropertiesView({ store, open, notify }: { store: Store; open: Open; notify: Notify }) {
  return (
    <div className="ros-property-list">
      {store.properties.map((p) => (
        <PropertyItem key={p.id} property={p} store={store} open={open} notify={notify} />
      ))}
    </div>
  )
}
function PropertyItem({
  property: p,
  store,
  open,
  notify,
}: {
  property: Property
  store: Store
  open: Open
  notify: Notify
}) {
  const task = useAction()
  const [confirm, setConfirm] = useState(false)
  const change = () =>
    void task.run(
      () => setPropertyActive(p.id, !p.active),
      () => {
        setConfirm(false)
        notify(p.active ? 'Приём бронирований приостановлен' : 'Приём бронирований открыт')
      },
    )
  const blocks = store.blocks
    .filter((b) => b.propertyId === p.id && b.endDate > today())
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  return (
    <article className="ros-property-item">
      <figure>
        {p.images[0] && <img src={p.images[0]} alt="" loading="lazy" />}
        <figcaption>Демо-изображение</figcaption>
      </figure>
      <div className="ros-property-copy">
        <div className="ros-property-title">
          <h2>{p.name}</h2>
          <span className={'ros-status ' + (p.active ? 'st-confirmed' : 'st-completed')}>
            <i />
            {p.active ? 'Приём открыт' : 'Приём закрыт'}
          </span>
        </div>
        <p>{p.description}</p>
        <p className="ros-facts">
          {p.area} м² · До {p.capacity} гостей · {p.sleepingPlaces} спальных мест + {p.extraSleepingPlaces}{' '}
          по согласованию
        </p>
        <p>
          Базовый тариф <strong>{money(store.rates[p.id].base)}</strong>
        </p>
        <details className="ros-details">
          <summary>Удобства коттеджа</summary>
          <ul className="ros-amenities">
            {p.amenities.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </details>
        {blocks.length > 0 && (
          <div className="ros-block-links">
            {blocks.map((b) => (
              <button key={b.id} onClick={() => open({ kind: 'block-info', id: b.id })}>
                <Icon name="lock" size={14} />
                {dateLabel(b.startDate)} — {dateLabel(b.endDate)} · {b.reason}
              </button>
            ))}
          </div>
        )}
        <div className="ros-actions">
          <button className="ros-btn" onClick={() => open({ kind: 'block', propertyId: p.id })}>
            Закрыть даты
          </button>
          <button
            className="ros-btn"
            disabled={task.busy}
            onClick={() => (p.active ? setConfirm(true) : change())}
          >
            {p.active ? 'Приостановить приём' : 'Открыть приём'}
          </button>
          <a className="ros-text-link" href={'#/cottage/' + p.slug}>
            На сайте <Icon name="external" size={13} />
          </a>
        </div>
        {confirm && (
          <div className="ros-confirm">
            <strong>Приостановить приём новых заявок?</strong>
            <p>Существующие бронирования сохранятся.</p>
            <div>
              <button className="ros-btn danger" disabled={task.busy} onClick={change}>
                Приостановить
              </button>
              <button className="ros-btn" onClick={() => setConfirm(false)}>
                Назад
              </button>
            </div>
          </div>
        )}
        <ErrorText text={task.error} />
      </div>
    </article>
  )
}
function RatesView({ store, notify }: { store: Store; notify: Notify }) {
  const [id, setId] = useState(store.properties[0].id)
  return (
    <>
      <p className="ros-intro">Демонстрационные цены за ночь. Изменения применяются к новым расчётам.</p>
      <div className="ros-tabs">
        {store.properties.map((p) => (
          <button key={p.id} aria-pressed={p.id === id} onClick={() => setId(p.id)}>
            {p.name}
          </button>
        ))}
      </div>
      <div className="ros-rate-layout" key={id}>
        <div>
          <RegularRates store={store} id={id} notify={notify} />
          <SpecialRates store={store} id={id} notify={notify} />
        </div>
        <RatePreview store={store} id={id} />
      </div>
    </>
  )
}
function RegularRates({ store, id, notify }: { store: Store; id: string; notify: Notify }) {
  const rate = store.rates[id]
  const task = useAction()
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    void task.run(
      () =>
        updateRates(id, {
          base: Number(data.get('base')),
          weekend: Number(data.get('weekend')),
          weekendDays: data.getAll('weekendDays').map(Number),
        }),
      () => notify('Тарифы сохранены'),
    )
  }
  return (
    <section className="ros-panel">
      <h2>Тарифы за ночь</h2>
      <form
        className="ros-form"
        onSubmit={save}
        key={JSON.stringify([rate.base, rate.weekend, rate.weekendDays])}
      >
        <div className="ros-pair">
          <Field label="Базовый тариф, ₽">
            <input type="number" min="0" step="1" name="base" required defaultValue={rate.base} />
          </Field>
          <Field label="Тариф выходного дня, ₽">
            <input type="number" min="0" step="1" name="weekend" required defaultValue={rate.weekend} />
          </Field>
        </div>
        <fieldset className="ros-check-days">
          <legend>Дни выходного тарифа</legend>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d}>
              <input
                type="checkbox"
                name="weekendDays"
                value={d}
                defaultChecked={rate.weekendDays.includes(d)}
              />
              <span>{weekdays[d]}</span>
            </label>
          ))}
        </fieldset>
        <ErrorText text={task.error} />
        <button className="ros-btn primary" disabled={task.busy}>
          Сохранить тарифы
        </button>
      </form>
    </section>
  )
}
function SpecialRates({ store, id, notify }: { store: Store; id: string; notify: Notify }) {
  const rates = store.rates[id].specials
  const task = useAction()
  const [from, setFrom] = useState(today),
    [to, setTo] = useState(today),
    [price, setPrice] = useState(''),
    [remove, setRemove] = useState('')
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void task.run(
      () => addSpecialRate(id, { startDate: from, endDate: to, price: Number(price) }),
      () => {
        setPrice('')
        notify('Особый тариф добавлен')
      },
    )
  }
  return (
    <section className="ros-panel">
      <h2>Особые даты</h2>
      <p className="ros-sub">
        Обе даты входят в период. Цена одной ночи имеет приоритет над ценой диапазона.
      </p>
      {rates.length > 0 && (
        <ul className="ros-specials">
          {[...rates]
            .sort((a, b) => a.startDate.localeCompare(b.startDate))
            .map((r) => (
              <li key={r.id}>
                <div>
                  <strong>
                    {dateLabel(r.startDate)}
                    {r.endDate !== r.startDate ? ' — ' + dateLabel(r.endDate) : ''} {r.endDate.slice(0, 4)}
                  </strong>
                  <small>{money(r.price)} за ночь</small>
                </div>
                {remove === r.id ? (
                  <div className="ros-actions">
                    <button
                      className="ros-btn danger"
                      disabled={task.busy}
                      onClick={() =>
                        void task.run(
                          () => removeSpecialRate(id, r.id),
                          () => {
                            setRemove('')
                            notify('Особый тариф удалён')
                          },
                        )
                      }
                    >
                      Да, удалить
                    </button>
                    <button className="ros-btn" onClick={() => setRemove('')}>
                      Назад
                    </button>
                  </div>
                ) : (
                  <button className="ros-btn" onClick={() => setRemove(r.id)}>
                    Удалить
                  </button>
                )}
              </li>
            ))}
        </ul>
      )}
      <form className="ros-form" onSubmit={add}>
        <div className="ros-pair">
          <Field label="Первая ночь">
            <input
              type="date"
              required
              value={from}
              onChange={(e) => {
                const d = e.target.value
                setFrom(d)
                if (d > to) setTo(d)
              }}
            />
          </Field>
          <Field label="Последняя ночь">
            <input type="date" required min={from} value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <Field label="Особая цена за ночь, ₽">
          <input
            type="number"
            required
            min="0"
            step="1"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <ErrorText text={task.error} />
        <button className="ros-btn" disabled={task.busy}>
          <Icon name="plus" size={15} />
          Добавить особый тариф
        </button>
      </form>
    </section>
  )
}
function RatePreview({ store, id }: { store: Store; id: string }) {
  const [from, setFrom] = useState(today),
    [to, setTo] = useState(addDays(from, 3))
  const result = quote(store, id, from, to)
  return (
    <section className="ros-panel ros-calculator">
      <h2>Проверить расчёт</h2>
      <div className="ros-form">
        <Field label="Дата заезда">
          <input
            type="date"
            value={from}
            onChange={(e) => {
              const d = e.target.value
              setFrom(d)
              if (d && d >= to) setTo(addDays(d, 1))
            }}
          />
        </Field>
        <Field label="Дата выезда">
          <input type="date" min={addDays(from, 1)} value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      {result.lines.length ? (
        <>
          <dl className="ros-dl breakdown">
            {result.lines.map((l) => (
              <div key={l.date}>
                <dt>
                  {dateLabel(l.date)}
                  <small>{rateNames[l.type]}</small>
                </dt>
                <dd>{money(l.price)}</dd>
              </div>
            ))}
          </dl>
          <div className="ros-total">
            <span>Итого</span>
            <strong>{money(result.total)}</strong>
          </div>
        </>
      ) : (
        <p className="ros-warning">Укажите выезд позже даты заезда.</p>
      )}
    </section>
  )
}
function SettingsView({ store, notify }: { store: Store; notify: Notify }) {
  const settings = store.settings
  const [confirm, setConfirm] = useState(false),
    [revision, setRevision] = useState(0)
  const task = useAction()
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    void task.run(
      () =>
        updateSettings({
          complexName: String(data.get('name')).trim(),
          contactInformation: String(data.get('contact')).trim(),
          checkInTime: String(data.get('checkIn')),
          checkOutTime: String(data.get('checkOut')),
          minimumNights: Number(data.get('nights')),
          reservationDuration: Number(data.get('reserve')),
        }),
      () => notify('Настройки сохранены'),
    )
  }
  return (
    <div className="ros-settings">
      <p className="ros-intro">
        Условия аренды и контакты демонстрационные. Настройки действуют в этом браузере.
      </p>
      <section className="ros-panel">
        <h2>Комплекс и бронирования</h2>
        <form className="ros-form" key={revision} onSubmit={save}>
          <Field label="Название комплекса">
            <input required name="name" maxLength={100} defaultValue={settings.complexName} />
          </Field>
          <Field label="Демонстрационные контакты">
            <input
              name="contact"
              autoComplete="off"
              maxLength={180}
              placeholder="Тестовый контакт для демо"
              defaultValue={settings.contactInformation}
            />
          </Field>
          <Field label="Часовой пояс">
            <input value={settings.timezone} readOnly />
          </Field>
          <div className="ros-pair">
            <Field label="Время заезда">
              <input type="time" required name="checkIn" defaultValue={settings.checkInTime} />
            </Field>
            <Field label="Время выезда">
              <input type="time" required name="checkOut" defaultValue={settings.checkOutTime} />
            </Field>
          </div>
          <div className="ros-pair">
            <Field label="Минимум ночей">
              <input
                type="number"
                min="1"
                step="1"
                required
                name="nights"
                defaultValue={settings.minimumNights}
              />
            </Field>
            <Field label="Резерв, минут">
              <input
                type="number"
                min="1"
                step="1"
                required
                name="reserve"
                defaultValue={settings.reservationDuration}
              />
            </Field>
          </div>
          <div className="ros-note">
            <b>Правила доступности</b>
            <p>
              Ночь выезда свободна для следующего заезда. Новая заявка занимает даты до истечения резерва.
              Подтверждённая бронь и блокировка закрывают весь выбранный диапазон.
            </p>
          </div>
          {!confirm && <ErrorText text={task.error} />}
          <button className="ros-btn primary" disabled={task.busy}>
            Сохранить настройки
          </button>
        </form>
      </section>
      <section className="ros-panel">
        <h2>Демонстрационные данные</h2>
        <p className="ros-sub">
          Сброс восстановит исходные бронирования, блокировки, тарифы и настройки. Внесённые изменения будут
          удалены.
        </p>
        {confirm ? (
          <div className="ros-confirm">
            <strong>Сбросить все тестовые данные?</strong>
            <div>
              <button
                className="ros-btn danger"
                disabled={task.busy}
                onClick={() =>
                  void task.run(
                    () => resetDemo(),
                    () => {
                      setConfirm(false)
                      setRevision(revision + 1)
                      notify('Исходные данные восстановлены')
                    },
                  )
                }
              >
                Подтвердить сброс
              </button>
              <button className="ros-btn" onClick={() => setConfirm(false)}>
                Отмена
              </button>
            </div>
            <ErrorText text={task.error} />
          </div>
        ) : (
          <button className="ros-btn danger" onClick={() => setConfirm(true)}>
            Сбросить демоданные
          </button>
        )}
      </section>
    </div>
  )
}
