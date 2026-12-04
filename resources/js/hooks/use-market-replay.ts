import { useEffect, useMemo, useReducer, useState } from 'react';
import {
    getReplayFrame,
    getReplayTickDelay,
    initialMarketChartState,
    updateMarketChart,
} from '@/lib/market-chart';
import type {
    MarketChartType,
    ReplayPeriod,
    ReplaySpeed,
} from '@/lib/market-chart';
import { replayCandles } from '@/routes/market';

type ReplayRequest =
    | { status: 'loading' | 'failed'; period: null }
    | { status: 'ready'; period: ReplayPeriod };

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
    const [playback, dispatch] = useReducer(
        updateMarketChart,
        initialMarketChartState,
    );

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
    const frame = useMemo(
        () => getReplayFrame(period, completedCandles),
        [completedCandles, period],
    );
    const tickDelay = getReplayTickDelay(playback, period?.candles.length ?? 0);

    useEffect(() => {
        if (!period || tickDelay === null) {
            return;
        }

        const timeout = window.setTimeout(() => {
            dispatch({
                type: 'completeCandle',
                candleCount: period.candles.length,
            });
        }, tickDelay);

        return () => window.clearTimeout(timeout);
    }, [completedCandles, period, tickDelay]);

    function retry() {
        setRequest({ status: 'loading', period: null });
        setAttempt((previous) => previous + 1);
    }

    function togglePlayback() {
        dispatch({ type: 'togglePlayback' });
    }

    function setSpeed(speed: ReplaySpeed) {
        dispatch({ type: 'changeSpeed', speed });
    }

    function setChartType(chartType: MarketChartType) {
        dispatch({ type: 'changeChartType', chartType });
    }

    return {
        ...frame,
        status: request.status,
        period,
        isPlaying: tickDelay !== null,
        isPaused: playback.phase === 'paused',
        retry,
        speed: playback.speed,
        setSpeed,
        togglePlayback,
        chartType: playback.chartType,
        setChartType,
    };
}
