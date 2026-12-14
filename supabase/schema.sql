-- WATHBA PAGER — قاعدة البيانات
-- شغّل هذا الملف كاملاً مرة واحدة في Supabase ← SQL Editor ← New query ← Run
-- آمن للتشغيل مرة ثانية (يستخدم if not exists / or replace)

create extension if not exists pgcrypto with schema extensions;

-- ===================== الجداول =====================
create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  color text not null default '#FF6420' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  google_url text check (google_url is null or google_url ~ '^https://'),
  rate_min int not null default 4 check (rate_min between 1 and 5),
  alert_title text check (alert_title is null or char_length(alert_title) <= 60),
  alert_body text check (alert_body is null or char_length(alert_body) <= 140),
  created_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique,
  display_token text not null unique,
  next_number int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists branches_org on public.branches(org_id);

create table if not exists public.members (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner','manager','staff')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index if not exists members_user on public.members(user_id);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  number text check (number is null or char_length(number) between 1 and 12),
  name text check (name is null or char_length(name) between 1 and 40),
  token text not null unique,
  status text not null default 'waiting' check (status in ('waiting','ready','picked','cancelled')),
  alert text check (alert in ('sent','delivered','seen','coming')),
  calls int not null default 0,
  source text not null default 'manual' check (source in ('manual','auto','foodics')),
  claimed boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  picked_at timestamptz,
  coming_at timestamptz,
  check (number is not null or name is not null)
);
create index if not exists orders_branch_active on public.orders(branch_id, status, created_at desc);
create index if not exists orders_org_created on public.orders(org_id, created_at desc);

create table if not exists public.order_events (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  org_id uuid not null references public.orgs(id) on delete cascade,
  kind text not null,
  actor uuid,
  at timestamptz not null default now()
);
create index if not exists events_order on public.order_events(order_id);

create table if not exists public.push_subs (
  id bigserial primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (order_id, endpoint)
);

