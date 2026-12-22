import {z} from 'zod';
export type TutorSource={lecture_id:string;lecture_title:string;position:number;label:string;content:string};
export type TutorHistory={role:'student'|'tutor';text:string};
export type TutorReply={kind:'lecture'|'general'|'not-found',answer:string,sources:{lectureId:string;lectureTitle:string;label:string;position:number;quote:string}[]};
export const historyValidator=z.array(z.object({role:z.enum(['student','tutor']),text:z.string().max(2200)})).max(8);
const stopwords=new Set('a an the and or this that what how why when about is are was were has have had do does did it me you us my to for some in on of as be can will which should could explain please beginner advanced lecture example line concept simpler them they with tell give show another study test question understanding more make diagram summary summarize explain simplifiy simplify further ده دي دا دة ايه إيه فى في من هو هي او أو ان إن عند عن على علي ليه هل انا أنا انت أنت ده دي كده ازاي إزاي اشرح شرح لو مثال فهم ابسط أبسط ارسم لخص محتاج ممكن على عايز معنى ما ماذا كيف أين متى ولماذا يعني'.split(' '));
export function searchTerms(input:string){
 return [...new Set((input.toLocaleLowerCase().match(/[\p{L}\p{N}_]+/gu)??[]).filter(w=>w.length>1&&!stopwords.has(w)))].slice(0,24).join(' ');
}
const responseSchema=z.object({kind:z.enum(['lecture','general','not-found']),answer:z.string().max(8000),citations:z.array(z.object({id:z.number().int(),quote:z.string().min(12).max(380)})).max(8)});
const fold=(s:string)=>s.replace(/\s+/g,' ').trim();
export function validateTutorResponse(raw:unknown,sources:TutorSource[],mode:'lecture'|'general'):TutorReply {
 const parsed=responseSchema.safeParse(raw);
 if(!parsed.success)throw new Error('Gemini did not return a complete tutor answer. Try again.');
 const x=parsed.data;
 if(x.kind!=="not-found"&&!x.answer.trim())throw new Error("Gemini did not return an answer. Try again.");
 if(mode==='general'){
  if(x.kind!=='general'||x.citations.length)throw new Error('Gemini did not clearly separate general knowledge from lecture material. Try again.');
  return {kind:'general',answer:x.answer,sources:[]};
 }
 if(x.kind==='not-found'&&!x.citations.length)return {kind:'not-found',answer:'',sources:[]};
 if(x.kind!=='lecture'||!x.citations.length)throw new Error('The answer did not include valid evidence from your lecture. Try again or choose General knowledge.');
 const verified=x.citations.map(({id,quote})=>{
  const s=sources[id-1];if(!s||!fold(s.content).includes(fold(quote)))throw new Error('The answer included a quote that did not match the lecture. Try again.');
  return {lectureId:s.lecture_id,lectureTitle:s.lecture_title,label:s.label,position:s.position,quote};
 });
 return {kind:'lecture',answer:x.answer,sources:verified};
}
