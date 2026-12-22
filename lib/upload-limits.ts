export const MAX_BYTES=25*1024*1024;
export const UPLOAD_SIZE_ERROR='Choose one file up to 25 MiB.';
export const SOURCE_EXT='txt,c,cc,cpp,cxx,h,hpp,py,js,mjs,ts,tsx,jsx,java,cs,go,rs,rb,php,sql,html,css,json,xml,md,sh,kt,swift'.split(',');
export const ACCEPT=['pdf','pptx','docx',...SOURCE_EXT].map(ext=>'.'+ext).join(',');
export type UploadMetadata={courseId:string;title:string;chapter:string;topic:string;fileName:string;size:number};
export type UploadTicket={id:string;path:string;token:string;projectUrl:string;publishableKey:string};
