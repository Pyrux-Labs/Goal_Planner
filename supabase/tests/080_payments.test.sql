-- F10: purchases are credited only by the server (verified webhooks),
-- idempotently and monotonically; the paywall flag gates entitlements.
begin;
select plan(13);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'paga@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'otro@test.local');

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.as_user(text) to authenticated;
create function pg_temp.record(p_ref text, p_status text, p_user text default '00000000-0000-0000-0000-0000000000e1')
returns text language sql as $$
  select public.record_purchase(p_user::uuid, 'polar', p_ref, 'annual_stats', p_status, 2, 'usd', '{}');
$$;

-- A client that tries to unlock without paying.
set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select throws_ok(
  $$ insert into public.purchases (user_id, provider, provider_ref, product, status)
     values ('00000000-0000-0000-0000-0000000000e1', 'polar', 'fake', 'annual_stats', 'paid') $$,
  '42501', null, 'a user cannot insert a purchase'
);
select throws_ok(
  $$ select public.record_purchase('00000000-0000-0000-0000-0000000000e1', 'polar', 'fake', 'annual_stats', 'paid') $$,
  '42501', null, 'nor call record_purchase'
);
select ok(public.has_entitlement('annual_stats'), 'with the paywall off everything is open');
reset role;

update public.app_config set value = 'true' where key = 'paywall_enabled';
set local role authenticated;
select ok(not public.has_entitlement('annual_stats'), 'with the paywall on, no purchase means locked');
reset role;

select is(pg_temp.record('order-1', 'pending'), 'pending', 'a pending purchase is stored');
set local role authenticated;
select ok(not public.has_entitlement('annual_stats'), 'and does not unlock');
reset role;

select is(pg_temp.record('order-1', 'paid'), 'paid', 'the paid webhook upgrades it');
select is(pg_temp.record('order-1', 'paid'), 'paid', 'a replayed webhook is a no-op');
select is((select count(*)::int from public.purchases where provider_ref = 'order-1'), 1, 'one row per provider reference');
set local role authenticated;
select ok(public.has_entitlement('annual_stats'), 'paid unlocks annual stats');
reset role;

select is(pg_temp.record('order-1', 'pending'), 'paid', 'a late pending never downgrades');
select is(pg_temp.record('order-1', 'refunded'), 'refunded', 'a refund wins over paid');
select is(
  pg_temp.record('order-1', 'paid', '00000000-0000-0000-0000-0000000000e2') || ':' ||
    (select user_id::text from public.purchases where provider_ref = 'order-1'),
  'refunded:00000000-0000-0000-0000-0000000000e1',
  'a refunded order cannot come back, nor move to another account'
);

select * from finish();
rollback;
