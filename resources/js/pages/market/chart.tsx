import { Form, Head, Link } from '@inertiajs/react';
import {
    CandlestickSeries,
    ColorType,
    createChart,
    LineSeries,
} from 'lightweight-charts';
import type {
    CandlestickData,
    IChartApi,
    IRange,
    ISeriesApi,
    Time,
    UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { useLiveCandles } from '@/hooks/use-live-candles';
import { RecentReplayOrders } from '@/components/recent-replay-orders';
import { ReplayOrderForm } from '@/components/replay-order-form';
import { useMarketReplay } from '@/hooks/use-market-replay';
import { replaySpeeds, toClosingPrices } from '@/lib/market-chart';
import type { ReplayAccount } from '@/lib/replay-order';
import { home } from '@/routes';
import {
    history as marketHistory,
    latestTrade as marketLatestTrade,
    trading as marketTrading,
} from '@/routes/market';
import { store as restartReplaySession } from '@/routes/market/replay-sessions';

type LatestTrade = { price: number; time: number };

type ChartProps = {
    pairs: Record<string, string>;
    selectedPair: string;
    timeframes: { value: string; label: string }[];
    selectedTimeframe: string;
    candleIntervalMilliseconds: number;
    candles: CandlestickData<UTCTimestamp>[];
    latestTrade: LatestTrade | null;
    isReplay: boolean;
    localDemoActive: boolean;
    replaySessionId: number | null;
    replayAccount: ReplayAccount | null;
};

const chartOptionClassName =
    'rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#d3e3f9] hover:underline aria-[current=page]:bg-[#a6ceff] aria-[current=page]:text-[#101927] data-loading:opacity-70';

const marketNavigationClassName =
    'flex min-h-11 items-center border-b-2 border-transparent py-2 text-sm font-medium whitespace-nowrap text-[#a9bbd1] hover:text-[#eef4ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a6ceff] aria-[current=page]:border-[#a6ceff] aria-[current=page]:text-[#a6ceff] sm:min-h-16';

const chartTypes = [
    { value: 'candles', label: 'Candles' },
    { value: 'line', label: 'Lijn' },
] as const;

const zoomControls = [
    { label: 'Uit −', accessibleLabel: 'Uitzoomen', factor: 1.25 },
    { label: 'In +', accessibleLabel: 'Inzoomen', factor: 0.8 },
] as const;

const chartLeftPadding = 2;
const quoteRefreshIntervalMs = 5_000;
const marketTimeZone = 'Europe/Amsterdam';

const euro = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
});

const candleDateTime = new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: marketTimeZone,
});

const chartTickTime = new Intl.DateTimeFormat('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: marketTimeZone,
});

const chartTickDate = new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'short',
    timeZone: marketTimeZone,
});

const tradeDateTime = new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: marketTimeZone,
});

const quoteCheckTime = new Intl.DateTimeFormat('nl-NL', {
    timeStyle: 'medium',
    timeZone: marketTimeZone,
});

function formatChartTick(time: Time): string | null {
    if (typeof time !== 'number') {
        return null;
    }

    const timestamp = time * 1000;
    const label = chartTickTime.format(timestamp);

    return label === '00:00' ? chartTickDate.format(timestamp) : label;
}

function rangeAfterCandleRefresh(
    range: IRange<number>,
    previousCandles: ChartProps['candles'],
    candles: ChartProps['candles'],
): IRange<number> {
    const previousLastIndex = previousCandles.length - 1;

    if (range.to >= previousLastIndex) {
        const shift = candles.length - previousCandles.length;

        return { from: range.from + shift, to: range.to + shift };
    }

    const previousLastTime = previousCandles.at(-1)?.time;
    const indexOfPreviousLast = candles.findIndex(
        (candle) => candle.time === previousLastTime,
    );
    const from =
        indexOfPreviousLast === -1
            ? -chartLeftPadding
            : Math.max(
                  -chartLeftPadding,
                  range.from + indexOfPreviousLast - previousLastIndex,
              );

    return { from, to: from + (range.to - range.from) };
}

