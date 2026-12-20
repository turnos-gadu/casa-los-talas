-- ============================================================================
-- Casa Los Talas · esquema inicial de Supabase
-- Ejecutar completo en Supabase → SQL Editor (o con `supabase db push`).
--
-- DESPUÉS de crear el único usuario dueño en Authentication → Users:
--   insert into public.owner_users (user_id)
--   select id from auth.users where email = 'TU-CORREO@EJEMPLO.COM';
-- No hay registro público. No guardes la clave service_role en el frontend.
-- ============================================================================

begin;

-- Lista blanca de personas dueñas. No tiene acceso público ni políticas RLS:
-- solo la consulta la función security definer is_casa_owner().
create table if not exists public.owner_users (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.owner_users enable row level security;
revoke all on table public.owner_users from public, anon, authenticated;

create or replace function public.is_casa_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.owner_users as o
    where o.user_id = auth.uid()
  );
$$;

revoke all on function public.is_casa_owner() from public, anon;
grant execute on function public.is_casa_owner() to authenticated;

comment on function public.is_casa_owner() is
  'Devuelve true solo para usuarios de auth.users incluidos en public.owner_users.';

-- Documento único y versionado con los textos, listas, mapa y contacto.
create table if not exists public.site_content (
  id smallint primary key default 1 check (id = 1),
  content jsonb not null,
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  constraint site_content_is_object check (jsonb_typeof(content) = 'object'),
  constraint site_content_size check (octet_length(content::text) <= 524288)
);

alter table public.site_content enable row level security;
revoke all on table public.site_content from public, anon, authenticated;
grant select on table public.site_content to anon, authenticated;

drop policy if exists "site_content_public_read" on public.site_content;
create policy "site_content_public_read"
  on public.site_content
  for select
  to anon, authenticated
  using (true);

-- Única vía de escritura del documento: RPC transaccional con control de versión.
create or replace function public.save_site_content(p_content jsonb, p_expected_version integer)
returns table (content jsonb, version integer, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.site_content%rowtype;
begin
  if not public.is_casa_owner() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if p_content is null or jsonb_typeof(p_content) <> 'object' then
    raise exception 'invalid_content' using errcode = '22023';
  end if;

  if octet_length(p_content::text) > 524288 then
    raise exception 'content_too_large' using errcode = '22001';
  end if;

  if p_expected_version is null or p_expected_version < 0 then
    raise exception 'invalid_version' using errcode = '22023';
  end if;

  if p_expected_version = 0 then
    insert into public.site_content (id, content, version)
    values (1, p_content, 1)
    on conflict (id) do nothing
    returning * into saved;

    if not found then
      raise exception 'version_conflict' using errcode = 'P0001';
    end if;
  else
    update public.site_content as sc
       set content = p_content,
           version = sc.version + 1,
           updated_at = now()
     where sc.id = 1
       and sc.version = p_expected_version
    returning sc.* into saved;

    if not found then
      raise exception 'version_conflict' using errcode = 'P0001';
    end if;
  end if;

  return query select saved.content, saved.version, saved.updated_at;
end;
$$;

revoke all on function public.save_site_content(jsonb, integer) from public, anon;
grant execute on function public.save_site_content(jsonb, integer) to authenticated;

comment on function public.save_site_content(jsonb, integer) is
  'Guarda site_content con bloqueo optimista. p_expected_version = 0 crea el primer documento.';

-- Metadatos de la galería. Los archivos viven en Storage (bucket property-photos).
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  category text not null check (
    category in ('living-comedor', 'cocina', 'dormitorios', 'banos', 'exterior-patio', 'equipamiento')
  ),
  title text not null check (char_length(btrim(title)) between 1 and 90 and title = btrim(title)),
  description text not null check (
    char_length(btrim(description)) between 1 and 600 and description = btrim(description)
  ),
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint photos_storage_path_format check (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)$'
  )
);

create index if not exists photos_sort_order_idx on public.photos (sort_order, created_at);

alter table public.photos enable row level security;
revoke all on table public.photos from public, anon, authenticated;
grant select on table public.photos to anon, authenticated;
grant insert, update, delete on table public.photos to authenticated;

drop policy if exists "photos_public_read" on public.photos;
create policy "photos_public_read"
  on public.photos for select to anon, authenticated using (true);

drop policy if exists "photos_owner_insert" on public.photos;
create policy "photos_owner_insert"
  on public.photos for insert to authenticated with check (public.is_casa_owner());

drop policy if exists "photos_owner_update" on public.photos;
create policy "photos_owner_update"
  on public.photos for update to authenticated
  using (public.is_casa_owner()) with check (public.is_casa_owner());

drop policy if exists "photos_owner_delete" on public.photos;
create policy "photos_owner_delete"
  on public.photos for delete to authenticated using (public.is_casa_owner());

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.touch_updated_at() from public, anon, authenticated;

drop trigger if exists photos_touch_updated_at on public.photos;
create trigger photos_touch_updated_at
  before update on public.photos
  for each row execute function public.touch_updated_at();

-- Reordena todas las fotos en una sola transacción. El índice 0 es la portada.
create or replace function public.reorder_photos(p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  expected integer;
begin
  if not public.is_casa_owner() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select count(*)::integer into expected from public.photos;

  if coalesce(cardinality(p_ids), 0) <> expected then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  if (
    select count(distinct candidate.id)
    from unnest(p_ids) as candidate(id)
  ) <> expected then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_ids) as candidate(id)
    left join public.photos as p on p.id = candidate.id
    where p.id is null
  ) then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  update public.photos as p
     set sort_order = (ord.idx - 1)::integer
    from unnest(p_ids) with ordinality as ord(id, idx)
   where p.id = ord.id;
end;
$$;

revoke all on function public.reorder_photos(uuid[]) from public, anon;
grant execute on function public.reorder_photos(uuid[]) to authenticated;

comment on function public.reorder_photos(uuid[]) is
  'Reordena la galería completa; recibe todos los IDs de photos en el orden deseado.';

-- Bucket público de lectura, con escritura limitada al dueño y límites de archivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-photos',
  'property-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "property_photos_public_read" on storage.objects;
create policy "property_photos_public_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'property-photos');

drop policy if exists "property_photos_owner_insert" on storage.objects;
create policy "property_photos_owner_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'property-photos' and public.is_casa_owner());

drop policy if exists "property_photos_owner_update" on storage.objects;
create policy "property_photos_owner_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'property-photos' and public.is_casa_owner())
  with check (bucket_id = 'property-photos' and public.is_casa_owner());

drop policy if exists "property_photos_owner_delete" on storage.objects;
create policy "property_photos_owner_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'property-photos' and public.is_casa_owner());

notify pgrst, 'reload schema';

commit;
