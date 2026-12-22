import {notFound} from 'next/navigation';
import {Badge,Empty,Go,Heading,Panel} from '@/components/ui';
import {library} from '@/lib/queries';
const later={tutor:{title:'AI Tutor',detail:'Ask questions using your selected course’s material.'},playground:{title:'Coding Playground',detail:'Write and run code in an isolated, in-browser environment.'},quizzes:{title:'Quizzes & Exams',detail:'Take quizzes built from your uploaded lectures.'},planner:{title:'Study Planner',detail:'Plan your study and revisit unfinished lessons.'}} as const;
export default async function SectionPage({params}:{params:Promise<{section:string}>}){
 const {section}=await params;
 if(section==='progress'){
  const {courses,lectures}=await library();return <><Heading eyebrow="WORKSPACE" title="Progress & Analytics" description="See how far you’ve worked through the lectures in each course."/><Panel title="Lecture completion by course" description="This tracks completion, not skill mastery or exam grades.">{courses.length?<div className="rows">{courses.map(c=>{const list=lectures.filter(l=>l.course_id===c.id),done=list.filter(l=>l.completed_at).length;return <div className="progress-course" key={c.id}><div className="next-lesson"><h3>{c.title}</h3><Badge ok={list.length>0&&done===list.length}>{done} / {list.length} complete</Badge></div><progress max={Math.max(1,list.length)} value={done} aria-label={`${c.title} lecture completion`}/></div>})}</div>:<Empty title="No courses yet" description="Create a course to start tracking progress." action={<Go to="/courses#create">Create a course</Go>}/>}</Panel></>;
 }
 if(!Object.hasOwn(later,section))notFound();const feature=later[section as keyof typeof later];return <><Heading eyebrow="WORKSPACE" title={feature.title} description={feature.detail}/><Panel title="Not available in this release"><Empty title="Use your lecture library for now" description="Courses, lecture uploads, extracted text and personal notes are part of this version." action={<Go to="/lectures">Open My Lectures</Go>}/></Panel></>;
}
