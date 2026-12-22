begin;
create table public.courses (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 100), description text not null default '' check (char_length(description) <= 500),
 created_at timestamptz not null default now(), unique (id,user_id)
);
create table public.lectures (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 course_id uuid not null, title text not null check (char_length(btrim(title)) between 1 and 150),
 chapter text not null default '' check (char_length(chapter) <= 100), topic text not null default '' check (char_length(topic) <= 100),
 file_name text not null check (char_length(file_name) between 1 and 255), storage_path text not null unique,
 notes text not null default '' check (char_length(notes) <= 20000), completed_at timestamptz,
 study_guide jsonb, created_at timestamptz not null default now(), unique (id,user_id),
 foreign key (course_id,user_id) references public.courses(id,user_id) on delete cascade,
 check (storage_path = user_id::text || '/' || id::text || '/original')
);
create table public.lecture_sections (
 lecture_id uuid not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
 position integer not null check (position >= 0), label text not null check (char_length(label) between 1 and 100),
 content text not null check (char_length(content) between 1 and 6000),
 document tsvector generated always as (to_tsvector('simple'::regconfig,content)) stored,
 primary key (lecture_id,position), foreign key (lecture_id,user_id) references public.lectures(id,user_id) on delete cascade
);
create index courses_user_idx on public.courses(user_id,created_at desc);
create index lectures_user_idx on public.lectures(user_id,created_at desc);
create index lectures_course_idx on public.lectures(course_id);
create index lecture_sections_document_idx on public.lecture_sections using gin(document);
create index lecture_sections_user_idx on public.lecture_sections(user_id);
create table public.study_sessions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 lecture_id uuid not null, seconds integer not null check (seconds between 1 and 60), studied_at timestamptz not null default now(),
 foreign key (lecture_id,user_id) references public.lectures(id,user_id) on delete cascade
);
create index study_sessions_user_idx on public.study_sessions(user_id,studied_at desc);
alter table public.courses enable row level security;
alter table public.lectures enable row level security;
alter table public.lecture_sections enable row level security;
alter table public.study_sessions enable row level security;
create policy courses_owner on public.courses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy lectures_owner on public.lectures for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sections_owner on public.lecture_sections for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sessions_read on public.study_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy sessions_write on public.study_sessions for insert to authenticated with check (user_id = (select auth.uid()));
revoke all on public.courses, public.lectures, public.lecture_sections, public.study_sessions from anon;
grant select,insert,update,delete on public.courses, public.lectures, public.lecture_sections to authenticated;
grant select,insert on public.study_sessions to authenticated;
insert into storage.buckets (id,name,public,file_size_limit) values ('lecture-originals','lecture-originals',false,4194304);
create policy lecture_objects_read on storage.objects for select to authenticated using (bucket_id = 'lecture-originals' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy lecture_objects_insert on storage.objects for insert to authenticated with check (bucket_id = 'lecture-originals' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy lecture_objects_delete on storage.objects for delete to authenticated using (bucket_id = 'lecture-originals' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.save_lecture_with_sections(p_id uuid, p_course uuid, p_title text, p_chapter text, p_topic text, p_name text, p_path text, p_sections jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
begin
 if jsonb_typeof(p_sections) <> 'array' or jsonb_array_length(p_sections) not between 1 and 300 then raise exception 'Invalid section count'; end if;
 insert into public.lectures (id,course_id,title,chapter,topic,file_name,storage_path) values(p_id,p_course,p_title,p_chapter,p_topic,p_name,p_path);
 insert into public.lecture_sections (lecture_id,position,label,content)
 select p_id, (ordinality-1)::integer, value->>'label',value->>'content' from jsonb_array_elements(p_sections) with ordinality;
 return p_id;
end $$;
revoke all on function public.save_lecture_with_sections(uuid,uuid,text,text,text,text,text,jsonb) from public,anon;
grant execute on function public.save_lecture_with_sections(uuid,uuid,text,text,text,text,text,jsonb) to authenticated;

create function public.search_academy(p_query text)
returns table(lecture_id uuid, lecture_title text, course_title text, source text, excerpt text)
language sql stable security invoker set search_path = '' as $$
  with q as (select plainto_tsquery('simple'::regconfig,left(p_query,120)) as terms, lower(left(btrim(p_query),120)) as literal),
  hits as (
    select l.id, l.title, c.title as course, case when strpos(lower(l.notes), q.literal)>0 then 'Notes' else 'Lecture title' end as label,
      case when strpos(lower(l.notes), q.literal)>0 then substring(l.notes from greatest(1,strpos(lower(l.notes),q.literal)-45) for 240) else l.title end as snippet, 2::real as score
    from public.lectures l join public.courses c on c.id=l.course_id cross join q
    where q.literal <> '' and (strpos(lower(l.title),q.literal)>0 or strpos(lower(l.notes),q.literal)>0)
    union all
    select l.id,l.title,c.title,s.label, case when strpos(lower(s.content),q.literal)>0 then substring(s.content from greatest(1,strpos(lower(s.content),q.literal)-45) for 240) else left(s.content,240) end,
      ts_rank(s.document,q.terms) as score
    from public.lecture_sections s join public.lectures l on l.id=s.lecture_id join public.courses c on c.id=l.course_id cross join q
    where q.literal <> '' and (s.document @@ q.terms or strpos(lower(s.content),q.literal)>0)
  ) select distinct id,title,course,label,snippet from (select * from hits order by score desc,title,label limit 40) ranked;
$$;
revoke all on function public.search_academy(text) from public,anon;
grant execute on function public.search_academy(text) to authenticated;

create function public.study_activity(p_tz text default 'UTC')
returns table(day date, seconds bigint)
language sql stable security invoker set search_path = '' as $$
 select (studied_at at time zone p_tz)::date,sum(study_sessions.seconds)
 from public.study_sessions group by 1 order by 1 desc;
$$;
revoke all on function public.study_activity(text) from public,anon;
grant execute on function public.study_activity(text) to authenticated;
commit;
