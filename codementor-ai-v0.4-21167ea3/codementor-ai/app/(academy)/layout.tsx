import {Navigation} from '@/components/nav';
import {requireUser} from '@/lib/supabase';
export const dynamic = "force-dynamic";
export default async function AcademyLayout({children}:{children:React.ReactNode}){const {user}=await requireUser();const name=typeof user.user_metadata?.display_name==='string'&&user.user_metadata.display_name.trim()?user.user_metadata.display_name.trim():'Student';return <div className="academy"><a href="#main" className="skip">Skip to content</a><Navigation name={name}/><main id="main" className="main">{children}</main></div>}
