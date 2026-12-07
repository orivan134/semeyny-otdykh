import { expect, test } from '@playwright/test'

test('На холодном полном снимке видны все фотографии коттеджей и галереи', async ({ page }) => {
  await page.goto('/')
  const photos = page.locator('.house-image img, .house-detail img, .gallery-tile img')
  await expect(photos).toHaveCount(10)
  await page.evaluate(() => document.fonts.ready)
  const regions = await photos.evaluateAll(images => images.map(image => {
    const r = image.getBoundingClientRect()
    return { file: (image as HTMLImageElement).currentSrc, x: r.x + .2 * r.width, y: r.y + .2 * r.height, w: .6 * r.width, h: .5 * r.height }
  }))
  const shot = await page.screenshot({ fullPage: true, animations: 'disabled', scale: 'css' })
  const blank = await page.evaluate(async ({ regions, png }) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + png
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 16
    const ctx = canvas.getContext('2d')!
    return regions.filter(r => {
      ctx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, 16, 16)
      const pixels = ctx.getImageData(0, 0, 16, 16).data
      const red = pixels.filter((_, n) => n % 4 === 0)
      return Math.max(...red) - Math.min(...red) < 12
    }).map(r => r.file)
  }, { regions, png: shot.toString('base64') })
  expect(blank).toEqual([])
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('Смена сцены, фильтр галереи, клавиатура и возврат фокуса', async ({ page }) => {
  await page.goto('/')
  const scene = page.locator('.scene-meta a')
  await expect(scene).toHaveText('A-frame & SPA')
  await page.getByRole('button', { name: 'Следующий коттедж' }).click()
  await expect(scene).toHaveText('SPA Exclusive')
  await page.locator('.desk-links').getByRole('link', { name: 'Галерея' }).click()
  const gallery = page.locator('#gallery')
  await gallery.getByRole('button', { name: 'SPA Relax', exact: true }).click()
  await expect(gallery.locator('.gallery-tile')).toHaveCount(2)
  const first = gallery.locator('.gallery-tile').first()
  await first.click()
  const dialog = page.getByRole('dialog', { name: 'Просмотр изображения' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(dialog.locator('.lightbox-foot')).toContainText('Кедровое фурако')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(first).toBeFocused()
})

test('Мобильная навигация, календарь и ширина страниц', async ({ page }) => {
  for (const width of [320, 360, 390, 820]) {
    await page.setViewportSize({ width, height: width === 820 ? 1180 : 780 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'ВРЕМЯ ДЛЯ СВОИХ' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.setViewportSize({ width: 360, height: 780 })
  await page.getByRole('button', { name: 'Открыть меню' }).click()
  const menu = page.getByRole('dialog', { name: 'Навигация' })
  await menu.getByRole('link', {name:'Коттеджи', exact:true}).click()
  await expect(menu).not.toBeVisible()
  await expect(page).toHaveURL(/section=cottages/)
  await page.locator('.chapter-a-frame').getByRole('link', {name:'Проверить даты'}).click()
  await expect(page.locator('#property-booking h2').first()).toHaveText('Даты и стоимость')
  await expect(page.locator('#property-booking h2').first()).toBeInViewport()
  await page.reload()
  await expect(page.locator('.property-cover h1')).toHaveText('A-frame & SPA')
  await page.goto('/')
  await page.getByRole('button', {name:'Даты', exact:true}).click()
  await expect(page.getByRole('dialog', {name:'Даты отдыха'})).toBeVisible()
})
