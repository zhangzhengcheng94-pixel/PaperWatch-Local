// One snapshot belongs to exactly one status observation. Do not infer a decision,
// reviewer identities, or a missing count from the other figures.
export const reviewStages = new Set([
  "invited",
  "review",
  "complete",
  "decision",
]);

export function counts(values) {
  if (!Array.isArray(values) || values.length !== 3) return null;
  if (
    !values.every(
      (v) => typeof v === "string" && /^(?:0|[1-9]\d{0,2}\+?)$/.test(v),
    )
  )
    return null;
  // A lower bound such as "2+" is not an upper limit.
  const [sent, agreed, done] = values;
  if (
    (!sent.endsWith("+") &&
      parseInt(sent) < Math.max(parseInt(agreed), parseInt(done))) ||
    (!agreed.endsWith("+") && parseInt(agreed) < parseInt(done))
  )
    return null;
  return [...values];
}

export function readCounts(rows, format, id) {
  const key = format(id);
  const samples = new Set();
  for (const row of rows) {
    if (format(row.id) !== key || !row.counts) continue;
    const sample = counts(row.counts);
    if (!sample) return null;
    samples.add(sample.join(","));
  }
  return samples.size === 1 ? [...samples][0].split(",") : null;
}

export function addCounts(p, input, by, at) {
  const values = counts(input);
  if (!values) return false;
  const row = p.history.at(-1);
  const prior = row.reviews?.at(-1);
  if (prior?.values.join() === values.join()) return false;
  row.reviews = [...(row.reviews || []).slice(-29), { at, by, values }];
  if (prior) p.unread = true;
  return !!prior;
}
