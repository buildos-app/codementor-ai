import {redirect} from 'next/navigation';
import {Brand} from '@/components/ui';
import {AccountForm} from '@/components/forms';
import {configured} from '@/lib/env';
import {supabase} from '@/lib/supabase';
export const dynamic = "force-dynamic";
export default async function Account({searchParams}:{searchParams:Promise<{confirmation?:string}>}){
 if(!configured())redirect('/setup');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();if(user)redirect('/');
 const params=await searchParams;
 return <main className="standalone"><div className="auth-shell"><Brand/><div className="panel setup-panel"><span className="eyebrow">STUDENT WORKSPACE</span><h1>Welcome to your academy</h1><p>Sign in to your private course library.</p>{params.confirmation&&<p role="alert" className="alert alert-error">This confirmation link is invalid or expired.</p>}<AccountForm/></div></div></main>;
}
