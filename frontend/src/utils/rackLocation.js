export function isFrozenRackName(name) {
  return /cava|congelador|freezer/i.test(String(name || ''));
}

export function groupRackSlots(rackSlots) {
  if (!Array.isArray(rackSlots) || rackSlots.length === 0) return [];
  const map = new Map();
  for (const s of rackSlots) {
    if (!s || !s.rack_id) continue;
    if (!map.has(s.rack_id)) {
      map.set(s.rack_id, {
        rack_id: s.rack_id,
        rack_name: s.rack_name || 'Portatubos',
        frozen: isFrozenRackName(s.rack_name),
        positions: []
      });
    }
    const pos = parseInt(s.position, 10);
    if (!isNaN(pos)) map.get(s.rack_id).positions.push(pos);
  }
  const groups = Array.from(map.values()).map(g => ({
    ...g,
    positions: [...new Set(g.positions)].sort((a, b) => a - b)
  }));
  // Bar racks first, freezer racks second
  groups.sort((a, b) => (a.frozen === b.frozen ? 0 : (a.frozen ? 1 : -1)));
  return groups;
}

export function formatRackPositions(positions, maxShown = 3) {
  if (!Array.isArray(positions) || positions.length === 0) return '';
  const shown = positions.slice(0, maxShown).map(p => `#${String(p).padStart(2, '0')}`).join(' ');
  const extra = positions.length - maxShown;
  return extra > 0 ? `${shown} +${extra}` : shown;
}

export function pickNextPullSlot(rackSlots, preferredRackId = null) {
  if (!Array.isArray(rackSlots) || rackSlots.length === 0) return null;
  const sorted = [...rackSlots].sort((a, b) => {
    if (preferredRackId) {
      const aPref = a.rack_id === preferredRackId ? 0 : 1;
      const bPref = b.rack_id === preferredRackId ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
    }
    const aFrozen = isFrozenRackName(a.rack_name) ? 1 : 0;
    const bFrozen = isFrozenRackName(b.rack_name) ? 1 : 0;
    if (aFrozen !== bFrozen) return aFrozen - bFrozen;
    return (a.position || 0) - (b.position || 0);
  });
  return sorted[0] || null;
}
