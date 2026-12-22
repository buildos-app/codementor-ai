import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {chunkSections,extractMaterial} from '../lib/extract';
const fixture=(name:string)=>readFile(new URL(`./fixtures/${name}`,import.meta.url));
test('actual PDF preserves two page labels and text',async()=>{
 const s=await extractMaterial('sample.pdf',await fixture('sample.pdf'));
 assert.deepEqual(s.map(p=>p.label),['Page 1','Page 2']);assert.match(s[0].content,/access modifiers/);assert.match(s[1].content,/virtual methods/);
});
test('actual DOCX extracts English and Arabic as text',async()=>{
 const s=await extractMaterial('sample.docx',await fixture('sample.docx'));
 assert.equal(s[0].label,'Document section 1');assert.match(s[0].content,/Constructors initialize objects/);assert.match(s[0].content,/مثال باللغة العربية/);
});
test('actual PPTX preserves slide order and labels',async()=>{
 const s=await extractMaterial('sample.pptx',await fixture('sample.pptx'));
 assert.deepEqual(s.map(p=>p.label),['Slide 1','Slide 2']);assert.match(s[0].content,/inheritance/);assert.match(s[1].content,/polymorphism/);
});
test('PowerPoint presentation order rather than slide filenames',async()=>{
 const zip=new JSZip();zip.file('ppt/presentation.xml','<p:presentation><p:sldIdLst><p:sldId r:id="rId2"/><p:sldId r:id="rId1"/></p:sldIdLst></p:presentation>');
 zip.file('ppt/_rels/presentation.xml.rels','<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>');
 zip.file('ppt/slides/slide1.xml','<a:p><a:r><a:t>Last &amp; readable</a:t></a:r></a:p>');zip.file('ppt/slides/slide2.xml','<a:p><a:r><a:t>First</a:t></a:r></a:p>');
 assert.deepEqual((await extractMaterial('sample.pptx',await zip.generateAsync({type:'nodebuffer'}))).map(s=>s.content),['First','Last & readable']);
});
test('source and plain text preserve labels, punctuation, and lines',async()=>{
 const s=await extractMaterial('example.cpp',Buffer.from('class Thing {\n  Thing() = default;\n};'));
 assert.deepEqual(s,[{label:'Lines 1–3',content:'class Thing {\n  Thing() = default;\n};'}]);
 assert.equal((await extractMaterial('text.txt',Buffer.from('المحاضرة')))[0].content,'المحاضرة');
});
test('rejects disguised, oversized, unsupported and blank inputs',async()=>{
 await assert.rejects(extractMaterial('x.pdf',Buffer.from('no')),/not a readable PDF/);
 await assert.rejects(extractMaterial('x.txt',Buffer.alloc(4*1024*1024+1)),/4 MiB/);
 await assert.rejects(extractMaterial('x.txt',Buffer.from([0xff])),/UTF-8/);
 await assert.rejects(extractMaterial('x.ppt',Buffer.from('x')),/Legacy/);
 await assert.rejects(extractMaterial('x.txt',Buffer.from(' ')),/No selectable text/);
 const zip=new JSZip();zip.file('word/document.xml','x'.repeat(4*1024*1024+1));
 await assert.rejects(extractMaterial('bomb.docx',await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})),/too large/);
});
test('chunking preserves supplementary characters and caps sizes',()=>{
 const content='good '+ '📘'.repeat(3000);
 const rows=chunkSections([{label:'Page 1',content}]);
 assert.equal(rows.map(r=>r.content).join(''),content);assert.ok(rows.every(r=>r.content.length<=4200&&r.content.isWellFormed()));
});
