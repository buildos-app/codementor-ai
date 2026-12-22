import {Search} from 'lucide-react';
import Link from 'next/link';
import {Badge,Empty,Heading,Panel} from '@/components/ui';
import type {Match} from '@/lib/models';
import {requireUser} from '@/lib/supabase';
export default async function SearchPage({searchParams}:{searchParams:Promise<{q?:string}>}){
 const raw=(await searchParams).q,q=typeof raw==='string'?raw.trim().slice(0,120):'';
 const {client}=await requireUser();let matches:Match[]=[];
 if(q){const {data,error}=await client.rpc('search_academy',{p_query:q});if(error)throw new Error('Search failed.');matches=data;}
 return <><Heading eyebrow="KNOWLEDGE BASE" title="Search your academy" description="Find matches in your lecture titles, notes, and extracted text, including uploaded source code."/><Panel title="Search"><form className="inline-form" action="/search"><label className="grow">Search term<input name="q" maxLength={120} type="search" defaultValue={q} placeholder="Enter a keyword or short phrase" required/></label><button className="button"><Search size={16}/>Search</button></form></Panel><Panel title={q?`Results for “${q}”`:'Search results'}>{matches.length?<div className="rows">{matches.map((m,i)=><Link href={`/lectures/${m.lecture_id}`} key={i} className="item-row"><div><h3>{m.lecture_title}</h3><p>{m.course_title}</p><div className="excerpt">{m.excerpt}</div></div><Badge>{m.source}</Badge></Link>)}</div>:<Empty title={q?'No results':'Try a term from your materials'} description={q?'Check the spelling or try a shorter phrase. Only uploaded and indexed content can match.':'Your search stays within your own academy.'}/>}</Panel></>;
}
