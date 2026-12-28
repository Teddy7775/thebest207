import type {Metadata} from 'next';
import Report from './report';
import './report.css';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Rapport du tirage · TheBest237'};
export default function Page(){return <Report/>;}
