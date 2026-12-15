import { authenticated, fail } from '@/lib/server';
import { regulation } from '@/lib/regulation';
export const dynamic='force-dynamic';
export async function GET(){try{await authenticated();return new Response(regulation,{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'inline; filename="TheBest237-reglement-2026.txt"','Cache-Control':'private, no-store'}});}catch(e){return fail(e);}}
