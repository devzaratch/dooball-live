import type { Match } from '@/types/football';
import { matchPath } from './matchPath';

export type Pin = { key: string; path: string; home: string; away: string };

export type ScoreMatch = Pick<Match, 'id' | 'slug' | 'date' | 'status' | 'kickoffTime' | 'league'>
    & { homeTeam: Pick<Match['homeTeam'], 'name' | 'score'>; awayTeam: Pick<Match['awayTeam'], 'name' | 'score'> };

export function matchPin(match: ScoreMatch): Pin {
    const { homeTeam, awayTeam, date, league } = match;
    const path = matchPath(match);
    return {
        key: JSON.stringify([path, date ?? '', league.name, homeTeam.name, awayTeam.name]),
        path,
        home: homeTeam.name,
        away: awayTeam.name,
    };
}

export function scoreMatch(match: Match): ScoreMatch {
    const { id, slug, date, status, kickoffTime, league, homeTeam, awayTeam } = match;
    return {
        id, slug, date, status, kickoffTime, league: { name: league.name },
        homeTeam: { name: homeTeam.name, score: homeTeam.score },
        awayTeam: { name: awayTeam.name, score: awayTeam.score },
    };
}
