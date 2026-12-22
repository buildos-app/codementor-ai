begin;
create table public.quizzes (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 course_id uuid not null,title text not null check (length(title) between 1 and 180),
 difficulty text not null check(difficulty in('Easy','Medium','Hard')),language text not null check(language in('English','Arabic')),
 question_count integer not null check(question_count between 3 and 12),duration_minutes integer not null check(duration_minutes between 1 and 60),
 created_at timestamptz not null default now(),started_at timestamptz,deadline_at timestamptz,submitted_at timestamptz,score integer,
 foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade
);
create index quizzes_owner_time on public.quizzes(user_id,created_at desc);
create table public.quiz_items (
 quiz_id uuid not null references public.quizzes(id) on delete cascade,
 item_no integer not null check(item_no>=0),body jsonb not null,correct integer not null,selected integer,
 primary key(quiz_id,item_no),check(correct>=0 and correct<jsonb_array_length(body->'options')),
 check(selected is null or (selected>=0 and selected<jsonb_array_length(body->'options')))
);
alter table public.quizzes enable row level security;
alter table public.quiz_items enable row level security;
revoke all on public.quizzes,public.quiz_items from public,anon,authenticated;
grant select on public.quizzes to authenticated;
create policy quizzes_owner_read on public.quizzes for select to authenticated using (user_id=(select auth.uid()));
create function public.create_practice_quiz(p_course uuid,p_title text,p_difficulty text,p_language text,p_minutes integer,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare owner_id uuid := auth.uid(); quiz_id uuid; n integer;
begin
 if owner_id is null or not exists(select 1 from public.courses where id=p_course and user_id=owner_id) then raise exception 'Course unavailable'; end if;
 if jsonb_typeof(p_questions) is distinct from 'array' then raise exception 'Invalid questions'; end if;
 n:=jsonb_array_length(p_questions);
 if n not between 3 and 12 or octet_length(p_questions::text)>110000 or exists(
  select 1 from jsonb_array_elements(p_questions) q where jsonb_typeof(q->'options') is distinct from 'array' or jsonb_typeof(q->'correct') is distinct from 'number'
 ) then raise exception 'Invalid questions'; end if;
 if exists(select 1 from jsonb_array_elements(p_questions) q where jsonb_array_length(q->'options') not between 2 and 4) then raise exception 'Invalid choices'; end if;
 insert into public.quizzes(user_id,course_id,title,difficulty,language,duration_minutes,question_count)
 values(owner_id,p_course,p_title,p_difficulty,p_language,p_minutes,n) returning id into quiz_id;
 insert into public.quiz_items(quiz_id,item_no,body,correct)
 select quiz_id,(ordinality-1)::integer,value-'correct',(value->>'correct')::integer from jsonb_array_elements(p_questions) with ordinality;
 return quiz_id;
end $$;
revoke all on function public.create_practice_quiz(uuid,text,text,text,integer,jsonb) from public,anon;
grant execute on function public.create_practice_quiz(uuid,text,text,text,integer,jsonb) to authenticated;

create function public.quiz_transition(p_id uuid,p_action text,p_question integer default null,p_choice integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q public.quizzes%rowtype; result jsonb; server_at timestamptz := clock_timestamp();
begin
 select * into q from public.quizzes where id=p_id and user_id=auth.uid() for update;
 if not found then return null; end if;
 server_at:=clock_timestamp();
 if p_action='start' and q.started_at is null then
  update public.quizzes set started_at=server_at,deadline_at=server_at+make_interval(mins=>q.duration_minutes) where id=p_id returning * into q;
 end if;
 if q.submitted_at is null and q.started_at is not null and (p_action='submit' or server_at>=q.deadline_at) then
  update public.quizzes set submitted_at=least(server_at,q.deadline_at),score=(select count(*) from public.quiz_items where quiz_id=p_id and selected=correct) where id=p_id returning * into q;
 end if;
 if p_action='answer' and q.started_at is not null and q.submitted_at is null then
  update public.quiz_items set selected=p_choice where quiz_id=p_id and item_no=p_question;
  if not found then raise exception 'Question unavailable'; end if;
 end if;
 if q.started_at is not null then
  select coalesce(jsonb_agg(
   case when q.submitted_at is null then (body - 'explanation' - 'source') || jsonb_build_object('id',item_no,'selected',selected)
   else body || jsonb_build_object('id',item_no,'correct',correct,'selected',selected) end order by item_no),'[]'::jsonb)
  into result from public.quiz_items where quiz_id=p_id;
 end if;
 return (to_jsonb(q)-'user_id')||jsonb_build_object('server_now',server_at,'questions',coalesce(result,'[]'::jsonb));
end $$;
revoke all on function public.quiz_transition(uuid,text,integer,integer) from public,anon;
grant execute on function public.quiz_transition(uuid,text,integer,integer) to authenticated;

create function public.quiz_score_average()
returns integer language sql stable security invoker set search_path='' as $$
 select round(avg(100.0*score/question_count))::integer from public.quizzes where submitted_at is not null;
$$;
revoke all on function public.quiz_score_average() from public,anon;
grant execute on function public.quiz_score_average() to authenticated;
commit;
