'use client'

import { useState, useTransition } from 'react'
import {
  getSenditLabels,
  logWhatsAppContact,
  refreshSenditStatuses,
  saveDeliveryOptions,
  saveOrderNote,
  sendOrderToSendit,
  setOrderStatus,
  setPaymentStatus,
} from '@/lib/admin/actions'
import { PAYMENT_STATUS_LABEL, SENDIT_STATUS_LABEL, senditStatusStyle, STATUS_LABEL, STATUS_STYLE } from '@/lib/admin/labels'
import { ORDER_STATUSES, PAYMENT_STATUSES, type OrderStatus, type PaymentStatus } from '@/lib/types'
import { btn, input } from './ui'

export function OrderStatusSelect({ orderId, status, compact }: { orderId: string; status: OrderStatus; compact?: boolean }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="relative">
      <select
        aria-label="Statut de la commande"
        value={status}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value
          if (next === 'cancelled' && !confirm('Annuler cette commande ? Les pièces seront remises en stock.')) return
          setError(null)
          start(async () => {
            const res = await setOrderStatus(orderId, next)
            if (!res.ok) setError(res.error)
            else if (res.warning) setError(res.warning)
          })
        }}
        className={`cursor-pointer rounded-full border-0 py-1 pe-7 ps-3 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[status]} ${pending ? 'opacity-50' : ''} ${compact ? '' : 'text-sm'}`}
      >
        {ORDER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      {error ? <p className="absolute end-0 top-full z-10 mt-1 w-56 rounded-lg bg-red-50 px-2 py-1 text-xs text-red-800 shadow">{error}</p> : null}
    </div>
  )
}

export function StatusButtons({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  // The usual next step first.
  const next: Partial<Record<OrderStatus, OrderStatus>> = { new: 'confirmed', confirmed: 'shipped', shipped: 'delivered' }
  const go = (s: OrderStatus) => {
    if (s === 'cancelled' && !confirm('Annuler cette commande ? Les pièces seront remises en stock.')) return
    setError(null)
    start(async () => {
      const res = await setOrderStatus(orderId, s)
      if (!res.ok) setError(res.error)
      else if (res.warning) setError(res.warning)
    })
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {next[status] ? (
          <button type="button" disabled={pending} onClick={() => go(next[status]!)} className={btn.primary}>
            Marquer « {STATUS_LABEL[next[status]!]} »
          </button>
        ) : null}
        {ORDER_STATUSES.filter((s) => s !== status && s !== next[status]).map((s) => (
          <button key={s} type="button" disabled={pending} onClick={() => go(s)} className={s === 'cancelled' ? btn.danger : btn.secondary}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  )
}

export function PaymentStatusSelect({ orderId, status }: { orderId: string; status: PaymentStatus }) {
  const [pending, start] = useTransition()
  return (
    <select
      aria-label="Statut du paiement"
      value={status}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value
        start(async () => {
          await setPaymentStatus(orderId, v)
        })
      }}
      className={`${input} mt-0 w-auto py-1.5 text-sm`}
    >
      {PAYMENT_STATUSES.map((s) => (
        <option key={s} value={s}>
          {PAYMENT_STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  )
}

export function NoteForm({ orderId, note }: { orderId: string; note: string }) {
  const [value, setValue] = useState(note)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await saveOrderNote(orderId, value)
          setMsg(res.ok ? (res.message ?? 'Enregistré.') : res.error)
        })
      }}
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={3}
        placeholder="Ex. : appelée à 14h, confirme la taille M, livrer après 18h."
        className={input}
      />
      <div className="mt-2 flex items-center gap-3">
        <button type="submit" disabled={pending || value === note} className={btn.secondary}>
          Enregistrer la note
        </button>
        {msg ? <span className="text-sm text-mute">{msg}</span> : null}
      </div>
    </form>
  )
}

export type WhatsAppTemplate = { key: string; label: string; href: string }

export function WhatsAppButtons({ orderId, templates, phoneHref }: { orderId: string; templates: WhatsAppTemplate[]; phoneHref: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {templates.map((t) => (
        <a
          key={t.key}
          href={t.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void logWhatsAppContact(orderId, t.label)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1f7a4d] px-4 text-sm font-medium text-white hover:bg-[#186640]"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3z" />
          </svg>
          {t.label}
        </a>
      ))}
      <a href={phoneHref} className={btn.secondary}>
        Appeler
      </a>
    </div>
  )
}

type Tri = 'default' | 'yes' | 'no'
const tri = (v: boolean | null): Tri => (v === null ? 'default' : v ? 'yes' : 'no')

// What Sendit's courier needs to know about this parcel. Only the admin
// sets these; the shop never asks customers.
export function DeliveryForm({
  orderId,
  allowOpen,
  allowTry,
  isExchange,
  note,
  defaults,
}: {
  orderId: string
  allowOpen: boolean | null
  allowTry: boolean | null
  isExchange: boolean
  note: string
  defaults: { open: boolean; try: boolean }
}) {
  const initial = { allow_open: tri(allowOpen), allow_try: tri(allowTry), is_exchange: isExchange, delivery_note: note }
  const [value, setValue] = useState(initial)
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const changed = JSON.stringify(value) !== JSON.stringify(initial)
  const yesNo = (b: boolean) => (b ? 'Oui' : 'Non')
  const select = (key: 'allow_open' | 'allow_try', label: string, fallback: boolean) => (
    <label className="text-sm">
      <span className="text-xs text-mute">{label}</span>
      <select
        value={value[key]}
        onChange={(e) => setValue({ ...value, [key]: e.target.value as Tri })}
        className={`${input} mt-1 py-2 text-sm`}
      >
        <option value="default">Par défaut ({yesNo(fallback)})</option>
        <option value="yes">Oui</option>
        <option value="no">Non</option>
      </select>
    </label>
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await saveDeliveryOptions(orderId, value)
          setMsg(res.ok ? (res.message ?? 'Enregistré.') : res.error)
        })
      }}
      className="grid gap-3"
    >
      <div className="grid grid-cols-2 gap-3">
        {select('allow_open', 'Autoriser l’ouverture', defaults.open)}
        {select('allow_try', 'Autoriser l’essayage', defaults.try)}
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.is_exchange}
          onChange={(e) => setValue({ ...value, is_exchange: e.target.checked })}
          className="mt-0.5 size-4 accent-burgundy"
        />
        <span>
          <span className="font-medium text-ink">Colis d’échange</span>
          <span className="block text-mute">Le livreur reprend l’ancien article en livrant le nouveau.</span>
        </span>
      </label>
      <label className="text-sm">
        <span className="text-xs text-mute">Note pour le livreur</span>
        <textarea
          value={value.delivery_note}
          onChange={(e) => setValue({ ...value, delivery_note: e.target.value })}
          rows={2}
          maxLength={300}
          placeholder="Ex. : appeler avant de passer, livrer après 18h."
          className={`${input} mt-1`}
        />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending || !changed} className={btn.secondary}>
          Enregistrer
        </button>
        {msg ? <span className="text-sm text-mute">{msg}</span> : null}
      </div>
    </form>
  )
}

