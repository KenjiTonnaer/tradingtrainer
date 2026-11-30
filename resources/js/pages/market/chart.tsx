import { Head, Link } from '@inertiajs/react';
import { CandlestickSeries, ColorType, createChart } from 'lightweight-charts';
import type { CandlestickData, Time, UTCTimestamp } from 'lightweight-charts';
import { useEffect, useRef } from 'react';
import { chart as marketChart } from '@/routes/market';

type ChartProps = {
    candles: CandlestickData<UTCTimestamp>[];
};

const euro = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
});

const utcDateTime = new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
});

export default function BitcoinEuroChart({ candles }: ChartProps) {
    const chartContainer = useRef<HTMLDivElement>(null);
    const lastCandle = candles.at(-1);

    useEffect(() => {
        const container = chartContainer.current;

        if (!container) {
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

        series.setData(candles);
        chart.timeScale().fitContent();

        return () => chart.remove();
    }, [candles]);

    return (
        <main className="min-h-screen bg-[#0b1119] text-[#eef4ff]">
            <Head title="BTC/EUR-koersgrafiek" />
            <div className="mx-auto max-w-5xl px-4 pt-6 pb-10 sm:px-8 sm:pt-10">
                <header className="mb-6">
                    <img
                        src="/tradingtrainer-wordmark.png"
                        alt="TradingTrainer"
                        width={224}
                        height={48}
                        className="mb-4 h-12 w-56 rounded-md object-cover"
                    />
                    <h1 className="text-3xl font-semibold tracking-tight text-[#e9f2ff]">
                        BTC/EUR
                    </h1>
                    <p className="mt-2 text-sm text-[#a9bbd1]">
                        Uurcandles van Binance Spot · tijden in UTC
                    </p>
                </header>

                <section
                    aria-label="BTC/EUR-koersgrafiek"
                    className="overflow-hidden rounded-xl border border-[#2b3d54] bg-[#111a26]"
                >
                    {lastCandle ? (
                        <>
                            <div
                                ref={chartContainer}
                                role="img"
                                aria-label="Candlestickgrafiek met openings- en slotkoersen, hoogste en laagste koers per uur"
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
                                Binance-koersdata is tijdelijk niet beschikbaar.
                            </p>
                            <Link
                                href={marketChart()}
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
