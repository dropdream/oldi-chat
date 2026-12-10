-- Stickers: nuevo tipo de mensaje (body = codepoints del emoji Fluent 3D).
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text','nudge','system','sticker'));
