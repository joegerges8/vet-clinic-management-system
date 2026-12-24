-- Barcodes for price-list items, carried over from the shop's old POS system.
-- Optional (services and vaccines have none) and unique when present, so a scan finds one item.
alter table public.catalog_items add column barcode text;

alter table public.catalog_items
  add constraint catalog_items_barcode_key unique (barcode);
