-- Restrict reception and guide writes to the authenticated user's own staff row.
-- The previous EXISTS checks were not correlated with auth.uid(), so any
-- authenticated account could pass them as soon as one staff row existed.
drop policy if exists guide_edit on public.hotel_guide;
create policy guide_edit
  on public.hotel_guide
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  );

drop policy if exists staff_orders on public.hotel_orders;
create policy staff_orders
  on public.hotel_orders
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.hotel_staff member
      where member.id = (select auth.uid())
    )
  );
