import {Heading,Empty,Go,Panel} from '@/components/ui';
import {Tutor} from '@/components/tutor';
import {geminiAvailable} from '@/lib/gemini';
import {library} from '@/lib/queries';
import {requireUser} from '@/lib/supabase';
export default async function TutorPage({searchParams}:{searchParams:Promise<{course?:string;lecture?:string}>}){
 const {courses,lectures}=await library();const {user}=await requireUser();const query=await searchParams;
 const chosen=lectures.find(l=>l.id===query.lecture);const initial=courses.some(c=>c.id===query.course)?query.course??'':chosen?.course_id??courses[0]?.id??'';
 return <><Heading eyebrow="PRACTICE" title="AI Tutor" description="Ask for a simpler explanation, a worked example, or help reading your lecture."/>{geminiAvailable()?<Tutor key={user.id+':'+(query.course??'')+':'+(query.lecture??'')} ownerId={user.id} courses={courses} lectures={lectures} initialCourse={initial} initialLecture={chosen?.course_id===initial?chosen.id:''}/>:<Panel title="Connect Gemini to use the tutor"><Empty title="Tutor not connected" description="Your lecture library is still available. Add server-side Gemini settings to enable conversations." action={<Go to="/settings">Open Settings</Go>}/></Panel>}</>;
}
