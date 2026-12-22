// Test-only HTTP service. Never deployed and never selected by the application.
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
const user={id:'123e4567-e89b-42d3-a456-426614174001',aud:'authenticated',role:'authenticated',email:'student@example.test',user_metadata:{display_name:'Test Student'},app_metadata:{},created_at:'2026-12-22T00:00:00Z'};
const token=`eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({sub:user.id,role:user.role,exp:Math.floor(Date.now()/1000)+7200})).toString('base64url')}.test-fixture`;
const courses=[],lectures=[],sections=[],sessions=[],quizzes=[],files=new Map();
const read=async req=>{const payload=[];for await(const part of req)payload.push(part);return Buffer.concat(payload);};
createServer(async(req,res)=>{
 const {pathname,searchParams:q}=new URL(req.url,'http://127.0.0.1:55421');
 const method=req.method, out=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
 const json=async()=>JSON.parse((await read(req)).toString()||'{}');
 if(pathname==='/health')return out(200,{ready:true});
 if(pathname==='/auth/v1/token'&&method==='POST'){
  const {email,password}=await json();if(email!==user.email||password!=='Test-Only-Passphrase')return out(400,{code:'invalid_credentials',msg:'Invalid credentials'});
  return out(200,{access_token:token,expires_in:7200,refresh_token:'test-fixture-refresh',token_type:'bearer',user});
 }
 if(req.headers.authorization!==`Bearer ${token}`)return out(401,{code:'bad_jwt',msg:'No test session'});
 if(pathname==='/auth/v1/user'){
  if(method==='PUT')Object.assign(user.user_metadata,(await json()).data);
  return out(200,user);
 }
 if(pathname==='/auth/v1/logout')return out(200,{});
 if(pathname.startsWith('/storage/v1/object/')){
  const path=pathname.split('lecture-originals/')[1];
  if(!path)return out(404,{});
  if(method==='POST'){files.set(path,await read(req));return out(200,{Key:path});}
  if(method==='GET'&&files.has(path)){res.writeHead(200,{'Content-Type':'application/octet-stream'});return res.end(files.get(path));}
  return out(404,{message:'Unknown object'});
 }
 if(pathname.startsWith('/rest/v1/rpc/')){
  const fn=pathname.split('/').at(-1),input=await json();
  if(fn==='reserve_ai_call')return out(200,true);
  if(fn==='retrieve_lecture_sources')return out(200,sections.filter(s=>{const l=lectures.find(l=>l.id===s.lecture_id);return l?.course_id===input.p_course&&(!input.p_lecture||l.id===input.p_lecture);}).map(s=>({...s,lecture_title:lectures.find(l=>l.id===s.lecture_id).title})));
  if(fn==='create_practice_quiz'){
   const id=randomUUID();const row={id,course_id:input.p_course,title:input.p_title,difficulty:input.p_difficulty,language:input.p_language,question_count:input.p_questions.length,duration_minutes:input.p_minutes,created_at:new Date().toISOString(),started_at:null,deadline_at:null,submitted_at:null,score:null,questions:input.p_questions.map((q,id)=>({...q,id,selected:null}))};quizzes.unshift(row);return out(200,id);
  }
  if(fn==='quiz_score_average'){
   const done=quizzes.filter(q=>q.submitted_at);return out(200,done.length?Math.round(done.reduce((s,q)=>s+q.score/q.question_count*100,0)/done.length):null);
  }
  if(fn==='quiz_transition'){
   const row=quizzes.find(q=>q.id===input.p_id),now=new Date();if(!row)return out(200,null);
   if(input.p_action==='start'&&!row.started_at){row.started_at=now.toISOString();row.deadline_at=new Date(+now+row.duration_minutes*60_000).toISOString();}
   if(input.p_action==='answer'&&row.started_at&&!row.submitted_at&&new Date(row.deadline_at)>now)row.questions[input.p_question].selected=input.p_choice;
   if(row.started_at&&!row.submitted_at&&(input.p_action==='submit'||new Date(row.deadline_at)<=now)){row.submitted_at=now.toISOString();row.score=row.questions.filter(q=>q.correct===q.selected).length;}
   return out(200,{...row,server_now:now.toISOString(),questions:!row.started_at?[]:row.submitted_at?row.questions:row.questions.map(({correct,source,explanation,...publicQ})=>publicQ)});
  }
  if(fn==='study_activity')return out(200,[]);
  if(fn==='search_academy'){
   const word=input.p_query.toLowerCase();return out(200,lectures.flatMap(l=>{
    const course_title=courses.find(c=>c.id===l.course_id)?.title;
    if(l.notes.toLowerCase().includes(word))return [{lecture_id:l.id,lecture_title:l.title,course_title,source:'Notes',excerpt:l.notes}];
    return sections.filter(s=>s.lecture_id===l.id&&s.content.toLowerCase().includes(word)).map(s=>({lecture_id:l.id,lecture_title:l.title,course_title,source:s.label,excerpt:s.content}));
   }));
  }
  if(fn==='save_lecture_with_sections'){
   const {p_id:id,p_course:course_id,p_title:title,p_chapter:chapter,p_topic:topic,p_name:file_name,p_path:storage_path,p_sections}=input;
   lectures.unshift({id,course_id,title,chapter,topic,file_name,storage_path,notes:'',completed_at:null,study_guide:null,created_at:new Date().toISOString()});
   sections.push(...p_sections.map((s,position)=>({...s,lecture_id:id,position})));return out(200,id);
  }
 }
 const name=pathname.split('/').at(-1),table={courses,lectures,lecture_sections:sections,study_sessions:sessions,quizzes}[name];
 if(pathname.startsWith('/rest/v1/')&&table){
  const match=row=>['id','lecture_id','course_id'].every(k=>{const filter=q.get(k);return !filter || filter===`eq.${row[k]}` || (filter.startsWith('in.(')&&filter.slice(4,-1).split(',').includes(row[k]));});
  if(method==='POST'){table.unshift({id:randomUUID(),created_at:new Date().toISOString(),...(await json())});return out(201,[]);}
  if(method==='PATCH'){
   const update=await json(), rows=table.filter(match);rows.forEach(row=>Object.assign(row,update));return out(200,rows);
  }
  return out(200,table.filter(match));
 }
 console.log(`Unhandled fixture route: ${method} ${pathname}`);return out(404,{message:'Unknown test route'});
}).listen(55421,'127.0.0.1');
