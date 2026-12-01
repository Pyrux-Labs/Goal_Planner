-- F10 · Payments (switched off): Mercado Pago and Polar credit purchases only
-- from verified webhooks, on the server, idempotently. paywall_enabled stays
-- false until Gino turns it on (activation checklist in docs/PLAN-v2.md).

insert into public.app_config (key, value, description) values
  ('prices', '{"annual_stats": {"usd": 2, "ars": 2500}}',
   'One-time price per product. ARS is what Mercado Pago charges; Polar uses its own product price (keep them in sync).')
on conflict (key) do nothing;

/**
 * Records a provider's verdict about one payment. Idempotent per
 * (provider, provider_ref) and monotonic: pending → paid → refunded, so a
 * replayed or out-of-order webhook never undoes a refund or a payment.
 * Returns the stored status.
 */
create function public.record_purchase(
  p_user_id uuid,
  p_provider text,
  p_provider_ref text,
  p_product text,
  p_status text,
  p_amount numeric default null,
  p_currency text default null,
  p_raw jsonb default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rank constant jsonb := '{"pending": 0, "paid": 1, "refunded": 2}';
  v_status text;
begin
  if not (v_rank ? p_status) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  insert into public.purchases (user_id, provider, provider_ref, product, amount, currency, status, raw)
  values (p_user_id, p_provider, p_provider_ref, p_product, p_amount, upper(p_currency), p_status, p_raw)
  on conflict (provider, provider_ref) do update set
    status = excluded.status,
    amount = coalesce(excluded.amount, public.purchases.amount),
    currency = coalesce(excluded.currency, public.purchases.currency),
    raw = coalesce(excluded.raw, public.purchases.raw)
  where (v_rank ->> excluded.status)::int > (v_rank ->> public.purchases.status)::int
    -- The same reference can never move to another account.
    and public.purchases.user_id = excluded.user_id
  ;

  select status into v_status from public.purchases
  where provider = p_provider and provider_ref = p_provider_ref;
  return v_status;
end;
$$;

revoke execute on function public.record_purchase(uuid, text, text, text, text, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_purchase(uuid, text, text, text, text, numeric, text, jsonb) to service_role;
