import 'server-only';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {cache} from 'react';
import {createServerClient} from '@supabase/ssr';
import {configured,settings} from './env';
export const supabase = cache(async () => {
 const {url,key}=settings();
 if(!url||!key) throw new Error('Supabase is not configured');
 const cookieJar=await cookies();
 return createServerClient(url,key,{cookies:{getAll:()=>cookieJar.getAll(),setAll:(values)=>{try {values.forEach(({name,value,options})=>cookieJar.set(name,value,options));} catch { /* refreshed by proxy on render requests */ }}}});
});
export const requireUser=cache(async()=>{
 if(!configured())redirect('/setup');
 const client=await supabase();
 const {data:{user},error}=await client.auth.getUser();
 if(error || !user)redirect('/account');
 return {client,user};
});
