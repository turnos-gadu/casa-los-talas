-- Permite categorías personalizadas en public.photos sin tocar RLS, tablas ni datos.
-- Las etiquetas se guardan en site_content.content.gallery.customCategories;
-- la columna photos.category solo recibe el slug normalizado.
-- Los CHECK existentes de storage_path, title y description permanecen intactos.

begin;

alter table public.photos drop constraint if exists photos_category_check;

alter table public.photos
  add constraint photos_category_allowed check (
    char_length(category) between 2 and 48
    and category ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  );

commit;
