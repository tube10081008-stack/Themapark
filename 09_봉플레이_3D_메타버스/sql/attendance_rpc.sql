-- ============================================================
-- 봉플레이 출근 도장 (출퇴근 기록) — 서버 함수 초안 (CLAUDE-015)
-- ------------------------------------------------------------
-- 결정(대표, 2026-11-28): 직원별 PIN 4자리 · 등록된 매표동 태블릿에서만 기록 ·
--                        휴게 기록 없음 · 기록 수정은 대표만
-- 원칙
--  * 시각은 서버 시각(now())으로만 기록한다. 기기 시계를 믿지 않는다.
--  * 표는 private 스키마에 두고 anon/authenticated의 직접 접근을 막는다.
--    화면은 security definer 함수(att_*)로만 읽고 쓴다.
--  * PIN은 bcrypt(crypt) 해시로만 저장한다. 원문 PIN은 어디에도 남기지 않는다.
--  * 기기 토큰은 sha256 해시만 저장하고, 원문은 등록한 기기에만 한 번 돌려준다.
--  * 수정은 기존 값을 지우지 않고 수정 전·후와 사유를 att_corrections에 남긴다.
-- 설치: 시험 환경에서 먼저 실행해 확인한 뒤 운영 DB에 적용한다(AGENTS.md 검증 규칙).
-- 대표 PIN 최초 등록: 설치 후 SQL 편집기에서 한 번만 실행 (PIN 값은 저장소·채팅에 남기지 않는다)
--   select private.att_admin_set_pin('hong_seonghyeon', '<대표 PIN 4자리>');
-- ============================================================

create extension if not exists pgcrypto;
create schema if not exists private;

create table if not exists private.att_staff (
  staff_id    text primary key,
  name        text not null,
  role        text,
  is_owner    boolean not null default false,
  pin_hash    text,
  active      boolean not null default true,
  sort_order  int not null default 0,
  fails       int not null default 0,
  lock_until  timestamptz
);

create table if not exists private.att_devices (
  device_id      text primary key default ('dev_' || encode(gen_random_bytes(4), 'hex')),
  label          text not null,
  token_hash     text not null unique,
  active         boolean not null default true,
  registered_at  timestamptz not null default now(),
  revoked_at     timestamptz
);

create table if not exists private.att_records (
  id             bigserial primary key,
  staff_id       text not null references private.att_staff(staff_id),
  work_date      date not null,
  check_in       timestamptz,
  check_out      timestamptz,
  in_device_id   text references private.att_devices(device_id),
  out_device_id  text references private.att_devices(device_id),
  corrected      boolean not null default false,
  updated_at     timestamptz not null default now(),
  unique (staff_id, work_date),
  check (check_out is null or check_in is null or check_out >= check_in)
);

create table if not exists private.att_corrections (
  id            bigserial primary key,
  staff_id      text not null,
  work_date     date not null,
  before_value  jsonb,
  after_value   jsonb not null,
  reason        text not null,
  corrected_by  text not null,
  corrected_at  timestamptz not null default now()
);

revoke all on schema private from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;

-- 직원 기본 명단 (이름·직책은 공개 화면에도 나오는 정보만)
insert into private.att_staff (staff_id, name, role, is_owner, sort_order) values
  ('hong_seonghyeon', '홍성현', '대표', true, 1),
  ('kim_juseong',     '김주성', 'COO · 운영 총괄', false, 2),
  ('lim_juhyeong',    '임주형', 'CSO · 전략 총괄', false, 3),
  ('kim_nayeon',      '김나연', '주말 스태프', false, 4)
on conflict (staff_id) do nothing;

-- ---------- 내부 도우미 ----------
create or replace function private.att_today() returns date
language sql stable set search_path = pg_catalog as $$
  select (now() at time zone 'Asia/Seoul')::date
$$;

create or replace function private.att_hash_token(p_token text) returns text
language sql immutable set search_path = public, extensions, pg_temp as $$
  select encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function private.att_device_of(p_token text) returns private.att_devices
