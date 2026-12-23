import { CareerRecords, MatchResultSummary } from '../../shared/types';

const STORAGE_RECORDS_KEY = 'blackboard_battle_records_v1';

const EMPTY_RECORDS: CareerRecords = {
  matches: 0,
  wins: 0,
  totalKos: 0,
  totalDeaths: 0,
  totalDamage: 0,
  totalDrawn: 0,
  totalDestroyed: 0,
  weaponCounts: {},
  history: [],
};

export function loadRecords(): CareerRecords {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (!raw) return { ...EMPTY_RECORDS, weaponCounts: {}, history: [] };
    const parsed = JSON.parse(raw) as Partial<CareerRecords>;
    return {
      ...EMPTY_RECORDS,
      ...parsed,
      weaponCounts: parsed.weaponCounts ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : [],
    };
  } catch {
    return { ...EMPTY_RECORDS, weaponCounts: {}, history: [] };
  }
}

export function recordMatchResult(
  summary: MatchResultSummary,
  selfId: string,
  isOnline: boolean
): CareerRecords {
  const rec = loadRecords();
  const selfStats = summary.players.find((p) => p.id === selfId);
  if (!selfStats) return rec;

  const won = summary.winnerIds.includes(selfId);
  rec.matches += 1;
  if (won) rec.wins += 1;
  rec.totalKos += selfStats.kos;
  rec.totalDeaths += selfStats.deaths;
  rec.totalDamage += selfStats.damageDealt;
  rec.totalDrawn += selfStats.drawingsCreated;
  rec.totalDestroyed += selfStats.drawingsDestroyed;
  rec.weaponCounts[selfStats.weapon] = (rec.weaponCounts[selfStats.weapon] ?? 0) + 1;

  rec.history = [
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      mode: summary.mode,
      mapId: summary.mapId,
      weapon: selfStats.weapon,
      won,
      kos: selfStats.kos,
      deaths: selfStats.deaths,
      damageDealt: selfStats.damageDealt,
      drawingsCreated: selfStats.drawingsCreated,
      drawingsDestroyed: selfStats.drawingsDestroyed,
      isOnline,
    },
    ...rec.history,
  ].slice(0, 20);

  try {
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
  return rec;
}

export function resetRecords(): CareerRecords {
  const fresh: CareerRecords = { ...EMPTY_RECORDS, weaponCounts: {}, history: [] };
  try {
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}
