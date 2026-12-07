import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import {
  STORAGE_KEY, addBlock, addDays, addSpecialRate, availability, createBooking, createSeed,
  expireHolds, getStore, isDate, nights, occupancy, quote, removeBlock, removeSpecialRate,
  resetDemo, setPropertyActive, today, updateBooking, updateRates, updateSettings,
} from '../src/domain.ts'

// Keep the exact browser persistence boundary without writing to a developer's personal storage.
const storage = new Map<string, string>()
let denyWrite = false
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem(key: string) { return storage.get(key) ?? null },
  setItem(key: string, value: string) {
    if (denyWrite) throw new Error('QuotaExceededError')
    storage.set(key, value)
  },
} })
beforeEach(async () => { denyWrite = false; storage.clear(); await resetDemo() })
const propertyId = 'a-frame'
const day = (offset: number) => addDays(today(), offset)
const input = () => ({
  propertyId, guestName: 'Тестовый гость', phone: '0000000000', guestsCount: 6,
  checkIn: day(31), checkOut: day(34),
})

test('календарные сутки в Серове, високосный февраль и несуществующие даты', () => {
  assert.equal(today(new Date('2024-02-28T19:00:00Z')), '2024-02-29')
  assert.equal(addDays('2024-02-29', 1), '2024-03-01')
  assert.equal(nights('2024-02-28', '2024-03-01'), 2)
  assert.equal(isDate('2025-02-29'), false)
  assert.equal(isDate('2024-02-30'), false)
  assert.equal(isDate('2024-2-2'), false)
})

test('15 демонстрационных броней, три независимых объекта и разные варианты доступности', () => {
  const s = getStore()
  assert.equal(s.bookings.length, 15)
  assert.equal(s.properties.length, 3)
  const free = (offset: number) => s.properties.filter(p => !availability(s, p.id, day(offset), day(offset + 1), 2))
  assert.equal(free(20).length, 3)
  assert.equal(free(3).length, 2)
  assert.equal(free(7).length, 0)
  assert.deepEqual(s.properties.filter(p => !availability(s, p.id, day(30), day(31), 21)).map(p => p.id), ['spa-exclusive'])
})

test('базовый тариф, пятница и суббота, приоритет индивидуальной цены внутри специального диапазона', async () => {
  // The chosen dates are independent of when CI runs.
  const seed = createSeed('2024-04-01')
  assert.equal(quote(seed, propertyId, '2024-05-02', '2024-05-05').total, 61000)
  await addSpecialRate(propertyId, { startDate: day(31), endDate: day(35), price: 25000 })
  await addSpecialRate(propertyId, { startDate: day(32), endDate: day(32), price: 19500 })
  const q = quote(getStore(), propertyId, day(31), day(34))
  assert.deepEqual(q.lines.map(l => l.price), [25000, 19500, 25000])
  assert.equal(q.total, 69500)
  await assert.rejects(addSpecialRate(propertyId, { startDate: day(35), endDate: day(38), price: 30000 }), /приоритета/)
  const single = getStore().rates[propertyId].specials.find(s => s.startDate === day(32))!
  await removeSpecialRate(propertyId, single.id)
  assert.equal(quote(getStore(), propertyId, day(31), day(34)).total, 75000)
})

test('резерв сразу блокирует пересекающийся интервал, разрешает заезд в день выезда', async () => {
  const b = await createBooking(input())
  assert.equal(b.status, 'new')
  assert.ok(Date.parse(b.reservationExpiresAt!) > Date.now())
  assert.equal(occupancy(getStore(), propertyId, day(33)), 'booked')
  assert.equal(availability(getStore(), propertyId, day(34), day(35), 2), null)
  await assert.rejects(createBooking({ ...input(), checkIn: day(30), checkOut: day(35) }), /заняты/)
  await assert.rejects(createBooking(input()), /заняты/)
  await updateBooking(b.id, { status: 'pending' })
  const confirmed = await updateBooking(b.id, { status: 'confirmed' })
  assert.equal(confirmed.reservationExpiresAt, null)
  const saved = JSON.parse(storage.get(STORAGE_KEY)!)
  assert.equal(saved.bookings.find((item: { id: string }) => item.id === b.id).status, 'confirmed')
})

