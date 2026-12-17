alter table public.hotel_orders
  add column assigned_to uuid
  references public.hotel_staff (id)
  on delete set null;

create index hotel_orders_assigned_to_idx
  on public.hotel_orders (assigned_to)
  where assigned_to is not null;

grant update (assigned_to)
  on public.hotel_orders
  to authenticated;