function MarketQuote({
    pair,
    initialTrade,
}: {
    pair: string;
    initialTrade: LatestTrade | null;
}) {
    const [{ trade, isStale, checkedAt }, setQuote] = useState<{
        trade: LatestTrade | null;
        isStale: boolean;
        checkedAt: number | null;
    }>({
        trade: initialTrade,
        isStale: false,
        checkedAt: null,
    });

    useEffect(() => {
        const request = new AbortController();
        const url = marketLatestTrade.url({ query: { pair } });
        let nextRefresh = window.setTimeout(
            refreshTrade,
            quoteRefreshIntervalMs,
        );

        async function refreshTrade() {
            let latestTrade: LatestTrade | null = null;

            try {
                const response = await fetch(url, {
                    cache: 'no-store',
                    signal: request.signal,
                });

                if (response.ok) {
                    const data = (await response.json()) as {
                        trade: LatestTrade;
                    };
                    latestTrade = data.trade;
                }
            } catch {
                // Keep the last known quote when the response cannot be read.
            }

            if (request.signal.aborted) {
                return;
            }

            const checkedAt = Date.now();
            setQuote((previous) =>
                latestTrade
                    ? { trade: latestTrade, isStale: false, checkedAt }
                    : { ...previous, isStale: true },
            );
            nextRefresh = window.setTimeout(
                refreshTrade,
                quoteRefreshIntervalMs,
            );
        }

        return () => {
            window.clearTimeout(nextRefresh);
            request.abort();
        };
    }, [pair]);

    if (!trade) {
        return (
            <p role="status" className="text-sm text-[#a9bbd1]">
                Laatste koers tijdelijk niet beschikbaar.
            </p>
        );
    }

    return (
        <div>
            <dl>
                <dt className="text-sm text-[#a9bbd1]">Laatste koers</dt>
                <dd className="text-xl font-semibold text-[#e9f2ff] tabular-nums">
                    {euro.format(trade.price)}
                </dd>
                <dd className="text-xs text-[#a9bbd1]">
                    Transactie{' '}
                    <time dateTime={new Date(trade.time).toISOString()}>
                        {tradeDateTime.format(trade.time)}
                    </time>
                </dd>
                {checkedAt !== null && (
                    <dd className="text-xs text-[#a9bbd1]">
                        Gecontroleerd om{' '}
                        <time dateTime={new Date(checkedAt).toISOString()}>
                            {quoteCheckTime.format(checkedAt)}
                        </time>
                    </dd>
                )}
            </dl>
            {isStale && (
                <p role="status" className="mt-1 text-xs text-[#ffc784]">
                    Koers mogelijk verouderd.
                </p>
            )}
        </div>
    );
}

function ReplayControls({
    replay,
    sessionId,
    market,
}: {
    replay: ReturnType<typeof useMarketReplay>;
    sessionId: number | null;
    market: { pair: string; timeframe: string };
}) {
    const { period, isFinished, isPlaying, isPaused, speed } = replay;
    const [restartFailed, setRestartFailed] = useState(false);

    function showRestartError() {
        setRestartFailed(true);

        return false;
    }

    if (!period) {
        return null;
    }

    const marketMinutesPerSecond = (period.intervalSeconds * speed) / 60;
    const hours = Math.floor(marketMinutesPerSecond / 60);
    const minutes = marketMinutesPerSecond % 60;
    const duration = [
        hours ? `${hours} uur` : '',
        minutes ? `${minutes} min` : '',
    ]
        .filter(Boolean)
        .join(' ');

    let playbackLabel = 'Start simulatie';
    let playbackStatus = 'Klaar om te starten';

    if (isFinished) {
        playbackLabel = 'Simulatie voltooid';
        playbackStatus = 'Afgelopen';
    } else if (isPlaying) {
        playbackLabel = 'Pauzeren';
        playbackStatus = 'Speelt af';
    } else if (isPaused) {
        playbackLabel = 'Hervatten';
        playbackStatus = 'Gepauzeerd';
    }

    return (
        <section
            aria-label="Historische simulatie"
            className="mb-4 rounded-lg border border-[#2b3d54] bg-[#152438] p-2"
        >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                    type="button"
                    disabled={isFinished}
                    onClick={replay.togglePlayback}
                    className="cursor-pointer rounded-md bg-[#a6ceff] px-3 py-2 text-sm font-semibold text-[#101927] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {playbackLabel}
                </button>
                <div
                    role="group"
                    aria-label="Afspeelsnelheid"
                    className="inline-flex gap-1"
                >
                    {replaySpeeds.map((option) => (
                        <button
                            key={option}
                            type="button"
                            aria-pressed={option === speed}
                            onClick={() => replay.setSpeed(option)}
                            className="cursor-pointer rounded-md px-3 py-2 text-sm font-semibold text-[#d3e3f9] hover:underline aria-pressed:bg-[#a6ceff] aria-pressed:text-[#101927]"
                        >
                            {option}×
                        </button>
                    ))}
                </div>
                <p className="text-sm text-[#a9bbd1]">
                    {duration} simulatietijd per seconde
                </p>
                <p role="status" className="text-sm text-[#a6ceff] sm:ml-auto">
                    {playbackStatus}
                </p>
                {sessionId !== null && (
                    <Form
                        action={restartReplaySession()}
                        options={{ replace: true, preserveScroll: true }}
                        onStart={() => setRestartFailed(false)}
                        onError={showRestartError}
                        onHttpException={showRestartError}
                        onNetworkError={showRestartError}
                    >
                        {({ processing }) => (
                            <>
                                <input
                                    type="hidden"
                                    name="session_id"
                                    value={sessionId}
                                />
                                <input
                                    type="hidden"
                                    name="pair"
                                    value={market.pair}
                                />
                                <input
                                    type="hidden"
                                    name="timeframe"
                                    value={market.timeframe}
                                />
                                <button
                                    type="submit"
                                    aria-describedby="new-replay-description"
                                    disabled={processing}
                                    className="min-h-9 cursor-pointer rounded-md border border-[#3b506b] px-3 py-2 text-sm font-semibold text-[#d3e3f9] hover:bg-[#20334d] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {processing
                                        ? 'Nieuwe test klaarzetten…'
                                        : 'Nieuwe test'}
                                </button>
                            </>
                        )}
                    </Form>
                )}
            </div>
            {sessionId !== null && (
                <p
                    id="new-replay-description"
                    className="mt-2 text-xs text-[#a9bbd1]"
                >
                    Dezelfde 24 uur met een nieuw startsaldo en 0 coins. Eerdere
                    orders blijven bewaard.
                </p>
            )}
            {restartFailed && (
                <p role="alert" className="mt-2 text-sm text-red-300">
                    De nieuwe test kon niet worden geladen. Probeer het opnieuw.
                </p>
            )}
        </section>
    );
}

