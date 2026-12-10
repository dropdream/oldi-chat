-- Audio: notas de voz y archivos de audio (kind='audio', attachment en chat-media).
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text','nudge','system','sticker','image','video','file','audio','poll','raffle'));

-- chat-media ya admite audio/*; se asegura por si se cambió la lista.
update storage.buckets
set allowed_mime_types = array(select distinct unnest(coalesce(allowed_mime_types, '{}') || array['audio/*']))
where id = 'chat-media' and allowed_mime_types is not null;
