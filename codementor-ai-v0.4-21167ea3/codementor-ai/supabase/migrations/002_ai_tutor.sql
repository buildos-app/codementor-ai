begin;
create table public.ai_usage (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users on delete cascade,
 used_at timestamptz not null default now()
);
create index ai_usage_owner_time on public.ai_usage(user_id,used_at desc);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from public,anon,authenticated;
create function public.reserve_ai_call()
returns boolean language plpgsql security definer set search_path='' as $$
declare owner_id uuid := auth.uid();
begin
 if owner_id is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 37));
 if (select count(*) from public.ai_usage where user_id=owner_id and used_at>now()-interval '1 hour')>=12 or
    (select count(*) from public.ai_usage where user_id=owner_id and used_at>now()-interval '1 day')>=35 then return false; end if;
 delete from public.ai_usage where user_id=owner_id and used_at<=now()-interval '7 days';
 insert into public.ai_usage(user_id) values(owner_id);
 return true;
end $$;
revoke all on function public.reserve_ai_call() from public,anon;
grant execute on function public.reserve_ai_call() to authenticated;

create function public.retrieve_lecture_sources(p_course uuid,p_lecture uuid,p_terms text,p_max integer default 8)
returns table(lecture_id uuid, lecture_title text, "position" integer, label text, content text)
language sql stable security invoker set search_path='' as $$
 with words as (
  select distinct word from regexp_split_to_table(left(lower(p_terms),900),'[^[:alnum:]_]+') as word
  where char_length(word)>1 limit 30
 ), terms as (
  select string_agg(quote_literal(word),' | ') as text from words
 ), lookup as (
   select coalesce(to_tsquery('simple'::regconfig,terms.text),''::tsquery) as query from terms
 ), hits as (
   select l.id,l.title,s.position,s.label,s.content,ts_rank_cd(s.document,lookup.query) +
     case when to_tsvector('simple'::regconfig,l.title || ' ' || l.topic || ' ' || l.chapter) @@ lookup.query then 0.02 else 0 end as score
   from public.lecture_sections s join public.lectures l on l.id=s.lecture_id cross join lookup
   where l.course_id=p_course and (p_lecture is null or l.id=p_lecture) and
    (s.document @@ lookup.query or to_tsvector('simple'::regconfig,l.title || ' ' || l.topic || ' ' || l.chapter) @@ lookup.query)
 ) select id,title,hits.position,label,content from hits order by score desc,title,hits.position limit least(14,greatest(1,p_max));
$$;
revoke all on function public.retrieve_lecture_sources(uuid,uuid,text,integer) from public,anon;
grant execute on function public.retrieve_lecture_sources(uuid,uuid,text,integer) to authenticated;
commit;
