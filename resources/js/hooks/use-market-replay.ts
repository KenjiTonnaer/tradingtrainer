import type { CandlestickData, UTCTimestamp } from 'lightweight-charts';
import { useEffect, useMemo, useState } from 'react';
import { replayCandles } from '@/routes/market';

type Candle = CandlestickData<UTCTimestamp>;

type ReplayPeriod = {
    startTime: number;
    endTime: number;
    intervalSeconds: number;
    candles: Candle[];
};

type ReplayRequest =
    | { status: 'loading' | 'failed'; period: null }
    | { status: 'ready'; period: ReplayPeriod };

export const replaySpeeds = [1, 5] as const;

export function useMarketReplay({
    enabled,
    pair,
    timeframe,
}: {
    enabled: boolean;
    pair: string;
    timeframe: string;
}) {
    const [request, setRequest] = useState<ReplayRequest>({
        status: 'loading',
        period: null,
    });
    const [attempt, setAttempt] = useState(0);
    const [speed, setSpeed] = useState<(typeof replaySpeeds)[number]>(1);
    const [playback, setPlayback] = useState({
        completedCandles: 0,
        phase: 'ready' as 'ready' | 'playing' | 'paused',
    });

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const controller = new AbortController();
        const url = replayCandles.url({ query: { pair, timeframe } });

        async function loadPeriod() {
            try {
                const response = await fetch(url, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                });

                if (!response.ok) {
                    throw new Error('Replay candles are unavailable.');
                }

                const period = (await response.json()) as ReplayPeriod;

                if (!controller.signal.aborted) {
                    setRequest({ status: 'ready', period });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setRequest({ status: 'failed', period: null });
                }
            }
        }

        void loadPeriod();

        return () => controller.abort();
    }, [attempt, enabled, pair, timeframe]);

    const { period } = request;
    const { completedCandles } = playback;
    const isFinished =
        period !== null && completedCandles === period.candles.length;
    const isPlaying = playback.phase === 'playing' && !isFinished;
    const isPaused = playback.phase === 'paused';

    useEffect(() => {
        if (!period || !isPlaying) {
            return;
        }

        const timeout = window.setTimeout(() => {
            setPlayback((previous) =>
                previous.phase === 'playing'
                    ? {
                          ...previous,
                          completedCandles: previous.completedCandles + 1,
                      }
                    : previous,
            );
        }, 1_000 / speed);

        return () => window.clearTimeout(timeout);
    }, [completedCandles, isPlaying, period, speed]);

    const candles = useMemo(
        () => period?.candles.slice(0, completedCandles) ?? [],
        [completedCandles, period],
    );

    function retry() {
        setRequest({ status: 'loading', period: null });
        setAttempt((previous) => previous + 1);
    }

    function togglePlayback() {
        setPlayback((previous) => ({
            ...previous,
            phase: previous.phase === 'playing' ? 'paused' : 'playing',
        }));
    }

    const currentTime = period
        ? period.startTime + completedCandles * period.intervalSeconds
        : null;

    return {
        candles,
        currentTime,
        status: request.status,
        period,
        isFinished,
        isPlaying,
        isPaused,
        retry,
        speed,
        setSpeed,
        togglePlayback,
    };
}
