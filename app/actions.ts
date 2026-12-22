'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireUser,supabase} from '@/lib/supabase';
import {extractMaterial,MaterialError} from '@/lib/extract';
import {MAX_BYTES,UPLOAD_SIZE_ERROR,type UploadTicket} from '@/lib/upload-limits';
import {settings} from '@/lib/env';
import {guideAvailable,makeGuide} from '@/lib/guide';
export type ActionState={error?:string;message?:string};
const str=(f:FormData,key:string)=>String(f.get(key)??'').trim();
const uuid=z.uuid();
const invalidate=()=>revalidatePath('/','layout');
export async function accountAction(_:ActionState,form:FormData):Promise<ActionState>{
 const email=z.email().safeParse(str(form,'email'));const password=String(form.get('password')??'');
 if(!email.success||password.length<8||password.length>100)return {error:'Enter a valid email and a password between 8 and 100 characters.'};
 const client=await supabase();
 if(form.get('mode')==='signup'){
  const name=str(form,'name');if(!name||name.length>60)return {error:'Enter your name (up to 60 characters).'};
  const {data,error}=await client.auth.signUp({email:email.data,password,options:{data:{display_name:name}}});
  if(error)return {error:error.status===429?'Too many attempts. Wait and try again.':'Could not create the account. Check the details or try signing in.'};
  if(!data.session)return {message:'If this address can register, check your email for a confirmation link, then sign in.'};
 }else{
  const {error}=await client.auth.signInWithPassword({email:email.data,password});
  if(error)return {error:error.code==='email_not_confirmed'?'Confirm your email first, then sign in.':'Unable to sign in. Check your email and password.'};
 }
 invalidate();redirect('/');
}
export async function signOut(){const client=await supabase();await client.auth.signOut({scope:'local'});invalidate();redirect('/account');}
export async function updateProfile(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();const name=str(form,'name');if(!name||name.length>60)return {error:'Enter a name of 1–60 characters.'};
 const {error}=await client.auth.updateUser({data:{display_name:name}});if(error)return {error:'Your name was not saved. Try again.'};
 invalidate();return {message:'Profile saved.'};
}
export async function createCourse(_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();const title=str(form,'title'),description=str(form,'description');
 if(!title||title.length>100||description.length>500)return {error:'Enter a course title up to 100 characters and a description up to 500.'};
 const {error}=await client.from('courses').insert({title,description});if(error)return {error:'Course was not saved. Check your database setup or try again.'};
 invalidate();return {message:'Course created.'};
}
export async function saveCourse(id:string,_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();const title=str(form,'title'),description=str(form,'description');
 if(!uuid.safeParse(id).success||!title||title.length>100||description.length>500)return {error:'Enter a valid title and description.'};
 const {data,error}=await client.from('courses').update({title,description}).eq('id',id).select('id').maybeSingle();
 if(error||!data)return {error:'Course was not updated.'};invalidate();return {message:'Course updated.'};
}
const uploadMetadata=z.object({courseId:z.uuid(),title:z.string().trim().max(150),chapter:z.string().trim().max(100),topic:z.string().trim().max(100),fileName:z.string().min(1).max(255).refine(s=>!/[\x00-\x1f\x7f]/.test(s)),size:z.number().int().min(1).max(MAX_BYTES)});
export async function prepareLectureUpload(input:unknown):Promise<{ticket?:UploadTicket;error?:string}>{
 const {client,user}=await requireUser();const parsed=uploadMetadata.safeParse(input);
 if(!parsed.success)return {error:'Choose a course and a nonempty file up to 25 MiB.'};
 const owned=await client.from('courses').select('id').eq('id',parsed.data.courseId).maybeSingle();if(owned.error||!owned.data)return {error:'That course is unavailable.'};
 const {url,key}=settings();if(!url||!key)return {error:'Storage is not configured.'};
 const id=crypto.randomUUID(),path=`${user.id}/${id}/original`;
 const {data,error}=await client.storage.from('lecture-originals').createSignedUploadUrl(path,{upsert:false});
 if(error||!data)return {error:'Could not start a private upload. Check Storage and try again.'};
 return {ticket:{id,path,token:data.token,projectUrl:url,publishableKey:key}};
}
export async function indexLectureUpload(id:string,input:unknown):Promise<{lectureId?:string;error?:string;retryable?:boolean}>{
 const {client,user}=await requireUser();const parsed=uploadMetadata.safeParse(input);
 if(!uuid.safeParse(id).success||!parsed.success)return {error:'Invalid lecture upload details.'};
 const x=parsed.data,path=`${user.id}/${id}/original`;
 const [existing,owned]=await Promise.all([
  client.from('lectures').select('id').eq('id',id).maybeSingle(),
  client.from('courses').select('id').eq('id',x.courseId).maybeSingle(),
 ]);
 if(existing.error)return {error:'Could not verify this lecture. Retry indexing without uploading again.',retryable:true};
 if(existing.data)return {lectureId:id};
 if(owned.error||!owned.data)return {error:'That course is unavailable. The uploaded file was not indexed.',retryable:true};
 const bucket=client.storage.from('lecture-originals');
 const info=await bucket.info(path);
 if(info.error||!info.data)return {error:'The private upload could not be verified. Retry indexing or select the file again.',retryable:true};
 const removeStaged=async(message:string)=>{
  const {data:confirmed,error:checkError}=await client.from('lectures').select('id').eq('id',id).maybeSingle();
  if(confirmed)return {lectureId:id};
  if(checkError)return {error:'Could not verify whether the lecture was saved. Retry indexing before uploading again.',retryable:true};
  const {error:cleanupError}=await bucket.remove([path]);
  return cleanupError?{error:message+' The staged original could not be removed; contact the app owner.'}:{error:message};
 };
 const storedSize=info.data.size;
 if(typeof storedSize!=='number')return {error:'Storage did not report the file size. Retry indexing.',retryable:true};
 if(storedSize!==x.size||storedSize<1||storedSize>MAX_BYTES)return removeStaged(storedSize>MAX_BYTES?UPLOAD_SIZE_ERROR:'The uploaded file size did not match. Nothing was indexed.');
 const {data:blob,error:storageError}=await bucket.download(path);
 if(storageError||!blob)return {error:'Storage could not return the uploaded file. Retry indexing.',retryable:true};
 if(blob.size!==x.size)return removeStaged('The uploaded file could not be verified. Nothing was indexed.');
 let sections;
 try{sections=await extractMaterial(x.fileName,Buffer.from(await blob.arrayBuffer()));}
 catch(e){return removeStaged(e instanceof MaterialError?e.message:'The file could not be processed. Nothing was indexed.');}
 const {error:dbError}=await client.rpc('save_lecture_with_sections',{p_id:id,p_course:x.courseId,p_title:x.title||x.fileName.replace(/\.[^.]+$/,'').slice(0,150)||'Untitled lecture',p_chapter:x.chapter,p_topic:x.topic,p_name:x.fileName,p_path:path,p_sections:sections});
 if(dbError){
  if(dbError.code&&dbError.code!=='FETCH_ERROR')return removeStaged('The lecture could not be indexed.');
  return {error:'Could not confirm the indexing request. Retry indexing before uploading again.',retryable:true};
 }
 invalidate();return {lectureId:id};
}
export async function editLecture(id:string,_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();const title=str(form,'title'),chapter=str(form,'chapter'),topic=str(form,'topic'), course=str(form,'course_id');
 if(!uuid.safeParse(id).success||!uuid.safeParse(course).success||!title||title.length>150||chapter.length>100||topic.length>100)return {error:'Choose a course and enter a valid title, chapter and topic.'};
 const {data,error}=await client.from('lectures').update({title,chapter,topic,course_id:course}).eq('id',id).select('id').maybeSingle();
 if(error||!data)return {error:'Lecture details were not saved.'}; invalidate();return {message:'Lecture updated.'};
}
export async function saveNotes(id:string,_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();const notes=String(form.get('notes')??'');
 if(!uuid.safeParse(id).success||notes.length>20000)return {error:'Notes must fit within 20,000 characters.'};
 const {data,error}=await client.from('lectures').update({notes}).eq('id',id).select('id').maybeSingle();
 if(error||!data)return {error:'Notes were not saved.'};invalidate();return {message:'Notes saved.'};
}
export async function setComplete(id:string,_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();
 if(!uuid.safeParse(id).success)return {error:'Lecture was not found.'};
 const {data,error}=await client.from('lectures').update({completed_at:form.get('status')==='complete'?new Date().toISOString():null}).eq('id',id).select('id').maybeSingle();
 if(error||!data)return {error:'Could not update lecture progress.'};invalidate();return {message:'Lecture progress saved.'};
}
export async function generateGuide(id:string,_:ActionState,form:FormData):Promise<ActionState>{
 const {client}=await requireUser();
 if(!uuid.safeParse(id).success)return {error:'Lecture was not found.'};
 const {data,error}=await client.from('lecture_sections').select('label,content').eq('lecture_id',id).order('position');
 if(error||!data?.length)return {error:'There is no extracted text for this lecture.'};
 if(!guideAvailable())return {error:'Gemini is not configured. Check Settings.'};
 const quota=await client.rpc('reserve_ai_call');
 if(quota.error)return {error:'Apply the AI tutor migration before using Gemini.'};
 if(!quota.data)return {error:'Your academy’s AI usage limit was reached. Try again later.'};
 let guide;
 try{guide=await makeGuide(data,form.get('language')==='Arabic'?'Arabic':'English');}
 catch(e){return {error:e instanceof Error?e.message:'Guide generation failed.'};}
 const result=await client.from('lectures').update({study_guide:guide}).eq('id',id).select('id').maybeSingle();
 if(result.error||!result.data)return {error:'Gemini returned a guide but it could not be saved.'};invalidate();return {message:'Study guide saved.'};
}
export async function recordStudy(id:string,seconds:number){
 if(!uuid.safeParse(id).success||!Number.isInteger(seconds)||seconds<1||seconds>60)return false;
 const {client}=await requireUser();return !(await client.from('study_sessions').insert({lecture_id:id,seconds})).error;
}
