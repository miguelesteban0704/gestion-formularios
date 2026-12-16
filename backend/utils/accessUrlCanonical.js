function compareId(a, b) {
  const left = String(a.id);
  const right = String(b.id);
  return left < right ? -1 : left > right ? 1 : 0;
}

export function chooseCanonicalUrl(candidates) {
  if (!candidates.length) return null;

  const active = candidates.filter((candidate) => candidate.isActive);
  const pool = active.length ? active : candidates;

  return [...pool].sort((a, b) => {
    const assigned = Number(b.assignedCount) - Number(a.assignedCount);
    if (assigned) return assigned;

    const uses = Number(b.useCount) - Number(a.useCount);
    if (uses) return uses;

    const created = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return created || compareId(a, b);
  })[0];
}
