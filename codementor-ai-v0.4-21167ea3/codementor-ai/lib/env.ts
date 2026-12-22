export const settings = () => ({url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY});
export const configured = () => { const {url,key}=settings(); return Boolean(url && key); };
