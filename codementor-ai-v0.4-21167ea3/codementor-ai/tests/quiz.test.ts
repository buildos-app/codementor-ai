import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateQuiz} from '../lib/quiz-core';
import type {TutorSource} from '../lib/tutor-core';
const source:TutorSource={lecture_id:'fixture',lecture_title:'Constructors',label:'Page 2',position:1,content:'A default constructor accepts no arguments.'};
const make=(n:number)=>({kind:'Multiple choice',prompt:`Fixture question number ${n}`,options:['Option A','Option B','Option C'],correct:0,explanation:'See cited lecture content.',topic:'Constructors',reference:{id:1,quote:'constructor accepts no arguments.'}});
const valid=()=>({questions:[make(0),make(1),make(2)]});
test('quiz accepts exact source quotes and records page/position',()=>{assert.deepEqual(validateQuiz(valid(),[source],3,'Mixed')[0].source,{lectureId:'fixture',lectureTitle:'Constructors',label:'Page 2',position:1,quote:'constructor accepts no arguments.'});});
test('quiz rejects fabricated evidence, repeated questions, mixed type violations and invalid choices',()=>{
 const q=valid();q.questions[1].reference.quote='invented citation';assert.throws(()=>validateQuiz(q,[source],3,'Mixed'),/did not match/);
 assert.throws(()=>validateQuiz({questions:[make(0),make(1),make(1)]},[source],3,'Mixed'),/repeated/);
 assert.throws(()=>validateQuiz(valid(),[source],3,'True / False'),/invalid answer/);
 const bad=valid();bad.questions[0].correct=55;assert.throws(()=>validateQuiz(bad,[source],3,'Mixed'),/invalid answer/);
 const dup=valid();dup.questions[0].options=['Same','same'];assert.throws(()=>validateQuiz(dup,[source],3,'Mixed'),/invalid answer/);
 assert.throws(()=>validateQuiz(valid(),[source],6,'Mixed'),/requested number/);
});
