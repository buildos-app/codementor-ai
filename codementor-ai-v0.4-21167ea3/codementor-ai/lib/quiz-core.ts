import {z} from 'zod';
import type {TutorSource} from './tutor-core';
const modes=['Multiple choice','True / False','Predict the output','Fill in the blank'] as const;
const question=z.object({kind:z.enum(modes),prompt:z.string().trim().min(8).max(900),options:z.array(z.string().trim().min(1).max(240)).min(2).max(4),correct:z.number().int(),explanation:z.string().trim().min(10).max(1000),topic:z.string().trim().min(2).max(80),reference:z.object({id:z.number().int(),quote:z.string().trim().min(12).max(380)})});
export type QuizSeed=Omit<z.infer<typeof question>,'reference'>&{source:{lectureId:string;lectureTitle:string;position:number;label:string;quote:string}};
export type QuizQuestion=Omit<QuizSeed,'correct'|'explanation'|'source'>&{id:number;selected:number|null;correct?:number;explanation?:string;source?:QuizSeed['source']};
export type QuizSummary={id:string;course_id:string;title:string;difficulty:string;language:'English'|'Arabic';question_count:number;duration_minutes:number;created_at:string;started_at:string|null;deadline_at:string|null;submitted_at:string|null;score:number|null};
export type QuizState=QuizSummary&{server_now:string;questions:QuizQuestion[]};
export function validateQuiz(raw:unknown,sources:TutorSource[],count:number,requested:string):QuizSeed[]{
 const parsed=z.object({questions:z.array(question).length(count)}).safeParse(raw);
 if(!parsed.success)throw new Error('Gemini did not return the requested number of complete questions. Try a smaller quiz or another lecture.');
 const seen=new Set<string>();const fold=(s:string)=>s.replace(/\s+/g,' ').trim();
 return parsed.data.questions.map(({reference,...item})=>{
  const key=fold(item.prompt).toLowerCase();if(seen.has(key))throw new Error('Gemini repeated a question. Try generating the quiz again.');seen.add(key);
  if(item.correct<0||item.correct>=item.options.length||new Set(item.options.map(s=>fold(s).toLowerCase())).size!==item.options.length||(requested!=='Mixed'&&item.kind!==requested)||(item.kind==='True / False'&&item.options.length!==2))throw new Error('Gemini returned invalid answer choices. No quiz was saved.');
  const src=sources[reference.id-1];if(!src||!fold(src.content).includes(fold(reference.quote)))throw new Error('A question did not match its quoted lecture text. No quiz was saved.');
  return {...item,source:{lectureId:src.lecture_id,lectureTitle:src.lecture_title,position:src.position,label:src.label,quote:reference.quote}};
 });
}
