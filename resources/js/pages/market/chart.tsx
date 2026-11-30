import { Head, Link } from '@inertiajs/react';
import { CandlestickSeries, ColorType, createChart } from 'lightweight-charts';
import type {
    CandlestickData,
    IChartApi,
    ISeriesApi,
    Time,
    UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { chart as marketChart } from '@/routes/market';

type ChartProps = {
    pairs: Record<string, string>;
    selectedPair: string;
    timeframes: { value: string; label: string }[];
    selectedTimeframe: string;
    candles: CandlestickData<UTCTimestamp>[];
    latestTrade: { price: number; time: number } | null;
};

const chartOptionClassName =
    'rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#d3e3f9] hover:underline aria-[current=page]:bg-[#a6ceff] aria-[current=page]:text-[#101927] data-loading:opacity-70';

const euro = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
});

const utcDateTime = new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
});

const tradeDateTime = new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'UTC',
});

export default function MarketChart({
    pairs,
    selectedPair,
    timeframes,
    selectedTimeframe,
    candles,
    latestTrade,
}: ChartProps) {
    const chartContainer = useRef<HTMLDivElement>(null);
    const chartInstance = useRef<{
        chart: IChartApi;
        series: ISeriesApi<'Candlestick'>;
    } | null>(null);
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
                maxBarSpacing: 64,
            },
            localization: {
                locale: 'nl-NL',
                priceFormatter: (price: number) => euro.format(price),
                timeFormatter: (time: Time) =>
                    typeof time === 'number'
                        ? utcDateTime.format(time * 1000)
                        : '',
            },
        });

        const series = chart.addSeries(CandlestickSeries, {
            upColor: '#67dcc0',
            downColor: '#ff8e93',
            borderVisible: false,
            wickUpColor: '#67dcc0',
            wickDownColor: '#ff8e93',
        });

        chartInstance.current = { chart, series };

        return () => {
            chartInstance.current = null;
            chart.remove();
        };
    }, [hasCandles]);

    useEffect(() => {
        const instance = chartInstance.current;

        if (instance) {
            instance.series.setData(candles);

            // Leave room for time labels near the edges of the chart.
            instance.chart.timeScale().setVisibleLogicalRange({
                from: -2,
                to: candles.length,
            });
        }
    }, [candles]);

    return (
        <main className="min-h-screen bg-[#0b1119] text-[#eef4ff]">
            <Head title={`${pairLabel}-koersgrafiek`} />
            <div className="mx-auto max-w-5xl px-4 pt-6 pb-10 sm:px-8 sm:pt-10">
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
                                Binance Spot · tijden in UTC
                            </p>
                        </div>
                        {latestTrade ? (
                            <dl>
                                <dt className="text-sm text-[#a9bbd1]">
                                    Laatste koers
                                </dt>
                                <dd className="text-xl font-semibold text-[#e9f2ff] tabular-nums">
                                    {euro.format(latestTrade.price)}
                                </dd>
                                <dd className="text-xs text-[#a9bbd1]">
                                    <time
                                        dateTime={new Date(
                                            latestTrade.time,
                                        ).toISOString()}
                                    >
                                        {tradeDateTime.format(latestTrade.time)}{' '}
                                        UTC
                                    </time>
                                </dd>
                            </dl>
                        ) : (
                            <p role="status" className="text-sm text-[#a9bbd1]">
                                Laatste koers tijdelijk niet beschikbaar.
                            </p>
                        )}
                    </div>
                </header>

                <nav
                    aria-label="Tijdframe"
                    className="mb-3 inline-flex gap-1 rounded-lg border border-[#2b3d54] bg-[#111a26] p-1"
                >
                    {timeframes.map(({ value, label }) => (
                        <Link
                            key={value}
                            href={marketChart({
                                query: { pair: selectedPair, timeframe: value },
                            })}
                            preserveScroll
                            preserveState
                            aria-current={
                                value === selectedTimeframe ? 'page' : undefined
                            }
                            className={chartOptionClassName}
                        >
                            {label}
                        </Link>
                    ))}
                </nav>

                <section
                    aria-label={`${pairLabel}-koersgrafiek`}
                    className="overflow-hidden rounded-xl border border-[#2b3d54] bg-[#111a26]"
                >
                    {lastCandle ? (
                        <>
                            <div
                                ref={chartContainer}
                                role="img"
                                aria-label="Candlestickgrafiek met openings- en slotkoersen, hoogste en laagste koers"
                                className="h-72 w-full sm:h-96"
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
                                        {utcDateTime.format(
                                            lastCandle.time * 1000,
                                        )}{' '}
                                        UTC
                                    </time>
                                </p>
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
                    TradingView Lightweight Charts™ · Copyright © 2025{' '}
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
