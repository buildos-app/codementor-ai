import yauzl from 'yauzl';
import {XMLParser} from 'fast-xml-parser';
import {MAX_BYTES,SOURCE_EXT,UPLOAD_SIZE_ERROR} from './upload-limits';
export {MAX_BYTES} from './upload-limits';
export type Section={label:string,content:string};
export class MaterialError extends Error {}
const xmlParser=new XMLParser({preserveOrder:true,ignoreAttributes:true,removeNSPrefix:true,parseTagValue:false,trimValues:false,processEntities:true});
function xmlText(xml:string, endings:Set<string>) {
 if(/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new MaterialError('That Office document contains unsupported XML declarations.');
 let tree: unknown;
 try { tree=xmlParser.parse(xml); } catch { throw new MaterialError('The Office document contains unreadable XML.'); }
 const text:string[]=[];
 function walk(nodes:unknown,depth:number) {
  if(!Array.isArray(nodes)||depth>160) return;
  for(const node of nodes)for(const [tag,child] of Object.entries(node??{})) {
   if(tag==='t'&&Array.isArray(child))text.push(child.map(n=>String(n['#text']??'')).join(''));
   else if(tag==='tab')text.push('\t');
   else if(tag==='br')text.push('\n');
   else {walk(child,depth+1);if(endings.has(tag))text.push('\n');}
  }
 }
 walk(tree,0);return text.join('');
}
function readOffice(buffer:Buffer, matches:(name:string)=>boolean):Promise<Map<string,string>> {
 return new Promise((resolve,reject)=>yauzl.fromBuffer(buffer,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(error,zip)=>{
  if(error||!zip)return reject(new MaterialError('That Office file could not be opened.'));
  const files=new Map<string,string>();let total=0;
  const fail=()=>{zip.close();reject(new MaterialError('That Office file is damaged or too large to unpack safely.'));};
  zip.on('error',fail);
  if(zip.entryCount>1600){fail();return;}
  zip.on('end',()=>resolve(files));
  zip.on('entry',(e:yauzl.Entry)=>{
   if(!matches(e.fileName)){zip.readEntry();return;}
   total+=e.uncompressedSize;
   if(e.uncompressedSize>4*1024*1024||total>8*1024*1024||files.has(e.fileName)){fail();return;}
   zip.openReadStream(e,(err,stream)=>{
    if(err||!stream){fail();return;}
    const chunks:Buffer[]=[];let size=0;
    stream.on('error',fail);
    stream.on('data',(b:Buffer)=>{size+=b.length;if(size>e.uncompressedSize){stream.destroy();fail();return;}chunks.push(b);});
    stream.on('end',()=>{files.set(e.fileName,Buffer.concat(chunks).toString('utf8'));zip.readEntry();});
   });
  });zip.readEntry();
 }));
}
export function chunkSections(raw:Section[]) {
 const sections:Section[]=[];let chars=0;
 for(const {label,content} of raw){
  const cleaned=content.replace(/\r\n?/g,'\n').replace(/\x00/g,'').trim();
  if(!cleaned)continue;
  chars+=cleaned.length;
  if(chars>700_000)throw new MaterialError('This document has too much extractable text. Upload it in smaller parts.');
  let start=0,part=1;
  while(start<cleaned.length){
   let end=Math.min(start+4200,cleaned.length);
   if(end<cleaned.length){const br=cleaned.lastIndexOf('\n',end);if(br>start+2100)end=br+1;}
   if(end<cleaned.length && /[\uD800-\uDBFF]/.test(cleaned[end-1]))end--;
   const content=cleaned.slice(start,end).trim();
   if(content)sections.push({label:cleaned.length>4200?`${label} · part ${part++}`:label,content});
   start=end;
  }
  if(sections.length>300)throw new MaterialError('This document has too many sections. Upload it in smaller parts.');
 }
 if(!sections.length)throw new MaterialError('No selectable text was found. For a scan, run OCR first or upload a text transcript.');
 return sections;
}
export async function extractMaterial(name:string,data:Buffer):Promise<Section[]> {
 if(data.length<1||data.length>MAX_BYTES)throw new MaterialError(UPLOAD_SIZE_ERROR);
 const ext=name.split('.').pop()?.toLowerCase()??'';
 if(ext==='pdf'){
  if(!data.subarray(0,1024).includes(Buffer.from('%PDF-')))throw new MaterialError('That file is not a readable PDF.');
  try {
   // This distribution contains the PDF.js worker. Text extraction does not use native canvas.
   const {getDocumentProxy}=await import('unpdf');
   const pdf=await getDocumentProxy(new Uint8Array(data),{maxImageSize:16_777_216});
   try {
    if(pdf.numPages>200)throw new MaterialError('PDFs must be 200 pages or fewer. Split the document before uploading.');
    const pages:Section[]=[];
    for(let start=1;start<=pdf.numPages;start+=12){
     const batch=Array.from({length:Math.min(12,pdf.numPages-start+1)},(_,i)=>start+i);
     const parsed=await Promise.all(batch.map(async n=>{
      const page=await pdf.getPage(n);
      try{const content=(await page.getTextContent()).items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':''):'').join('');return {label:`Page ${n}`,content};}
      finally{page.cleanup();}
     }));
     pages.push(...parsed);
    }
    return chunkSections(pages);
   }finally{await pdf.loadingTask.destroy().catch(()=>{});}
  }catch(e){
   if(e instanceof MaterialError)throw e;
   throw new MaterialError('This PDF could not be read. Try an unlocked text-based PDF.');
  }
 }
 if(ext==='docx'){
  const map=await readOffice(data,n=>n==='word/document.xml');const xml=map.get('word/document.xml');
  if(!xml)throw new MaterialError('The Word document did not contain its main document XML.');
  const paras=xmlText(xml,new Set(['p'])).split('\n');
  const blocks:Section[]=[];for(let i=0;i<paras.length;i+=12)blocks.push({label:`Document section ${Math.floor(i/12)+1}`,content:paras.slice(i,i+12).join('\n')});
  return chunkSections(blocks);
 }
 if(ext==='pptx'){
  const map=await readOffice(data,n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)||n==='ppt/presentation.xml'||n==='ppt/_rels/presentation.xml.rels');
  const presentation=map.get('ppt/presentation.xml')??'', rels=map.get('ppt/_rels/presentation.xml.rels')??'';
  const ordered:string[]=[];
  const attr=(s:string,k:string)=>s.match(new RegExp('(?:^|\\s)'+k+'=["\\\']([^"\\\']+)["\\\']'))?.[1];
  const target=new Map<string,string>();
  for(const [tag] of rels.matchAll(/<(?:[\w]+:)?Relationship\s[^>]+>/g)){
   const id=attr(tag,'Id'),path=attr(tag,'Target');if(id&&path&&/^\/?(?:ppt\/)?slides\/slide\d+\.xml$/.test(path)) target.set(id,`ppt/${path.replace(/^\/?(?:ppt\/)?/,'')}`);
  }
  for(const [tag] of presentation.matchAll(/<(?:[\w]+:)?sldId\s[^>]+>/g)){const id=attr(tag,'r:id');if(id&&target.has(id))ordered.push(target.get(id)!);}
  const slides=ordered.length?ordered:[...map.keys()].filter(n=>n.startsWith('ppt/slides/')).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  return chunkSections(slides.map((slide,i)=>({label:`Slide ${i+1}`,content:xmlText(map.get(slide)??'',new Set(['p']))})));
 }
 if(ext==='doc'||ext==='ppt') throw new MaterialError('Legacy .doc and .ppt files are not supported. Save as .docx or .pptx first.');
 if(!SOURCE_EXT.includes(ext))throw new MaterialError('Choose a PDF, DOCX, PPTX, TXT or supported source code file.');
 let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw new MaterialError('Save text or source code as UTF-8 before uploading.');}
 if(text.includes('\0'))throw new MaterialError('This text file contains binary data.');
 const lines=text.split(/\r\n?|\n/),raw:Section[]=[];
 for(let i=0;i<lines.length;i+=40)raw.push({label:`Lines ${i+1}–${Math.min(i+40,lines.length)}`,content:lines.slice(i,i+40).join('\n')});
 return chunkSections(raw);
}
