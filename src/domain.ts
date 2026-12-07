import { useSyncExternalStore } from 'react'

export type BookingStatus = 'new' | 'pending' | 'confirmed' | 'checked-in' | 'completed' | 'cancelled' | 'expired'
export const statusLabels: Record<BookingStatus, string> = {
  new: 'Новая заявка', pending: 'Ожидает подтверждения', confirmed: 'Подтверждена',
  'checked-in': 'Гости заселились', completed: 'Завершена', cancelled: 'Отменена', expired: 'Резерв истёк',
}
export const transitions: Record<BookingStatus, BookingStatus[]> = {
  new: ['pending', 'confirmed', 'cancelled'], pending: ['confirmed', 'cancelled'],
  confirmed: ['checked-in', 'cancelled'], 'checked-in': ['completed', 'cancelled'],
  completed: [], cancelled: [], expired: [],
}
export interface Property {
  id: string; slug: string; name: string; description: string; area: number; capacity: number
  sleepingPlaces: number; extraSleepingPlaces: number; minPrice: number; maxPrice: number
  amenities: string[]; images: string[]; active: boolean
}
export const properties: Property[] = [
  {
    id: 'spa-exclusive', slug: 'spa-exclusive', name: 'SPA Exclusive', area: 200, capacity: 25,
    sleepingPlaces: 10, extraSleepingPlaces: 2, minPrice: 17000, maxPrice: 50000, active: true,
    images: ['./media/spa-exclusive.webp', './media/spa-exclusive-detail.webp'],
    description: 'Большой коттедж с крытым бассейном, финской сауной и хамамом. За общим столом хватит места для встречи с близкими.',
    amenities: ['Тёплый крытый бассейн глубиной 1,5 м', 'Гидромассаж с шестью форсунками', 'Гейзер и тропический ливень', 'Финская сауна с можжевельником и розовой гималайской солью', 'Турецкий хамам', 'Сибирский чан', 'Кондиционирование', 'Большой стол для компании', 'Три Smart TV', 'Два душа и два туалета', 'Мангальная зона', 'Парковка под видеонаблюдением'],
  },
  {
    id: 'a-frame', slug: 'a-frame', name: 'A-frame & SPA', area: 110, capacity: 20,
    sleepingPlaces: 10, extraSleepingPlaces: 2, minPrice: 15000, maxPrice: 43000, active: true,
    images: ['./media/a-frame.webp', './media/a-frame-detail.webp'],
    description: 'Два этажа, четыре комнаты и панорамное остекление. После русской бани можно выйти к тёплому бассейну под открытым небом.',
    amenities: ['Архитектура A-frame и панорамное остекление', 'Тёплый открытый бассейн 5 × 3 м глубиной 1,5 м', 'Гейзеры и гидромассаж', 'Русская баня с можжевельником и розовой гималайской солью', 'Сибирский чан', 'Тёплые полы', 'Два Smart TV', 'Стол на 12 посадочных мест', 'Мангальная зона', 'Парковка под видеонаблюдением'],
  },
  {
    id: 'spa-relax', slug: 'spa-relax', name: 'SPA Relax', area: 132, capacity: 20,
    sleepingPlaces: 10, extraSleepingPlaces: 2, minPrice: 15000, maxPrice: 43000, active: true,
    images: ['./media/spa-relax.webp', './media/spa-relax-detail.webp'],
    description: 'В доме — крытый бассейн с водопадом, лежаки и ароматический хамам. На воздухе — фурако из алтайского кедра.',
    amenities: ['Тёплый крытый бассейн 5,5 × 3 м глубиной 1,5 м', 'Гидромассаж, гейзер и водопад', 'Турецкий хамам с ароматической функцией', 'Релакс-лежаки', 'Фурако из алтайского кедра', 'Тёплые полы и два кондиционера', 'Большой стол', 'Smart TV 55″', 'Мангальная зона и казан на дровах', 'Парковка под видеонаблюдением'],
  },
]
export interface PriceLine { date: string; price: number; type: 'base' | 'weekend' | 'special' }
export interface Quote { total: number; lines: PriceLine[] }
export interface SpecialRate { id: string; startDate: string; endDate: string; price: number }
export interface Rates { base: number; weekend: number; weekendDays: number[]; specials: SpecialRate[] }
export interface BlockedPeriod { id: string; propertyId: string; startDate: string; endDate: string; reason: string }
export interface Booking {
  id: string; propertyId: string; guestName: string; phone: string; guestsCount: number
  checkIn: string; checkOut: string; status: BookingStatus; price: number; prepayment?: number; priceBreakdown: PriceLine[]
  source: string; comment: string; createdAt: string; updatedAt: string; reservationExpiresAt: string | null
}
export interface BookingInput {
  propertyId: string; guestName: string; phone: string; guestsCount: number; checkIn: string; checkOut: string
  status?: BookingStatus; price?: number; prepayment?: number; source?: string; comment?: string
}
export interface BookingEvent {
  id: string; bookingId: string; eventType: string; previousValue: string; newValue: string; createdAt: string
}
export interface Settings {
  complexName: string; contactInformation: string; timezone: string; checkInTime: string; checkOutTime: string
  minimumNights: number; reservationDuration: number; demoMode: boolean
}
export interface Store {
  version: 1; properties: Property[]; bookings: Booking[]; rates: Record<string, Rates>
  blocks: BlockedPeriod[]; events: BookingEvent[]; settings: Settings
}
export const STORAGE_KEY = 'semeyny-otdyh.retreat-os.v1'
const dayMs = 86400000
// The browser builds a line for every night. Bound malformed deep links and imported dates.
export const MAX_QUOTE_NIGHTS = 3660
const zone = 'Asia/Yekaterinburg'
const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
export function today(time: Date = new Date()): string { return dateFormatter.format(time) }
function utcDay(date: string): number { return Date.parse(date + 'T00:00:00.000Z') }
export function isDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = utcDay(date)
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === date
}
export function addDays(date: string, count: number): string {
  if (!isDate(date) || !Number.isInteger(count)) return ''
  return new Date(utcDay(date) + count * dayMs).toISOString().slice(0, 10)
}
export function nights(start: string, end: string): number {
  return isDate(start) && isDate(end) ? Math.round((utcDay(end) - utcDay(start)) / dayMs) : 0
}
export function overlaps(start: string, end: string, otherStart: string, otherEnd: string): boolean {
  return start < otherEnd && otherStart < end
}
function validPrice(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}
export function quote(store: Store, propertyId: string, start: string, end: string): Quote {
  const rate = store.rates[propertyId]
  const count = nights(start, end)
  const result: Quote = { total: 0, lines: [] }
  if (!rate || count <= 0 || count > MAX_QUOTE_NIGHTS) return result
  for (let cursor = utcDay(start); cursor < utcDay(end); cursor += dayMs) {
    const calendarDay = new Date(cursor)
    const date = calendarDay.toISOString().slice(0, 10)
    const special = rate.specials.find(item => item.startDate === date && item.endDate === date)
      ?? rate.specials.find(item => item.startDate <= date && date <= item.endDate)
    const weekend = rate.weekendDays.includes(calendarDay.getUTCDay())
    const type = special ? 'special' : weekend ? 'weekend' : 'base'
    const price = special?.price ?? (weekend ? rate.weekend : rate.base)
    result.lines.push({ date, price, type })
    result.total += price
  }
  return result
}
function temporary(status: BookingStatus) { return status === 'new' || status === 'pending' }
export function blocksAvailability(booking: Booking, now = Date.now()): boolean {
  return booking.status === 'confirmed' || booking.status === 'checked-in' ||
    (temporary(booking.status) && !!booking.reservationExpiresAt && Date.parse(booking.reservationExpiresAt) > now)
}
function rangeConflict(store: Store, propertyId: string, start: string, end: string, exclude?: string) {
  if (store.blocks.some(b => b.propertyId === propertyId && overlaps(start, end, b.startDate, b.endDate))) return 'blocked'
  if (store.bookings.some(b => b.propertyId === propertyId && b.id !== exclude && blocksAvailability(b) &&
    overlaps(start, end, b.checkIn, b.checkOut))) return 'booked'
  return null
}
export function occupancy(store: Store, propertyId: string, date: string): 'blocked' | 'booked' | null {
  if (!isDate(date)) return null
  return rangeConflict(store, propertyId, date, addDays(date, 1))
}
export function availability(store: Store, propertyId: string, start: string, end: string, guests: number, excludeBookingId?: string): string | null {
  const property = store.properties.find(p => p.id === propertyId)
  if (!property?.active) return 'Коттедж временно не принимает бронирования.'
  if (!isDate(start) || !isDate(end)) return 'Укажите даты заезда и выезда.'
  const original = excludeBookingId && store.bookings.find(b => b.id === excludeBookingId)
  if (start < today() && (!original || original.checkIn !== start)) return 'Выберите дату заезда сегодня или позднее.'
  const duration = nights(start, end)
  if (duration <= 0) return 'Дата выезда должна быть позже даты заезда.'
  if (duration > MAX_QUOTE_NIGHTS) return 'Проверьте год выезда. Калькулятор демоверсии рассчитывает до 3 660 ночей за раз.'
  if (duration < store.settings.minimumNights) return 'Минимальное количество ночей — ' + store.settings.minimumNights + '.'
  if (!Number.isInteger(guests) || guests < 1) return 'Укажите количество гостей.'
  if (guests > property.capacity) return 'В этом коттедже можно принять до ' + property.capacity + ' гостей.'
  const conflict = rangeConflict(store, propertyId, start, end, excludeBookingId)
  if (conflict === 'blocked') return 'На выбранные даты коттедж закрыт. Выберите другой период.'
  if (conflict === 'booked') return 'Эти даты уже заняты. Выберите другой период.'
  return null
}
function id(prefix: string) {
  const random = globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + Math.random().toString(36).slice(2))
  return prefix + '-' + random.replaceAll('-', '').slice(0, 12).toUpperCase()
}
function event(store: Store, booking: Booking, eventType: string, previousValue = '', newValue = '') {
  store.events.push({ id: id('E'), bookingId: booking.id, eventType, previousValue, newValue, createdAt: booking.updatedAt })
}
export function createSeed(anchor = today(), now = Date.now()): Store {
  const day = (offset: number) => addDays(anchor, offset)
  const isoNow = new Date(now).toISOString()
  const store: Store = {
    version: 1, properties: structuredClone(properties), bookings: [], blocks: [], events: [], rates: {},
    settings: { complexName: 'Семейный отдых', contactInformation: '', timezone: zone,
      checkInTime: '15:00', checkOutTime: '12:00', minimumNights: 1, reservationDuration: 30, demoMode: true },
  }
  for (const p of properties) {
    store.rates[p.id] = { base: p.minPrice, weekend: p.id === 'spa-exclusive' ? 25000 : 23000,
      weekendDays: [5, 6], specials: [{ id: 'special-' + p.id, startDate: day(18), endDate: day(19), price: p.maxPrice }] }
  }
  const rows: [number, number, number, BookingStatus, number, string][] = [
    [0, -6, -4, 'completed', 12, 'Алексей Д.'], [1, -3, 0, 'completed', 8, 'Дарья В.'],
    [2, -4, -2, 'completed', 4, 'Инна С.'], [0, -1, 2, 'checked-in', 16, 'Анна М.'],
    [2, 0, 2, 'confirmed', 8, 'Павел Т.'], [1, 1, 3, 'confirmed', 7, 'Ирина В.'],
    [0, 3, 5, 'new', 20, 'Ольга К.'], [2, 4, 6, 'pending', 9, 'Денис Р.'],
    [0, 7, 9, 'confirmed', 15, 'Елена П.'], [1, 7, 10, 'confirmed', 10, 'Антон С.'],
    [2, 7, 9, 'confirmed', 14, 'Мария А.'], [1, 11, 13, 'new', 6, 'Алина З.'],
    [0, 14, 16, 'confirmed', 13, 'Глеб Н.'], [2, 16, 18, 'confirmed', 11, 'Вера Л.'],
    [0, 18, 19, 'cancelled', 5, 'Лев Т.'],
  ]
  rows.forEach(([index, start, end, status, guestsCount, guestName], i) => {
    const propertyId = properties[index].id
    const checkIn = day(start), checkOut = day(end)
    const { total, lines } = quote(store, propertyId, checkIn, checkOut)
    const timestamp = temporary(status) ? isoNow : new Date(utcDay(day(Math.min(start - 2, -1))) + 8 * 3600000).toISOString()
    const booking: Booking = { id: 'SO-' + (1001 + i), propertyId, checkIn, checkOut, status, guestsCount,
      guestName, phone: '0000000000', source: ['Сайт', 'Телефон', 'ВКонтакте', 'Telegram'][i % 4],
      comment: '', price: total, priceBreakdown: lines, createdAt: timestamp, updatedAt: timestamp,
      reservationExpiresAt: temporary(status) ? new Date(now + 30 * 60000).toISOString() : null }
    store.bookings.push(booking)
    event(store, booking, 'Создана демонстрационная запись', '', statusLabels[status])
  })
  store.blocks.push(
    { id: 'block-1', propertyId: 'a-frame', startDate: day(4), endDate: day(5), reason: 'Техническое обслуживание' },
    { id: 'block-2', propertyId: 'spa-relax', startDate: day(13), endDate: day(15), reason: 'Уборка' },
  )
  return store
}

