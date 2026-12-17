create table public.hotel_guide_drafts (
  staff_id uuid primary key
    references public.hotel_staff (id)
    on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.hotel_guide_drafts enable row level security;

create policy staff_manage_own_guide_draft
  on public.hotel_guide_drafts
  for all
  to authenticated
  using (
    staff_id = (select auth.uid())
    and exists (
      select 1 from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  )
  with check (
    staff_id = (select auth.uid())
    and exists (
      select 1 from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  );

revoke all on table public.hotel_guide_drafts from anon, public;
grant select, insert, update, delete on table public.hotel_guide_drafts to authenticated;
