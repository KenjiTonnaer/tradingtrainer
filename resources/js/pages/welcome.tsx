import { Head, Link, usePage } from '@inertiajs/react';
import { dashboard, home, login, register } from '@/routes';
import { chart as marketChart } from '@/routes/market';

const navigationLinkClassName =
    'rounded-md px-3 py-2 text-sm font-medium text-[#d3e3f9] hover:bg-[#182537] hover:text-[#eef4ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a6ceff]';

export default function Welcome() {
    const { auth } = usePage().props;

    return (
        <div className="flex min-h-screen flex-col bg-[#0b1119] text-[#eef4ff]">
            <Head title="Oefen met cryptohandel" />

            <header className="border-b border-[#1e2c3e]">
                <div className="mx-auto flex w-full max-w-[108rem] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8 lg:px-10">
                    <Link
                        href={home()}
                        className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a6ceff]"
                    >
                        <img
                            src="/tradingtrainer-wordmark.png"
                            alt="TradingTrainer"
                            width={224}
                            height={48}
                            className="h-10 w-40 rounded-md object-cover sm:h-12 sm:w-56"
                        />
                    </Link>
                    <nav
                        aria-label="Account"
                        className="flex items-center gap-1"
                    >
                        {auth.user ? (
                            <Link
                                href={dashboard()}
                                className={navigationLinkClassName}
                            >
                                Dashboard
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href={login()}
                                    className={navigationLinkClassName}
                                >
                                    Inloggen
                                </Link>
                                <Link
                                    href={register()}
                                    className={navigationLinkClassName}
                                >
                                    Registreren
                                </Link>
                            </>
                        )}
                    </nav>
                </div>
            </header>

            <main className="flex flex-1 items-center bg-[radial-gradient(ellipse_at_85%_45%,#152336_0%,#0b1119_68%)] px-5 py-14 sm:px-8 sm:py-20 lg:px-10">
                <section
                    aria-labelledby="home-heading"
                    className="mx-auto grid w-full max-w-[108rem] items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14 2xl:gap-20"
                >
                    <div className="max-w-2xl">
                        <h1
                            id="home-heading"
                            className="text-[clamp(2.4rem,4.7vw,5.25rem)] leading-[1.07] font-semibold tracking-[-0.045em] text-balance"
                        >
                            Leer handelen met virtueel geld.
                        </h1>
                        <p className="mt-5 max-w-xl text-base leading-relaxed text-[#a9bbd1] sm:text-lg">
                            Bekijk echte koersen van Bitcoin en Ethereum. Wissel
                            van tijdframe, zoom in en volg hoe de koers beweegt.
                        </p>
                        <Link
                            href={marketChart()}
                            className="mt-7 inline-flex min-h-12 items-center justify-center gap-3 rounded-lg bg-[#a6ceff] px-5 py-3 text-base font-semibold text-[#101927] transition-colors hover:bg-[#c1ddff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a6ceff] sm:mt-8"
                        >
                            Open de koersgrafiek
                            <span aria-hidden="true">→</span>
                        </Link>
                    </div>

                    <figure className="overflow-hidden rounded-2xl border border-[#2b3d54] bg-[#0b1119] shadow-[0_24px_70px_-30px_#000]">
                        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2c3e] px-4 py-3.5 sm:px-6 sm:py-4">
                            <span className="text-sm font-semibold tracking-wide text-[#eef4ff]">
                                ETH/EUR
                            </span>
                            <span className="text-xs text-[#a9bbd1] sm:text-sm">
                                Voorbeeldgrafiek · 30 min
                            </span>
                        </figcaption>
                        <div className="aspect-[3/1]">
                            <img
                                src="/tradingtrainer-chart-preview.png"
                                alt="Voorbeeld van de Ethereum-candlestickgrafiek in TradingTrainer"
                                width={1440}
                                height={730}
                                className="h-full w-full object-cover object-bottom"
                            />
                        </div>
                    </figure>
                </section>
            </main>

            <footer className="border-t border-[#1e2c3e]">
                <div className="mx-auto max-w-[108rem] px-5 py-5 text-xs text-[#a9bbd1] sm:px-8 lg:px-10">
                    © {new Date().getFullYear()} TradingTrainer
                </div>
            </footer>
        </div>
    );
}