function isStore(data: unknown): data is Store {
  if (!data || typeof data !== 'object') return false
  const s = data as Store
  const settings = s.settings
  return s.version === 1 && Array.isArray(s.properties) && s.properties.length === properties.length &&
    properties.every(p => s.properties.some(stored => stored?.id === p.id && typeof stored.active === 'boolean' &&
      Array.isArray(stored.images) && Array.isArray(stored.amenities) && Number.isInteger(stored.capacity))) &&
    !!s.rates && properties.every(p => {
      const r = s.rates[p.id]
      return r && validPrice(r.base) && validPrice(r.weekend) && Array.isArray(r.weekendDays) &&
        r.weekendDays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) &&
        Array.isArray(r.specials) && r.specials.every(sp => sp && isDate(sp.startDate) && isDate(sp.endDate) && validPrice(sp.price))
    }) && Array.isArray(s.bookings) && s.bookings.every(b => b && typeof b.id === 'string' &&
      properties.some(p => p.id === b.propertyId) && Object.hasOwn(statusLabels, b.status) &&
      typeof b.guestName === 'string' && typeof b.phone === 'string' && typeof b.source === 'string' &&
      typeof b.comment === 'string' && Number.isInteger(b.guestsCount) && isDate(b.checkIn) && b.checkIn < b.checkOut &&
      isDate(b.checkOut) && validPrice(b.price) &&
      (b.prepayment === undefined || (validPrice(b.prepayment) && b.prepayment <= b.price)) && Array.isArray(b.priceBreakdown) &&
      b.priceBreakdown.every(line => line && isDate(line.date) && validPrice(line.price)) &&
      (!temporary(b.status) || (typeof b.reservationExpiresAt === 'string' && Number.isFinite(Date.parse(b.reservationExpiresAt))))) &&
    Array.isArray(s.blocks) && s.blocks.every(b => b && typeof b.reason === 'string' && isDate(b.startDate) && isDate(b.endDate) && b.startDate < b.endDate) &&
    Array.isArray(s.events) && s.events.every(e => e && typeof e.bookingId === 'string' && typeof e.eventType === 'string') &&
    !!settings && typeof settings.complexName === 'string' && typeof settings.contactInformation === 'string' &&
    typeof settings.checkInTime === 'string' && typeof settings.checkOutTime === 'string' &&
    Number.isInteger(settings.minimumNights) && settings.minimumNights > 0 &&
    Number.isInteger(settings.reservationDuration) && settings.reservationDuration > 0 && settings.timezone === zone
}

