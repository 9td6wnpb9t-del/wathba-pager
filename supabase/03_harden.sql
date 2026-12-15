-- 03: تقوية العزل في قاعدة البيجر (المرحلة ٢). ما يحذف أي بيانات، وآمن للتشغيل أكثر من مرة.
-- 1) سحب TRUNCATE و TRIGGER و REFERENCES من الزوار والمستخدمين (TRUNCATE تتجاوز RLS)
-- 2) قفل المنشأة على كل سجل: ما ينقدر ينتقل لمنشأة ثانية
-- 3) الفرع لازم يكون من نفس المنشأة في الطلبات والأعضاء
-- 4) الكود في الكاشير يفتح طلب ما أحد فتحه قبل: يمنع واحد معه كود الفرع يفتح طلبات غيره
begin;

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

create or replace function public.tg_freeze_org() returns trigger
language plpgsql set search_path = public as $$
begin
  -- يمنع النقل من منشأة لمنشأة. يسمح بتعبئته أول مرة، وبتفريغه لما تنحذف المنشأة (on delete set null)
  if old.org_id is not null and new.org_id is not null and new.org_id is distinct from old.org_id then
    raise exception 'org_id is immutable on %', tg_table_name using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.tg_branch_same_org() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.branch_id is not null and not exists (select 1 from public.branches b where b.id = new.branch_id and b.org_id = new.org_id) then
    raise exception 'branch % is not in org %', new.branch_id, new.org_id using errcode = '42501';
  end if;
  return new;
end $$;

do $$
declare r record;
begin
  for r in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'org_id'
  loop
    execute format('drop trigger if exists freeze_org on public.%I', r.table_name);
    execute format('create trigger freeze_org before update of org_id on public.%I for each row execute function public.tg_freeze_org()', r.table_name);
  end loop;
  for r in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'branch_id' and c.table_name <> 'branches'
      and exists (select 1 from information_schema.columns o where o.table_schema = 'public' and o.table_name = c.table_name and o.column_name = 'org_id')
  loop
    execute format('drop trigger if exists branch_same_org on public.%I', r.table_name);
    execute format('create trigger branch_same_org before insert or update of org_id, branch_id on public.%I for each row execute function public.tg_branch_same_org()', r.table_name);
  end loop;
end $$;

create or replace function public.claim_order(p_code text, p_number text) returns text
language plpgsql security definer set search_path = public as $$
declare v_tok text; v_id uuid;
begin
  select o.token, o.id into v_tok, v_id from public.orders o join public.branches b on b.id = o.branch_id
   where b.code = upper(p_code) and o.number = trim(p_number) and o.status in ('waiting','ready')
     and o.created_at > now() - interval '12 hours' and not o.claimed
   order by o.created_at desc limit 1;
  if v_tok is null then return null; end if;
  update public.orders set claimed = true where id = v_id;
  return v_tok;
end $$;

commit;

-- تحقق: select event_object_table, trigger_name from information_schema.triggers where trigger_name in ('freeze_org','branch_same_org') order by 1,2;
-- قبل التشغيل (لازم يرجع 0): select count(*) from public.orders o join public.branches b on b.id = o.branch_id where b.org_id <> o.org_id;
