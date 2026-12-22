begin;
-- 25 MiB per original. The Supabase project-wide Storage maximum must also allow this size.
-- Do not change the bucket's public flag or the existing owner-only policies.
update storage.buckets
set file_size_limit = 26214400
where id = 'lecture-originals' and public = false;
commit;
