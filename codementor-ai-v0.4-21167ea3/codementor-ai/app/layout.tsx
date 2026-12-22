import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:{default:'CodeMentor AI',template:'%s · CodeMentor AI'},description:'Your personal programming academy'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
