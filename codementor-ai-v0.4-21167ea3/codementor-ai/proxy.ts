import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
import {settings} from '@/lib/env';
export async function proxy(req:NextRequest) {
 const {url,key}=settings();
 let res=NextResponse.next({request:req});
 if(!url||!key)return res;
 const client=createServerClient(url,key,{cookies:{getAll:()=>req.cookies.getAll(),setAll:(values)=>{
  values.forEach(({name,value})=>req.cookies.set(name,value));
  res=NextResponse.next({request:req});
  values.forEach(({name,value,options})=>res.cookies.set(name,value,options));
 }}});
 await client.auth.getUser();
 return res;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']};
