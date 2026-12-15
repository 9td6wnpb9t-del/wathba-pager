-- 06: حذف محل نهائياً (من منصة تَساق عبر طبقة التكامل الموقّعة، بمفتاح الخدمة فقط).
begin;
-- القفل يسمح بتفريغ المنشأة عند حذفها (on delete set null)، ويبقى يمنع النقل بين منشأتين
create or replace function public.tg_freeze_org() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.org_id is not null and new.org_id is not null and new.org_id is distinct from old.org_id then
    raise exception 'org_id is immutable on %', tg_table_name using errcode = '42501';
  end if;
  return new;
end $$;
create or replace function public.platform_delete_org(p_org uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int; out jsonb := '{}'::jsonb;
begin
  if not exists (select 1 from public.orgs where id = p_org) then raise exception 'not_found'; end if;
  delete from public.push_subs where order_id in (select id from public.orders where org_id = p_org);
  for r in
    select c.table_name from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'org_id' and c.table_name <> 'orgs'
    order by case c.table_name when 'ratings' then 0 when 'order_events' then 1 when 'orders' then 2 when 'members' then 3 when 'branches' then 9 else 5 end
  loop
    execute format('delete from public.%I where org_id = $1', r.table_name) using p_org;
    get diagnostics n = row_count; if n > 0 then out := out || jsonb_build_object(r.table_name, n); end if;
  end loop;
  delete from public.orgs where id = p_org;
  return out;
end $$;
revoke execute on function public.platform_delete_org(uuid) from public, anon, authenticated;
grant  execute on function public.platform_delete_org(uuid) to service_role;
commit;