export function expireHolds(store: Store, now = Date.now()): boolean {
  let changed = false
  for (const booking of store.bookings) {
    if (!temporary(booking.status) || !booking.reservationExpiresAt || Date.parse(booking.reservationExpiresAt) > now) continue
    const previous = booking.status
    booking.status = 'expired'
    booking.updatedAt = new Date(now).toISOString()
    booking.reservationExpiresAt = null
    event(store, booking, 'Временный резерв истёк', statusLabels[previous], statusLabels.expired)
    changed = true
  }
  return changed
}

let snapshot: Store | undefined
let snapshotRaw: string | null = null
let expiryTimer: ReturnType<typeof setTimeout> | undefined
const subscribers = new Set<() => void>()
function scheduleExpiry() {
  clearTimeout(expiryTimer)
  if (typeof window === 'undefined' || !snapshot || !subscribers.size) return
  const expiries = snapshot.bookings.filter(b => temporary(b.status) && b.reservationExpiresAt)
    .map(b => Date.parse(b.reservationExpiresAt!))
  if (!expiries.length) return
  const delay = Math.min(...expiries) - Date.now() + 10
  expiryTimer = setTimeout(sync, Math.max(0, Math.min(delay, 2147483647)))
}
function setSnapshot(store: Store, raw: string | null) {
  snapshot = store
  snapshotRaw = raw
  scheduleExpiry()
}
function notify() { for (const callback of subscribers) callback() }
function persistenceError() { return new Error('Браузер не смог сохранить данные. Разрешите локальное хранилище и повторите действие.') }
function save(store: Store) {
  const raw = JSON.stringify(store)
  try { localStorage.setItem(STORAGE_KEY, raw) } catch { throw persistenceError() }
  setSnapshot(store, raw)
}
function load(): Store {
  let raw: string | null
  try { raw = localStorage.getItem(STORAGE_KEY) } catch { throw persistenceError() }
  if (snapshot && raw === snapshotRaw && raw !== null) return snapshot
  if (raw !== null) {
    let data: unknown
    try { data = JSON.parse(raw) } catch { /* Invalid JSON is backed up below. */ }
    if (isStore(data)) {
      setSnapshot(data, raw)
      return data
    }
    if (data && typeof data === 'object' && 'version' in data && Number(data.version) > 1)
      throw new Error('Данные сохранены новой версией приложения. Обновите страницу для продолжения.')
    // Keep the original payload for recovery. Never replace it if the backup write failed.
    try { localStorage.setItem(STORAGE_KEY + '.recovery.' + Date.now(), raw) } catch { throw persistenceError() }
  }
  const fresh = createSeed()
  save(fresh)
  return fresh
}
export function getStore(): Store {
  if (snapshot) return snapshot
  try { return load() } catch {
    // Reading the demo is still possible while the browser is in read-only storage mode.
    return snapshot ??= createSeed()
  }
}
async function transaction<T>(change: (store: Store) => T): Promise<T> {
  const run = () => {
    const draft = structuredClone(load())
    expireHolds(draft)
    const result = change(draft)
    save(draft)
    notify()
    return result
  }
  if (globalThis.navigator?.locks) return await navigator.locks.request(STORAGE_KEY, async () => run())
  // Synchronous read/check/write within the current turn for browsers lacking Web Locks.
  return Promise.resolve().then(run)
}
function sync() {
  const before = snapshot
  let current: Store
  try { current = load() } catch { return }
  if (current !== before) notify()
  if (current.bookings.some(b => temporary(b.status) && !blocksAvailability(b))) {
    // Re-read under the write lock so a concurrent confirmation cannot be overwritten.
    void transaction(() => undefined).catch(() => {
      // Availability always checks the clock, even if persisting the expiry failed.
      if (subscribers.size) expiryTimer = setTimeout(sync, 10000)
    })
  } else scheduleExpiry()
}
function onStorage(event: StorageEvent) { if (event.key === STORAGE_KEY || event.key === null) sync() }
function subscribe(callback: () => void) {
  subscribers.add(callback)
  if (subscribers.size === 1 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
  }
  return () => {
    subscribers.delete(callback)
    if (subscribers.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
      clearTimeout(expiryTimer)
    }
  }
}
export function useStore() { return useSyncExternalStore(subscribe, getStore, getStore) }

