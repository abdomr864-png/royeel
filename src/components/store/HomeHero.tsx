'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { dictionaryFor } from '@/lib/i18n/dictionaries'
import { formatPrice } from '@/lib/format'
import { pick } from '@/lib/localize'
import { isSoldOut, orderedImages, productPath } from '@/lib/product'
import { mediaUrl } from '@/lib/supabase/env'
import { useStore } from './StoreContext'
import { primaryButton } from './ui'

// Most cards under the banner.
const MAX_CARDS = 4

// Home banner: the featured piece in words on one side and in a large photo
// on the other. Further down, after 'between', a row of cards switches the
// piece shown (or its photo when the shop has a single piece) and scrolls back
// up to it; 'after' follows the cards.
export function HomeHero({ between, after }: { between?: React.ReactNode; after?: React.ReactNode }) {
  const { locale, products, settings } = useStore()
  const t = dictionaryFor(locale)
  const [index, setIndex] = useState(0)
  const [photo, setPhoto] = useState(0)

  const featured = products.slice(0, MAX_CARDS)
  const product = featured[index] ?? featured[0]
  if (!product) return null

  const single = featured.length === 1
  const images = orderedImages(product)
  const image = images[single ? photo : 0] ?? images[0]
  const name = pick(product, 'name', locale)
  const subtitle = pick(product, 'subtitle', locale)
  const href = productPath(locale, product)
  const cards = single
    ? images.slice(0, MAX_CARDS).map((img, i) => ({
        key: img.id,
        path: img.path,
        on: i === photo,
        pick: () => show(() => setPhoto(i)),
        name: pick(img, 'alt', locale) || t.product.photo(i + 1, images.length),
        price: null,
      }))
    : featured.map((p, i) => ({
        key: p.id,
        path: orderedImages(p)[0]?.path,
        on: i === index,
        pick: () => show(() => setIndex(i)),
        name: pick(p, 'name', locale),
        price: isSoldOut(p) ? t.product.outOfStock : formatPrice(p.price_mad, locale),
      }))

  function show(change: () => void) {
    change()
    document.getElementById('vitrine')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const stat = 'font-sans text-[1.5rem] font-semibold leading-none tracking-[-0.02em] text-ink md:text-[1.75rem]'
  const statLabel = 'mt-2 text-[0.6875rem] uppercase tracking-[0.12em] text-mute rtl:text-xs rtl:tracking-normal'

  return (
    <>
      <section id="vitrine" className="scroll-mt-28 overflow-hidden bg-white">
        <div className="grid md:grid-cols-[1.15fr_1fr] md:gap-6 md:px-12">
          <div className="relative order-first flex items-center justify-center px-6 pt-8 md:order-last md:min-h-[560px] md:px-0 md:py-12">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-5 select-none overflow-hidden whitespace-nowrap text-center font-sans text-[clamp(3.5rem,16vw,6.5rem)] font-bold uppercase leading-[0.85] tracking-[-0.03em] text-burgundy/[0.07] md:end-0 md:top-8 md:text-end md:text-[clamp(4rem,8vw,7rem)]"
            >
              {name.split(' ').pop()}
            </span>
            <span aria-hidden className="absolute left-1/2 top-1/2 size-[70%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-burgundy/10 blur-3xl" />
            <Link
              href={href}
              prefetch
              aria-label={name}
              className="relative mt-12 block aspect-[4/5] w-full max-w-[300px] md:mt-16 overflow-hidden rounded-3xl bg-ivory-dark shadow-[0_30px_50px_-20px_rgba(58,10,18,0.45)] md:max-w-[420px]"
            >
              {image ? (
                <Image
                  key={image.id}
                  src={mediaUrl(image.path)}
                  alt={pick(image, 'alt', locale) || name}
                  fill
                  preload
                  quality={90}
                  sizes="(min-width: 768px) 420px, 300px"
                  className="animate-[fade_0.6s_ease-out] object-cover object-top"
                />
              ) : null}
            </Link>
          </div>

          <div className="flex flex-col items-center justify-center px-5 pb-8 pt-8 text-center md:items-start md:px-0 md:py-14 md:text-start">
            <p className="eyebrow text-burgundy">{`${t.home.heroEyebrow} · ${t.product.categoryName}`}</p>
            <h1 className="mt-4 font-sans text-[2.125rem] font-semibold leading-[1.1] tracking-[-0.02em] text-ink md:mt-5 md:text-[3.25rem] rtl:leading-[1.3] rtl:tracking-normal">
              <span className="block">
                Royeel <span className="font-normal text-burgundy">·</span>
                {name}
              </span>
              {subtitle ? <span className="mt-1 block text-[0.62em] font-light tracking-[-0.01em] text-mute">{subtitle}</span> : null}
            </h1>

            <div className="mt-7 flex w-full flex-col items-center gap-5 md:mt-8 md:w-auto md:flex-row md:gap-7">
              <Link href={href} prefetch className={`${primaryButton} h-[3.25rem] w-full rounded-full px-9 uppercase tracking-[0.16em] md:w-auto rtl:tracking-normal`}>
                {t.home.heroCta}
              </Link>
              <a
                href="#histoire"
                className="group inline-flex items-center gap-2 text-[0.8125rem] font-medium uppercase tracking-[0.16em] text-ink rtl:text-[0.9375rem] rtl:tracking-normal"
              >
                {t.home.heroMore}
                <span aria-hidden className="text-burgundy transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1">
                  →
                </span>
              </a>
            </div>

            <dl className="mt-9 grid w-full grid-cols-3 gap-3 border-t border-line pt-7 md:mt-11 md:flex md:w-auto md:gap-12">
              <div className="flex flex-col items-center md:items-start">
                <dd className={stat}>{formatPrice(product.price_mad, locale)}</dd>
                <dt className="mt-2 inline-block rounded-full bg-burgundy px-3 py-1 text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-ivory shadow-[0_8px_16px_-6px_rgba(91,11,24,0.6)] rtl:text-xs rtl:tracking-normal">
                  {t.product.new}
                </dt>
              </div>
              <div className="flex flex-col items-center md:items-start">
                <dd className={stat}>100%</dd>
                <dt className={statLabel}>{t.perks.made.title}</dt>
              </div>
              {settings.shipping_fee_mad === 0 ? (
                <div className="flex flex-col items-center md:items-start">
                  <dd className={stat}>{t.checkout.free}</dd>
                  <dt className={statLabel}>{t.checkout.shipping}</dt>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      </section>

      {between}

      {cards.length > 1 ? (
        <div role="tablist" className="grid gap-3 bg-white px-5 py-6 md:grid-cols-4 md:gap-4 md:px-12 md:py-7">
          {cards.map((card) => (
            <button
              key={card.key}
              type="button"
              role="tab"
              aria-selected={card.on}
              onClick={card.pick}
              className={`flex items-center gap-4 rounded-2xl border bg-white p-3 text-start transition-[border-color,box-shadow,translate] duration-300 ease-luxe hover:-translate-y-0.5 ${
                card.on ? 'border-burgundy shadow-[0_14px_30px_-18px_rgba(91,11,24,0.6)]' : 'border-line hover:border-burgundy/50'
              }`}
            >
              <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-ivory-light">
                {card.path ? <Image src={mediaUrl(card.path)} alt="" fill sizes="64px" className="object-cover object-top" /> : null}
              </span>
              <span className="min-w-0">
                {card.on ? (
                  <span className="block text-[0.625rem] font-semibold uppercase tracking-[0.12em] text-burgundy rtl:text-xs rtl:tracking-normal">
                    {t.home.discover}{' '}
                    <span aria-hidden className="inline-block rtl:-scale-x-100">
                      →
                    </span>
                  </span>
                ) : null}
                <span className="mt-0.5 line-clamp-2 block text-[0.9375rem] font-medium leading-snug text-ink">{card.name}</span>
                {card.price ? <span className="block text-[0.875rem] font-semibold text-burgundy">{card.price}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {after}
    </>
  )
}
