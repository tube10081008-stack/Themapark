BEGIN;
DO $migration$
DECLARE def text; old text := 'IF v_rec.status <> ''called'' THEN';
BEGIN
 SELECT pg_get_functiondef('public.start_queue_processing(text,text,integer,text)'::regprocedure) INTO def;
 IF position(old in def)>0 THEN EXECUTE replace(def,old,'IF v_rec.status NOT IN (''waiting'',''called'',''held'',''no_show'') THEN');
 ELSIF position('IF v_rec.status NOT IN (''waiting'',''called'',''held'',''no_show'') THEN' in def)=0 THEN RAISE EXCEPTION 'Unexpected start_queue_processing version'; END IF;
END $migration$;
CREATE OR REPLACE FUNCTION public.get_desk_notification_delay(p_access_code text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE n integer;
BEGIN
 IF NOT private.verify_staff_permission(p_access_code,'bongplay_bonghwa') THEN RETURN jsonb_build_object('ok',false); END IF;
 SELECT count(*) INTO n FROM (
 SELECT queue_id,created_at,status FROM public.queue_receipt_notifications UNION ALL SELECT queue_id,created_at,status FROM public.queue_call_notifications
 ) a JOIN public.ticket_queue q ON q.id=a.queue_id WHERE q.site_id='bongplay_bonghwa' AND q.queue_date=(now() AT TIME ZONE 'Asia/Seoul')::date AND a.status IN ('pending','sending') AND a.created_at<now()-interval '1 minute';
 RETURN jsonb_build_object('ok',true,'count',n);
END $$;
REVOKE ALL ON FUNCTION public.get_desk_notification_delay(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_desk_notification_delay(text) TO anon,authenticated;
COMMIT;
NOTIFY pgrst,'reload schema';
