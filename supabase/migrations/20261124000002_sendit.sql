-- Orders go to Sendit by themselves through its API.
-- sendit_mode: 'off' (by hand only), 'confirmed' (when the order is confirmed,
-- by WhatsApp "Oui" or in the admin) or 'placed' (as soon as it is placed).

alter table public.store_settings
  add column sendit_mode text not null default 'confirmed' check (sendit_mode in ('off', 'confirmed', 'placed')),
  -- Sendit's id of the city where the courier collects the parcels.
  add column sendit_pickup_district_id integer;

alter table public.orders
  -- Parcel code given by Sendit (e.g. DH42FD0872).
  add column sendit_code text unique,
  -- Sendit's status (PENDING, PICKEDUP, DELIVERED…), or SENDING / ERROR on our side.
  add column sendit_status text,
  add column sendit_error text,
  add column sendit_sent_at timestamptz;

-- The server follows Sendit's statuses (picked up -> shipped, delivered).
grant execute on function public.apply_order_status(uuid, text, text, uuid) to service_role;

create index orders_sendit_status_idx on public.orders (sendit_status) where sendit_status is not null;
