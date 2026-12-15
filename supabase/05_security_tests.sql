-- 05: اختبارات العزل والأمان لقاعدة البيجر (المرحلة ٧). تنشئ بيانات تجريبية، تجرّب كل محاولة بهوية مستخدم حقيقية تحت RLS،
-- ثم تتراجع عن كل شي. تشغّلها قبل أي رفع فيه تعديل على قاعدة البيانات. لازم كل الأسطر "نجح".
create or replace function pg_temp.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create or replace function pg_temp.pager_security_tests() returns table ("الاختبار" text, "النتيجة" text, "التفصيل" text)
language plpgsql as $fn$
declare
  t text[] := '{}'; ok boolean[] := '{}'; d text[] := '{}';
  oa uuid := gen_random_uuid(); ob uuid := gen_random_uuid(); od uuid := gen_random_uuid();
  ba uuid := gen_random_uuid(); bb uuid := gen_random_uuid(); bd uuid := gen_random_uuid();
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); ud uuid := gen_random_uuid();
  n int; v text; code_a text := 'TA' || upper(substr(md5(random()::text), 1, 4));
begin
  begin
    insert into auth.users (id, email) values (ua, ua || '@t.test'), (ub, ub || '@t.test'), (ud, ud || '@t.test');
    insert into public.orgs (id, name, enabled) values (oa, 'اختبار أ', true), (ob, 'اختبار ب', true), (od, 'اختبار موقوف', false);
    insert into public.branches (id, org_id, name, code, display_token) values (ba, oa, 'أ', code_a, 'tok-a-' || ba), (bb, ob, 'ب', 'TB' || upper(substr(md5(random()::text), 1, 4)), 'tok-b-' || bb), (bd, od, 'د', 'TD' || upper(substr(md5(random()::text), 1, 4)), 'tok-d-' || bd);
    insert into public.members (org_id, user_id, role) values (oa, ua, 'owner'), (ob, ub, 'owner'), (od, ud, 'owner');
    insert into public.orders (org_id, branch_id, number, name, token, status) values
      (oa, ba, '901', 'عميل أ', 'tst-tok-a-' || ba, 'waiting'), (ob, bb, '902', 'عميل ب', 'tst-tok-b-' || bb, 'waiting'), (od, bd, '903', 'عميل د', 'tst-tok-d-' || bd, 'waiting');

    -- ١) منشأة أ تقرا بيانات منشأة ب
    perform pg_temp.as_user(ua);
    select count(*) into n from public.orders where org_id = ob; t := t || text 'محل أ يقرا طلبات محل ب'; ok := ok || (n = 0); d := d || ('شاف ' || n);
    select count(*) into n from public.orders where org_id = oa; t := t || text 'محل أ يشوف طلباته (تأكيد)'; ok := ok || (n = 1); d := d || ('شاف ' || n);
    select count(*) into n from public.members where org_id = ob; t := t || text 'محل أ يقرا موظفين محل ب'; ok := ok || (n = 0); d := d || ('شاف ' || n);
    select count(*) into n from public.branches where org_id = ob; t := t || text 'محل أ يقرا فروع محل ب'; ok := ok || (n = 0); d := d || ('شاف ' || n);

    -- ٢) محل موقوف من المنصة
    perform pg_temp.as_user(ud);
    select count(*) into n from public.orders where org_id = od; t := t || text 'محل موقوف يقرا طلباته'; ok := ok || (n = 0); d := d || ('شاف ' || n);
    begin
      perform public.add_order(bd, '777', 'x', 'manual'); t := t || text 'محل موقوف يضيف طلب'; ok := ok || false; d := d || text 'انقبل!';
    exception when others then t := t || text 'محل موقوف يضيف طلب'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;

    -- ٤) تغيير المنشأة أو الكتابة المباشرة
    perform pg_temp.as_user(ua);
    begin
      update public.orders set org_id = ob where org_id = oa; get diagnostics n = row_count; t := t || text 'نقل طلب لمحل ثاني'; ok := ok || (n = 0); d := d || ('تعدّل ' || n);
    exception when others then t := t || text 'نقل طلب لمحل ثاني'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;
    begin
      insert into public.orders (org_id, branch_id, number, token, status) values (ob, bb, '1', 'tst-hack', 'waiting');
      t := t || text 'كتابة طلب في محل ثاني'; ok := ok || false; d := d || text 'انقبل!';
    exception when others then t := t || text 'كتابة طلب في محل ثاني'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;
    begin
      perform public.set_status((select id from public.orders where org_id = ob limit 1), 'ready');
      t := t || text 'تغيير حالة طلب محل ثاني'; ok := ok || false; d := d || text 'انقبل!';
    exception when others then t := t || text 'تغيير حالة طلب محل ثاني'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;

    -- ٧) فتح محل جديد بدون كود (التسجيل المفتوح مقفول)
    perform pg_temp.as_user(gen_random_uuid());
    begin
      perform public.create_org('محل مسروق', 'فرع'); t := t || text 'فتح محل بدون كود تفعيل'; ok := ok || false; d := d || text 'انقبل!';
    exception when others then t := t || text 'فتح محل بدون كود تفعيل'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;
    begin
      perform public.create_org_for(ua, 'x', 'y', null); t := t || text 'مستخدم يستدعي دالة الخادم مباشرة'; ok := ok || false; d := d || text 'انقبل!';
    exception when others then t := t || text 'مستخدم يستدعي دالة الخادم مباشرة'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;

    -- الزائر (العميل بدون تسجيل)
    perform pg_temp.as_anon();
    begin
      select count(*) into n from public.orders; t := t || text 'زائر يقرا جدول الطلبات'; ok := ok || (n = 0); d := d || ('شاف ' || n);
    exception when others then t := t || text 'زائر يقرا جدول الطلبات'; ok := ok || true; d := d || ('انرفض: ' || sqlerrm); end;
    t := t || text 'زائر يخمّن رمز طلب'; ok := ok || (public.get_order('tst-guess-' || md5(random()::text)) is null); d := d || text 'المفروض ما يرجع شي';
    v := public.claim_order(code_a, '901'); t := t || text 'العميل يفتح طلبه بكود الفرع (تأكيد)'; ok := ok || (v is not null); d := d || (case when v is not null then 'انفتح' else 'ما انفتح' end);
    t := t || text 'شخص ثاني يفتح نفس الطلب بكود الفرع'; ok := ok || (public.claim_order(code_a, '901') is null); d := d || text 'المفروض ما يرجع شي';

    perform pg_temp.as_admin();
    raise exception 'tasaq_rollback';
  exception when others then
    if sqlerrm <> 'tasaq_rollback' then t := t || text 'تجهيز الاختبار'; ok := ok || false; d := d || sqlerrm; end if;
  end;
  return query select x.a, case when x.b then 'نجح ✓' else 'فشل ✗' end, x.c from unnest(t, ok, d) as x(a, b, c);
end $fn$;

select * from pg_temp.pager_security_tests();
