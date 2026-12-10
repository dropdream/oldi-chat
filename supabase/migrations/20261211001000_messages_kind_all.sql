-- messages.kind: todos los tipos (core: sticker; media: image/video/file). Idempotente.
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text','nudge','system','sticker','image','video','file'));