create table if not exists public.ratings (
  order_id uuid primary key references public.orders(id) on delete cascade,
  org_id uuid not null references public.orgs(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  note text check (note is null or char_length(note) <= 500),
  at timestamptz not null default now()
);

-- أسرار يقرأها الخادم فقط (مثل مفاتيح الإشعارات). لا صلاحية لأي مستخدم عليها
create table if not exists public.app_secrets (
  k text primary key,
  v text not null,
  created_at timestamptz not null default now()
);

-- ===================== الصلاحيات (RLS) =====================
alter table public.orgs enable row level security;
alter table public.branches enable row level security;
alter table public.members enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.push_subs enable row level security;
alter table public.ratings enable row level security;
alter table public.app_secrets enable row level security;

create or replace function public.my_orgs() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from public.members where user_id = auth.uid()
$$;

drop policy if exists orgs_read on public.orgs;
create policy orgs_read on public.orgs for select to authenticated using (id in (select public.my_orgs()));
drop policy if exists branches_read on public.branches;
create policy branches_read on public.branches for select to authenticated using (org_id in (select public.my_orgs()));
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (org_id in (select public.my_orgs()));
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated using (org_id in (select public.my_orgs()));
drop policy if exists events_read on public.order_events;
create policy events_read on public.order_events for select to authenticated using (org_id in (select public.my_orgs()));
drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select to authenticated using (org_id in (select public.my_orgs()));
-- push_subs: لا قراءة لأحد من المتصفح (الخادم فقط بمفتاح الخدمة)

revoke all on public.orgs, public.branches, public.members, public.orders, public.order_events, public.push_subs, public.ratings, public.app_secrets from anon;
revoke all on public.app_secrets from authenticated;
revoke insert, update, delete on public.orgs, public.branches, public.members, public.orders, public.order_events, public.push_subs, public.ratings from authenticated;
grant select on public.orgs, public.branches, public.members, public.orders, public.order_events, public.ratings to authenticated;

-- الخادم (مفتاح الخدمة) يحتاج صلاحية كاملة على الجداول (المشاريع الجديدة ما تعطيها تلقائياً)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ===================== أدوات داخلية =====================
create or replace function public._rand_code(n int) returns text
language plpgsql volatile set search_path = public, extensions as $$
declare alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; out text := ''; b bytea := gen_random_bytes(n); i int;
begin
  for i in 0..n-1 loop out := out || substr(alphabet, (get_byte(b, i) % 32) + 1, 1); end loop;
  return out;
end $$;

create or replace function public._token() returns text
language sql volatile set search_path = public, extensions as $$
  select translate(encode(gen_random_bytes(18), 'base64'), '+/=', '-_')
$$;

create or replace function public._role(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.members where org_id = p_org and user_id = auth.uid()
$$;

-- ===================== دوال الموظفين =====================
-- إنشاء منشأة جديدة لصاحب الحساب (مرة وحدة)
create or replace function public.create_org(p_name text, p_branch text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  insert into public.orgs(name) values (trim(p_name)) returning id into v_org;
  insert into public.branches(org_id, name, code, display_token)
    values (v_org, coalesce(nullif(trim(p_branch), ''), 'الفرع الرئيسي'), public._rand_code(6), public._token());
  insert into public.members(org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;

create or replace function public.add_branch(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  insert into public.branches(org_id, name, code, display_token)
    values (v_org, trim(p_name), public._rand_code(6), public._token()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.rotate_display(p_branch uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_tok text := public._token();
begin
  select org_id into v_org from public.branches where id = p_branch;
  if public._role(v_org) not in ('owner','manager') then raise exception 'forbidden'; end if;
  update public.branches set display_token = v_tok where id = p_branch;
  return v_tok;
end $$;

create or replace function public.update_org(p_name text, p_color text, p_google text, p_rate_min int, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  update public.orgs set
    name = coalesce(nullif(trim(p_name), ''), name),
    color = coalesce(p_color, color),
    google_url = nullif(trim(coalesce(p_google, '')), ''),
    rate_min = coalesce(p_rate_min, rate_min),
    alert_title = nullif(trim(coalesce(p_title, '')), ''),
    alert_body = nullif(trim(coalesce(p_body, '')), '')
  where id = v_org;
end $$;

-- إضافة طلب. رقم فاضي واسم فاضي = رقم تلقائي
create or replace function public.add_order(p_branch uuid, p_number text, p_name text, p_source text default 'manual') returns public.orders
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_num text := nullif(trim(coalesce(p_number, '')), ''); v_name text := nullif(trim(coalesce(p_name, '')), ''); v_row public.orders; v_src text := coalesce(p_source, 'manual');
begin
  select org_id into v_org from public.branches where id = p_branch;
  if v_org is null or public._role(v_org) is null then raise exception 'forbidden'; end if;
  if v_num is null and v_name is null then
    update public.branches set next_number = case when next_number >= 999 then 1 else next_number + 1 end
      where id = p_branch returning (case when next_number = 1 then 999 else next_number - 1 end)::text into v_num;
    v_src := 'auto';
  end if;
  if v_num is not null and exists (select 1 from public.orders where branch_id = p_branch and number = v_num and status in ('waiting','ready')) then
    raise exception 'duplicate_active';
  end if;
  insert into public.orders(org_id, branch_id, number, name, token, source, created_by)
    values (v_org, p_branch, v_num, v_name, public._token(), v_src, auth.uid()) returning * into v_row;
  insert into public.order_events(order_id, org_id, kind, actor) values (v_row.id, v_org, 'created', auth.uid());
  return v_row;
end $$;

-- تغيير الحالة: ready | picked | cancelled | waiting (تراجع عن جاهز) | unpick (تراجع عن استلم)
create or replace function public.set_status(p_order uuid, p_status text) returns public.orders
language plpgsql security definer set search_path = public as $$
declare v_row public.orders;
begin
  select * into v_row from public.orders where id = p_order for update;
  if v_row.id is null or public._role(v_row.org_id) is null then raise exception 'forbidden'; end if;
  if p_status = 'ready' then
    if v_row.status = 'ready' then return v_row; end if; -- منع النداء المكرر بالخطأ
    update public.orders set status = 'ready', ready_at = now(), alert = 'sent', calls = calls + 1 where id = p_order returning * into v_row;
  elsif p_status = 'picked' then
    update public.orders set status = 'picked', picked_at = now() where id = p_order returning * into v_row;
  elsif p_status = 'cancelled' then
    update public.orders set status = 'cancelled' where id = p_order returning * into v_row;
  elsif p_status = 'unpick' then
    update public.orders set status = 'ready', picked_at = null where id = p_order and status = 'picked' returning * into v_row;
    if v_row.id is null then select * into v_row from public.orders where id = p_order; end if;
  elsif p_status = 'waiting' then
    update public.orders set status = 'waiting', ready_at = null, picked_at = null, alert = null, coming_at = null, calls = greatest(calls - 1, 0) where id = p_order returning * into v_row;
  else
    raise exception 'bad_status';
  end if;
  insert into public.order_events(order_id, org_id, kind, actor) values (p_order, v_row.org_id, 'status:' || p_status, auth.uid());
  return v_row;
end $$;

-- إعادة النداء (مع حد أدنى 10 ثوانٍ بين ندائين)
create or replace function public.recall(p_order uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare v_row public.orders; v_last timestamptz;
begin
  select * into v_row from public.orders where id = p_order for update;
  if v_row.id is null or public._role(v_row.org_id) is null then raise exception 'forbidden'; end if;
  if v_row.status <> 'ready' then raise exception 'not_ready'; end if;
  select max(at) into v_last from public.order_events where order_id = p_order and kind in ('status:ready','recall');
  if v_last is not null and v_last > now() - interval '10 seconds' then raise exception 'too_soon'; end if;
  update public.orders set calls = calls + 1, alert = 'sent', coming_at = null where id = p_order returning * into v_row;
  insert into public.order_events(order_id, org_id, kind, actor) values (p_order, v_row.org_id, 'recall', auth.uid());
  return v_row;
end $$;

-- التحليلات
create or replace function public.stats(p_branch uuid, p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
declare v_org uuid; v_from timestamptz := now() - make_interval(days => greatest(1, least(p_days, 366))); r json;
begin
  select org_id into v_org from public.branches where id = p_branch;
  if v_org is null or public._role(v_org) is null then raise exception 'forbidden'; end if;
  with o as (select * from public.orders where branch_id = p_branch and created_at >= v_from and status <> 'cancelled')
  select json_build_object(
    'orders', (select count(*) from o),
    'avg_prep', (select coalesce(round(avg(extract(epoch from ready_at - created_at))), 0) from o where ready_at is not null),
    'avg_pickup', (select coalesce(round(avg(extract(epoch from picked_at - ready_at))), 0) from o where picked_at is not null and ready_at is not null),
    'not_picked', (select count(*) from o where status = 'ready' and ready_at < now() - interval '15 minutes'),
    'funnel', json_build_object(
      'sent', (select count(*) from o where alert is not null),
      'delivered', (select count(*) from o where alert in ('delivered','seen','coming')),
      'seen', (select count(*) from o where alert in ('seen','coming')),
      'coming', (select count(*) from o where alert = 'coming')),
    'daily', (select coalesce(json_agg(json_build_object('d', d, 'n', n) order by d), '[]'::json) from (
      select to_char(date_trunc('day', created_at at time zone 'Asia/Riyadh'), 'YYYY-MM-DD') d, count(*) n from o group by 1) x),
    'heat', (select coalesce(json_agg(json_build_object('dow', dow, 'h', h, 'n', n)), '[]'::json) from (
      select extract(dow from created_at at time zone 'Asia/Riyadh')::int dow, extract(hour from created_at at time zone 'Asia/Riyadh')::int h, count(*) n from o group by 1, 2) y),
    'rating_avg', (select round(avg(stars)::numeric, 1) from public.ratings ra join o on o.id = ra.order_id),
    'rating_n', (select count(*) from public.ratings ra join o on o.id = ra.order_id)
  ) into r;
  return r;
end $$;

-- ===================== دوال عامة (العميل والشاشات) =====================
create or replace function public.get_order(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'number', o.number, 'name', o.name, 'status', o.status, 'alert', o.alert, 'calls', o.calls,
    'created_at', o.created_at, 'ready_at', o.ready_at,
    'org', g.name, 'color', g.color, 'branch', b.name,
    'google_url', g.google_url, 'rate_min', g.rate_min,
    'rated', exists (select 1 from public.ratings r where r.order_id = o.id))
  from public.orders o join public.branches b on b.id = o.branch_id join public.orgs g on g.id = o.org_id
  where o.token = p_token and o.created_at > now() - interval '2 days'
$$;

create or replace function public.get_branch(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('org', g.name, 'branch', b.name, 'color', g.color)
  from public.branches b join public.orgs g on g.id = b.org_id where b.code = upper(p_code)
$$;

-- العميل يمسح كود الفرع ويكتب رقم طلبه
create or replace function public.claim_order(p_code text, p_number text) returns text
language plpgsql security definer set search_path = public as $$
declare v_tok text; v_id uuid;
begin
  select o.token, o.id into v_tok, v_id from public.orders o join public.branches b on b.id = o.branch_id
   where b.code = upper(p_code) and o.number = trim(p_number) and o.status in ('waiting','ready')
     and o.created_at > now() - interval '12 hours'
   order by o.created_at desc limit 1;
  if v_tok is null then return null; end if;
  update public.orders set claimed = true where id = v_id;
  return v_tok;
end $$;

-- حالة التنبيه من جهة العميل: delivered | seen | coming (تتقدم فقط)
create or replace function public.ack(p_token text, p_state text) returns void
language plpgsql security definer set search_path = public as $$
declare v_row public.orders; rank_new int; rank_old int;
begin
  select * into v_row from public.orders where token = p_token;
  if v_row.id is null or v_row.status <> 'ready' then return; end if;
  rank_new := array_position(array['sent','delivered','seen','coming'], p_state);
  rank_old := coalesce(array_position(array['sent','delivered','seen','coming'], v_row.alert), 0);
  if rank_new is null or rank_new <= rank_old then return; end if;
  update public.orders set alert = p_state, coming_at = case when p_state = 'coming' then now() else coming_at end where id = v_row.id;
  insert into public.order_events(order_id, org_id, kind) values (v_row.id, v_row.org_id, 'ack:' || p_state);
end $$;

create or replace function public.rate_order(p_token text, p_stars int, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_row public.orders;
begin
  select * into v_row from public.orders where token = p_token;
  if v_row.id is null or v_row.status not in ('ready','picked') then raise exception 'not_allowed'; end if;
  insert into public.ratings(order_id, org_id, stars, note) values (v_row.id, v_row.org_id, p_stars, nullif(trim(coalesce(p_note, '')), ''))
  on conflict (order_id) do nothing;
end $$;

create or replace function public.save_push(p_token text, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then raise exception 'bad_endpoint'; end if;
  select id into v_id from public.orders where token = p_token and status in ('waiting','ready');
  if v_id is null then return; end if;
  if (select count(*) from public.push_subs where order_id = v_id) >= 5 then return; end if;
  insert into public.push_subs(order_id, endpoint, p256dh, auth) values (v_id, p_endpoint, p_p256dh, p_auth)
  on conflict (order_id, endpoint) do nothing;
end $$;

create or replace function public.get_display(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'org', g.name, 'branch', b.name, 'color', g.color,
    'ready', coalesce((select json_agg(x order by x.ready_at desc) from (
        select coalesce(number, name) label, ready_at, id from public.orders
        where branch_id = b.id and status = 'ready' and created_at > now() - interval '12 hours' order by ready_at desc limit 9) x), '[]'::json),
    'prep', coalesce((select json_agg(y order by y.created_at) from (
        select coalesce(number, name) label, created_at from public.orders
        where branch_id = b.id and status = 'waiting' and created_at > now() - interval '12 hours' order by created_at limit 8) y), '[]'::json))
  from public.branches b join public.orgs g on g.id = b.org_id where b.display_token = p_token
$$;

-- شاشة العميل (آيباد عند الكاشير): تعرض كود آخر طلب انضاف ولم يُمسح بعد
create or replace function public.get_counter(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'org', g.name, 'branch', b.name, 'color', g.color,
    'order', (select case when not x.claimed and x.status in ('waiting','ready') then
                json_build_object('label', coalesce(x.number, x.name), 'token', x.token, 'created_at', x.created_at) end
              from (select * from public.orders o where o.branch_id = b.id and o.created_at > now() - interval '5 minutes'
                    order by o.created_at desc limit 1) x))
  from public.branches b join public.orgs g on g.id = b.org_id where b.display_token = p_token
$$;

-- لما العميل يفتح صفحة طلبه نعلّم الطلب إنه انمسح (عشان شاشة العميل تنتقل للطلب اللي بعده)
create or replace function public.open_order(p_token text) returns void
language sql security definer set search_path = public as $$
  update public.orders set claimed = true where token = p_token and not claimed
$$;

-- من يقدر يشغّل الدوال
revoke execute on all functions in schema public from public, anon;
grant execute on function public.get_order(text), public.get_branch(text), public.claim_order(text, text),
  public.ack(text, text), public.rate_order(text, int, text), public.save_push(text, text, text, text),
  public.get_display(text), public.get_counter(text), public.open_order(text) to anon, authenticated;
grant execute on function public.my_orgs(), public.create_org(text, text), public.add_branch(text), public.rotate_display(uuid),
  public.update_org(text, text, text, int, text, text), public.add_order(uuid, text, text, text), public.set_status(uuid, text),
  public.recall(uuid), public.stats(uuid, int) to authenticated;
grant execute on all functions in schema public to service_role;

-- التحديث اللحظي للوحة الموظفين
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; when undefined_object then null; end $$;
-- WATHBA PAGER: شعار المحل، اسمه بالإنجليزي، وروابطه في صفحة العميل
-- يتشغّل مرة وحدة في Supabase > SQL Editor. آمن لو انعاد تشغيله.

alter table public.orgs add column if not exists name_en text;
alter table public.orgs add column if not exists logo text;
alter table public.orgs add column if not exists links jsonb not null default '{}'::jsonb;

do $$ begin
  alter table public.orgs add constraint orgs_name_en_len check (name_en is null or char_length(name_en) between 1 and 80);
exception when duplicate_object then null; end $$;
do $$ begin
  -- الشعار صورة صغيرة يجهزها المتصفح (PNG أو JPEG أو WebP، أقل من 200 ألف حرف)
  alter table public.orgs add constraint orgs_logo_fmt check (logo is null or (logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' and char_length(logo) <= 200000));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.orgs add constraint orgs_links_obj check (jsonb_typeof(links) = 'object');
exception when duplicate_object then null; end $$;

-- الاسم الإنجليزي والروابط. نقبل بس المفاتيح المعروفة، وكل رابط لازم يبدأ بـ https://
create or replace function public.update_brand(p_name_en text, p_links jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_out jsonb := '{}'::jsonb; k text; v text;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  if p_links is not null and jsonb_typeof(p_links) = 'object' then
    foreach k in array array['menu','maps','website','instagram','tiktok','snapchat'] loop
      v := nullif(trim(coalesce(p_links ->> k, '')), '');
      if v is not null then
        if v !~ '^https://[^\s<>"]+$' or char_length(v) > 300 then raise exception 'bad_link'; end if;
        v_out := v_out || jsonb_build_object(k, v);
      end if;
    end loop;
  end if;
  update public.orgs set name_en = nullif(trim(coalesce(p_name_en, '')), ''), links = v_out where id = v_org;
end $$;

-- الشعار: صورة أو null للحذف
create or replace function public.set_logo(p_logo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from public.members where user_id = auth.uid() and role in ('owner','manager') limit 1;
  if v_org is null then raise exception 'forbidden'; end if;
  update public.orgs set logo = nullif(p_logo, '') where id = v_org;
end $$;

-- صفحة العميل تطلب هوية المحل مرة وحدة (مو مع كل تحديث للحالة)
create or replace function public.get_brand(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('logo', g.logo, 'name_en', g.name_en,
    'links', g.links || case when g.links ? 'maps' or g.google_url is null then '{}'::jsonb else jsonb_build_object('maps', g.google_url) end)
  from public.orders o join public.orgs g on g.id = o.org_id
  where o.token = p_token and o.created_at > now() - interval '2 days'
$$;

-- صفحة كود الفرع: نضيف الشعار والاسم الإنجليزي
create or replace function public.get_branch(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('org', g.name, 'branch', b.name, 'color', g.color, 'logo', g.logo, 'name_en', g.name_en)
  from public.branches b join public.orgs g on g.id = b.org_id where b.code = upper(p_code)
$$;

revoke execute on function public.update_brand(text, jsonb), public.set_logo(text), public.get_brand(text) from public, anon;
grant execute on function public.get_brand(text), public.get_branch(text) to anon, authenticated;
grant execute on function public.update_brand(text, jsonb), public.set_logo(text) to authenticated;
grant execute on all functions in schema public to service_role;
