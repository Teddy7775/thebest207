import type {Role} from './domain.ts';

// The people who run the app. This is not the executive bureau nor the steering
// committee of the association: sitting there gives no access here.
// Three main managers sign; up to two added managers record and correct.
export const MAIN=['president','financial_secretary','investment_director'] as const;
export type Office=typeof MAIN[number];
export const MAX_ADDED=2;
// Recorders enter and correct data. Readers see the whole books.
export const recorders:Role[]=['president','financial_secretary','manager'];
export const readers:Role[]=[...MAIN,'manager'];
export const isMain=(m?:{role:Role})=>!!m&&(MAIN as readonly Role[]).includes(m.role);
