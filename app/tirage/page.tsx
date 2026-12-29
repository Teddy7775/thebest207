import type {Metadata,Viewport} from 'next';
import LiveDraw from './live-draw';
import './draw.css';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Tirage en direct · TheBest237'};
export const viewport:Viewport={themeColor:'#083f33'};
export default function Page(){return <LiveDraw/>;}
