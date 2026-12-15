-- تَساق بيجر: تحديث ١٥ ديسمبر ٢٠٢٦
-- التحليلات الموسّعة، إعدادات التنبيه واللغة والتقييم، الفريق والدعوات، وآخر ظهور للشاشات.
-- يضيف فقط، وما يحذف أي بيانات. آمن لو انشغّل أكثر من مرة.

begin;

-- ========== الأعمدة الجديدة ==========
alter table public.orgs add column if not exists alert_sound text not null default 'pager';
alter table public.orgs add column if not exists lang_default text not null default 'ar';
alter table public.orgs add column if not exists rate_on boolean not null default true;
do $$ begin
  alter table public.orgs add constraint orgs_alert_sound_chk check (alert_sound in ('pager','marimba','crystal','classic'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.orgs add constraint orgs_lang_default_chk check (lang_default in ('ar','en'));
exception when duplicate_object then null; end $$;

-- جهاز العميل (رقم عشوائي محفوظ في متصفحه، بدون أي بيانات شخصية) ونوع الجوال
alter table public.orders add column if not exists device text;
alter table public.orders add column if not exists platform text;
create index if not exists orders_device_idx on public.orders(org_id, device) where device is not null;
create index if not exists orders_branch_created_idx on public.orders(branch_id, created_at);

alter table public.branches add column if not exists counter_seen timestamptz;
alter table public.branches add column if not exists display_seen timestamptz;
alter table public.members add column if not exists last_seen timestamptz;

-- ========== الدعوات ==========
create table if not exists public.invites (
  code text primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  role text not null check (role in ('manager','staff')),
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid,
  used_at timestamptz
);
alter table public.invites enable row level security; -- بدون سياسات: الوصول بس عن طريق الدوال

-- ========== صفحة العميل ==========
create or replace function public.get_order(p_token text)
 returns json language sql stable security definer set search_path to 'public' as $function$
  select json_build_object(
    'number', o.number, 'name', o.name, 'status', o.status, 'alert', o.alert, 'calls', o.calls,
    'created_at', o.created_at, 'ready_at', o.ready_at,
    'org', g.name, 'color', g.color, 'branch', b.name,
    'google_url', g.google_url, 'rate_min', g.rate_min,
    'alert_sound', g.alert_sound, 'lang_default', g.lang_default, 'rate_on', g.rate_on,
    'rated', exists (select 1 from public.ratings r where r.order_id = o.id))
  from public.orders o join public.branches b on b.id = o.branch_id join public.orgs g on g.id = o.org_id
  where o.token = p_token and o.created_at > now() - interval '2 days'
$function$;

create or replace function public.get_branch(p_code text)
 returns json language sql stable security definer set search_path to 'public' as $function$
  select json_build_object('org', g.name, 'branch', b.name, 'color', g.color, 'logo', g.logo, 'name_en', g.name_en, 'lang_default', g.lang_default)
  from public.branches b join public.orgs g on g.id = b.org_id where b.code = upper(p_code)
$function$;

-- فتح الطلب مع جهاز العميل ونوع جواله (النسخة القديمة تبقى شغالة)
create or replace function public.open_order(p_token text, p_device text, p_platform text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_device is not null and p_device !~ '^[A-Za-z0-9_-]{8,40}$' then p_device := null; end if;
  if p_platform not in ('ios','android','other') then p_platform := 'other'; end if;
  update public.orders set claimed = true,
    device = coalesce(device, p_device),
    platform = coalesce(platform, p_platform)
  where token = p_token and created_at > now() - interval '12 hours';
end $function$;

-- ========== الإعدادات ==========
create or replace function public.update_prefs(p_sound text, p_lang text, p_rate_on boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_org uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  update public.orgs set
    alert_sound = coalesce(p_sound, alert_sound),
    lang_default = coalesce(p_lang, lang_default),
    rate_on = coalesce(p_rate_on, rate_on)
  where id = v_org;
end $function$;

-- ========== التحليلات الموسّعة ==========
create or replace function public.stats_more(p_branch uuid, p_days integer)
 returns json language plpgsql stable security definer set search_path to 'public' as $function$
declare v_org uuid; v_days int := greatest(1, least(p_days, 366));
  v_from timestamptz := now() - make_interval(days => v_days);
  v_prev timestamptz := now() - make_interval(days => v_days * 2);
  v_min int; v_google text; r json;
begin
  select org_id into v_org from public.branches where id = p_branch;
  if v_org is null or public._role(v_org) is null then raise exception 'forbidden'; end if;
  select rate_min, google_url into v_min, v_google from public.orgs where id = v_org;
  with o as (select * from public.orders where branch_id = p_branch and created_at >= v_from and status <> 'cancelled'),
       p as (select * from public.orders where branch_id = p_branch and created_at >= v_prev and created_at < v_from and status <> 'cancelled'),
       ra as (select ra.* from public.ratings ra join o on o.id = ra.order_id),
       dev as (select device, count(*) n, max(created_at) last_at from o where device is not null group by device),
       allv as (select device, created_at, lag(created_at) over (partition by device order by created_at) prev_at
                from public.orders where org_id = v_org and device in (select device from dev) and status <> 'cancelled')
  select json_build_object(
    'prev', json_build_object(
      'orders', (select count(*) from p),
      'avg_prep', (select coalesce(round(avg(extract(epoch from ready_at - created_at))), 0) from p where ready_at is not null),
      'avg_pickup', (select coalesce(round(avg(extract(epoch from picked_at - ready_at))), 0) from p where picked_at is not null and ready_at is not null),
      'customers', (select count(distinct device) from p where device is not null)),
    'cancelled', (select count(*) from public.orders where branch_id = p_branch and created_at >= v_from and status = 'cancelled'),
    'google_n', case when v_google is null then 0 else (select count(*) from ra where stars >= v_min) end,
    'rating_dist', (select json_build_object('5', count(*) filter (where stars = 5), '4', count(*) filter (where stars = 4),
                    '3', count(*) filter (where stars = 3), '2', count(*) filter (where stars = 2), '1', count(*) filter (where stars = 1)) from ra),
    'prep_by_hour', (select coalesce(json_agg(json_build_object('h', h, 's', s) order by h), '[]'::json) from (
        select extract(hour from created_at at time zone 'Asia/Riyadh')::int h, round(avg(extract(epoch from ready_at - created_at))) s
        from o where ready_at is not null group by 1) x),
    'platform', json_build_object(
      'ios', (select count(*) from o where platform = 'ios' and not exists (select 1 from public.push_subs s where s.order_id = o.id)),
      'ios_push', (select count(*) from o where platform = 'ios' and exists (select 1 from public.push_subs s where s.order_id = o.id)),
      'android', (select count(*) from o where platform = 'android'),
      'other', (select count(*) from o where platform = 'other')),
    'scanned', (select count(*) from o where device is not null),
    'customers', json_build_object(
      'total', (select count(*) from dev),
      'returning', (select count(distinct device) from allv where prev_at is not null and created_at >= v_from),
      'visits', (select coalesce(sum(n), 0) from dev),
      'avg_gap_days', (select round((avg(extract(epoch from created_at - prev_at)) / 86400)::numeric, 1) from allv where prev_at is not null and created_at >= v_from),
      'weekly', (select coalesce(json_agg(json_build_object('w', w, 'new', nw, 'ret', rt) order by w), '[]'::json) from (
          select to_char(date_trunc('week', a.created_at at time zone 'Asia/Riyadh'), 'MM-DD') w,
                 count(distinct a.device) filter (where a.prev_at is null) nw,
                 count(distinct a.device) filter (where a.prev_at is not null) rt
          from allv a where a.created_at >= v_from group by 1) wk),
      'top', (select coalesce(json_agg(json_build_object('visits', n, 'last', last_at) order by n desc, last_at desc), '[]'::json)
              from (select n, last_at from dev order by n desc, last_at desc limit 10) t))
  ) into r;
  return r;
end $function$;

-- قائمة الطلبات (٢٠ في كل صفحة)
create or replace function public.orders_list(p_branch uuid, p_days integer, p_offset integer, p_status text)
 returns json language plpgsql stable security definer set search_path to 'public' as $function$
declare v_org uuid; v_from timestamptz := now() - make_interval(days => greatest(1, least(p_days, 366))); r json;
begin
  select org_id into v_org from public.branches where id = p_branch;
  if v_org is null or public._role(v_org) is null then raise exception 'forbidden'; end if;
  select coalesce(json_agg(x), '[]'::json) into r from (
    select coalesce(o.number, o.name) label, o.status, o.alert, o.created_at, o.ready_at, o.picked_at,
           (select stars from public.ratings ra where ra.order_id = o.id) stars,
           (select note from public.ratings ra where ra.order_id = o.id) note
    from public.orders o
    where o.branch_id = p_branch and o.created_at >= v_from
      and (p_status is null or (p_status = 'cancelled' and o.status = 'cancelled') or (p_status = 'rated' and exists (select 1 from public.ratings ra where ra.order_id = o.id)))
    order by o.created_at desc
    offset greatest(0, coalesce(p_offset, 0)) limit 20) x;
  return r;
end $function$;

-- ========== الفريق ==========
create or replace function public.touch_member()
 returns void language sql security definer set search_path to 'public' as $function$
  update public.members set last_seen = now() where user_id = auth.uid() and (last_seen is null or last_seen < now() - interval '1 minute')
$function$;

create or replace function public.team_list()
 returns json language plpgsql stable security definer set search_path to 'public' as $function$
declare v_org uuid; v_role text; r json;
begin
  select org_id, role into v_org, v_role from public.members where user_id = auth.uid() limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  select json_build_object(
    'members', (select coalesce(json_agg(json_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role, 'last_seen', m.last_seen, 'me', m.user_id = auth.uid())
                 order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, m.created_at), '[]'::json)
                from public.members m left join auth.users u on u.id = m.user_id where m.org_id = v_org),
    'invites', case when v_role in ('owner','manager') then (select coalesce(json_agg(json_build_object('code', i.code, 'role', i.role, 'expires_at', i.expires_at) order by i.created_at desc), '[]'::json)
                from public.invites i where i.org_id = v_org and i.used_by is null and i.expires_at > now()) else '[]'::json end,
    'screens', (select coalesce(json_agg(json_build_object('branch', b.name, 'counter_seen', b.counter_seen, 'display_seen', b.display_seen) order by b.created_at), '[]'::json)
                from public.branches b where b.org_id = v_org)
  ) into r;
  return r;
end $function$;

create or replace function public.create_invite(p_role text)
 returns text language plpgsql security definer set search_path to 'public' as $function$
declare v_org uuid; v_role text; v_code text;
begin
  select org_id, role into v_org, v_role from public.members where user_id = auth.uid() limit 1;
  if v_org is null or v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  if p_role not in ('manager','staff') then raise exception 'bad_role'; end if;
  if p_role = 'manager' and v_role <> 'owner' then raise exception 'forbidden'; end if;
  if (select count(*) from public.invites where org_id = v_org and used_by is null and expires_at > now()) >= 20 then raise exception 'too_many'; end if;
  v_code := public._rand_code(8);
  insert into public.invites(code, org_id, role, created_by) values (v_code, v_org, p_role, auth.uid());
  return v_code;
end $function$;

create or replace function public.cancel_invite(p_code text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_org uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  delete from public.invites where code = upper(p_code) and org_id = v_org and used_by is null;
end $function$;

create or replace function public.join_invite(p_code text)
 returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare v_inv public.invites;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  select * into v_inv from public.invites where code = upper(trim(p_code)) for update;
  if v_inv.code is null or v_inv.used_by is not null or v_inv.expires_at < now() then raise exception 'invite_invalid'; end if;
  insert into public.members(org_id, user_id, role) values (v_inv.org_id, auth.uid(), v_inv.role);
  update public.invites set used_by = auth.uid(), used_at = now() where code = v_inv.code;
  return v_inv.org_id;
end $function$;

create or replace function public.set_member_role(p_user uuid, p_role text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_org uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role = 'owner' limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  if p_role not in ('manager','staff') or p_user = auth.uid() then raise exception 'bad_role'; end if;
  update public.members set role = p_role where org_id = v_org and user_id = p_user and role <> 'owner';
end $function$;

create or replace function public.remove_member(p_user uuid)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_org uuid; v_role text; v_target text;
begin
  select org_id, role into v_org, v_role from public.members where user_id = auth.uid() limit 1;
  if v_org is null or v_role not in ('owner','manager') or p_user = auth.uid() then raise exception 'forbidden'; end if;
  select role into v_target from public.members where org_id = v_org and user_id = p_user;
  if v_target is null then return; end if;
  if v_target = 'owner' or (v_target = 'manager' and v_role <> 'owner') then raise exception 'forbidden'; end if;
  delete from public.members where org_id = v_org and user_id = p_user;
end $function$;

-- ========== آخر ظهور للشاشات ==========
create or replace function public.ping_screen(p_token text, p_kind text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_kind = 'counter' then
    update public.branches set counter_seen = now() where display_token = p_token and (counter_seen is null or counter_seen < now() - interval '50 seconds');
  elsif p_kind = 'display' then
    update public.branches set display_seen = now() where display_token = p_token and (display_seen is null or display_seen < now() - interval '50 seconds');
  end if;
end $function$;

-- ========== الصلاحيات ==========
revoke all on function public.update_prefs(text, text, boolean) from public, anon;
revoke all on function public.stats_more(uuid, integer) from public, anon;
revoke all on function public.orders_list(uuid, integer, integer, text) from public, anon;
revoke all on function public.touch_member() from public, anon;
revoke all on function public.team_list() from public, anon;
revoke all on function public.create_invite(text) from public, anon;
revoke all on function public.cancel_invite(text) from public, anon;
revoke all on function public.join_invite(text) from public, anon;
revoke all on function public.set_member_role(uuid, text) from public, anon;
revoke all on function public.remove_member(uuid) from public, anon;
grant execute on function public.update_prefs(text, text, boolean), public.stats_more(uuid, integer), public.orders_list(uuid, integer, integer, text),
  public.touch_member(), public.team_list(), public.create_invite(text), public.cancel_invite(text), public.join_invite(text),
  public.set_member_role(uuid, text), public.remove_member(uuid) to authenticated;
grant execute on function public.open_order(text, text, text), public.ping_screen(text, text) to anon, authenticated;

commit;
