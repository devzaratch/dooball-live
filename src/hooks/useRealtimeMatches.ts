'use client';

import { useEffect, useState } from 'react';
import { Match } from '@/types/football';

export function useRealtimeMatches(initialData: Match[] = []) {
    const [matches, setMatches] = useState<Match[]>(initialData);
    const [loading, setLoading] = useState(initialData.length === 0);
    useEffect(() => {
        let active = true;
        let pollTimer: ReturnType<typeof setInterval>;

        const fetchMatches = async () => {
            if (!active) return;
            try {
                const res = await fetch('/api/matches', {
                    cache: 'no-cache',
                    headers: { Accept: 'application/json' },
                });

                if (!res.ok) return;
                const data = await res.json();
                if (active && data?.success && Array.isArray(data.matches)) {
                    setMatches(data.matches);
                }
            } catch (err) {
                console.warn('Matches fetch notice:', err);
            } finally {
                if (active) setLoading(false);
            }
        };

        const startPolling = (ms: number) => {
            clearInterval(pollTimer);
            pollTimer = setInterval(() => {
                if (document.visibilityState === 'visible') {
                    fetchMatches();
                }
            }, ms);
        };

        queueMicrotask(fetchMatches);
        startPolling(4000);

        // 3. Handle Visibility Change (Immediate refresh on tab focus)
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchMatches();
                startPolling(4000);
            } else {
                startPolling(15000);
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            active = false;
            clearInterval(pollTimer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    return { matches, loading };
}