function validateGuest(input: Pick<BookingInput, 'guestName' | 'phone'>) {
  ensure(typeof input.guestName === 'string' && input.guestName.trim(), 'Укажите тестовое имя гостя.')
  ensure(typeof input.phone === 'string' && /^[\s+()\d-]+$/.test(input.phone) &&
    /^0{10,11}$/.test(input.phone.replace(/\D/g, '')), 'Для демо введите тестовый номер 0000000000.')
}
function validatePrepayment(booking: Booking) {
  if (booking.prepayment === undefined) return
  ensure(validPrice(booking.prepayment) && booking.prepayment <= booking.price,
    'Внесённая вручную предоплата должна быть целой суммой от нуля до согласованной стоимости.')
  if (booking.prepayment === 0) delete booking.prepayment
}
export async function createBooking(input: BookingInput): Promise<Booking> {
  return transaction(store => {
    validateGuest(input)
    const conflict = availability(store, input.propertyId, input.checkIn, input.checkOut, input.guestsCount)
    ensure(!conflict, conflict || '')
    const status = input.status ?? 'new'
    ensure(['new', 'pending', 'confirmed', 'checked-in'].includes(status), 'Выберите начальный статус бронирования.')
    if (status === 'checked-in') ensure(input.checkIn === today(), 'Заселение доступно в дату заезда.')
    const { total, lines } = quote(store, input.propertyId, input.checkIn, input.checkOut)
    const price = input.price ?? total
    ensure(validPrice(price), 'Введите целую неотрицательную сумму в рублях.')
    const now = new Date()
    const booking: Booking = { id: id('SO'), propertyId: input.propertyId, guestName: input.guestName.trim(),
      guestsCount: input.guestsCount, checkIn: input.checkIn, checkOut: input.checkOut, phone: input.phone.trim(),
      comment: input.comment?.trim() ?? '', source: input.source?.trim() || 'Сайт', status, price,
      prepayment: input.prepayment, priceBreakdown: lines, createdAt: now.toISOString(), updatedAt: now.toISOString(),
      reservationExpiresAt: temporary(status) ? new Date(now.getTime() + store.settings.reservationDuration * 60000).toISOString() : null }
    validatePrepayment(booking)
    store.bookings.unshift(booking)
    event(store, booking, 'Создано бронирование', '', statusLabels[status])
    if (booking.prepayment) event(store, booking, 'Предоплата внесена вручную', '', String(booking.prepayment))
    return booking
  })
}
const changeLabels: Record<keyof BookingInput, string> = {
  status: 'Статус', price: 'Стоимость', prepayment: 'Предоплата внесена вручную', guestName: 'Имя гостя', guestsCount: 'Количество гостей',
  phone: 'Телефон', checkIn: 'Заезд', checkOut: 'Выезд', propertyId: 'Коттедж',
  comment: 'Комментарий', source: 'Источник',
}
export async function updateBooking(bookingId: string, patch: Partial<BookingInput>): Promise<Booking> {
  return transaction(store => {
    const original = store.bookings.find(b => b.id === bookingId)
    ensure(original, 'Бронирование не найдено.')
    const updated: Booking = { ...original }
    for (const key of Object.keys(changeLabels) as (keyof BookingInput)[]) {
      if (patch[key] !== undefined) Object.assign(updated, { [key]: patch[key] })
    }
    validateGuest(updated)
    updated.guestName = updated.guestName.trim()
    updated.phone = updated.phone.trim()
    ensure(validPrice(updated.price), 'Введите целую неотрицательную сумму в рублях.')
    const statusChanged = updated.status !== original.status
    if (statusChanged) ensure(transitions[original.status].includes(updated.status),
      original.status === 'expired' ? 'Резерв истёк. Создайте новое бронирование на свободные даты.' : 'Такой переход статуса недоступен.')
    const moved = updated.checkIn !== original.checkIn || updated.checkOut !== original.checkOut || updated.propertyId !== original.propertyId
    if (moved) ensure(transitions[original.status].length > 0, 'Завершённую запись нельзя перенести.')
    const confirming = statusChanged && (updated.status === 'confirmed' || updated.status === 'checked-in')
    if (moved || updated.guestsCount !== original.guestsCount || confirming) {
      const conflict = availability(store, updated.propertyId, updated.checkIn, updated.checkOut, updated.guestsCount, original.id)
      ensure(!conflict, conflict || '')
    }
    if (statusChanged && updated.status === 'checked-in')
      ensure(updated.checkIn <= today() && today() < updated.checkOut, 'Отметить заселение можно во время проживания.')
    if (moved) {
      const { total, lines } = quote(store, updated.propertyId, updated.checkIn, updated.checkOut)
      updated.priceBreakdown = lines
      updated.price = patch.price ?? total
    }
    validatePrepayment(updated)
    if (!temporary(updated.status)) updated.reservationExpiresAt = null
    updated.updatedAt = new Date().toISOString()
    const display = (key: keyof BookingInput, b: Booking) => {
      if (key === 'propertyId') return store.properties.find(p => p.id === b.propertyId)?.name ?? b.propertyId
      if (key === 'status') return statusLabels[b.status]
      return String(b[key] ?? '')
    }
    for (const key of Object.keys(changeLabels) as (keyof BookingInput)[]) {
      if (updated[key] !== original[key]) event(store, updated, changeLabels[key], display(key, original), display(key, updated))
    }
    store.bookings[store.bookings.indexOf(original)] = updated
    return updated
  })
}

