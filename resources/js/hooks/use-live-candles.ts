import type { CandlestickData, UTCTimestamp } from 'lightweight-charts';
import { useEffect, useState } from 'react';
import { candles as marketCandles } from '@/routes/market';

type Candle = CandlestickData<UTCTimestamp>;

const candleRetryDelayMilliseconds = 5_000;

export function useLiveCandles({
    pair,
    timeframe,
    intervalMilliseconds,
    initialCandles,
}: {
    pair: string;
    timeframe: string;
    intervalMilliseconds: number;
    initialCandles: Candle[];
}) {
    const [refresh, setRefresh] = useState<{
        source: Candle[];
        candles: Candle[];
        isStale: boolean;
    } | null>(null);

    useEffect(() => {
        const lastCandle = initialCandles.at(-1);

        if (!lastCandle) {
            return;
        }

        const request = new AbortController();
        const url = marketCandles.url({ query: { pair, timeframe } });
        let latestOpeningTime = lastCandle.time;
        let nextRefresh: number;

        function scheduleRefresh(minimumDelay: number) {
            const nextOpeningTime =
                latestOpeningTime * 1_000 + intervalMilliseconds;
            const delay = Math.max(minimumDelay, nextOpeningTime - Date.now());
            nextRefresh = window.setTimeout(refreshCandles, delay);
        }

        async function refreshCandles() {
            let fetchedCandles: Candle[] | null = null;

            try {
                const response = await fetch(url, {
                    cache: 'no-store',
                    signal: request.signal,
                });

                if (response.ok) {
                    const data = (await response.json()) as {
                        candles: Candle[];
                    };
                    fetchedCandles = data.candles;
                }
            } catch {
                // Keep the loaded candles while the request is unavailable.
            }

            if (request.signal.aborted) {
                return;
            }

            const latestCandle = fetchedCandles?.at(-1);

            if (
                fetchedCandles &&
                latestCandle &&
                latestCandle.time >= latestOpeningTime
            ) {
                latestOpeningTime = latestCandle.time;
                setRefresh({
                    source: initialCandles,
                    candles: fetchedCandles,
                    isStale: false,
                });
            } else {
                setRefresh((previous) => ({
                    source: initialCandles,
                    candles:
                        previous?.source === initialCandles
                            ? previous.candles
                            : initialCandles,
                    isStale: true,
                }));
            }

            scheduleRefresh(candleRetryDelayMilliseconds);
        }

        scheduleRefresh(candleRetryDelayMilliseconds);

        return () => {
            window.clearTimeout(nextRefresh);
            request.abort();
        };
    }, [initialCandles, intervalMilliseconds, pair, timeframe]);

    const currentRefresh = refresh?.source === initialCandles ? refresh : null;

    return {
        candles: currentRefresh?.candles ?? initialCandles,
        isStale: currentRefresh?.isStale ?? false,
    };
}
