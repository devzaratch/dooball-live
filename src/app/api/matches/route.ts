import { NextRequest, NextResponse } from 'next/server';
import { fetchMatchesWithAvailability } from '@/lib/matchFeed';
import { checkRateLimit } from '@/lib/rateLimit';
import { Match } from '@/types/football';

// In-Memory Cache on Next.js Server Instance
let cachedMatches: Match[] | null = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 3000; // 3 seconds server cache (fast live updates without overloading DB)
let isFetching = false;

export async function GET(req?: NextRequest) {
    // Rate limit 60 req/min/ต่อ IP (เว็บ poll 4-15 วินาที = ~15 req/min ต่อคน ปลอดภัย)
    const ip = req?.headers?.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const rateCheck = checkRateLimit(`matches_${ip}`, 60, 60 * 1000);
    if (!rateCheck.allowed) {
        return NextResponse.json(
            { success: false, error: 'Too many requests', matches: [] },
            { status: 429, headers: { 'Retry-After': '60' } }
        );
    }

    const now = Date.now();

    // Check if we have fresh in-memory cache
    if (cachedMatches && now - lastFetchTime < CACHE_TTL_MS) {
        return NextResponse.json(
            {
                success: true,
                source: 'server_cache',
                count: cachedMatches.length,
                matches: cachedMatches,
            },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=10',
                },
            }
        );
    }

    // Refresh cache from Firebase (single-flight execution)
    if (!isFetching) {
        isFetching = true;
        try {
            const freshMatches = await fetchMatchesWithAvailability();
            if (freshMatches !== null) {
                cachedMatches = freshMatches;
                lastFetchTime = Date.now();
            }
        } catch (e) {
            console.error('Error refreshing matches cache:', e);
        } finally {
            isFetching = false;
        }
    }

    // If cache is present (even if slightly stale), return it immediately
    if (cachedMatches) {
        return NextResponse.json(
            {
                success: true,
                source: 'server_proxy',
                count: cachedMatches.length,
                matches: cachedMatches,
            },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'public, s-maxage=3, stale-while-revalidate=10',
                },
            }
        );
    }

    // Fallback if no data could be fetched at all
    return NextResponse.json(
        {
            success: false,
            error: 'No match data available',
            matches: [],
        },
        { status: 200 }
    );
}
