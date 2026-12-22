import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Exam} from '@/components/quiz';
import {Heading} from '@/components/ui';
import {transitionQuiz} from '@/app/quiz-actions';
export default async function Quiz({params}:{params:Promise<{id:string}>}){const {id}=await params;const state=await transitionQuiz(id,'read');if(!state.quiz)notFound();const q=state.quiz;return <><Link className="text-link back-link" href="/quizzes">Back to quizzes</Link><Heading eyebrow="PRACTICE QUIZ" title={q.title} description={`${q.difficulty} · ${q.question_count} questions · ${q.duration_minutes} minutes`}/><Exam key={q.id} initial={q}/></>}
