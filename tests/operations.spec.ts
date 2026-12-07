import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

test.use({ viewport: { width: 1440, height: 900 } })

const anchor = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Yekaterinburg' }).format(new Date())
function day(offset: number) {
  const date = new Date(anchor + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
function room(property: string, start: string, end: string) {
  return '/#/cottage/' + property + '?in=' + start + '&out=' + end + '&guests=2'
}
function result(property: string, start: string, end: string) {
  return '/#/search?property=' + property + '&in=' + start + '&out=' + end + '&guests=2'
}
async function manualForm(page: Page, start: string, end: string, guest: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Создать бронь', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Коттедж').selectOption('spa-exclusive')
  await form.getByLabel('Заезд', { exact: true }).fill(start)
  await form.getByLabel('Выезд', { exact: true }).fill(end)
  await form.getByLabel('Имя гостя').fill(guest)
  return form
}

test('ручная бронь, пересечение, сохранение после перезагрузки и освобождение дат', async ({ page, context }) => {
  await page.goto('/#/admin')
  const start = day(30), end = day(32), guest = 'Тест ручной брони'
  const form = await manualForm(page, day(7), day(8), guest)
  await expect(form.getByRole('button', { name: 'Сохранить бронь' })).toBeDisabled()
  await expect(form.getByText(/Эти даты уже заняты/)).toBeVisible()
  await form.getByLabel('Заезд', { exact: true }).fill(start)
  await form.getByLabel('Выезд', { exact: true }).fill(end)
  await form.getByText('Внести предоплату вручную', { exact: true }).click()
  await form.getByLabel('Учтённая предоплата, ₽').fill('2400')
  await form.getByRole('button', { name: 'Сохранить бронь' }).click()
  await expect(form.getByRole('heading', { name: guest })).toBeVisible()
  await expect(form.locator('dl div').filter({ hasText: 'Предоплата учтена вручную' })).toContainText(/2\s*400/)
  const guestPage = await context.newPage()
  await guestPage.goto(result('spa-exclusive', start, end))
  const noRooms = guestPage.getByRole('heading', { name: 'На эти даты нет свободных коттеджей' })
  await expect(noRooms).toBeVisible()
  await page.goto('/#/admin/bookings')
  await page.reload()
  await page.getByRole('searchbox').fill(guest)
  await page.getByRole('button', { name: guest, exact: true }).click()
  await expect(form.getByText('Подтверждена', { exact: true }).first()).toBeVisible()
  await form.getByRole('button', { name: 'Отменить бронь' }).click()
  await form.getByRole('button', { name: 'Да, отменить' }).click()
  await expect(form.getByText('Отменена', { exact: true }).first()).toBeVisible()
  // The already-open guest tab receives a storage event and re-renders without refreshing.
  await expect(guestPage.getByRole('heading', { name: 'SPA Exclusive' })).toBeVisible()
})

test('выходной тариф меняет публичный калькулятор и сохраняет согласованную сумму', async ({ page, context }) => {
  let friday = 30
  while (new Date(day(friday) + 'T12:00:00Z').getUTCDay() !== 5) friday++
  const guest = 'Тест снимка тарифа'
  await page.goto('/#/admin')
  const form = await manualForm(page, day(friday), day(friday + 1), guest)
  await form.getByRole('button', { name: 'Сохранить бронь' }).click()
  const agreed = form.locator('dl div').filter({ has: page.getByText('Согласованная сумма', { exact: true }) }).locator('dd')
  await expect(agreed).toHaveText(/25\s*000/)
  const guestPage = await context.newPage()
  await guestPage.goto(room('spa-exclusive', day(friday + 7), day(friday + 8)))
  const estimate = guestPage.locator('.bk-estimate strong')
  await expect(estimate).toHaveText(/25\s*000/)
  await page.goto('/#/admin/rates')
  await page.getByLabel('Тариф выходного дня, ₽').fill('28400')
  await page.getByRole('button', { name: 'Сохранить тарифы' }).click()
  await expect(estimate).toHaveText(/28\s*400/)
  await guestPage.getByText('Расчёт по ночам', { exact: true }).click()
  await expect(guestPage.locator('.bk-breakdown li')).toContainText('Выходной')
  await page.goto('/#/admin/bookings')
  await page.getByRole('searchbox').fill(guest)
  await page.getByRole('button', { name: guest, exact: true }).click()
  await expect(agreed).toHaveText(/25\s*000/)
})

test('календарь отклоняет занятый заезд, разрешает выезд на границе и освобождает истёкший резерв', async ({ page, context }) => {
  // A fixed daytime clock also keeps the two selected dates inside the same calendar month.
  await page.clock.install({ time: new Date('2030-06-03T08:00:00Z') })
  await page.goto(room('spa-exclusive', '2030-06-10', '2030-06-11'))
  await expect(page.getByText(/Эти даты уже заняты/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Перейти к заявке' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click()
  const occupied = page.locator('[data-day="2030-06-10"]')
  await expect(occupied).toHaveAttribute('aria-disabled', 'true')
  await page.locator('[data-day="2030-06-08"]').click()
  await expect(occupied).toHaveAttribute('aria-disabled', 'false')
  await occupied.click()
  await page.getByRole('button', { name: 'Перейти к заявке' }).click()
  await page.getByRole('button', { name: 'Создать тестовую заявку' }).click()
  await expect(page.getByRole('heading', { name: 'Заявка создана' })).toBeVisible()
  const guestPage = await context.newPage()
  await guestPage.goto(result('spa-exclusive', '2030-06-08', '2030-06-10'))
  await expect(guestPage.getByRole('heading', { name: 'На эти даты нет свободных коттеджей' })).toBeVisible()
  await page.clock.fastForward(30 * 60 * 1000 + 500)
  await expect(page.getByRole('heading', { name: 'Резерв истёк' })).toBeVisible()
  await expect(guestPage.getByRole('heading', { name: 'SPA Exclusive' })).toBeVisible()
})

test('блокировка отображается в шахматке и публичном поиске, снятие возвращает коттедж в выдачу', async ({ page, context }) => {
  await page.goto('/#/admin')
  const guestPage = await context.newPage()
  const start = day(5), end = day(6)
  await guestPage.goto(result('spa-exclusive', start, end))
  const publicRoom = guestPage.getByRole('heading', { name: 'SPA Exclusive' })
  await expect(publicRoom).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть даты', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Коттедж').selectOption('spa-exclusive')
  await form.getByLabel('Закрыть с').fill(start)
  await form.getByLabel('Снова доступен с').fill(end)
  await form.getByLabel('Причина').selectOption('Ремонт')
  await form.getByRole('button', { name: 'Сохранить блокировку' }).click()
  const band = page.getByRole('button', { name: /Закрыто.*Ремонт/ })
  await expect(band).toBeVisible()
  await expect(guestPage.getByRole('heading', { name: 'На эти даты нет свободных коттеджей' })).toBeVisible()
  await guestPage.goto(room('spa-exclusive', start, end))
  await expect(guestPage.getByText(/На выбранные даты коттедж закрыт/)).toBeVisible()
  await band.click()
  await form.getByRole('button', { name: 'Снять блокировку' }).click()
  await expect(band).toHaveCount(0)
  await expect(guestPage.getByRole('button', { name: 'Перейти к заявке' })).toBeVisible()
  await guestPage.goto(result('spa-exclusive', start, end))
  await expect(publicRoom).toBeVisible()
})
