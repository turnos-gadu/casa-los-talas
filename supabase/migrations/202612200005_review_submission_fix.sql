-- Corrección del envío público de reseñas y del aviso de demo obsoleto.
-- 1) RPC atómica y validada para insertar reseñas pending sin depender de
--    privilegios RLS complejos del cliente anónimo.
-- 2) La subida a Storage queda validada por bucket (MIME/tamaño), ruta y
--    toggles; no por claves de metadata que el API puede completar después.
-- 3) Se limpia el flag meta.isDemo que quedó guardado en site_content.

begin;

create or replace function public.submit_public_review(
  p_name text,
  p_rating integer,
  p_comment text,
  p_photo_paths text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_paths text[] := coalesce(p_photo_paths, '{}'::text[]);
  v_id uuid;
begin
  if not exists (
    select 1
    from public.site_content as sc
    where sc.id = 1
      and sc.content #>> '{reviews,enabled}' = 'true'
      and (
        cardinality(v_paths) = 0
        or sc.content #>> '{reviews,photosEnabled}' = 'true'
      )
  ) then
    raise exception 'reviews_not_available' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 60 or v_name ~ '[<>]' then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'invalid_rating' using errcode = '22023';
  end if;
  if char_length(v_comment) < 5 or char_length(v_comment) > 800 or v_comment ~ '[<>]' then
    raise exception 'invalid_comment' using errcode = '22023';
  end if;
  if cardinality(v_paths) > 3 or not public.review_photo_paths_valid(v_paths) then
    raise exception 'invalid_photo_paths' using errcode = '22023';
  end if;

  insert into public.reviews (name, rating, comment, photo_paths, status, approved_at)
  values (v_name, p_rating, v_comment, v_paths, 'pending', null)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_public_review(text, integer, text, text[]) from public;
grant execute on function public.submit_public_review(text, integer, text, text[]) to anon;

-- La API de Storage completa la metadata durante la subida; las validaciones
-- de MIME y tamaño ya las impone el bucket. Evitamos evaluar metadata en RLS.
drop policy if exists "review_photos_public_insert_pending" on storage.objects;
create policy "review_photos_public_insert_pending"
  on storage.objects
  for insert
  to anon
  with check (
    bucket_id = 'review-photos'
    and public.review_photo_path_valid(name)
    and exists (
      select 1
      from public.site_content as sc
      where sc.id = 1
        and sc.content #>> '{reviews,enabled}' = 'true'
        and sc.content #>> '{reviews,photosEnabled}' = 'true'
    )
  );

-- Reforzar la configuración del bucket (idempotente).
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

-- El aviso de demo se retiró de la landing: el flag guardado ya no debe dejar
-- bloqueado el WhatsApp real en builds de producción.
update public.site_content
set content = jsonb_set(content, '{meta,isDemo}', 'false'::jsonb, true),
    version = version + 1,
    updated_at = now()
where id = 1
  and content #>> '{meta,isDemo}' = 'true';

-- Mantener también el intento directo compatible con la política de 0004.
grant insert (name, rating, comment, photo_paths) on table public.reviews to anon;

notify pgrst, 'reload schema';

commit;
