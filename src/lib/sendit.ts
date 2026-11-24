import 'server-only'
import { matchCity, orderRef } from '@/lib/format'
import { DISTRICT_IDS } from '@/lib/sendit-districts'
import { createServiceClient, isServiceConfigured } from '@/lib/supabase/service'
import type { OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/types'

// Sendit (https://app.sendit.ma), the delivery company. Its API creates the
// parcels, cancels them before pickup, prints labels and gives their status.
// Docs: https://app.sendit.ma/api/documentation
const API = 'https://app.sendit.ma/api/v1'
const PUBLIC_KEY = process.env.SENDIT_PUBLIC_KEY ?? ''
const SECRET_KEY = process.env.SENDIT_SECRET_KEY ?? ''

export const senditConfigured = Boolean(PUBLIC_KEY && SECRET_KEY)

// Parcels Sendit can still delete: not picked up yet.
const DELETABLE = ['PENDING', 'TO_PREPARE']
// Nothing will change any more.
const FINAL = ['DELIVERED', 'CANCELED', 'REJECTED', 'DELETED']
// On its way: the order counts as shipped.
const ON_THE_WAY = ['PICKEDUP', 'WAREHOUSE', 'TRANSIT', 'DISTRIBUTED', 'DELIVERING', 'UNREACHABLE', 'POSTPONED', 'SCHEDULED', 'NEW_DESTINATION']

let token: string | null = null

async function login() {
  const res = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ public_key: PUBLIC_KEY, secret_key: SECRET_KEY }),
    cache: 'no-store',
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.data?.token) throw new Error(`Connexion à Sendit refusée (${res.status}) : vérifiez les clés API.`)
  token = body.data.token as string
  return token
}

type SenditBody = { success?: boolean; message?: string; errors?: Record<string, string[] | string>; data?: Record<string, unknown> }

