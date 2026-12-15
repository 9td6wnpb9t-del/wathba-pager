-- 04: ربط البيجر بمنصة تَساق (المرحلة ٦). إضافات فقط، وآمن للتشغيل أكثر من مرة. بعد 03_harden.
-- كل منشأة بيجر جديدة تنربط بالمنشأة المركزية في تَساق (tasaq_org_id)، والمنصة تقدر توقفها.
-- إنشاء المنشأة صار بكود تفعيل فقط من الخادم (التسجيل المفتوح انقفل).
begin;

alter table public.orgs add column if not exists tasaq_org_id uuid unique;
alter table public.orgs add column if not exists enabled boolean not null default true;

-- المنشأة الموقوفة: موظفوها ما يشوفون ولا يعدّلون شي (الحماية نفسها، مو الواجهة)
create or replace function public.my_orgs() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.org_id from public.members m join public.orgs o on o.id = m.org_id where m.user_id = auth.uid() and o.enabled
$$;
create or replace function public._role(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select m.role from public.members m join public.orgs o on o.id = m.org_id where m.org_id = p_org and m.user_id = auth.uid() and o.enabled
$$;

-- منشأة موقوفة: ما يقدر موظفها يعدّل بياناتها ولا يضيف فروع (الخادم بمفتاح الخدمة يقدر، auth.uid() فاضي عنده)
create or replace function public.tg_org_enabled() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid := case when tg_table_name = 'orgs' then new.id else (to_jsonb(new) ->> 'org_id')::uuid end;
begin
  if auth.uid() is not null and not coalesce((select enabled from public.orgs where id = v_org), true) then
    raise exception 'org_disabled' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_enabled on public.orgs;
create trigger org_enabled before update on public.orgs for each row execute function public.tg_org_enabled();
drop trigger if exists org_enabled on public.branches;
create trigger org_enabled before insert or update on public.branches for each row execute function public.tg_org_enabled();
drop trigger if exists org_enabled on public.orders;
create trigger org_enabled before insert or update on public.orders for each row execute function public.tg_org_enabled();

-- التسجيل المفتوح: إنشاء منشأة من المتصفح مقفول. الإنشاء من الخادم فقط بعد التحقق من الكود
revoke execute on function public.create_org(text, text) from public, anon, authenticated;

create or replace function public.create_org_for(p_user uuid, p_name text, p_branch text, p_tasaq uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if p_user is null then raise exception 'no_user'; end if;
  if exists (select 1 from public.members where user_id = p_user) then raise exception 'already_member'; end if;
  insert into public.orgs(name, tasaq_org_id) values (trim(p_name), p_tasaq) returning id into v_org;
  insert into public.branches(org_id, name, code, display_token)
    values (v_org, coalesce(nullif(trim(p_branch), ''), 'الفرع الرئيسي'), public._rand_code(6), public._token());
  insert into public.members(org_id, user_id, role) values (v_org, p_user, 'owner');
  return v_org;
end $$;
revoke execute on function public.create_org_for(uuid, text, text, uuid) from public, anon, authenticated;
grant  execute on function public.create_org_for(uuid, text, text, uuid) to service_role;

commit;

-- تحقق: select name, tasaq_org_id, enabled from public.orgs;
-- ROLLBACK: grant execute on function public.create_org(text, text) to authenticated; (ثم أعد تعريف my_orgs و _role من schema.sql)
