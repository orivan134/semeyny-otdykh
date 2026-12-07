import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Arrow, Photo } from './Hero'
import { properties } from './domain'
import './gallery.css'

export const photos = [
  { house: 'a-frame', file: 'a-frame', title: 'Панорамный фасад' },
  { house: 'spa-exclusive', file: 'spa-exclusive-detail', title: 'Финская сауна' },
  { house: 'spa-relax', file: 'spa-relax', title: 'Бассейн с водопадом' },
  { house: 'a-frame', file: 'a-frame-detail', title: 'За общим столом' },
  { house: 'spa-relax', file: 'spa-relax-detail', title: 'Кедровое фурако' },
  { house: 'spa-exclusive', file: 'spa-exclusive', title: 'Тропический ливень' },
]

const houseName = (id: string) => properties.find(p => p.id === id)!.name
const allowMotion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

// A single uniform scale preserves the architecture. Insets reproduce the thumbnail's cover crop.
function frameMotion(image: HTMLImageElement, thumb: HTMLElement | null, closing: boolean) {
  if (!thumb || !allowMotion() || !image.animate) return
  const to = image.getBoundingClientRect()
  const from = thumb.getBoundingClientRect()
  if (!to.width || !to.height || !from.width || from.bottom <= 0 || from.top >= innerHeight) return
  const scale = Math.max(from.width / to.width, from.height / to.height)
  const dx = from.left + from.width / 2 - to.left - to.width / 2
  const dy = from.top + from.height / 2 - to.top - to.height / 2
  const cropX = Math.max(0, (to.width - from.width / scale) / 2)
  const cropY = Math.max(0, (to.height - from.height / scale) / 2)
  const small = { transform: `translate(${dx}px,${dy}px) scale(${scale})`, clipPath: `inset(${cropY}px ${cropX}px)` }
  const large = { transform: 'translate(0,0) scale(1)', clipPath: 'inset(0px 0px)' }
  return image.animate(closing ? [large, small] : [small, large], {
    duration: closing ? 205 : 350,
    easing: closing ? 'cubic-bezier(.4,0,.35,1)' : 'cubic-bezier(.2,.72,.24,1)',
    fill: closing ? 'forwards' : 'none',
  })
}

