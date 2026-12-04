import { Head, Link } from '@inertiajs/react';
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
import { replaySpeeds, useMarketReplay } from '@/hooks/use-market-replay';
import {
    chart as marketChart,
    latestTrade as marketLatestTrade,
} from '@/routes/market';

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
};

const chartOptionClassName =
    'rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#d3e3f9] hover:underline aria-[current=page]:bg-[#a6ceff] aria-[current=page]:text-[#101927] data-loading:opacity-70';

const chartTypes = [
    { value: 'candles', label: 'Candles' },
    { value: 'line', label: 'Lijn' },
] as const;

const zoomControls = [
    { label: 'Uit -', accessibleLabel: 'Uitzoomen', factor: 1.25 },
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
}: {
    replay: ReturnType<typeof useMarketReplay>;
}) {
    const { period, currentTime, isFinished, isPlaying, isPaused, speed } =
        replay;

    if (!period || currentTime === null) {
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
            className="mb-4 space-y-4 rounded-xl border border-[#2b3d54] bg-[#111a26] p-4"
        >
            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                <div>
                    <dt className="text-[#a9bbd1]">Periode � 24 uur</dt>
                    <dd>
                        {candleDateTime.format(period.startTime * 1_000)} -{' '}
                        {candleDateTime.format(period.endTime * 1_000)}
                    </dd>
                </div>
                <div>
                    <dt className="text-[#a9bbd1]">Simulatietijd</dt>
                    <dd>
                        <time
                            dateTime={new Date(
                                currentTime * 1_000,
                            ).toISOString()}
                        >
                            {candleDateTime.format(currentTime * 1_000)}
                        </time>
                    </dd>
                </div>
            </dl>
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
                            {option}�
                        </button>
                    ))}
                </div>
                <p className="text-sm text-[#a9bbd1]">
                    {duration} simulatietijd per seconde
                </p>
                <p role="status" className="text-sm text-[#a6ceff]">
                    {playbackStatus}
                </p>
            </div>
        </section>
    );
}

export default function MarketChart(props: ChartProps) {
    return (
        <MarketChartView
            key={
                props.isReplay
                    ? `${props.selectedPair}:${props.selectedTimeframe}`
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
}: ChartProps) {
    const [chartType, setChartType] =
        useState<(typeof chartTypes)[number]['value']>('candles');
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
    const mode = isReplay ? 'replay' : undefined;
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
            instance.lineSeries.setData(
                candles.map(({ time, close }) => ({ time, value: close })),
            );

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
        <main className="min-h-screen bg-[#0b1119] text-[#eef4ff]">
            <Head title={`${pairLabel}-koersgrafiek`} />
            <div className="px-4 pt-6 pb-10 sm:px-8 sm:pt-10 lg:px-10">
                <header className="mb-6">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <img
                            src="/tradingtrainer-wordmark.png"
                            alt="TradingTrainer"
                            width={224}
                            height={48}
                            className="h-12 w-44 rounded-md object-cover sm:w-56"
                        />
                        <nav
                            aria-label="Handelspaar"
                            className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                        >
                            {Object.entries(pairs).map(([symbol, label]) => (
                                <Link
                                    key={symbol}
                                    href={marketChart({
                                        query: {
                                            pair: symbol,
                                            timeframe: selectedTimeframe,
                                            mode,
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
                    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                        <div>
                            <h1 className="text-3xl font-semibold tracking-tight text-[#e9f2ff]">
                                {pairLabel}
                            </h1>
                            <p className="mt-2 text-sm text-[#a9bbd1]">
                                Binance Spot � Nederlandse tijd
                            </p>
                        </div>
                        {!isReplay && (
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
                        )}
                        <Link
                            href={marketChart({
                                query: {
                                    pair: selectedPair,
                                    timeframe: selectedTimeframe,
                                    mode: isReplay ? undefined : 'replay',
                                },
                            })}
                            className="rounded-md border border-[#2b3d54] px-3 py-2 text-sm font-semibold text-[#a6ceff] hover:underline"
                        >
                            {isReplay
                                ? 'Actuele grafiek'
                                : 'Historische replay'}
                        </Link>
                    </div>
                </header>

                {isReplay && <ReplayControls replay={replay} />}

                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <nav
                        aria-label="Tijdframe"
                        className="inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                    >
                        {timeframes.map(({ value, label }) => (
                            <Link
                                key={value}
                                href={marketChart({
                                    query: {
                                        pair: selectedPair,
                                        timeframe: value,
                                        mode,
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

                <section
                    aria-label={`${pairLabel}-koersgrafiek`}
                    className="overflow-hidden rounded-xl border border-[#2b3d54] bg-[#111a26]"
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
                                        <dt className="text-[#a9bbd1]">Open</dt>
                                        <dd>{euro.format(lastCandle.open)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#a9bbd1]">Hoog</dt>
                                        <dd>{euro.format(lastCandle.high)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#a9bbd1]">Laag</dt>
                                        <dd>{euro.format(lastCandle.low)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-[#a9bbd1]">Slot</dt>
                                        <dd>{euro.format(lastCandle.close)}</dd>
                                    </div>
                                </dl>
                            </div>
                        </>
                    ) : isReplay ? (
                        <div className="grid h-72 place-content-center p-5 text-center sm:h-[clamp(24rem,55vh,48rem)]">
                            {replay.status === 'loading' && (
                                <p role="status">
                                    Historische koersdata laden.
                                </p>
                            )}
                            {replay.status === 'failed' && (
                                <>
                                    <p role="status">
                                        Historische koersdata is tijdelijk niet
                                        beschikbaar.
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
                                        ? 'Wachten op de eerste afgeronde candle.'
                                        : replay.isPaused
                                          ? 'De eerste candle is nog niet afgerond.'
                                          : 'Start om de eerste candles te zien.'}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="p-5 sm:p-8">
                            <p role="status">
                                Candles voor dit tijdframe zijn tijdelijk niet
                                beschikbaar.
                            </p>
                            <Link
                                href={marketChart({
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

                <p className="mt-3 text-xs text-[#a9bbd1]">
                    TradingView Lightweight ChartsT � Copyright � 2025{' '}
                    <a
                        href="https://www.tradingview.com/"
                        className="underline underline-offset-2"
                    >
                        TradingView, Inc.
                    </a>
                </p>
            </div>
        </main>
    );
}
