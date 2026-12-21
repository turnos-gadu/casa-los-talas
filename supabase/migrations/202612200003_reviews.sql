-- Reseñas moderadas: lectura pública solo de aprobadas con el toggle activo;
-- envío público únicamente en estado pending. No modifica tablas existentes.

begin;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rating smallint not null,
  comment text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  constraint reviews_name_length check (
    char_length(btrim(name)) between 2 and 60 and name = btrim(name)
  ),
  constraint reviews_rating_range check (rating between 1 and 5),
  constraint reviews_comment_length check (
    char_length(btrim(comment)) between 5 and 800 and comment = btrim(comment)
  ),
  constraint reviews_status_allowed check (
    status in ('pending', 'approved', 'hidden')
  ),
  constraint reviews_pending_not_approved check (
    status <> 'pending' or approved_at is null
  )
);

create index if not exists reviews_status_created_idx
  on public.reviews (status, created_at desc);

drop trigger if exists reviews_touch_updated_at on public.reviews;
create trigger reviews_touch_updated_at
  before update on public.reviews
  for each row execute function public.touch_updated_at();

alter table public.reviews enable row level security;
revoke all on table public.reviews from public, anon, authenticated;

-- Anon: solo lectura (filtrada por RLS) e inserción de las tres columnas públicas.
grant select on table public.reviews to anon, authenticated;
grant insert (name, rating, comment) on table public.reviews to anon;

-- La dueña autenticada puede moderar; las políticas limitan las operaciones.
grant insert, update, delete on table public.reviews to authenticated;

drop policy if exists "reviews_public_read_approved" on public.reviews;
create policy "reviews_public_read_approved"
  on public.reviews
  for select
  to anon, authenticated
  using (
    status = 'approved'
    and exists (
      select 1
      from public.site_content as sc
      where sc.id = 1
        and sc.content #>> '{reviews,enabled}' = 'true'
    )
  );

drop policy if exists "reviews_public_insert_pending" on public.reviews;
create policy "reviews_public_insert_pending"
  on public.reviews
  for insert
  to anon
  with check (
    status = 'pending'
    and approved_at is null
    and exists (
      select 1
      from public.site_content as sc
      where sc.id = 1
        and sc.content #>> '{reviews,enabled}' = 'true'
    )
  );

drop policy if exists "reviews_owner_read" on public.reviews;
create policy "reviews_owner_read"
  on public.reviews
  for select
  to authenticated
  using (public.is_casa_owner());

drop policy if exists "reviews_owner_insert" on public.reviews;
create policy "reviews_owner_insert"
  on public.reviews
  for insert
  to authenticated
  with check (public.is_casa_owner());

drop policy if exists "reviews_owner_update" on public.reviews;
create policy "reviews_owner_update"
  on public.reviews
  for update
  to authenticated
  using (public.is_casa_owner())
  with check (public.is_casa_owner());

drop policy if exists "reviews_owner_delete" on public.reviews;
create policy "reviews_owner_delete"
  on public.reviews
  for delete
  to authenticated
  using (public.is_casa_owner());

commit;
