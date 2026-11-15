-- Reports in /admin: a report is open until it's marked handled (or its
-- song is taken down). Only the dashboard (secret key) writes this.
alter table public.reports add column if not exists handled_at timestamptz;
create index if not exists reports_open on public.reports (created_at desc) where handled_at is null;