export default function MarketChart(props: ChartProps) {
    return (
        <MarketChartView
            key={
                props.isReplay
                    ? `${props.selectedPair}:${props.selectedTimeframe}:${props.replaySessionId}`
                    : 'live'
            }
            {...props}
        />
    );
}

function MarketChartView({
    pairs,
    selectedPair,
    timeframes,
    selectedTimeframe,
    candleIntervalMilliseconds,
    candles: initialCandles,
    latestTrade,
    isReplay,
    localDemoActive,
    replaySessionId,
    replayAccount,
}: ChartProps) {
    const [accountUpdate, setAccountUpdate] = useState<{
        source: ReplayAccount | null;
        value: ReplayAccount | null;
    } | null>(null);
    const account =
        accountUpdate?.source === replayAccount
            ? accountUpdate.value
            : replayAccount;
    const showOrders = replaySessionId !== null && account !== null;
    const chartContainer = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<{
        chart: IChartApi;
        candlestickSeries: ISeriesApi<'Candlestick'>;
        lineSeries: ISeriesApi<'Line'>;
        data: {
            source: ChartProps['candles'];
            candles: ChartProps['candles'];
        } | null;
    } | null>(null);
    const live = useLiveCandles({
        pair: selectedPair,
        timeframe: selectedTimeframe,
        intervalMilliseconds: candleIntervalMilliseconds,
        initialCandles,
    });
    const replay = useMarketReplay({
        enabled: isReplay,
        pair: selectedPair,
        timeframe: selectedTimeframe,
    });
    const { chartType, setChartType } = replay;
    const chartPage = isReplay ? marketHistory : marketTrading;
    const pageTitle = isReplay ? 'Historische data' : 'Handelen';
    const selectedMarket = { pair: selectedPair, timeframe: selectedTimeframe };
    const candles = isReplay ? replay.candles : live.candles;
    const pairLabel = pairs[selectedPair];
    const lastCandle = candles.at(-1);
    const hasCandles = candles.length > 0;

    useEffect(() => {
        const container = chartContainer.current;

        if (!hasCandles || !container) {
            return;
        }

        const chart = createChart(container, {
            autoSize: true,
            layout: {
                background: { type: ColorType.Solid, color: '#111a26' },
                textColor: '#a9bbd1',
                attributionLogo: true,
            },
            grid: {
                vertLines: { color: '#1e2c3e' },
                horzLines: { color: '#1e2c3e' },
            },
            rightPriceScale: { borderColor: '#2b3d54' },
            timeScale: {
                timeVisible: true,
                secondsVisible: false,
                borderColor: '#2b3d54',
                tickMarkFormatter: formatChartTick,
            },
            localization: {
                locale: 'nl-NL',
                priceFormatter: (price: number) => euro.format(price),
                timeFormatter: (time: Time) =>
                    typeof time === 'number'
                        ? candleDateTime.format(time * 1000)
                        : '',
            },
        });

        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#67dcc0',
            downColor: '#ff8e93',
            borderVisible: false,
            wickUpColor: '#67dcc0',
            wickDownColor: '#ff8e93',
        });
        const lineSeries = chart.addSeries(LineSeries, {
            color: '#a6ceff',
            lineWidth: 2,
            visible: false,
        });

        chartInstance.current = {
            chart,
            candlestickSeries,
            lineSeries,
            data: null,
        };

        return () => {
            chartInstance.current = null;
            chart.remove();
        };
    }, [hasCandles]);

    useEffect(() => {
        const instance = chartInstance.current;

        if (instance) {
            const timeScale = instance.chart.timeScale();
            const range = timeScale.getVisibleLogicalRange();
            const previousCandles =
                instance.data?.source === initialCandles
                    ? instance.data.candles
                    : null;

            instance.candlestickSeries.setData(candles);
            instance.lineSeries.setData(toClosingPrices(candles));

            timeScale.setVisibleLogicalRange(
                previousCandles && range
                    ? rangeAfterCandleRefresh(range, previousCandles, candles)
                    : { from: -chartLeftPadding, to: candles.length },
            );
            instance.data = { source: initialCandles, candles };
        }
    }, [candles, initialCandles]);

    useEffect(() => {
        const instance = chartInstance.current;

        if (hasCandles && instance) {
            instance.candlestickSeries.applyOptions({
                visible: chartType === 'candles',
            });
            instance.lineSeries.applyOptions({ visible: chartType === 'line' });
        }
    }, [chartType, hasCandles]);

    function changeZoom(factor: number) {
        const timeScale = chartInstance.current?.chart.timeScale();
        const range = timeScale?.getVisibleLogicalRange();

        if (!timeScale || !range) {
            return;
        }

        const first = -chartLeftPadding;
        const last = candles.length;
        const currentWidth = range.to - range.from;
        const width = Math.min(
            last - first,
            Math.max(2, currentWidth * factor),
        );

        if (factor < 1 ? width >= currentWidth : width <= currentWidth) {
            return;
        }

        const center = (range.from + range.to) / 2;
        const from = Math.max(
            first,
            Math.min(last - width, center - width / 2),
        );

        timeScale.setVisibleLogicalRange({ from, to: from + width });
    }

    return (
        <div className="min-h-screen bg-[#0b1119] text-[#eef4ff]">
            <Head title={`${pageTitle} · ${pairLabel}`} />
            <header className="border-b border-[#2b3d54] bg-[#111a26]">
                <div className="flex flex-col items-start gap-x-10 gap-y-1 px-4 pt-3 sm:flex-row sm:items-center sm:px-8 sm:pt-0 lg:px-10">
                    <Link
                        href={home()}
                        className="flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a6ceff]"
                    >
                        <img
                            src="/tradingtrainer-wordmark.png"
                            alt="TradingTrainer"
                            width={224}
                            height={48}
                            className="h-8 w-auto rounded-md sm:h-10"
                        />
                    </Link>
                    <nav
                        aria-label="Handelsomgeving"
                        className="flex flex-wrap gap-x-5"
                    >
                        <Link
                            href={marketTrading({ query: selectedMarket })}
                            preserveState
                            preserveScroll
                            aria-current={!isReplay ? 'page' : undefined}
                            className={marketNavigationClassName}
                        >
                            Handelen
                        </Link>
                        <Link
                            href={marketHistory({ query: selectedMarket })}
                            preserveState
                            preserveScroll
                            aria-current={isReplay ? 'page' : undefined}
                            className={marketNavigationClassName}
                        >
                            Historische data
                        </Link>
                    </nav>
                    {localDemoActive && (
                        <span className="pb-2 text-sm text-[#a6ceff] sm:ms-auto sm:pb-0">
                            Lokale demo
                        </span>
                    )}
                </div>
            </header>
            <main className="min-w-0 px-4 pt-5 pb-10 sm:px-8 lg:px-10">
                <h1 className="sr-only">{pageTitle}</h1>
                <div className="mb-4 flex flex-wrap items-start gap-x-8 gap-y-4 border-b border-[#2b3d54] pb-4">
                    <div>
                        <p className="mb-1 text-sm text-[#a9bbd1]">
                            Handelspaar
                        </p>
                        <nav
                            aria-label="Handelspaar"
                            className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                        >
                            {Object.entries(pairs).map(([symbol, label]) => (
                                <Link
                                    key={symbol}
                                    href={chartPage({
                                        query: {
                                            pair: symbol,
                                            timeframe: selectedTimeframe,
                                        },
                                    })}
                                    preserveScroll
                                    preserveState
                                    aria-current={
                                        symbol === selectedPair
                                            ? 'page'
                                            : undefined
                                    }
                                    className={chartOptionClassName}
                                >
                                    {label}
                                </Link>
                            ))}
                        </nav>
                    </div>
                    {isReplay ? (
                        replay.period &&
                        replay.currentTime !== null && (
                            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                                <div>
                                    <dt className="text-[#a9bbd1]">
                                        Periode · 24 uur
                                    </dt>
                                    <dd className="mt-1">
                                        {candleDateTime.format(
                                            replay.period.startTime * 1_000,
                                        )}{' '}
                                        -{' '}
                                        {candleDateTime.format(
                                            replay.period.endTime * 1_000,
                                        )}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-[#a9bbd1]">
                                        Simulatietijd
                                    </dt>
                                    <dd className="mt-1">
                                        <time
                                            dateTime={new Date(
                                                replay.currentTime * 1_000,
                                            ).toISOString()}
                                        >
                                            {candleDateTime.format(
                                                replay.currentTime * 1_000,
                                            )}
                                        </time>
                                    </dd>
                                </div>
                            </dl>
                        )
                    ) : (
                        <>
                            <MarketQuote
                                key={[
                                    selectedPair,
                                    selectedTimeframe,
                                    latestTrade?.time,
                                    latestTrade?.price,
                                ].join(':')}
                                pair={selectedPair}
                                initialTrade={latestTrade}
                            />
                            <p className="text-sm text-[#a9bbd1] sm:self-center">
                                Binance Spot · Nederlandse tijd
                            </p>
                        </>
                    )}
                </div>

                {isReplay && (
                    <ReplayControls
                        replay={replay}
                        sessionId={replaySessionId}
                        market={selectedMarket}
                    />
                )}

                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <nav
                        aria-label="Tijdframe"
                        className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                    >
                        {timeframes.map(({ value, label }) => (
                            <Link
                                key={value}
                                href={chartPage({
                                    query: {
                                        pair: selectedPair,
                                        timeframe: value,
                                    },
                                })}
                                preserveScroll
                                preserveState
                                aria-current={
                                    value === selectedTimeframe
                                        ? 'page'
                                        : undefined
                                }
                                className={chartOptionClassName}
                            >
                                {label}
                            </Link>
                        ))}
                    </nav>
                    <div className="flex flex-wrap items-center gap-2">
                        <div
                            role="group"
                            aria-label="Grafiektype"
                            className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                        >
                            {chartTypes.map(({ value, label }) => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={chartType === value}
                                    onClick={() => setChartType(value)}
                                    className="cursor-pointer rounded-md px-3 py-2 text-sm font-semibold text-[#d3e3f9] hover:underline aria-pressed:bg-[#a6ceff] aria-pressed:text-[#101927]"
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div
                            role="group"
                            aria-label="Zoomen"
                            className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                        >
                            {zoomControls.map(
                                ({ label, accessibleLabel, factor }) => (
                                    <button
                                        key={accessibleLabel}
                                        type="button"
                                        aria-label={accessibleLabel}
                                        disabled={candles.length < 2}
                                        onClick={() => changeZoom(factor)}
                                        className="cursor-pointer rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#d3e3f9] hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                    >
                                        {label}
                                    </button>
                                ),
                            )}
                        </div>
                    </div>
                </div>

                <div
                    className={
                        showOrders
                            ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]'
                            : undefined
                    }
                >
                    <section
                        aria-label={`${pairLabel}-koersgrafiek`}
                        className="min-w-0 overflow-hidden rounded-xl border border-[#2b3d54] bg-[#111a26]"
                    >
                        {lastCandle ? (
                            <>
                                <div
                                    ref={chartContainer}
                                    role="img"
                                    aria-label={
                                        chartType === 'candles'
                                            ? 'Candlestickgrafiek met openings- en slotkoersen, hoogste en laagste koers'
                                            : 'Lijngrafiek met slotkoersen'
                                    }
                                    className="h-72 w-full sm:h-[clamp(24rem,55vh,48rem)]"
                                />
                                <div className="border-t border-[#2b3d54] p-4 sm:p-5">
                                    <p className="text-sm text-[#a9bbd1]">
                                        Laatste candle geopend op{' '}
                                        <time
                                            dateTime={new Date(
                                                lastCandle.time * 1000,
                                            ).toISOString()}
                                            className="text-[#a6ceff]"
                                        >
                                            {candleDateTime.format(
                                                lastCandle.time * 1000,
                                            )}
                                        </time>
                                    </p>
                                    {!isReplay && live.isStale && (
                                        <p
                                            role="status"
                                            className="mt-1 text-xs text-[#ffc784]"
                                        >
                                            Candles mogelijk verouderd.
                                        </p>
                                    )}
                                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-4">
                                        <div>
                                            <dt className="text-[#a9bbd1]">
                                                Open
                                            </dt>
                                            <dd>
                                                {euro.format(lastCandle.open)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[#a9bbd1]">
                                                Hoog
                                            </dt>
                                            <dd>
                                                {euro.format(lastCandle.high)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[#a9bbd1]">
                                                Laag
                                            </dt>
                                            <dd>
                                                {euro.format(lastCandle.low)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[#a9bbd1]">
                                                Slot
                                            </dt>
                                            <dd>
                                                {euro.format(lastCandle.close)}
                                            </dd>
                                        </div>
                                    </dl>
                                </div>
                            </>
                        ) : isReplay ? (
                            <div className="grid h-72 place-content-center p-5 text-center sm:h-[clamp(24rem,55vh,48rem)]">
                                {replay.status === 'loading' && (
                                    <p role="status">
                                        Historische koersdata laden…
                                    </p>
                                )}
                                {replay.status === 'failed' && (
                                    <>
                                        <p role="status">
                                            Historische koersdata is tijdelijk
                                            niet beschikbaar.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={replay.retry}
                                            className="mt-3 cursor-pointer font-medium text-[#a6ceff] underline underline-offset-4"
                                        >
                                            Opnieuw proberen
                                        </button>
                                    </>
                                )}
                                {replay.status === 'ready' && (
                                    <p className="text-[#a9bbd1]">
                                        {replay.isPlaying
                                            ? 'Wachten op de eerste afgeronde candle…'
                                            : replay.isPaused
                                              ? 'De eerste candle is nog niet afgerond.'
                                              : 'Start om de eerste candles te zien.'}
                                    </p>
                                )}
                            </div>
                        ) : (
                            <div className="p-5 sm:p-8">
                                <p role="status">
                                    Candles voor dit tijdframe zijn tijdelijk
                                    niet beschikbaar.
                                </p>
                                <Link
                                    href={chartPage({
                                        query: {
                                            pair: selectedPair,
                                            timeframe: selectedTimeframe,
                                        },
                                    })}
                                    preserveScroll
                                    preserveState
                                    className="mt-3 inline-block font-medium text-[#a6ceff] underline underline-offset-4"
                                >
                                    Opnieuw proberen
                                </Link>
                            </div>
                        )}
                    </section>
                    {showOrders && (
                        <div className="xl:row-span-2">
                            <ReplayOrderForm
                                sessionId={replaySessionId}
                                account={account}
                                onAccountUpdated={(value) =>
                                    setAccountUpdate({
                                        source: replayAccount,
                                        value,
                                    })
                                }
                                pair={selectedPair}
                                pairLabel={pairLabel}
                                timeframe={selectedTimeframe}
                                replayTime={replay.currentTime}
                                closingPrice={
                                    replay.period?.closingPrices[
                                        replay.candles.length - 1
                                    ] ?? null
                                }
                            />
                        </div>
                    )}
                    {showOrders && (
                        <RecentReplayOrders
                            orders={account.orders}
                            pairs={pairs}
                        />
                    )}
                </div>

                <p className="mt-3 text-xs text-[#a9bbd1]">
                    TradingView Lightweight Charts™ · Copyright © 2025{' '}
                    <a
                        href="https://www.tradingview.com/"
                        className="underline underline-offset-2"
                    >
                        TradingView, Inc.
                    </a>
                </p>
            </main>
        </div>
    );
}
