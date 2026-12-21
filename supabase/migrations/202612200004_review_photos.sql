-- Fotos opcionales en reseñas.
-- El bucket es privado: el público solo puede leer objetos referenciados por
-- una reseña aprobada visible (mediante RLS y URLs firmadas de corta duración).
-- Los archivos pendientes y su gestión quedan reservados a is_casa_owner().

begin;

alter table public.reviews
  add column if not exists photo_paths text[] not null default '{}'::text[];

comment on column public.reviews.photo_paths is
  'Rutas de hasta 3 fotos en el bucket privado review-photos: <submission_uuid>/<photo_uuid>.<jpg|png|webp>.';

-- Validación de forma de las rutas. Se usa en CHECK y en las políticas de Storage.
create or replace function public.review_photo_path_valid(p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$';
$$;

create or replace function public.review_photo_paths_valid(p_paths text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_paths is not null
    and cardinality(p_paths) <= 3
    and array_position(p_paths, null) is null
    and coalesce(
      (select bool_and(public.review_photo_path_valid(path_value))
       from unnest(p_paths) as t(path_value)),
      true
    )
    and cardinality(p_paths) = coalesce(
      (select count(distinct path_value) from unnest(p_paths) as t(path_value)),
      0
    );
$$;

grant execute on function public.review_photo_path_valid(text) to anon, authenticated;
grant execute on function public.review_photo_paths_valid(text[]) to anon, authenticated;

alter table public.reviews drop constraint if exists reviews_photo_paths_limit;
alter table public.reviews
  add constraint reviews_photo_paths_limit check (cardinality(photo_paths) <= 3);

alter table public.reviews drop constraint if exists reviews_photo_paths_valid;
alter table public.reviews
  add constraint reviews_photo_paths_valid check (public.review_photo_paths_valid(photo_paths));

-- Anon conserva la inserción acotada a las columnas públicas; ahora también photo_paths.
grant insert (name, rating, comment, photo_paths) on table public.reviews to anon;

-- La reseña nueva sigue siendo pending. Solo admite fotos si el toggle está activo.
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
        and (
          cardinality(photo_paths) = 0
          or sc.content #>> '{reviews,photosEnabled}' = 'true'
        )
    )
  );

-- Bucket privado y límites de servidor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'review-photos',
  'review-photos',
  false,
  1572864,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Subida anónima: solo dentro de una carpeta UUID, extensión permitida, MIME/size
-- verificados y con ambos toggles activos. El público solo inserta, nunca edita ni borra.
drop policy if exists "review_photos_public_insert_pending" on storage.objects;
create policy "review_photos_public_insert_pending"
  on storage.objects
  for insert
  to anon
  with check (
    bucket_id = 'review-photos'
    and public.review_photo_path_valid(name)
    and lower(coalesce(metadata->>'mimetype', '')) in ('image/jpeg', 'image/png', 'image/webp')
    and coalesce(nullif(metadata->>'size', '')::bigint, 0) between 1 and 1572864
    and exists (
      select 1
      from public.site_content as sc
      where sc.id = 1
        and sc.content #>> '{reviews,enabled}' = 'true'
        and sc.content #>> '{reviews,photosEnabled}' = 'true'
    )
  );

-- Lectura pública: solo archivos incluidos en reseñas aprobadas y visibles.
-- Desactivar photosEnabled solo corta nuevas subidas; no oculta fotos ya aprobadas.
drop policy if exists "review_photos_public_read_approved" on storage.objects;
create policy "review_photos_public_read_approved"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'review-photos'
    and exists (
      select 1
      from public.reviews as r
      join public.site_content as sc on sc.id = 1
      where r.status = 'approved'
        and sc.content #>> '{reviews,enabled}' = 'true'
        and r.photo_paths @> array[storage.objects.name]
    )
  );

-- La dueña puede leer, subir, actualizar y borrar cualquier objeto del bucket.
drop policy if exists "review_photos_owner_read" on storage.objects;
create policy "review_photos_owner_read"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'review-photos' and public.is_casa_owner());

drop policy if exists "review_photos_owner_insert" on storage.objects;
create policy "review_photos_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'review-photos' and public.is_casa_owner());

drop policy if exists "review_photos_owner_update" on storage.objects;
create policy "review_photos_owner_update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'review-photos' and public.is_casa_owner())
  with check (bucket_id = 'review-photos' and public.is_casa_owner());

drop policy if exists "review_photos_owner_delete" on storage.objects;
create policy "review_photos_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'review-photos' and public.is_casa_owner());

commit;
