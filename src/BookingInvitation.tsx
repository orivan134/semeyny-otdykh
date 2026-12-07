import { useEffect, useRef } from 'react'
import { SearchBar } from './Booking'
import './invitation.css'

export default function BookingInvitation() {
  const plate = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = plate.current
    if (!node || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      node.classList.add('invitation-enter')
      observer.disconnect()
    }, { threshold: .12 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return <section className="second-search booking-invitation" aria-labelledby="invitation-title">
    <div className="invitation-plate" ref={plate}>
      <div className="invitation-heading">
        <h2 className="section-title" id="invitation-title">
          <span>Когда хотите</span>{' '}<span>приехать?</span>
        </h2>
        <p>Выберите даты и количество гостей — покажем доступные коттеджи и предварительную стоимость.</p>
      </div>
      <SearchBar tone="light" label="Поиск свободных коттеджей" />
    </div>
  </section>
}