test('отмена, перенос, изменение числа гостей и историю можно восстановить из хранилища', async () => {
  const b = await createBooking({ ...input(), status: 'confirmed', source: 'Телефон' })
  await assert.rejects(updateBooking(b.id, { checkIn: day(7), checkOut: day(8) }), /заняты/)
  assert.equal(getStore().bookings.find(r => r.id === b.id)?.checkIn, day(31))
  await updateBooking(b.id, { checkIn: day(40), checkOut: day(43), guestsCount: 7 })
  assert.equal(occupancy(getStore(), propertyId, day(32)), null)
  assert.equal(occupancy(getStore(), propertyId, day(41)), 'booked')
  await updateBooking(b.id, { status: 'cancelled' })
  assert.equal(occupancy(getStore(), propertyId, day(41)), null)
  assert.ok(getStore().events.filter(e => e.bookingId === b.id).some(e => e.previousValue === day(31) && e.newValue === day(40)))
  assert.equal(JSON.parse(storage.get(STORAGE_KEY)!).bookings[0].status, 'cancelled')
})

test('качество входных данных и настройки минимальной продолжительности', async () => {
  await assert.rejects(createBooking({ ...input(), phone: '1234567890' }), /тестовый номер/)
  await assert.rejects(createBooking({ ...input(), guestName: '   ' }), /тестовое имя/)
  await assert.rejects(createBooking({ ...input(), guestsCount: 21 }), /20 гостей/)
  await assert.rejects(createBooking({ ...input(), guestsCount: 0 }), /количество гостей/)
  await assert.rejects(createBooking({ ...input(), checkOut: day(31) }), /позже/)
  await assert.rejects(createBooking({ ...input(), checkOut: 'bad' }), /даты заезда/)
  await assert.rejects(createBooking({ ...input(), checkOut: '9999-12-31' }), /год выезда/)
  assert.deepEqual(quote(getStore(), propertyId, day(30), '9999-12-31'), { total: 0, lines: [] })
  await assert.rejects(createBooking({ ...input(), checkIn: day(-1) }), /позднее/)
  await updateSettings({ minimumNights: 4, reservationDuration: 15 })
  await assert.rejects(createBooking(input()), /Минимальное/)
  await assert.rejects(updateSettings({ reservationDuration: 0 }), /минут/)
  const b = await createBooking({ ...input(), checkOut: day(35) })
  assert.equal(Date.parse(b.reservationExpiresAt!) - Date.parse(b.createdAt), 15 * 60000)
})

test('истёкший резерв освобождается, не подтверждается и сохраняет запись в истории', async () => {
  const b = await createBooking(input())
  const store = structuredClone(getStore())
  const expiredAt = Date.parse(b.reservationExpiresAt!)
  expireHolds(store, expiredAt - 1)
  assert.equal(store.bookings.find(r => r.id === b.id)!.status, 'new')
  expireHolds(store, expiredAt)
  assert.equal(store.bookings.find(r => r.id === b.id)!.status, 'expired')
  assert.equal(occupancy(store, propertyId, day(32)), null)
  assert.equal(store.events.filter(e => e.bookingId === b.id && e.eventType.includes('истёк')).length, 1)
  storage.set(STORAGE_KEY, JSON.stringify(store))
  await assert.rejects(updateBooking(b.id, { status: 'confirmed' }), /истёк/)
  await createBooking(input())
})

