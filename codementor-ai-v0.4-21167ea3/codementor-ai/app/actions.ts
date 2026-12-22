'use server';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireUser,supabase} from '@/lib/supabase';
import {extractMaterial,MAX_BYTES,MaterialError} from '@/lib/extract';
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
export async function uploadLecture(_:ActionState,form:FormData):Promise<ActionState>{
 const {client,user}=await requireUser();
 const course=str(form,'course_id'), title=str(form,'title'),chapter=str(form,'chapter'),topic=str(form,'topic'),file=form.get('material');
 if(!uuid.safeParse(course).success||title.length>150||chapter.length>100||topic.length>100)return {error:'Choose a course and use shorter lecture details.'};
 if(!(file instanceof File)||file.size<1||file.size>MAX_BYTES)return {error:'Choose one file up to 4 MiB.'};
 const fileName=file.name.replace(/[\x00-\x1f\x7f]/g,'').slice(0,255);
 if(!fileName)return {error:'The filename is empty.'};
 const {data:owned,error:lookupError}=await client.from('courses').select('id').eq('id',course).maybeSingle();
 if(lookupError||!owned)return {error:'That course is unavailable.'};
 const bytes=Buffer.from(await file.arrayBuffer());let sections;
 try{sections=await extractMaterial(fileName,bytes);}catch(e){return {error:e instanceof MaterialError?e.message:'The file could not be processed. Nothing was uploaded.'};}
 const id=crypto.randomUUID(),path=`${user.id}/${id}/original`;
 const bucket=client.storage.from('lecture-originals');
 const {error:uploadError}=await bucket.upload(path,bytes,{contentType:'application/octet-stream',upsert:false});
 if(uploadError)return {error:'Original file was not saved. Verify the private storage bucket or retry.'};
 const {error:dbError}=await client.rpc('save_lecture_with_sections',{p_id:id,p_course:course,p_title:title||fileName.replace(/\.[^.]+$/,'').slice(0,150)||'Untitled lecture',p_chapter:chapter,p_topic:topic,p_name:fileName,p_path:path,p_sections:sections});
 if(dbError){
  const {data:confirmed,error:checkError}=await client.from('lectures').select('id').eq('id',id).maybeSingle();
  if(confirmed){invalidate();redirect(`/lectures/${id}`);}
  if(!checkError && dbError.code && dbError.code!=='FETCH_ERROR') {
   const {error:cleanupError}=await bucket.remove([path]);
   if(cleanupError)return {error:'The lecture was not indexed. The private original could not be cleaned up; contact the app owner.'};
   return {error:'The lecture could not be indexed. The uploaded original was removed.'};
  }
  return {error:'Could not confirm the upload. Check My Lectures before trying again.'};
 }
 invalidate();redirect(`/lectures/${id}`);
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
