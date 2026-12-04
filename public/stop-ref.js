export function normalizeRef(input) {
  const ref = String(input || "").trim();
  if (/^STIF:Stop(?:Point:Q|Area:SP):[0-9]+:$/.test(ref)) return ref;
  // L'identifiant GTFS/Navitia IDFM:<num> ne prouve pas qu'il s'agit d'un ArR.
  // Conversion proposée pour essai et validation manuelle seulement.
  const match = ref.match(/^(?:stop_point:)?IDFM:([0-9]+)$/i);
  if (match) return `STIF:StopPoint:Q:${match[1]}:`;
  if (/^[0-9]{4,9}$/.test(ref)) return `STIF:StopPoint:Q:${ref}:`;
  return null;
}

