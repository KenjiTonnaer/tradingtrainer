import type {
    CandlestickData,
    LineData,
    UTCTimestamp,
} from 'lightweight-charts';

export type MarketCandle = CandlestickData<UTCTimestamp>;
export type MarketChartType = 'candles' | 'line';

export const replaySpeeds = [1, 5] as const;
export type ReplaySpeed = (typeof replaySpeeds)[number];

export type ReplayPeriod = {
    startTime: number;
    endTime: number;
    intervalSeconds: number;
    candles: MarketCandle[];
    closingPrices: string[];
};

type MarketChartState = {
    completedCandles: number;
    phase: 'ready' | 'playing' | 'paused';
    speed: ReplaySpeed;
    chartType: MarketChartType;
};

type MarketChartAction =
    | { type: 'togglePlayback' }
    | { type: 'completeCandle'; candleCount: number }
    | { type: 'changeSpeed'; speed: ReplaySpeed }
    | { type: 'changeChartType'; chartType: MarketChartType };

export const initialMarketChartState: MarketChartState = {
    completedCandles: 0,
    phase: 'ready',
    speed: 1,
    chartType: 'candles',
};

export function updateMarketChart(
    state: MarketChartState,
    action: MarketChartAction,
): MarketChartState {
    switch (action.type) {
        case 'togglePlayback':
            return {
                ...state,
                phase: state.phase === 'playing' ? 'paused' : 'playing',
            };
        case 'completeCandle':
            if (
                state.phase !== 'playing' ||
                state.completedCandles >= action.candleCount
            ) {
                return state;
            }

            return { ...state, completedCandles: state.completedCandles + 1 };
        case 'changeSpeed':
            return { ...state, speed: action.speed };
        case 'changeChartType':
            return { ...state, chartType: action.chartType };
    }
}

export function getReplayFrame(
    period: ReplayPeriod | null,
    completedCandles: number,
) {
    if (!period) {
        return { candles: [], currentTime: null, isFinished: false };
    }

    return {
        candles: period.candles.slice(0, completedCandles),
        currentTime:
            period.startTime + completedCandles * period.intervalSeconds,
        isFinished: completedCandles >= period.candles.length,
    };
}

export function getReplayTickDelay(
    state: MarketChartState,
    candleCount: number,
) {
    if (state.phase !== 'playing' || state.completedCandles >= candleCount) {
        return null;
    }

    return 1_000 / state.speed;
}

export function toClosingPrices(
    candles: readonly MarketCandle[],
): LineData<UTCTimestamp>[] {
    return candles.map(({ time, close }) => ({ time, value: close }));
}
