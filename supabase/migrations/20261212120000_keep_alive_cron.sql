-- Keep-alive schedule for the Free plan project `repeat` (fehlzryyfnetvnniarjy).
--
-- pg_cron + pg_net call the `keep-alive` Edge Function once every 24 hours.
-- The function does a single `select ... limit 1` on public.profiles, so the
-- project records real database activity without any writes.
--
-- The key below is the project's *publishable* (anon) key. It is not a secret:
-- it already ships in the web app bundle and is limited by row level security.
-- The service-role key is never used here and never leaves the server.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Idempotent: replace an earlier schedule with the same name.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'keep-alive-daily') then
    perform cron.unschedule('keep-alive-daily');
  end if;
end;
$$;

select
  cron.schedule(
    'keep-alive-daily',
    -- 03:00 UTC every day. For more headroom against the inactivity policy,
    -- change this to '0 */6 * * *'.
    '0 3 * * *',
    $job$
    select net.http_post(
      url := 'https://fehlzryyfnetvnniarjy.supabase.co/functions/v1/keep-alive',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlaGx6cnl5Zm5ldHZubmlhcmp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MDkzMTEsImV4cCI6MjExMjI4NTMxMX0.W2v6hC86voF9KlGP0T6rfRT_b5vl8KMeVg0ZKmI9l7o',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlaGx6cnl5Zm5ldHZubmlhcmp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MDkzMTEsImV4cCI6MjExMjI4NTMxMX0.W2v6hC86voF9KlGP0T6rfRT_b5vl8KMeVg0ZKmI9l7o'
      ),
      body := jsonb_build_object('source', 'supabase-cron'),
      timeout_milliseconds := 15000
    );
    $job$
  ) as job_id;

-- Inspect the schedule and its history:
--   select jobid, jobname, schedule, active from cron.job;
--   select jobname, status, return_message, start_time
--     from cron.job_run_details d join cron.job j using (jobid)
--     order by start_time desc limit 10;
