// USD cents. Fixed rules are shared by collection, settlement and planning.
// An assembly decision is required before changing the community charter.
export const CHARTER=Object.freeze({
 rounds:20,assemblies:3,intervalDays:14,gold:50000,membership:50000,death:60000,
 operating:3000,bureau:3000,absence:5000,late:2000,interest:5,investors:4,management:1,
 defaultShare:100000,months:10
});
export const withheldFee=(principal:number)=>Math.round(principal*CHARTER.interest/100);
export const goldPool=(fees:number)=>Math.round(fees*CHARTER.investors/CHARTER.interest);
