'use client'

import Link from 'next/link'
import { Wordmark } from '@/components/brand/Logo'
import { dictionaryFor } from '@/lib/i18n/dictionaries'
import { whatsappLink } from '@/lib/format'
import { productPath } from '@/lib/product'
import { BagIcon, UserIcon } from './icons'
import { LanguageLink } from './LanguageLink'
import { useStore } from './StoreContext'

// A white bar set in the page, as wide as the content: the logo, the links to
// the home page's sections, the language switch, then the cart and a button
// to the piece. On pages laid out in boxes ([data-boxed]) the gap around it
// takes their background.
export function Header() {
  const { locale, products, settings, cartCount, openPanel } = useStore()
  const t = dictionaryFor(locale)
  const home = `/${locale}`
  const buy = products[0] ? productPath(locale, products[0]) : `${home}#collection`
  const links = [
    { href: `${home}#collection`, label: t.nav.links.collection },
    { href: `${home}#histoire`, label: t.nav.links.story },
    { href: `${home}#faq`, label: t.nav.links.faq },
  ]
  const lang = 'px-1.5 text-[0.8125rem] font-medium uppercase tracking-[0.06em]'

  return (
    <header className="sticky top-0 z-40 bg-ivory-light px-2.5 pt-2.5 md:px-6 md:pt-3 [body:has([data-boxed])_&]:bg-ivory">
      <div className="mx-auto flex h-[60px] max-w-[1140px] items-center gap-3 border border-line bg-white px-4 md:h-[76px] md:gap-8 md:px-8">
        <Link href={home} aria-label="Royeel" className="shrink-0 text-burgundy">
          <Wordmark label={null} className="h-9 md:h-11" />
        </Link>

        <nav className="hidden items-center gap-7 text-[0.9375rem] text-ink lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-burgundy">
              {l.label}
            </Link>
          ))}
          {settings.whatsapp_number ? (
            <a href={whatsappLink(settings.whatsapp_number)} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-burgundy">
              {t.nav.links.contact}
            </a>
          ) : null}
        </nav>

        <div className="ms-auto flex items-center gap-1 md:gap-3">
          <span className="flex items-center text-mute" dir="ltr">
            {locale === 'fr' ? (
              <span className={`${lang} text-ink`}>FR</span>
            ) : (
              <LanguageLink locale={locale} className={`${lang} hover:text-ink`}>
                FR
              </LanguageLink>
            )}
            <span aria-hidden className="h-4 w-px bg-line" />
            {locale === 'ar' ? (
              <span className={`${lang} text-ink`}>AR</span>
            ) : (
              <LanguageLink locale={locale} className={`${lang} hover:text-ink`}>
                AR
              </LanguageLink>
            )}
          </span>
          <Link href="/admin" prefetch={false} aria-label={t.nav.admin} title={t.nav.admin} className="hidden p-2 text-burgundy/70 transition-colors hover:text-burgundy md:block">
            <UserIcon className="size-[22px]" />
          </Link>
          <button type="button" onClick={() => openPanel('cart')} aria-label={t.nav.cartLabel(cartCount)} className="relative hidden p-2 text-burgundy md:block">
            <BagIcon className="size-6" />
            <span className="absolute end-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-burgundy px-1 text-[10px] font-medium leading-none text-ivory">
              {cartCount}
            </span>
          </button>
          <Link
            href={buy}
            prefetch
            className="ms-1 inline-flex h-10 items-center rounded-full bg-burgundy px-5 text-[0.875rem] font-semibold text-ivory transition-colors hover:bg-burgundy-soft md:h-11 md:px-6"
          >
            {t.nav.buy}
          </Link>
        </div>
      </div>
    </header>
  )
}