language sql stable set search_path = public, extensions, pg_temp as $$
  select d.* from private.att_devices d
   where p_token is not null and length(p_token) >= 32
     and d.token_hash = private.att_hash_token(p_token) and d.active
   limit 1
$$;

-- PIN 확인. 연속 5회 틀리면 잠금(직원 5분, 대표 30분). 실패 횟수는 함수가 정상 반환하므로 기록이 남는다.
create or replace function private.att_check_pin(p_staff_id text, p_pin text) returns jsonb
language plpgsql set search_path = public, extensions, pg_temp as $$
declare s private.att_staff;
begin
  select * into s from private.att_staff where staff_id = p_staff_id and active for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'STAFF_NOT_FOUND', 'message', '직원을 찾을 수 없어요.'); end if;
  if s.lock_until is not null and s.lock_until > now() then
    return jsonb_build_object('ok', false, 'error', 'LOCKED', 'message', 'PIN을 여러 번 틀려 잠겼어요. 잠시 뒤 다시 해 주세요.');
  end if;
  if s.pin_hash is null then
    return jsonb_build_object('ok', false, 'error', 'PIN_NOT_SET', 'message', '아직 PIN이 없어요. 대표에게 PIN 설정을 부탁해 주세요.');
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or crypt(p_pin, s.pin_hash) <> s.pin_hash then
    update private.att_staff
       set fails = case when fails + 1 >= 5 then 0 else fails + 1 end,
           lock_until = case when fails + 1 >= 5 then now() + case when is_owner then interval '30 minutes' else interval '5 minutes' end else lock_until end
     where staff_id = p_staff_id;
    return jsonb_build_object('ok', false, 'error', 'BAD_PIN', 'message', 'PIN이 맞지 않아요.');
  end if;
  update private.att_staff set fails = 0, lock_until = null where staff_id = p_staff_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.att_owner_id() returns text
language sql stable set search_path = pg_catalog as $$
  select staff_id from private.att_staff where is_owner and active order by sort_order limit 1
$$;

-- 관리자(SQL 편집기 전용) PIN 설정 — 대표 PIN 최초 등록·분실 시 사용
create or replace function private.att_admin_set_pin(p_staff_id text, p_pin text) returns void
language plpgsql set search_path = public, extensions, pg_temp as $$
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'PIN은 숫자 4자리여야 합니다'; end if;
  update private.att_staff set pin_hash = crypt(p_pin, gen_salt('bf', 8)), fails = 0, lock_until = null where staff_id = p_staff_id;
  if not found then raise exception '직원 없음: %', p_staff_id; end if;
end $$;

-- ---------- 화면용 함수 (anon 실행) ----------
-- 상태: 미등록 기기에는 이름·직책만 보여 주고 출퇴근 시각은 숨긴다.
create or replace function public.att_status(p_device_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare d private.att_devices; v_today date := private.att_today(); v_staff jsonb;
begin
  d := private.att_device_of(p_device_token);
  if d.device_id is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', s.staff_id, 'name', s.name, 'role', s.role, 'is_owner', s.is_owner,
             'pin_set', s.pin_hash is not null, 'state', 'off', 'month_days', '[]'::jsonb, 'streak', 0) order by s.sort_order), '[]'::jsonb)
      into v_staff from private.att_staff s where s.active;
    return jsonb_build_object('ok', true, 'server_time', now(), 'work_date', v_today,
      'device', jsonb_build_object('registered', false), 'owner_ready', true, 'staff', v_staff);
  end if;

  select coalesce(jsonb_agg(x.j order by x.sort_order), '[]'::jsonb) into v_staff from (
    select s.sort_order, jsonb_build_object(
      'id', s.staff_id, 'name', s.name, 'role', s.role, 'is_owner', s.is_owner, 'pin_set', s.pin_hash is not null,
      'state', case when r.id is null then 'off' when r.check_out is not null then 'out' else 'in' end,
      'check_in', r.check_in, 'check_out', r.check_out,
      'month_days', coalesce((select jsonb_agg(m.work_date order by m.work_date) from private.att_records m
                               where m.staff_id = s.staff_id and m.check_in is not null
                                 and date_trunc('month', m.work_date) = date_trunc('month', v_today)), '[]'::jsonb),
      'streak', (with recursive k(dd, n) as (
                   select case when exists (select 1 from private.att_records z where z.staff_id = s.staff_id and z.work_date = v_today and z.check_in is not null)
                               then v_today else v_today - 1 end, 0
                   union all
                   select dd - 1, n + 1 from k
                    where exists (select 1 from private.att_records z where z.staff_id = s.staff_id and z.work_date = k.dd and z.check_in is not null) and n < 400)
                 select max(n) from k)
    ) as j
    from private.att_staff s
    left join private.att_records r on r.staff_id = s.staff_id and r.work_date = v_today
    where s.active) x;

  return jsonb_build_object('ok', true, 'server_time', now(), 'work_date', v_today,
    'device', jsonb_build_object('registered', true, 'label', d.label), 'owner_ready', true, 'staff', v_staff);
