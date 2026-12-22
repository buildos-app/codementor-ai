import {z} from 'zod';
import {requireUser} from '@/lib/supabase';
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!z.uuid().safeParse(id).success)return new Response('Not found',{status:404});
 const {client}=await requireUser();
 const {data,error}=await client.from('lectures').select('file_name,storage_path').eq('id',id).maybeSingle();
 if(error||!data)return new Response('Not found',{status:404});
 const original=await client.storage.from('lecture-originals').download(data.storage_path);
 if(original.error||!original.data)return new Response('Unable to download file',{status:404});
 const name=encodeURIComponent(data.file_name.toWellFormed()).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
 return new Response(original.data.stream(),{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="lecture-file"; filename*=UTF-8''${name}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
