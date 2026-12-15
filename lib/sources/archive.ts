// This module must remain server-only. No source data belongs in public/ or client imports.
import { archiveGzipBase64 } from '../../data/source-archive.ts';
import type { SourceArchive } from './model';
let cached:Promise<SourceArchive>|undefined;
export function sourceArchive():Promise<SourceArchive>{return cached??=(async()=>{if(!archiveGzipBase64) return {version:'',retrievedAt:'',members:[],cycles:[],records:[],issues:[],stats:{sheets:0,cells:0,formulas:0,formulaErrors:0},books:[]};
const bytes=Uint8Array.from(atob(archiveGzipBase64),x=>x.charCodeAt(0));const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));return JSON.parse(await new Response(stream).text());})();}
