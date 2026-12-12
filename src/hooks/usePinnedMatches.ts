'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { Pin } from '@/lib/pinnedMatch';

const storageKey = 'dooball:pinned-matches:v1';
const changeEvent = 'dooball:pins-changed';
const empty = '[]';
export const maxPinnedMatches = 4;
let temporaryPins = empty;
let storageUnavailable = false;

function snapshot() {
    if (storageUnavailable) return temporaryPins;
    try {
        return localStorage.getItem(storageKey) ?? temporaryPins;
    } catch {
        return temporaryPins;
    }
}

function subscribe(change: () => void) {
    function onStorage(event: StorageEvent) {
        if (event.key === null || event.key === storageKey) {
            temporaryPins = event.newValue ?? empty;
            change();
        }
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(changeEvent, change);
    return () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener(changeEvent, change);
    };
}

function parse(value: string): Pin[] {
    try {
        const parsed: unknown = JSON.parse(value);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter((pin): pin is Pin => pin !== null && typeof pin === 'object'
            && typeof pin.key === 'string' && typeof pin.path === 'string' && pin.path.startsWith('/watch/')
            && typeof pin.home === 'string' && typeof pin.away === 'string').slice(0, maxPinnedMatches);
    } catch {
        return [];
    }
}

function toggle(pin: Pin) {
    const current = parse(snapshot());
    const next = current.some(item => item.key === pin.key)
        ? current.filter(item => item.key !== pin.key)
        : current.length < maxPinnedMatches ? [...current, pin] : current;
    temporaryPins = JSON.stringify(next);
    try {
        localStorage.setItem(storageKey, temporaryPins);
    } catch {
        // Storage may be disabled. The current tab still keeps its pins in memory.
        storageUnavailable = true;
    }
    window.dispatchEvent(new Event(changeEvent));
}

export function usePinnedMatches() {
    const value = useSyncExternalStore(subscribe, snapshot, () => empty);
    const pins = useMemo(() => parse(value), [value]);
    return { pins, toggle };
}