test('снимок цены не меняется вместе с тарифом, ручное согласование сохраняет исходную детализацию', async () => {
  await updateRates(propertyId, { base: 13000, weekend: 15000, weekendDays: [] })
  const b = await createBooking({ ...input(), status: 'confirmed' })
  assert.equal(b.price, 39000)
  await updateRates(propertyId, { base: 30000, weekend: 50000, weekendDays: [0, 1, 2, 3, 4, 5, 6] })
  assert.equal(quote(getStore(), propertyId, b.checkIn, b.checkOut).total, 150000)
  assert.equal(getStore().bookings[0].price, 39000)
  const changed = await updateBooking(b.id, { price: 41000 })
  assert.equal(changed.price, 41000)
  assert.deepEqual(changed.priceBreakdown.map(l => l.price), [13000, 13000, 13000])
  await assert.rejects(updateRates(propertyId, { base: -1, weekend: 10000, weekendDays: [] }), /неотрицательные/)
})

test('техническая блокировка, снятие блокировки, отключение коттеджа', async () => {
  const block = await addBlock({ propertyId, startDate: day(30), endDate: day(35), reason: 'Ремонт' })
  assert.equal(occupancy(getStore(), propertyId, day(30)), 'blocked')
  assert.equal(occupancy(getStore(), propertyId, day(35)), null)
  await assert.rejects(createBooking(input()), /закрыт/)
  await removeBlock(block.id)
  const b = await createBooking(input())
  await assert.rejects(addBlock({ propertyId, startDate: day(31), endDate: day(32), reason: 'Уборка' }), /бронирование/)
  await setPropertyActive(propertyId, false)
  assert.equal(getStore().bookings[0].id, b.id)
  assert.match(availability(getStore(), propertyId, day(36), day(37), 2)!, /временно/)
  await updateBooking(b.id, { status: 'cancelled' })
})

test('одновременные отправки не создают дубликат; каждое изменение перечитывает внешние обновления', async () => {
  const both = await Promise.allSettled([createBooking(input()), createBooking(input())])
  assert.deepEqual(both.map(r => r.status).sort(), ['fulfilled', 'rejected'])
  const otherTab = JSON.parse(storage.get(STORAGE_KEY)!)
  otherTab.settings.contactInformation = 'Демо-контакт другой вкладки'
  storage.set(STORAGE_KEY, JSON.stringify(otherTab))
  await updateSettings({ checkOutTime: '11:00' })
  assert.equal(getStore().settings.contactInformation, 'Демо-контакт другой вкладки')
})

test('ручная запись предоплаты необязательна, проверяется относительно согласованной суммы и отражается в истории', async () => {
  assert.ok(getStore().bookings.every(b => b.prepayment === undefined))
  const b = await createBooking({ ...input(), status: 'confirmed', price: 25000, prepayment: 5000 })
  assert.equal(getStore().bookings[0].prepayment, 5000)
  await assert.rejects(updateBooking(b.id, { price: 4000 }), /предоплата/)
  await assert.rejects(updateBooking(b.id, { prepayment: -10 }), /предоплата/)
  await assert.rejects(updateBooking(b.id, { prepayment: 30000 }), /предоплата/)
  await updateBooking(b.id, { prepayment: 0 })
  assert.equal(getStore().bookings[0].prepayment, undefined)
  const saved = JSON.parse(storage.get(STORAGE_KEY)!)
  assert.equal(Object.hasOwn(saved.bookings[0], 'prepayment'), false)
  assert.ok(getStore().events.some(e => e.bookingId === b.id && e.previousValue === '5000' && e.newValue === ''))
})

test('сбой записи оставляет состояние неизменным, повреждённые данные восстанавливаются с копией', async () => {
  const before = JSON.stringify(getStore())
  denyWrite = true
  await assert.rejects(createBooking(input()), /хранилище/)
  assert.equal(JSON.stringify(getStore()), before)
  denyWrite = false
  storage.set(STORAGE_KEY, '{broken')
  await updateSettings({ checkOutTime: '11:00' })
  assert.equal(getStore().bookings.length, 15)
  assert.ok([...storage.entries()].some(([key, value]) => key.includes('.recovery.') && value === '{broken'))
})
