import type {Guide} from './guide';
export interface Course{id:string; title:string; description:string; created_at:string}
export interface Lecture{id:string;course_id:string;title:string;chapter:string;topic:string;file_name:string;created_at:string;completed_at:string|null;notes:string;study_guide:Guide|null}
export type LectureBrief=Pick<Lecture,'id'|'course_id'|'title'|'chapter'|'topic'|'file_name'|'created_at'|'completed_at'>;
export const briefFields='id,course_id,title,chapter,topic,file_name,created_at,completed_at';
export interface Match{lecture_id:string;lecture_title:string;course_title:string;source:string;excerpt:string}
export const displayDate=(iso:string)=>new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'Africa/Cairo'}).format(new Date(iso));
export const zone='Africa/Cairo';
export function dateKey(date:Date){return new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);}
export function dayBefore(key:string,d:number){const x=new Date(key+'T12:00:00Z');x.setUTCDate(x.getUTCDate()-d);return x.toISOString().slice(0,10);}
