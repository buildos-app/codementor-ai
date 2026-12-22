'use client';
import {useActionState,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {useFormStatus} from 'react-dom';
import {ArrowRight, LoaderCircle, Upload} from 'lucide-react';
import {accountAction,createCourse,editLecture,generateGuide,indexLectureUpload,prepareLectureUpload,recordStudy,saveCourse,saveNotes,setComplete,updateProfile,type ActionState} from '@/app/actions';
import type {Course,Lecture} from '@/lib/models';
import {ACCEPT,MAX_BYTES,UPLOAD_SIZE_ERROR,type UploadMetadata} from '@/lib/upload-limits';
const initial:ActionState={};
function Feedback({value}:{value:ActionState}){return <>{value.error&&<p className="alert alert-error" role="alert">{value.error}</p>}{value.message&&<p className="alert alert-success" role="status">{value.message}</p>}</>}
function Submit({children,loading='Saving…',secondary=false,disabled=false}:{children:React.ReactNode;loading?:string;secondary?:boolean;disabled?:boolean}){const {pending}=useFormStatus();return <button type="submit" disabled={pending||disabled} className={`button ${secondary?'button-secondary':''}`}>{pending?<><LoaderCircle size={16} className="spin" aria-hidden/>{loading}</>:children}</button>}
export function AccountForm(){const [mode,setMode]=useState('signin');const [value,action]=useActionState(accountAction,initial);return <><div className="toggle-row"><button type="button" aria-pressed={mode==='signin'} onClick={()=>setMode('signin')}>Sign in</button><button type="button" aria-pressed={mode==='signup'} onClick={()=>setMode('signup')}>Create account</button></div><form action={action} className="fields"><input type="hidden" name="mode" value={mode}/>{mode==='signup'&&<label>Your name<input name="name" autoComplete="name" maxLength={60} required/></label>}<label>Email address<input type="email" name="email" autoComplete="email" required placeholder="you@example.com"/></label><label>Password<input type="password" name="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={8} maxLength={100} required/></label><Feedback value={value}/><Submit loading={mode==='signup'?'Creating account…':'Signing in…'}>{mode==='signup'?'Create account':'Sign in'}<ArrowRight size={16}/></Submit></form></>}
export function CourseForm({course}:{course?:Course}){const [value,action]=useActionState(course?saveCourse.bind(null,course.id):createCourse,initial);return <form action={action} className="fields"><label>Course name<input name="title" maxLength={100} placeholder="e.g. Object-Oriented Programming" defaultValue={course?.title} required/></label><label>Description <span className="muted">(optional)</span><textarea name="description" rows={2} maxLength={500} defaultValue={course?.description}/></label><Feedback value={value}/><Submit>{course?'Save course':'Create course'}</Submit></form>}
export function CourseSelect({courses,selected,required=true}:{courses:Course[];selected?:string;required?:boolean}){return <select name="course_id" defaultValue={selected??''} required={required}><option value="" disabled={required}>{required?'Choose a course':'All courses'}</option>{courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select>}
function LectureFields({courses,lecture,selected}:{courses:Course[];lecture?:Lecture;selected?:string}){return <div className="field-grid"><label>Course<CourseSelect courses={courses} selected={lecture?.course_id??selected}/></label><label>Lecture title{!lecture&&<span className="muted"> (defaults to filename)</span>}<input name="title" maxLength={150} defaultValue={lecture?.title} required={Boolean(lecture)}/></label><label>Chapter<input name="chapter" maxLength={100} defaultValue={lecture?.chapter} placeholder="e.g. 01 · Classes and objects"/></label><label>Topic<input name="topic" maxLength={100} defaultValue={lecture?.topic} placeholder="e.g. Constructors"/></label></div>}
function EditLecture({courses,lecture}:{courses:Course[];lecture:Lecture}){const [value,action]=useActionState(editLecture.bind(null,lecture.id),initial);return <form action={action} className="fields"><LectureFields courses={courses} lecture={lecture}/><Feedback value={value}/><Submit>Save details</Submit></form>}
function UploadLecture({courses,selected}:{courses:Course[];selected?:string}){
 const router=useRouter();const [busy,setBusy]=useState<'upload'|'index'|null>(null),[error,setError]=useState(''),[tooLarge,setTooLarge]=useState(false);
 const [staged,setStaged]=useState<{id:string;metadata:UploadMetadata}|null>(null);
 async function finish(id:string,metadata:UploadMetadata){
  setBusy('index');setError('');
  try{
   const result=await indexLectureUpload(id,metadata);
   if(result.lectureId){router.push(`/lectures/${result.lectureId}`);return;}
   if(!result.retryable)setStaged(null);
   setError(result.error||'The lecture could not be indexed.');
  }catch{setError('Could not confirm indexing. Retry indexing before uploading the file again.');}
  finally{setBusy(null);}
 }
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||staged)return;
  const form=new FormData(event.currentTarget),file=form.get('material');
  if(!(file instanceof File)||file.size<1){setError('Choose a nonempty lecture file.');return;}
  if(file.size>MAX_BYTES){setTooLarge(true);setError(UPLOAD_SIZE_ERROR);return;}
  setBusy('upload');setError('');
  try{
   const metadata:UploadMetadata={courseId:String(form.get('course_id')??''),title:String(form.get('title')??''),chapter:String(form.get('chapter')??''),topic:String(form.get('topic')??''),fileName:file.name.replace(/[\x00-\x1f\x7f]/g,'').slice(0,255),size:file.size};
   const init=await prepareLectureUpload(metadata);
   if(!init.ticket){setError(init.error||'Could not start a private upload.');return;}
   const {createClient}=await import('@supabase/supabase-js');
   const s=createClient(init.ticket.projectUrl,init.ticket.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const result=await s.storage.from('lecture-originals').uploadToSignedUrl(init.ticket.path,init.ticket.token,file,{contentType:'application/octet-stream',upsert:false});
   if(result.error){setError(/(too large|size limit|413|EntityTooLarge)/i.test(result.error.message)?'Storage rejected this file size. Check the private bucket and the Supabase project upload limits.':'The file could not be uploaded to private storage. Try again.');return;}
   setStaged({id:init.ticket.id,metadata});await finish(init.ticket.id,metadata);
  }catch{setError('The private upload did not finish. Check the connection and try again.');}
  finally{setBusy(null);}
 }
 return <form className="fields" onSubmit={submit}><fieldset className="fields" disabled={Boolean(busy||staged)}><LectureFields courses={courses} selected={selected}/><label className="upload-field"><span><Upload size={16}/> Lecture file</span><input type="file" name="material" accept={ACCEPT} onChange={e=>{const invalid=Boolean(e.target.files?.[0]&&e.target.files[0].size>MAX_BYTES);setTooLarge(invalid);setError(invalid?UPLOAD_SIZE_ERROR:'');}} aria-invalid={tooLarge||undefined} aria-describedby={error?'upload-error':undefined} required/><small>PDF, DOCX, PPTX, TXT and source code · up to 25 MiB · files stay private. PDF pages without selectable text need OCR first.</small></label></fieldset>{error&&<p role="alert" id="upload-error" className="alert alert-error">{error}</p>}{busy&&<p className="muted" role="status">{busy==='upload'?'Uploading to private storage…':'Extracting and indexing…'}</p>}{staged&&!busy?<button type="button" className="button" onClick={()=>void finish(staged.id,staged.metadata)}>Retry indexing</button>:<button type="submit" disabled={tooLarge||Boolean(busy)} className="button">{busy?<><LoaderCircle size={16} className="spin" aria-hidden/>{busy==='upload'?'Uploading…':'Extracting…'}</>:'Upload and index'}</button>}</form>;
}
export function LectureForm({courses,lecture,selected}:{courses:Course[];lecture?:Lecture;selected?:string}){return lecture?<EditLecture courses={courses} lecture={lecture}/>:<UploadLecture courses={courses} selected={selected}/>;}

export function NotesForm({id,notes}:{id:string;notes:string}){const [value,action]=useActionState(saveNotes.bind(null,id),initial);return <form action={action} className="fields"><label htmlFor="notes">Your private notes</label><textarea id="notes" name="notes" defaultValue={notes} rows={7} maxLength={20000} placeholder="Write down a concept, question, or code snippet…"/><Feedback value={value}/><Submit>Save notes</Submit></form>}
export function Completion({id,complete}:{id:string;complete:boolean}){const [value,action]=useActionState(setComplete.bind(null,id),initial);return <form action={action} className="compact-form"><input type="hidden" name="status" value={complete?'incomplete':'complete'}/><Submit secondary loading="Updating…">{complete?'Mark incomplete':'Mark complete'}</Submit><Feedback value={value}/></form>}
export function GuideForm({id,existing}:{id:string;existing:boolean}){const [value,action]=useActionState(generateGuide.bind(null,id),initial);return <form action={action} className="fields"><p className="muted">Generating sends selected excerpts from this lecture to Gemini. Your notes and original file are not sent.</p><div className="inline-form"><label>Guide language<select name="language"><option>English</option><option>Arabic</option></select></label><Submit secondary loading="Generating…">{existing?'Regenerate guide':'Generate study guide'}</Submit></div><Feedback value={value}/></form>}
export function ProfileForm({name}:{name:string}){const [value,action]=useActionState(updateProfile,initial);return <form action={action} className="fields"><label>Display name<input name="name" maxLength={60} defaultValue={name} required/></label><Feedback value={value}/><Submit>Save profile</Submit></form>}
export function StudyTimer({id}:{id:string}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=0, lastTick=Date.now(), lastInput=Date.now(), sending=false, stopped=false;
  const touch=()=>{lastInput=Date.now();};
  const interval=window.setInterval(async()=>{
   const now=Date.now(),delta=now-lastTick;lastTick=now;
   if(!document.hidden&&document.hasFocus()&&now-lastInput<5*60_000)active+=Math.min(delta,6000);
   if(active>=60_000&&!sending){sending=true;try{const ok=await recordStudy(id,60);if(stopped)return;if(ok)active-=60_000;setFailed(!ok);}catch{if(!stopped)setFailed(true);}finally{sending=false;}}
  },5000);
  window.addEventListener('pointerdown',touch);window.addEventListener('keydown',touch);window.addEventListener('scroll',touch,{passive:true});
  return ()=>{stopped=true;window.clearInterval(interval);window.removeEventListener('pointerdown',touch);window.removeEventListener('keydown',touch);window.removeEventListener('scroll',touch);};
 },[id]);
 return failed?<p role="status" className="alert alert-error">Study time could not be saved. The app will try again while this page is open.</p>:null;
}
