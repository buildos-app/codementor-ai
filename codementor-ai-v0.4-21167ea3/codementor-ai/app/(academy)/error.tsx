'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <section className="panel"><h1>Couldn’t load this page</h1><p className="muted">Try again. If it keeps happening, check whether the Supabase migration and settings are in place.</p><button className="button" onClick={reset}>Try again</button></section>}