export default function Gallery({ house }: { house?: string }) {
  const [filter, setFilter] = useState(house || 'all')
  const [index, setIndex] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const gallery = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const animation = useRef<Animation | undefined>(undefined)
  const expanding = useRef(false)
  const oldFrames = useRef<Map<string, DOMRect> | null>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const slideDirection = useRef(0)
  const list = photos.filter(photo => filter === 'all' || photo.house === filter)
  const portfolio = !house && filter === 'all'
  const active = index === null ? null : list[index]
  const thumbFor = (file: string) => gallery.current?.querySelector<HTMLElement>(`[data-file="${file}"] .tile-image`) ?? null

  useEffect(() => {
    if (!gallery.current || !allowMotion() || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return
        observer.unobserve(target)
        target.classList.add('tile-revealed')
      })
    }, { threshold: .12 })
    gallery.current.querySelectorAll('.tile-image:not(.tile-revealed)').forEach(frame => observer.observe(frame))
    return () => observer.disconnect()
  }, [filter])

  function selectFilter(next: string) {
    if (next === filter) return
    const frames = new Map<string, DOMRect>()
    if (allowMotion()) {
      gallery.current?.querySelectorAll<HTMLButtonElement>('[data-file]').forEach(tile => {
        frames.set(tile.dataset.file!, tile.getBoundingClientRect())
      })
    }
    oldFrames.current = frames
    setFilter(next)
  }

  useLayoutEffect(() => {
    const before = oldFrames.current
    oldFrames.current = null
    if (!before || !gallery.current || !allowMotion()) return
    const animations: Animation[] = []
    gallery.current.querySelectorAll<HTMLButtonElement>('[data-file]').forEach(tile => {
      if (!tile.animate) return
      const old = before.get(tile.dataset.file!)
      const box = tile.getBoundingClientRect()
      if (box.top > innerHeight || box.bottom < 0) return
      const dx = old ? Math.max(-60, Math.min(60, old.left - box.left)) : 18
      const dy = old ? Math.max(-26, Math.min(26, old.top - box.top)) : 0
      animations.push(tile.animate([
        { transform: `translate(${dx}px,${dy}px)` },
        { transform: 'translate(0,0)' },
      ], { duration: 245, easing: 'cubic-bezier(.2,.72,.24,1)' }))
    })
    return () => animations.forEach(a => a.cancel())
  }, [filter])

  useLayoutEffect(() => {
    if (!active || !dialog.current) return
    const node = dialog.current
    const opening = !node.open
    expanding.current = opening
    if (opening) node.showModal()
    const img = node.querySelector<HTMLImageElement>('.lightbox-photo img')
    if (!img) return
    if (opening) animation.current = frameMotion(img, thumbFor(active.file), false)
    else if (slideDirection.current && allowMotion() && img.animate) {
      animation.current = img.animate([
        { transform: `translateX(${slideDirection.current * 18}px)`, opacity: .8 },
        { transform: 'translateX(0)', opacity: 1 },
      ], { duration: 170, easing: 'ease-out' })
    }
    return () => { animation.current?.cancel(); animation.current = undefined }
  }, [active])

  function change(step: number, animate = true) {
    if (!dialog.current?.open || dialog.current.dataset.closing) return
    slideDirection.current = animate ? step : 0
    setIndex(current => ((current ?? 0) + step + list.length) % list.length)
  }

  function dismiss() {
    const node = dialog.current
    if (!node?.open || node.dataset.closing || !active) return
    if (expanding.current && animation.current?.playState === 'running' && allowMotion()) {
      node.dataset.closing = 'true'
      animation.current.reverse()
      animation.current.onfinish = () => node.close()
      return
    }
    animation.current?.cancel()
    const img = node.querySelector<HTMLImageElement>('.lightbox-photo img')
    const closing = img && frameMotion(img, thumbFor(active.file), true)
    if (!closing) { node.close(); return }
    node.dataset.closing = 'true'
    animation.current = closing
    closing.onfinish = () => node.close()
  }

  function resetViewer() {
    if (dialog.current) delete dialog.current.dataset.closing
    animation.current?.cancel()
    swipe.current = null
    setIndex(null)
    opener.current?.focus({ preventScroll: true })
  }

  return <section id={house ? 'property-gallery' : 'gallery'} className={'gallery-section site-wrap' + (house ? ' detail-gallery' : '')} aria-label="Галерея">
    <div className="gallery-head">
      <h2 className="section-title">{house ? 'В деталях' : 'Галерея'}</h2>
      <p className="gallery-note">Демо-изображения</p>
      {!house && <div className="filter-tabs" role="group" aria-label="Коттедж в галерее">
        {[['all','Все фотографии'], ...properties.map(p => [p.id, p.name])].map(([value,label]) =>
          <button key={value} aria-pressed={filter === value} onClick={() => selectFilter(value)}>{label}</button>)}
      </div>}
    </div>
    <div ref={gallery} className={'gallery-grid ' + (portfolio ? 'portfolio-grid' : 'pair')}>
      {list.map((photo, i) => <button className="gallery-tile" key={photo.file} data-file={photo.file} aria-haspopup="dialog"
        onClick={event => { opener.current = event.currentTarget; setIndex(i) }}>
        <span className="tile-image"><Photo file={photo.file} alt="" sizes={portfolio
          ? (i === 0 || i === 5 ? '(max-width: 760px) 94vw, (min-width: 2010px) 1205px, 60vw' : '(max-width: 760px) 94vw, (min-width: 2010px) 585px, 30vw')
          : '(max-width: 760px) 94vw, (min-width: 2010px) 975px, 50vw'} />
          <span className="tile-plus" aria-hidden="true"><Arrow direction="up-right" /></span></span>
        <span className="tile-caption"><span>{photo.title}</span><small>{houseName(photo.house)}</small></span>
      </button>)}
    </div>
    <dialog className="lightbox" ref={dialog} onClose={resetViewer} aria-label="Просмотр изображения"
      onClick={event => { if (event.target === event.currentTarget) dismiss() }}
      onCancel={event => { event.preventDefault(); dismiss() }}
      onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault()
          change(event.key === 'ArrowRight' ? 1 : -1, false)
        }
      }}>
      {active && <div className="lightbox-inner">
        <div className="lightbox-toolbar"><span>Демо-изображение</span><button autoFocus className="circle" aria-label="Закрыть фотографию" onClick={dismiss}>×</button></div>
        <div className="lightbox-photo" onClick={event => { if (event.target === event.currentTarget) dismiss() }}
          onTouchStart={event => { swipe.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null }}
          onTouchCancel={() => { swipe.current = null }}
          onTouchEnd={event => {
            if (!swipe.current) return
            const dx = event.changedTouches[0].clientX - swipe.current.x
            const dy = event.changedTouches[0].clientY - swipe.current.y
            swipe.current = null
            if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
              if (event.cancelable) event.preventDefault()
              change(dx < 0 ? 1 : -1)
            }
          }}>
          <Photo file={active.file} important alt={'Демо-изображение. ' + active.title} />
        </div>
        <div className="lightbox-foot"><div aria-live="polite"><p>{active.title}</p><small>{houseName(active.house)} · {(index ?? 0) + 1} из {list.length}</small></div>
          <div className="scene-arrows"><button className="circle" aria-label="Предыдущая фотография" onClick={() => change(-1)}><Arrow direction="left"/></button><button className="circle" aria-label="Следующая фотография" onClick={() => change(1)}><Arrow /></button></div></div>
      </div>}
    </dialog>
  </section>
}