async function call(method: 'GET' | 'POST' | 'DELETE', path: string, payload?: unknown, retry = true): Promise<SenditBody> {
  if (!senditConfigured) throw new Error('Les clés API Sendit ne sont pas installées sur le serveur.')
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token ?? (await login())}`,
      Accept: 'application/json',
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  // The token expired: sign in again once.
  if ((res.status === 401 || res.status === 403) && retry) {
    token = null
    return call(method, path, payload, false)
  }
  const body = ((await res.json().catch(() => null)) ?? {}) as SenditBody
  if (!res.ok || body.success === false) {
    const details = body.errors ? Object.values(body.errors).flat().join(' ') : ''
    throw new Error(`Sendit : ${[body.message, details].filter(Boolean).join(' — ') || `erreur ${res.status}`}`)
  }
  return body
}

type Order = {
  id: string
  order_number: number
  status: OrderStatus
  full_name: string
  phone: string
  city: string
  address: string
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  total_mad: number
  allow_open: boolean | null
  allow_try: boolean | null
  is_exchange: boolean
  delivery_note: string
  sendit_code: string | null
  sendit_status: string | null
  order_items: { product_name: string; size_label: string; color_name: string; quantity: number }[]
}

const ORDER_FIELDS =
  'id, order_number, status, full_name, phone, city, address, payment_method, payment_status, total_mad, allow_open, allow_try, is_exchange, delivery_note, sendit_code, sendit_status, order_items(product_name, size_label, color_name, quantity)'

export type SendTrigger = 'placed' | 'confirmed' | 'manual'
export type SendResult = { ok: true; code: string } | { ok: false; error: string } | { ok: null }

// Creates the order's parcel at Sendit, once. Automatic triggers follow the
// mode chosen in the settings; "manual" is the admin's button.
export async function sendToSendit(orderId: string, trigger: SendTrigger): Promise<SendResult> {
  if (!isServiceConfigured) return { ok: false, error: 'Base de données non configurée.' }
  const supabase = createServiceClient()
  const [{ data: order }, { data: settings }] = await Promise.all([
    supabase.from('orders').select(ORDER_FIELDS).eq('id', orderId).single<Order>(),
    supabase.from('store_settings').select('sendit_mode, sendit_pickup_district_id, ozon_allow_open, ozon_allow_try').single(),
  ])
  if (!order || !settings) return { ok: false, error: 'Commande introuvable.' }

  if (trigger !== 'manual') {
    if (!senditConfigured || settings.sendit_mode === 'off') return { ok: null }
    if (trigger === 'placed' && settings.sendit_mode !== 'placed') return { ok: null }
    // A card payment goes out once it is paid.
    if (order.payment_method === 'card' && order.payment_status !== 'paid') return { ok: null }
  }
  if (order.sendit_code) return { ok: true, code: order.sendit_code }
  if (order.status === 'cancelled') return { ok: false, error: 'Commande annulée : rien à envoyer.' }

  // Claim the order so two triggers at once send one parcel. A claim older
  // than 5 minutes was interrupted and can be taken again.
  const stale = new Date(Date.now() - 5 * 60_000).toISOString()
  const { data: claimed } = await supabase
    .from('orders')
    .update({ sendit_status: 'SENDING', sendit_error: null, sendit_sent_at: new Date().toISOString() })
    .eq('id', orderId)
    .is('sendit_code', null)
    .or(`sendit_status.is.null,sendit_status.eq.ERROR,sendit_status.eq.DELETED,and(sendit_status.eq.SENDING,sendit_sent_at.lt.${stale})`)
    .select('id')
  if (!claimed?.length) return { ok: null }

  const fail = async (error: string): Promise<SendResult> => {
    await supabase.from('orders').update({ sendit_status: 'ERROR', sendit_error: error.slice(0, 500) }).eq('id', orderId)
    await supabase.from('order_events').insert({ order_id: orderId, kind: 'notification', message: `Envoi à Sendit impossible : ${error}` })
    return { ok: false, error }
  }

  const city = matchCity(order.city) ?? order.city
  const districtId = DISTRICT_IDS[city]
  if (!districtId) return fail(`la ville « ${order.city} » n’est pas dans la liste Sendit. Corrigez-la puis réessayez.`)
  if (!settings.sendit_pickup_district_id) return fail('choisissez la ville de ramassage dans Réglages → Sendit.')

  const items = order.order_items
    .map((i) => `${i.product_name}${i.color_name ? ` ${i.color_name}` : ''} T.${i.size_label}${i.quantity > 1 ? ` x${i.quantity}` : ''}`)
    .join(' + ')
  const allowOpen = order.allow_open ?? settings.ozon_allow_open ?? true
  const allowTry = order.allow_try ?? settings.ozon_allow_try ?? true
  // Already paid by card or transfer: nothing to collect.
  const amount = order.payment_method === 'cod' && order.payment_status !== 'paid' ? order.total_mad : 0

  try {
    const res = await call('POST', '/deliveries', {
      pickup_district_id: settings.sendit_pickup_district_id,
      district_id: districtId,
      name: order.full_name,
      amount,
      address: order.address,
      phone: order.phone.replace(/^\+212/, '0'),
      comment: [order.is_exchange ? "COLIS D'ÉCHANGE : reprendre l'ancien article" : '', order.delivery_note].filter(Boolean).join(' · ') || null,
      reference: orderRef(order.order_number),
      allow_open: allowOpen ? 1 : 0,
      allow_try: allowTry ? 1 : 0,
      products_from_stock: 0,
      products: items,
      option_exchange: 0,
    })
    const code = String(res.data?.code ?? '')
    if (!code) return fail('Sendit n’a pas renvoyé de code de colis.')
    const status = String(res.data?.status ?? 'PENDING')
    await supabase.from('orders').update({ sendit_code: code, sendit_status: status, sendit_error: null }).eq('id', orderId)
    await supabase.from('order_events').insert({
      order_id: orderId,
      kind: 'notification',
      message: `Envoyée à Sendit : colis ${code}`,
      data: { sendit_code: code, trigger },
    })
    return { ok: true, code }
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e))
  }
}

// The order was cancelled: deletes its parcel while Sendit has not picked it up.
export async function cancelAtSendit(orderId: string): Promise<{ ok: boolean; message: string }> {
  if (!isServiceConfigured) return { ok: false, message: 'Base de données non configurée.' }
  const supabase = createServiceClient()
  const { data: order } = await supabase.from('orders').select('sendit_code, sendit_status').eq('id', orderId).single()
  if (!order?.sendit_code) {
    // Not sent: just forget an earlier error.
    if (order?.sendit_status === 'ERROR') await supabase.from('orders').update({ sendit_status: null, sendit_error: null }).eq('id', orderId)
    return { ok: true, message: '' }
  }
  if (FINAL.includes(order.sendit_status ?? '')) return { ok: true, message: '' }
  const log = (message: string) => supabase.from('order_events').insert({ order_id: orderId, kind: 'notification', message })
  if (!DELETABLE.includes(order.sendit_status ?? '')) {
    const message = `Le colis ${order.sendit_code} est déjà parti : annulez-le auprès de Sendit.`
    await log(message)
    return { ok: false, message }
  }
  try {
    await call('DELETE', `/deliveries/${encodeURIComponent(order.sendit_code)}`)
    // The code is freed so the order can be sent again if it is restored.
    await supabase.from('orders').update({ sendit_code: null, sendit_status: 'DELETED' }).eq('id', orderId)
    await log(`Colis ${order.sendit_code} supprimé chez Sendit.`)
    return { ok: true, message: '' }
  } catch (e) {
    const message = `Suppression du colis ${order.sendit_code} chez Sendit impossible : ${e instanceof Error ? e.message : e}`
    await log(message)
    return { ok: false, message }
  }
}

// Reads the parcels' statuses at Sendit and moves the orders along:
// picked up -> shipped, delivered -> delivered.
export async function refreshSendit(orderIds?: string[]) {
  if (!senditConfigured || !isServiceConfigured) return 0
  const supabase = createServiceClient()
  let query = supabase
    .from('orders')
    .select('id, status, sendit_code, sendit_status')
    .not('sendit_code', 'is', null)
    .not('sendit_status', 'in', `(${FINAL.join(',')})`)
    .order('sendit_sent_at', { ascending: true })
    .limit(80)
  if (orderIds) query = query.in('id', orderIds)
  const { data: orders } = await query
  let changed = 0
  for (const o of orders ?? []) {
    try {
      const res = await call('GET', `/deliveries/${encodeURIComponent(o.sendit_code!)}`)
      const status = String(res.data?.status ?? '')
      if (!status || status === o.sendit_status) continue
      changed++
      await supabase.from('orders').update({ sendit_status: status }).eq('id', o.id)
      let next: OrderStatus | null = null
      if (status === 'DELIVERED' && !['delivered', 'exchanged', 'cancelled'].includes(o.status)) next = 'delivered'
      else if (ON_THE_WAY.includes(status) && ['new', 'confirmed'].includes(o.status)) next = 'shipped'
      if (next) await supabase.rpc('apply_order_status', { p_order_id: o.id, p_status: next, p_note: `Sendit : ${status}`, p_actor: null })
      else await supabase.from('order_events').insert({ order_id: o.id, kind: 'notification', message: `Sendit : ${status}` })
    } catch (e) {
      console.error('Sendit status', o.sendit_code, e)
    }
  }
  return changed
}

// Same, at most every 10 minutes per server instance: run when the admin
// opens the orders, so statuses stay fresh without a scheduled job.
let lastRefresh = 0
export async function refreshSenditThrottled() {
  if (Date.now() - lastRefresh < 10 * 60_000) return
  lastRefresh = Date.now()
  await refreshSendit()
}

// PDF of the labels to stick on the parcels (A4, or 10 x 10 cm thermal).
export async function senditLabelsUrl(codes: string[], thermal = false) {
  const res = await call('POST', '/deliveries/getlabels', { codesToPrint: codes.join(','), printFormat: thermal ? 1 : 0 })
  // Sendit answers { fileUrl } at the top level (its docs say under "data").
  const body = res as SenditBody & { fileUrl?: string }
  const url = String(body.fileUrl ?? body.data?.fileUrl ?? '')
  if (!url.startsWith('https://')) throw new Error('Sendit n’a pas renvoyé le fichier des étiquettes.')
  return url
}

// Pickup cities offered by Sendit, for the settings.
export async function senditPickupCities(): Promise<{ id: number; name: string }[]> {
  const res = await call('GET', '/districts/pickup-cities')
  const list = (res.data as unknown as { id: number; name: string }[]) ?? []
  return list.map((c) => ({ id: Number(c.id), name: String(c.name) })).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
