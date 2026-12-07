import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Results, PropertyBooking } from './Booking'
import Hero, { Arrow, Brand, Header, jump, sectionHref } from './Hero'
import { useStore } from './domain'
import { Chapters, DetailContent, OtherHouses } from './Public'
import './site.css'

const Admin = lazy(() => import('./Admin'))
const homeTitle = 'Семейный отдых — коттеджи и SPA в Серове'
function Footer() {
  const { settings } = useStore()
  return <footer id="contacts" className="site-footer"><div className="site-wrap">
    <div className="foot-top"><Brand signature /><div><p>Серов, Свердловская область</p>{settings.contactInformation && <p>{settings.contactInformation}</p>}</div><a className="foot-link" href={sectionHref('booking')} onClick={() => jump('booking')}>Выбрать даты <Arrow direction="up-right" /></a></div>
    <div className="foot-bottom"><p>Демонстрационная концепция. Изображения сгенерированы. Тестовые заявки сохраняются в этом браузере и не передаются владельцу. Оплата&nbsp;отключена.</p><a href="#/admin">RETREAT OS <Arrow direction="up-right"/></a></div>
  </div></footer>
}

function App() {
  const [hash, setHash] = useState(window.location.hash || '#/')
  const { properties } = useStore()
  useEffect(() => {
    const changed = () => setHash(location.hash || '#/')
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  const [route, query] = hash.slice(1).split('?')
  const section = new URLSearchParams(query).get('section')
  const isHome = route === '/' || route === ''
  const isAdmin = /^\/admin(\/|$)/.test(route)
  const isSearch = route === '/search'
  const property = route.startsWith('/cottage/') ? properties.find(p => p.slug === route.slice(9)) : undefined
  useLayoutEffect(() => {
    document.title = isHome ? homeTitle : isAdmin ? 'RETREAT OS — Семейный отдых' : isSearch ? 'Поиск коттеджей — Семейный отдых' : (property?.name || 'Страница не найдена') + ' — Семейный отдых'
    if (section) document.getElementById(section)?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [hash, section, isHome, isAdmin, isSearch, property?.name])
  if (isAdmin) return <Suspense fallback={<p className="route-loading">Открываем календарь…</p>}><Admin /></Suspense>
  return <div className="site"><a className="skip-link" href="#main" onClick={e => {e.preventDefault(); document.getElementById('main')?.focus()}}>К содержанию</a>
    {isHome ? <main id="main" tabIndex={-1}><Hero /><Chapters /></main> : <>
      {property ? <main id="main" tabIndex={-1}><DetailContent key={property.id} property={property} /><PropertyBooking id={property.id} /><OtherHouses id={property.id} /></main>
      : <><Header /><main id="main" tabIndex={-1}>{isSearch ? <Results /> : <div className="site-wrap not-found"><h1>Страница не найдена</h1><a href="#/">На главную <Arrow /></a></div>}</main></>}
    </>}
    <Footer />
  </div>
}
createRoot(document.getElementById('root')!).render(<App />)
