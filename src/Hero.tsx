import { useEffect, useRef, useState } from 'react'
import './hero.css'
import { SearchBar } from './Booking'
import { useStore } from './domain'

export function Arrow({ direction = 'right' }: { direction?: 'right' | 'left' | 'up-right' | 'down' }) {
  return <svg className={'site-arrow dir-' + direction} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 12h17m-7-7 7 7-7 7" /></svg>
}

export function Brand({ signature = false }: { signature?: boolean }) {
  return <a className={'brand' + (signature ? ' brand-signature' : '')} href="#/" aria-label="Семейный отдых — на главную"
    onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.currentTarget.closest('dialog')?.close()
      if (location.hash === '#/') window.scrollTo(0, 0)
    }}>
    <span className="brand-art" aria-hidden="true" />
    {!signature && <span className="brand-name">Семейный отдых<small>Коттеджи и SPA</small></span>}
  </a>
}

const links = [['cottages', 'Коттеджи'], ['spa', 'SPA'], ['gallery', 'Галерея'], ['terms', 'Условия'], ['contacts', 'Контакты']]
export function sectionHref(id: string) { return '#/?section=' + id }
export function jump(id: string) {
  const href = sectionHref(id)
  if (location.hash !== href) location.hash = href
  else document.getElementById(id)?.scrollIntoView()
}
function chooseDates() {
  const detail = document.getElementById('property-booking')
  if (detail) { detail.scrollIntoView(); return }
  const calendar = document.querySelector<HTMLButtonElement>('.bk-date-trigger')
  if (calendar) { calendar.focus({ preventScroll: true }); calendar.click(); return }
  jump('booking')
}

export function Header({ overlay = false }: { overlay?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const close = () => dialog.current?.close()
    window.addEventListener('hashchange', close)
    return () => window.removeEventListener('hashchange', close)
  }, [])
  return <header className={'site-header' + (overlay ? ' over-photo' : '')}>
    <div className="header-inner site-wrap">
      <Brand />
      <nav className="desk-links" aria-label="Основное меню">{links.map(([id, title]) => <a key={id} href={sectionHref(id)} onClick={() => jump(id)}>{title}</a>)}</nav>
      <button className="header-book" onClick={chooseDates}><span className="book-long">Забронировать</span><span className="book-short">Даты</span><Arrow direction="up-right" /></button>
      <button className="menu-toggle" onClick={() => { dialog.current?.showModal(); setOpen(true) }} aria-label="Открыть меню" aria-expanded={open}>
        <svg viewBox="0 0 28 24" aria-hidden="true"><path d="M2 8h24M2 16h24" stroke="currentColor" strokeWidth="1.5" /></svg>
      </button>
    </div>
    <dialog ref={dialog} onClose={() => setOpen(false)} className="mobile-menu" aria-label="Навигация">
      <div className="menu-top"><Brand /><button className="circle" aria-label="Закрыть меню" onClick={() => dialog.current?.close()}>×</button></div>
      <nav>{links.map(([id, title]) => <a key={id} href={sectionHref(id)} onClick={() => {dialog.current?.close(); jump(id)}}>{title}<Arrow direction="up-right" /></a>)}</nav>
      <button className="solid-action" onClick={() => {dialog.current?.close(); chooseDates()}}>Выбрать даты <Arrow /></button>
    </dialog>
  </header>
}

export const scenes = [
  { id: 'a-frame', description: 'Панорамный фасад A-frame у открытого бассейна' },
  { id: 'spa-exclusive', description: 'Тропический ливень над крытым бассейном' },
  { id: 'spa-relax', description: 'Крытый бассейн с водопадом и лежаками' },
]

export function Photo({ file, alt, important = false, sizes = '100vw' }: { file: string; alt: string; important?: boolean; sizes?: string }) {
  const base = './media/' + file
  const [width, height] = file.endsWith('-detail') ? [1536, 1024] : [1672, 941]
  return <img src={base + '.webp'} srcSet={base + '-sm.webp 760w, ' + base + '.webp ' + width + 'w'} sizes={sizes}
    alt={alt} width={width} height={height} loading="eager" fetchPriority={important ? 'high' : undefined} decoding="sync" />
}

export default function Hero() {
  const { properties } = useStore()
  const [{ active, previous }, setScene] = useState({ active: 0, previous: -1 })
  const film = useRef<HTMLDivElement>(null)
  const selection = useRef(0)
  const [loadError, setLoadError] = useState(false)
  const scene = scenes[active]
  const property = properties.find(p => p.id === scene.id)!
  async function change(step: number) {
    const next = (selection.current + step + scenes.length) % scenes.length
    selection.current = next
    setLoadError(false)
    const image = film.current?.querySelectorAll('img')[next]
    try {
      if (image && !(image.complete && image.naturalWidth)) await image.decode()
    } catch {
      if (selection.current === next) { selection.current = active; setLoadError(true) }
      return
    }
    if (selection.current === next) setScene(s => s.active === next ? s : { active: next, previous: s.active })
  }
  return <section className="hero" aria-labelledby="hero-title">
    <div className={'hero-film' + (previous >= 0 ? ' switched' : '')} ref={film}>{scenes.map((item, index) =>
      <picture key={item.id} className={'hero-picture scene-' + item.id + (index === active ? ' is-active' : index === previous ? ' is-previous' : '')} aria-hidden={index !== active}>
        {index === 0 && <source media="(max-width: 1000px) and (max-aspect-ratio: 4/5)" srcSet="./media/a-frame-portrait.webp" width="900" height="1599" />}
        <Photo file={item.id} alt={'Демо-изображение. ' + item.description} important={index === 0} />
      </picture>
    )}</div>
    <div className="hero-shade" />
    <Header overlay />
    <div className="hero-body">
      <div className="hero-message">
        <p className="hero-overline">Коттеджи и SPA в Серове</p>
        <h1 id="hero-title"><span className="hero-line"><span>ВРЕМЯ</span></span>{' '}<span className="hero-line"><span>ДЛЯ СВОИХ</span></span></h1>
      </div>
    </div>
    <div className="hero-end site-wrap">
      <div className="scene-nav">
        <div className="scene-meta" aria-live="polite">
          <span className="scene-count">0{active + 1}<i aria-hidden="true" />03</span>
          <a href={'#/cottage/' + scene.id}>{property.name} <Arrow direction="up-right" /></a>
        </div>
        <div className="scene-arrows"><button className="circle" onClick={() => change(-1)} aria-label="Предыдущий коттедж"><Arrow direction="left"/></button><button className="circle" onClick={() => change(1)} aria-label="Следующий коттедж"><Arrow /></button></div>
      </div>
      <div className="hero-search" id="booking"><SearchBar /></div>
      <div className="hero-baseline"><a href={sectionHref('cottages')} onClick={() => jump('cottages')}><Arrow direction="down"/> К коттеджам</a><span role="status">{loadError ? 'Демо-изображение · Следующий кадр не загрузился' : 'Демо-изображение'}</span></div>
    </div>
  </section>
}