// The order's parcel at Sendit: send it, follow it, print its label.
export function SenditPanel({
  orderId,
  code,
  status,
  error,
  configured,
}: {
  orderId: string
  code: string | null
  status: string | null
  error: string | null
  configured: boolean
}) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string; url?: string }>) =>
    start(async () => {
      const res = await fn()
      if (res.ok && res.url) window.open(res.url, '_blank', 'noopener')
      setMsg(res.ok ? (res.message ? { ok: true, text: res.message } : null) : { ok: false, text: res.error ?? 'Erreur.' })
    })

  if (!configured) {
    return <p className="text-sm text-mute">Sendit n’est pas connecté : ajoutez les clés API dans Netlify (voir Réglages).</p>
  }
  return (
    <div className="grid gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {status ? (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${senditStatusStyle(status)}`}>
            {SENDIT_STATUS_LABEL[status] ?? status}
          </span>
        ) : (
          <span className="text-mute">Pas encore envoyée à Sendit.</span>
        )}
        {code ? <span className="font-mono text-xs text-ink">{code}</span> : null}
      </div>
      {status === 'ERROR' && error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-900">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {!code ? (
          <button type="button" disabled={pending} onClick={() => run(() => sendOrderToSendit(orderId))} className={btn.primary}>
            {status === 'ERROR' ? 'Réessayer l’envoi' : 'Envoyer à Sendit'}
          </button>
        ) : (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => getSenditLabels([code]))} className={btn.secondary}>
              Étiquette (PDF)
            </button>
            <button type="button" disabled={pending} onClick={() => run(() => refreshSenditStatuses([orderId]))} className={btn.secondary}>
              Actualiser le suivi
            </button>
          </>
        )}
      </div>
      {msg ? <p className={msg.ok ? 'text-mute' : 'text-rose-800'}>{msg.text}</p> : null}
    </div>
  )
}

// Orders page: follow every parcel and print the labels of those waiting for pickup.
export function SenditBulk({ pendingCodes }: { pendingCodes: string[] }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line/70 bg-white px-4 py-3 text-sm">
      <span className="me-auto text-ink">
        Sendit : {pendingCodes.length ? `${pendingCodes.length} colis à remettre au livreur` : 'aucun colis en attente de ramassage'}
      </span>
      {pendingCodes.length ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await getSenditLabels(pendingCodes)
              if (res.ok && res.url) window.open(res.url, '_blank', 'noopener')
              setMsg(res.ok ? null : { ok: false, text: res.error })
            })
          }
          className={btn.secondary}
        >
          Imprimer les étiquettes
        </button>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await refreshSenditStatuses()
            setMsg(res.ok ? { ok: true, text: res.message ?? '' } : { ok: false, text: res.error })
          })
        }
        className={btn.secondary}
      >
        Actualiser le suivi
      </button>
      {msg ? <span className={`w-full ${msg.ok ? 'text-mute' : 'text-rose-800'}`}>{msg.text}</span> : null}
    </div>
  )
}
