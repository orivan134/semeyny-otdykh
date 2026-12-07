import { useEffect, useRef, useState } from 'react'
import BookingInvitation from './BookingInvitation'
import Gallery from './Gallery'
import { Arrow, Header, Photo, sectionHref } from './Hero'
import { useStore } from './domain'
import type { Property } from './domain'
import './editorial.css'

const rubles = new Intl.NumberFormat('ru-RU')
const priceRange = (p: Property) => rubles.format(p.minPrice) + ' – ' + rubles.format(p.maxPrice) + ' ₽'
const propertyPath = (p: Property) => '#/cottage/' + p.slug
const details: Record<string, { heading: string; lead: string; file: string; spa: string; spaName: string; spaFile: string; spaCount: number }> = {
  'spa-exclusive': { heading: 'Тропический ливень', lead: 'Крытый бассейн с тропическим ливнем, финская сауна и турецкий хамам. После воды и пара можно собраться за большим столом.', file: 'spa-exclusive', spa: 'Сауна с можжевельником и розовой гималайской солью. Рядом — хамам, бассейн с тропическим ливнем и сибирский чан.', spaName: 'Финская сауна', spaFile: 'spa-exclusive-detail', spaCount: 6 },
  'a-frame': { heading: 'Бассейн под небом', lead: 'За панорамным фасадом — два этажа и стол на двенадцать человек. Из русской бани можно выйти к тёплому бассейну под открытым небом.', file: 'a-frame-detail', spa: 'Тёплый бассейн под открытым небом, русская баня с можжевельником и сибирский чан.', spaName: 'Бассейн под небом', spaFile: 'a-frame', spaCount: 5 },
  'spa-relax': { heading: 'Вода и кедр', lead: 'В доме — бассейн с водопадом, лежаки и ароматический хамам. Под открытым небом — фурако из алтайского кедра.', file: 'spa-relax', spa: 'Купель из алтайского кедра под открытым небом. В доме — бассейн с водопадом и ароматический хамам.', spaName: 'Кедровое фурако', spaFile: 'spa-relax-detail', spaCount: 5 },
}

function useReveals() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!root.current || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('in-view'); observer.unobserve(entry.target) }
      })
    }, { threshold: .12 })
    root.current.querySelectorAll('.house-image, .house-heading, .house-detail, .spa-scene, .spa-bottom').forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [])
  return root
}

function HouseChapter({ property: p }: { property: Property }) {
  return <article className={'house-chapter chapter-' + p.id} aria-labelledby={'chapter-' + p.id}>
    <header className="house-heading">
      <h3 id={'chapter-' + p.id}><a href={propertyPath(p)}>{p.name}</a></h3>
      <p className="house-spec"><span>{p.area} м²</span><span>До {p.capacity} гостей</span></p>
    </header>
    <a className="house-image" href={propertyPath(p)}>
      <Photo file={details[p.id].file} alt={'Открыть коттедж ' + p.name} sizes={p.id === 'a-frame' ? '100vw' : '(max-width: 760px) 100vw, 62vw'} /><span className="image-credit">Демо-изображение</span>
    </a>
    {p.id === 'spa-relax' && <figure className="house-detail"><Photo file="spa-relax-detail" alt="Кедровая купель фурако" sizes="(max-width: 760px) 35vw, 29vw" /><figcaption>Фурако · Демо-изображение</figcaption></figure>}
    <div className="house-copy">
      <p className="house-description">{details[p.id].lead}</p>
      <div className="house-purchase"><p className="house-price">{priceRange(p)}</p>
        <div className="house-actions"><a className="dates-link" href={propertyPath(p) + '?section=property-booking'}>Проверить даты <Arrow /></a><a className="text-link" href={propertyPath(p)}>О коттедже <Arrow direction="up-right"/></a></div>
      </div>
    </div>
  </article>
}

function SpaScene() {
  const { properties } = useStore()
  const [active, setActive] = useState('spa-exclusive')
  const [unavailable, setUnavailable] = useState(false)
  const pictures = useRef<HTMLDivElement>(null)
  const request = useRef(0)
  useEffect(() => () => { request.current += 1 }, [])
  const house = properties.find(p => p.id === active)!
  async function show(id: string) {
    const sequence = ++request.current
    const img = pictures.current?.querySelector<HTMLImageElement>('[data-house="' + id + '"] img')
    setUnavailable(false)
    if (img && !img.naturalWidth) {
      try { await img.decode() } catch {
        if (sequence === request.current) setUnavailable(true)
        return
      }
    }
    if (sequence === request.current) setActive(id)
  }
  return <section id="spa" className="spa-scene" aria-labelledby="spa-title">
    <div className="spa-pictures" ref={pictures}>{properties.map(p => <div key={p.id} data-house={p.id} className={'spa-picture' + (active === p.id ? ' current' : '')} aria-hidden={active !== p.id}>
      <Photo file={details[p.id].spaFile} alt={'Демо-изображение. ' + details[p.id].spaName + ', ' + p.name} />
    </div>)}</div>
    <div className="spa-inner site-wrap">
      <div className="spa-top"><h2 id="spa-title">Собственное SPA</h2><span className="image-credit">Демо-изображение</span></div>
      <div className="spa-bottom">
        <div aria-live="polite" className="spa-content"><div key={active}>
          <h3>{details[active].spaName}</h3><p>{details[active].spa}</p><a className="text-link" href={propertyPath(house)}>О коттедже <Arrow direction="up-right" /></a>
        </div></div>
        <div className="spa-select"><div className="spa-tabs" role="group" aria-label="SPA в коттедже">{properties.map(item => <button key={item.id} aria-pressed={active === item.id} onClick={() => show(item.id)}>{item.name}<Arrow /></button>)}</div>
          {unavailable && <p role="status">Изображение не загрузилось. Выберите коттедж ещё раз.</p>}
        </div>
      </div>
    </div>
  </section>
}

