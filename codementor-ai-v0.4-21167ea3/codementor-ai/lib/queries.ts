import 'server-only';
import {requireUser} from './supabase';
import {briefFields,type LectureBrief,type Course} from './models';
export async function library(){
 const {client}=await requireUser();
 const courses:Course[]=[],lectures:LectureBrief[]=[];
 for(let start=0;;start+=500){
  const [cs,ls]=await Promise.all([
   client.from('courses').select('id,title,description,created_at').order('created_at',{ascending:false}).order('id').range(start,start+499),
   client.from('lectures').select(briefFields).order('created_at',{ascending:false}).order('id').range(start,start+499),
  ]);
  if(cs.error||ls.error)throw new Error('Could not load the academy.');
  courses.push(...cs.data);lectures.push(...ls.data);
  if(cs.data.length<500&&ls.data.length<500)break;
 }
 return {courses,lectures};
}
