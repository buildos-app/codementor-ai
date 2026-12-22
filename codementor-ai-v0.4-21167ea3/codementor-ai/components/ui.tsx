import Link from 'next/link';
import {ArrowUpRight, CodeXml, FolderOpen} from 'lucide-react';
import type {ReactNode} from 'react';
export function Brand(){return <div className="brand"><div className="brand-icon"><CodeXml size={21}/></div><div><div>CodeMentor <b>AI</b></div><small>PERSONAL ACADEMY</small></div></div>}
export function Heading({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:ReactNode}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>}
export function Panel({title,description,children,action}:{title:string;description?:string;children:ReactNode;action?:ReactNode}){return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{action}</div>{children}</section>}
export function Empty({title,description,action}:{title:string;description:string;action?:ReactNode}){return <div className="empty"><div className="empty-icon"><FolderOpen size={19}/></div><div><h3>{title}</h3><p>{description}</p></div>{action}</div>}
export function Go({to,children}:{to:string;children:ReactNode}){return <Link className="text-link" href={to}>{children}<ArrowUpRight size={14} aria-hidden/></Link>}
export function Badge({children,ok=false}:{children:ReactNode;ok?:boolean}){return <span className={`badge ${ok?'badge-success':''}`}>{children}</span>}
