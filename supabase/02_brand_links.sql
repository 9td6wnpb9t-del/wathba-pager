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
