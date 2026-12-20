// Latest paper logbook page. Its footer is headed Previous totals; the
// fourteen individual entries on the page add 34.8 flight/PIC/XC/CFI hours
// and 22.3 high-performance hours. They are already in the digital history.
// Do not add earlier digitized records again, or infer missing categories.
export const LATEST_CHECKPOINT=Object.freeze({
  through:'2025-07-05',
  source:'Latest paper logbook page: previous totals plus 14 entries, November 2024–July 2025',
  total:8235.3, airplaneSEL:8235.3, PIC:8192.3,
  crossCountry:7414.4, instructionGiven:7940.0,
  night:239.7, complex:366.7, highPerformance:617.2
});
export function effectiveCarryover(payload){
  // Only apply to this exact legacy baseline, never override user-entered totals.
  if(payload?.checkpoint||payload?.total!==8088||payload?.PIC!==8044.9)return payload;
  return {...payload,checkpoint:{...LATEST_CHECKPOINT}};
}