export function addBlock(input: Omit<BlockedPeriod, 'id'>): Promise<BlockedPeriod> {
  return transaction(store => {
    ensure(store.properties.some(p => p.id === input.propertyId), 'Выберите коттедж.')
    ensure(isDate(input.startDate) && isDate(input.endDate) && input.startDate >= today() && input.endDate > input.startDate,
      'Укажите будущий период блокировки с датой окончания позже начала.')
    ensure(input.reason.trim(), 'Укажите причину блокировки.')
    ensure(!rangeConflict(store, input.propertyId, input.startDate, input.endDate), 'В этом периоде уже есть бронирование или блокировка.')
    const block = { ...input, reason: input.reason.trim(), id: id('BL') }
    store.blocks.push(block)
    return block
  })
}
export function removeBlock(blockId: string) {
  return transaction(store => {
    ensure(store.blocks.some(b => b.id === blockId), 'Блокировка уже снята.')
    store.blocks = store.blocks.filter(b => b.id !== blockId)
  })
}
export function setPropertyActive(propertyId: string, active: boolean) {
  return transaction(store => {
    const p = store.properties.find(item => item.id === propertyId)
    ensure(p, 'Коттедж не найден.')
    p.active = active
  })
}
export function updateRates(propertyId: string, patch: Pick<Rates, 'base' | 'weekend' | 'weekendDays'>) {
  return transaction(store => {
    const rate = store.rates[propertyId]
    ensure(rate, 'Коттедж не найден.')
    ensure(validPrice(patch.base) && validPrice(patch.weekend), 'Введите целые неотрицательные тарифы в рублях.')
    ensure(Array.isArray(patch.weekendDays) && patch.weekendDays.every(d => Number.isInteger(d) && d >= 0 && d <= 6),
      'Выберите дни недели для тарифа выходного дня.')
    Object.assign(rate, { base: patch.base, weekend: patch.weekend, weekendDays: [...new Set(patch.weekendDays)] })
  })
}
export function addSpecialRate(propertyId: string, input: Omit<SpecialRate, 'id'>) {
  return transaction(store => {
    const rate = store.rates[propertyId]
    ensure(rate, 'Коттедж не найден.')
    ensure(validPrice(input.price), 'Введите целую неотрицательную цену в рублях.')
    ensure(isDate(input.startDate) && isDate(input.endDate) && input.startDate <= input.endDate, 'Проверьте даты особого тарифа.')
    const single = input.startDate === input.endDate
    ensure(!rate.specials.some(s => (s.startDate === s.endDate) === single && s.startDate <= input.endDate && input.startDate <= s.endDate),
      'Тариф такого приоритета уже действует в этом периоде. Удалите прежний тариф или выберите другие даты.')
    const special = { ...input, id: id('RT') }
    rate.specials.push(special)
    return special
  })
}
export function removeSpecialRate(propertyId: string, specialId: string) {
  return transaction(store => {
    const rate = store.rates[propertyId]
    ensure(rate?.specials.some(s => s.id === specialId), 'Особый тариф не найден.')
    rate.specials = rate.specials.filter(s => s.id !== specialId)
  })
}
export function updateSettings(input: Partial<Settings>) {
  return transaction(store => {
    const settings = { ...store.settings, ...input, timezone: zone, demoMode: true }
    ensure(settings.complexName.trim(), 'Укажите название комплекса.')
    ensure([settings.checkInTime, settings.checkOutTime].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)),
      'Укажите время заезда и выезда.')
    ensure(Number.isSafeInteger(settings.minimumNights) && settings.minimumNights > 0 && settings.minimumNights <= MAX_QUOTE_NIGHTS,
      'Минимальное число ночей должно быть целым числом от 1 до 3 660.')
    ensure(Number.isSafeInteger(settings.reservationDuration) && settings.reservationDuration > 0 &&
      Number.isFinite(new Date(Date.now() + settings.reservationDuration * 60000).getTime()),
      'Продолжительность резерва задаётся целым числом минут больше нуля.')
    store.settings = settings
  })
}
export function resetDemo() {
  return transaction(store => { Object.assign(store, createSeed()) })
}