end $$;

create or replace function public.att_punch(p_device_token text, p_staff_id text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare d private.att_devices; chk jsonb; r private.att_records; v_today date := private.att_today();
begin
  d := private.att_device_of(p_device_token);
  if d.device_id is null then
    return jsonb_build_object('ok', false, 'error', 'DEVICE_NOT_REGISTERED', 'message', '이 기기는 출근 기록 기기로 등록되지 않았어요. 매표동 태블릿에서 찍어 주세요.');
  end if;
  chk := private.att_check_pin(p_staff_id, p_pin);
  if not (chk->>'ok')::boolean then return chk; end if;

  select * into r from private.att_records where staff_id = p_staff_id and work_date = v_today for update;
  if not found then
    insert into private.att_records (staff_id, work_date, check_in, in_device_id) values (p_staff_id, v_today, now(), d.device_id) returning * into r;
    return jsonb_build_object('ok', true, 'kind', 'in', 'at', r.check_in);
  elsif r.check_out is null then
    update private.att_records set check_out = now(), out_device_id = d.device_id, updated_at = now() where id = r.id returning * into r;
    return jsonb_build_object('ok', true, 'kind', 'out', 'at', r.check_out);
  else
    return jsonb_build_object('ok', false, 'error', 'ALREADY_OUT', 'message', '오늘은 이미 퇴근 도장을 찍었어요. 고칠 일이 있으면 대표에게 말해 주세요.');
  end if;
end $$;

-- ---------- 대표 전용 함수 ----------
create or replace function public.att_owner_register_device(p_owner_pin text, p_label text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk jsonb; v_token text; v_id text;
begin
  chk := private.att_check_pin(private.att_owner_id(), p_owner_pin);
  if not (chk->>'ok')::boolean then return chk; end if;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into private.att_devices (label, token_hash) values (left(coalesce(nullif(trim(p_label), ''), '매표동 태블릿'), 40), private.att_hash_token(v_token))
    returning device_id into v_id;
  return jsonb_build_object('ok', true, 'device_token', v_token, 'device', jsonb_build_object('id', v_id, 'label', coalesce(nullif(trim(p_label), ''), '매표동 태블릿')));
end $$;

create or replace function public.att_owner_unregister_device(p_owner_pin text, p_device_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk jsonb;
begin
  chk := private.att_check_pin(private.att_owner_id(), p_owner_pin);
  if not (chk->>'ok')::boolean then return chk; end if;
  update private.att_devices set active = false, revoked_at = now() where token_hash = private.att_hash_token(p_device_token) and active;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.att_owner_set_pin(p_owner_pin text, p_staff_id text, p_new_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk jsonb;
begin
  chk := private.att_check_pin(private.att_owner_id(), p_owner_pin);
  if not (chk->>'ok')::boolean then return chk; end if;
  if p_new_pin is null or p_new_pin !~ '^[0-9]{4}$' then return jsonb_build_object('ok', false, 'message', 'PIN은 숫자 4자리여야 해요.'); end if;
  if p_new_pin ~ '^(\d)\1{3}$' or p_new_pin in ('1234', '4321', '0000') then return jsonb_build_object('ok', false, 'message', '너무 쉬운 PIN이에요. 다른 숫자로 정해 주세요.'); end if;
  update private.att_staff set pin_hash = crypt(p_new_pin, gen_salt('bf', 8)), fails = 0, lock_until = null where staff_id = p_staff_id and active;
  if not found then return jsonb_build_object('ok', false, 'message', '직원을 찾을 수 없어요.'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.att_owner_list(p_owner_pin text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk jsonb;
begin
  chk := private.att_check_pin(private.att_owner_id(), p_owner_pin);
  if not (chk->>'ok')::boolean then return chk; end if;
  if p_to - p_from > 92 then return jsonb_build_object('ok', false, 'message', '한 번에 3개월까지만 조회할 수 있어요.'); end if;
  return jsonb_build_object('ok', true,
    'records', coalesce((select jsonb_agg(jsonb_build_object('staff_id', r.staff_id, 'staff_name', s.name, 'work_date', r.work_date,
                 'check_in', r.check_in, 'check_out', r.check_out, 'corrected', r.corrected) order by r.work_date, s.sort_order)
               from private.att_records r join private.att_staff s using (staff_id)
              where r.work_date between p_from and p_to), '[]'::jsonb),
    'corrections', coalesce((select jsonb_agg(jsonb_build_object('staff_id', c.staff_id, 'work_date', c.work_date, 'before', c.before_value,
                 'after', c.after_value, 'reason', c.reason, 'at', c.corrected_at) order by c.corrected_at)
               from private.att_corrections c where c.work_date between p_from and p_to), '[]'::jsonb));
end $$;

create or replace function public.att_owner_edit(p_owner_pin text, p_staff_id text, p_work_date date,
                                                 p_check_in timestamptz, p_check_out timestamptz, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare chk jsonb; r private.att_records; v_before jsonb;
begin
  chk := private.att_check_pin(private.att_owner_id(), p_owner_pin);
  if not (chk->>'ok')::boolean then return chk; end if;
  if p_reason is null or length(trim(p_reason)) < 2 then return jsonb_build_object('ok', false, 'message', '수정 사유를 적어 주세요.'); end if;
  if p_check_in is not null and p_check_out is not null and p_check_out < p_check_in then return jsonb_build_object('ok', false, 'message', '퇴근 시각이 출근보다 빨라요.'); end if;
  if not exists (select 1 from private.att_staff where staff_id = p_staff_id) then return jsonb_build_object('ok', false, 'message', '직원을 찾을 수 없어요.'); end if;
  select * into r from private.att_records where staff_id = p_staff_id and work_date = p_work_date for update;
  v_before := case when found then jsonb_build_object('check_in', r.check_in, 'check_out', r.check_out) else null end;
  insert into private.att_records (staff_id, work_date, check_in, check_out, corrected, updated_at)
       values (p_staff_id, p_work_date, p_check_in, p_check_out, true, now())
  on conflict (staff_id, work_date) do update set check_in = excluded.check_in, check_out = excluded.check_out, corrected = true, updated_at = now();
  insert into private.att_corrections (staff_id, work_date, before_value, after_value, reason, corrected_by)
       values (p_staff_id, p_work_date, v_before, jsonb_build_object('check_in', p_check_in, 'check_out', p_check_out), trim(p_reason), private.att_owner_id());
  return jsonb_build_object('ok', true);
end $$;

-- 실행 권한: 화면용 att_* 함수만 anon에 연다. 내부 도우미는 막는다.
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.att_status(text), public.att_punch(text, text, text), public.att_owner_register_device(text, text),
  public.att_owner_unregister_device(text, text), public.att_owner_set_pin(text, text, text), public.att_owner_list(text, date, date),
  public.att_owner_edit(text, text, date, timestamptz, timestamptz, text) from public;
grant execute on function public.att_status(text), public.att_punch(text, text, text), public.att_owner_register_device(text, text),
  public.att_owner_unregister_device(text, text), public.att_owner_set_pin(text, text, text), public.att_owner_list(text, date, date),
  public.att_owner_edit(text, text, date, timestamptz, timestamptz, text) to anon, authenticated;
