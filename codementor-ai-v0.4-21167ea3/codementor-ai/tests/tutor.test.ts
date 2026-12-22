import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchTerms,validateTutorResponse,type TutorSource} from '../lib/tutor-core';
const sources:TutorSource[]=[{lecture_id:'id',lecture_title:'Classes',position:1,label:'Page 2',content:'Constructor initializes object\nstate.'}];
test('lecture retrieval terms trim common words in Arabic and English',()=>{
 assert.equal(searchTerms('What is inheritance and what is encapsulation?'),'inheritance encapsulation');
 assert.equal(searchTerms('اشرح لي إيه هي الوراثة'),'لي الوراثة');
});
test('tutor verifies exact evidence and rejects invented quotes and IDs',()=>{
 const response={kind:'lecture',answer:'Example explanation',citations:[{id:1,quote:'initializes object state.'}]};
 assert.equal(validateTutorResponse(response,sources,'lecture').sources[0].label,'Page 2');
 assert.throws(()=>validateTutorResponse({...response,citations:[{id:1,quote:'has a different quote'}]},sources,'lecture'),/did not match/);
 assert.throws(()=>validateTutorResponse({...response,citations:[{id:2,quote:'initializes object state.'}]},sources,'lecture'),/did not match/);
 assert.throws(()=>validateTutorResponse({...response,citations:[]},sources,'lecture'),/did not include/);
});
test('not found and general modes stay distinct from grounded answers',()=>{
 assert.equal(validateTutorResponse({kind:'not-found',answer:'',citations:[]},sources,'lecture').kind,'not-found');
 assert.throws(()=>validateTutorResponse({kind:'general',answer:'Example explanation',citations:[]},sources,'lecture'),/did not include/);
 assert.equal(validateTutorResponse({kind:'general',answer:'Example explanation',citations:[]},[],'general').kind,'general');
});
