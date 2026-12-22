import {NextResponse} from 'next/server';
import {supabase} from '@/lib/supabase';
import {configured} from '@/lib/env';
export async function GET(req:Request){
 const url=new URL(req.url);
 if(!configured())return NextResponse.redirect(new URL('/setup',url));
 const token_hash=url.searchParams.get('token_hash');
 if(token_hash && (url.searchParams.get('type')==='email'||url.searchParams.get('type')==='signup')){
  const client=await supabase();const {error}=await client.auth.verifyOtp({token_hash,type:'email'});
  if(!error)return NextResponse.redirect(new URL('/',url));
 }
 return NextResponse.redirect(new URL('/account?confirmation=invalid',url));
}
