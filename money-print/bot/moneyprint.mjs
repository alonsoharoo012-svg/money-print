export const RPM_PRESET = { bots: 1.5, tech: 6, shorts: 0.1 };
export const YPP = { subs: 1000, hours: 4000 };
export function monetizePlan(avgWatchS = 40) {
  const views = Math.ceil((YPP.hours * 3600) / avgWatchS);
  return { views, likes: Math.round(views * 0.04), subs: YPP.subs };
}
export function planFor(usd, rpm, costPer1k) {
  const views = Math.round((usd / rpm) * 1000);
  const cost = (views * costPer1k) / 1000;
  return { views, likes: Math.round(views * 0.04), subs: Math.round(views * 0.01),
    cost: +cost.toFixed(2), net: +(usd - cost).toFixed(2) };
}
