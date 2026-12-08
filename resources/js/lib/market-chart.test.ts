import type { UTCTimestamp } from 'lightweight-charts';
import { describe, expect, it } from 'vite-plus/test';
import {
    getReplayFrame,
    getReplayTickDelay,
    initialMarketChartState,
    toClosingPrices,
    updateMarketChart,
} from './market-chart';
import type { ReplayPeriod } from './market-chart';

const startTime = 1_722_808_800;
const intervalSeconds = 300;
const endTime = startTime + 3 * intervalSeconds;
const period: ReplayPeriod = {
    startTime,
    endTime,
    intervalSeconds,
    closingPrices: ['51000.25', '52500.75', '50000.50'],
    candles: [
        {
            time: startTime as UTCTimestamp,
            open: 49_000,
            high: 51_200,
            low: 48_800,
            close: 50_500.25,
        },
        {
            time: (startTime + intervalSeconds) as UTCTimestamp,
            open: 50_500.25,
            high: 53_000,
            low: 50_100,
            close: 52_500.75,
        },
        {
            time: (startTime + 2 * intervalSeconds) as UTCTimestamp,
            open: 52_500.75,
            high: 53_000,
            low: 49_500,
            close: 50_000.50,
        },
    ],
};

const candleCount = period.candles.length;
const togglePlayback = { type: 'togglePlayback' } as const;
const completeCandle = { type: 'completeCandle', candleCount } as const;

describe('market chart data', () => {
    it('uses the closing prices and keeps the candle timestamps in order', () => {
        expect(toClosingPrices(period.candles)).toEqual([
            { time: startTime, value: 50_500.25 },
            { time: startTime + intervalSeconds, value: 52_500.75 },
            { time: startTime + 2 * intervalSeconds, value: 50_000.50 },
        ]);
    });

    it('keeps the line empty when there are no candles', () => {
        expect(toClosingPrices([])).toEqual([]);
    });
});

describe('historical replay', () => {
    it('keeps later candles hidden before the start and after the first tick', () => {
        expect(getReplayFrame(null, 0)).toEqual({
            candles: [],
            currentTime: null,
            isFinished: false,
        });
        expect(getReplayFrame(period, 0)).toEqual({
            candles: [],
            currentTime: startTime,
            isFinished: false,
        });

        const playing = updateMarketChart(
            initialMarketChartState,
            togglePlayback,
        );
        const firstTick = updateMarketChart(playing, completeCandle);
        const frame = getReplayFrame(period, firstTick.completedCandles);

        expect(frame.candles).toEqual([
            {
                time: startTime,
                open: 49_000,
                high: 51_200,
                low: 48_800,
                close: 50_500.25,
            },
        ]);
        expect(toClosingPrices(frame.candles)).toEqual([
            { time: startTime, value: 50_500.25 },
        ]);
        expect(frame.currentTime).toBe(startTime + intervalSeconds);
    });

    it('starts, pauses without advancing, and resumes at the same candle', () => {
        expect(
            getReplayTickDelay(initialMarketChartState, candleCount),
        ).toBeNull();

        const playing = updateMarketChart(
            initialMarketChartState,
            togglePlayback,
        );
        expect(playing.phase).toBe('playing');

        const firstTick = updateMarketChart(playing, completeCandle);
        const paused = updateMarketChart(firstTick, togglePlayback);
        expect(paused.phase).toBe('paused');
        expect(getReplayTickDelay(paused, candleCount)).toBeNull();
        expect(updateMarketChart(paused, completeCandle)).toBe(paused);

        const resumed = updateMarketChart(paused, togglePlayback);
        expect(resumed.phase).toBe('playing');
        expect(resumed.completedCandles).toBe(1);
        expect(
            updateMarketChart(resumed, completeCandle).completedCandles,
        ).toBe(2);
    });

    it('plays one candle per second at 1x and five at 5x', () => {
        const playing = updateMarketChart(
            initialMarketChartState,
            togglePlayback,
        );
        expect(getReplayTickDelay(playing, candleCount)).toBe(1_000);

        const fast = updateMarketChart(playing, {
            type: 'changeSpeed',
            speed: 5,
        });

        expect(getReplayTickDelay(fast, candleCount)).toBe(200);
        expect(fast.completedCandles).toBe(playing.completedCandles);
    });

    it('stops at the end of the period and ignores an extra tick', () => {
        const playing = updateMarketChart(
            initialMarketChartState,
            togglePlayback,
        );
        const finished = period.candles.reduce(
            (state) => updateMarketChart(state, completeCandle),
            playing,
        );

        expect(getReplayFrame(period, finished.completedCandles)).toEqual({
            candles: period.candles,
            currentTime: endTime,
            isFinished: true,
        });
        expect(getReplayTickDelay(finished, candleCount)).toBeNull();
        expect(updateMarketChart(finished, completeCandle)).toBe(finished);
    });

    it('keeps the frame, speed and pause state when switching chart types', () => {
        const playing = updateMarketChart(
            initialMarketChartState,
            togglePlayback,
        );
        const fast = updateMarketChart(playing, {
            type: 'changeSpeed',
            speed: 5,
        });
        const firstTick = updateMarketChart(fast, completeCandle);
        const paused = updateMarketChart(firstTick, togglePlayback);
        const frame = getReplayFrame(period, paused.completedCandles);
        const line = updateMarketChart(paused, {
            type: 'changeChartType',
            chartType: 'line',
        });

        expect(line).toEqual({ ...paused, chartType: 'line' });
        expect(getReplayFrame(period, line.completedCandles)).toEqual(frame);
        expect(getReplayTickDelay(line, candleCount)).toBeNull();
        expect(
            updateMarketChart(line, {
                type: 'changeChartType',
                chartType: 'candles',
            }),
        ).toEqual(paused);
    });
});