const faqs = [
  ['Как забронировать коттедж?', 'Выберите даты и количество гостей. Откройте свободный коттедж, проверьте расчёт и заполните тестовую заявку.'],
  ['Как подтверждается бронирование?', 'В демоверсии заявка временно удерживает даты. Администратор может подтвердить её в RETREAT OS. Время до окончания резерва указано в заявке.'],
  ['Можно ли изменить даты?', 'Да. В демоверсии администратор открывает бронь, выбирает свободный период и сохраняет перенос. Для реальной поездки изменения нужно согласовать с комплексом.'],
  ['Как узнать окончательную стоимость?', 'Календарь показывает демонстрационный расчёт по ночам. Окончательную стоимость и условия аренды подтверждает администратор комплекса.'],
  ['Сколько гостей можно пригласить?', 'SPA Exclusive принимает до 25 гостей, A-frame & SPA и SPA Relax — до 20. В каждом доме 10 основных спальных мест. Ещё два возможны по предварительной договорённости.'],
  ['Какие SPA-удобства есть в домах?', 'В SPA Exclusive есть крытый бассейн, финская сауна и хамам. В A-frame & SPA — открытый бассейн и русская баня. В SPA Relax — бассейн с водопадом, ароматический хамам и кедровое фурако. Полный состав указан на странице дома.'],
]

export function Chapters() {
  const { properties } = useStore()
  const revealRoot = useReveals()
  return <div className="home-chapters" ref={revealRoot}>
    <section id="cottages" className="homes-section">
      <header className="intro-row site-wrap">
        <h2 className="section-title"><span>Три пространства.</span>{' '}<span>Один повод собраться.</span></h2>
        <p>Выберите свой формат отдыха: просторный SPA-коттедж, архитектурный A-frame или камерный SPA Relax.</p>
      </header>
      {properties.map(p => <HouseChapter key={p.id} property={p} />)}
    </section>
    <SpaScene /><Gallery />
    <BookingInvitation />
    <section id="terms" className="terms site-wrap"><h2 className="section-title">Условия отдыха</h2>
      <div className="faq-list">{faqs.map(([q,a]) => <details key={q}><summary>{q}<span aria-hidden="true"/></summary><p>{a}</p></details>)}</div>
    </section>
  </div>
}

export function DetailContent({ property: p }: { property: Property }) {
  const split = details[p.id].spaCount
  return <>
    <section className={'property-cover cover-' + p.id}>
      <div className="property-cover-photo"><Photo file={p.id} important alt={'Демо-изображение ' + p.name} /></div>
      <Header overlay /><div className="property-cover-base site-wrap"><a className="back-link" href={sectionHref('cottages')}><Arrow direction="left"/> Все коттеджи</a>
        <h1>{p.name}</h1><div className="cover-baseline"><span>Серов, Свердловская область</span><span>Демо-изображение</span></div></div>
    </section>
    <div className="property-facts site-wrap"><dl><div><dt>Площадь</dt><dd>{p.area} м²</dd></div><div><dt>Вместимость</dt><dd>До {p.capacity} гостей</dd></div><div><dt>Спальные места</dt><dd>{p.sleepingPlaces} основных</dd></div></dl>
      <button className="solid-action" onClick={() => document.getElementById('property-booking')?.scrollIntoView()}>Проверить даты <Arrow direction="down"/></button></div>
    <section className="property-story site-wrap"><div><h2 className="section-title">{details[p.id].heading}</h2><p>{p.description}</p>
       <p>Ещё {p.extraSleepingPlaces} спальных места возможны по предварительной договорённости.</p></div>
      <div className="amenities">
        <h3>SPA и пространство</h3><ul>{p.amenities.slice(0, split).map(x => <li key={x}>{x}</li>)}</ul>
        <details><summary>Удобства дома <span>+</span></summary><ul>{p.amenities.slice(split).map(x => <li key={x}>{x}</li>)}</ul></details>
        <p className="rate-range">Опубликованный диапазон<strong>{priceRange(p)}</strong></p>
      </div>
    </section>
    <Gallery key={p.id} house={p.id} />
  </>
}

export function OtherHouses({ id }: { id: string }) {
  const { properties } = useStore()
  return <section className="other-houses site-wrap"><h2 className="section-title">Другие коттеджи</h2><div>{properties.filter(p => p.id !== id).map(p =>
    <a key={p.id} href={propertyPath(p)}><span>{p.name}</span><small>До {p.capacity} гостей</small><Arrow direction="up-right"/></a>)}</div></section>
}
