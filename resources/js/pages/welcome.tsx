import { Form, Head, Link, usePage } from '@inertiajs/react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dashboard, home, login, register } from '@/routes';
import { trading } from '@/routes/market';

const focusClassName =
    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a6ceff]';
const pageContentClassName =
    'mx-auto w-full max-w-[108rem] px-4 sm:px-7 lg:px-10 xl:px-12';
const primaryLinkClassName = cn(
    'inline-flex min-h-11 items-center justify-center rounded-lg bg-[#87baff] px-4 py-2.5 text-center text-sm font-semibold text-[#0e1a2a] transition-colors hover:bg-[#a6ceff] sm:px-5',
    focusClassName,
);
const textLinkClassName = cn(
    'inline-flex items-center gap-2 rounded-sm text-[#b8c8db] underline-offset-4 hover:text-[#eef4ff] hover:underline',
    focusClassName,
);
const accountLinkClassName = cn(
    textLinkClassName,
    'min-h-11 px-2 text-sm sm:px-3',
);

const practiceSteps = [
    {
        title: 'Maak een account',
        description:
            'In de oefenomgeving gebruik je een virtueel saldo om koop- en verkooporders te plaatsen.',
    },
    {
        title: 'Kies je oefening',
        description:
            'Volg actuele koersen of speel een eerdere marktperiode af.',
    },
    {
        title: 'Bekijk je resultaat',
        description:
            'In de handelssimulatie zie je wat je virtuele orders doen met je saldo en je cryptobezit.',
    },
];

type WelcomeProps = {
    demoStartUrl: string | null;
};

export default function Welcome({ demoStartUrl }: WelcomeProps) {
    const { auth } = usePage().props;
    const chart = trading();

    return (
        <div className="min-h-screen bg-[#111923] text-[#eef4ff]">
            <Head title="Oefen met cryptohandel" />

            <header id="boven" className="border-b border-[#253447]">
                <div
                    className={cn(
                        pageContentClassName,
                        'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3',
                    )}
                >
                    <Link
                        href={home()}
                        className={cn('inline-flex rounded-md', focusClassName)}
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
                        aria-label="Account"
                        className="flex items-center gap-1"
                    >
                        {auth.user ? (
                            <Link
                                href={dashboard()}
                                className={accountLinkClassName}
                            >
                                Dashboard
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href={login()}
                                    className={accountLinkClassName}
                                >
                                    Inloggen
                                </Link>
                                <Link
                                    href={register()}
                                    className={primaryLinkClassName}
                                >
                                    Registreren
                                </Link>
                            </>
                        )}
                    </nav>
                </div>
            </header>

            <main className={pageContentClassName}>
                <section
                    aria-labelledby="home-heading"
                    className="grid items-center gap-8 py-9 sm:py-12 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-10 xl:gap-14 xl:py-14"
                >
                    <div>
                        <h1
                            id="home-heading"
                            className="max-w-3xl text-[clamp(2rem,4.6vw,5.25rem)] leading-[1.06] font-semibold tracking-[-0.045em] text-balance"
                        >
                            Leer handelen met virtueel geld.
                        </h1>
                        <p className="mt-4 max-w-lg text-base leading-relaxed text-[#b8c8db] sm:mt-5 sm:text-lg">
                            TradingTrainer is een oefenomgeving voor
                            cryptohandel. Bekijk echte koersen van Bitcoin en
                            Ethereum en ontdek hoe je kunt oefenen zonder echt
                            geld in te zetten.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
                            {demoStartUrl ? (
                                <Form
                                    action={demoStartUrl}
                                    method="post"
                                    className="flex flex-col items-start gap-2"
                                >
                                    {({ errors, processing }) => (
                                        <>
                                            <button
                                                type="submit"
                                                disabled={processing}
                                                className={cn(
                                                    primaryLinkClassName,
                                                    'disabled:opacity-60',
                                                )}
                                            >
                                                Start de lokale demo
                                            </button>
                                            {errors.demo && (
                                                <p
                                                    role="alert"
                                                    className="text-sm text-red-300"
                                                >
                                                    {errors.demo}
                                                </p>
                                            )}
                                        </>
                                    )}
                                </Form>
                            ) : auth.user ? (
                                <Link
                                    href={chart}
                                    className={primaryLinkClassName}
                                >
                                    Open de koersgrafiek
                                </Link>
                            ) : (
                                <Link
                                    href={register()}
                                    className={primaryLinkClassName}
                                >
                                    Maak een account
                                </Link>
                            )}
                            <a
                                href="#hoe-het-werkt"
                                className={cn(
                                    textLinkClassName,
                                    'min-h-11 text-sm font-medium',
                                )}
                            >
                                Bekijk hoe het werkt
                                <ArrowDown
                                    aria-hidden="true"
                                    size={16}
                                    className="text-[#87baff]"
                                />
                            </a>
                        </div>
                    </div>

                    <figure className="min-w-0 overflow-hidden rounded-xl border border-[#31445c] bg-[#0d1520]">
                        <figcaption className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-5">
                            <div>
                                <p className="font-semibold">Ethereum / EUR</p>
                                <p className="mt-0.5 text-xl font-semibold tabular-nums sm:text-2xl">
                                    € 1.556,58
                                </p>
                            </div>
                            <div className="grid justify-items-end gap-1.5 text-xs">
                                <span className="text-[#b8c8db]">
                                    Voorbeeldgrafiek
                                </span>
                                <span className="rounded-md bg-[#172335] px-3 py-1 text-[#a6ceff]">
                                    30 min
                                </span>
                            </div>
                        </figcaption>
                        <div className="mx-3 aspect-[3/1] overflow-hidden rounded border border-[#253447] sm:mx-5">
                            <img
                                src="/tradingtrainer-chart-preview.png"
                                alt="Voorbeeld van de Ethereum-candlestickgrafiek in TradingTrainer"
                                width={1440}
                                height={730}
                                className="h-full w-full object-cover object-bottom"
                            />
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#253447] px-4 py-2 sm:px-5">
                            <span className="text-sm font-medium">
                                Virtueel handelen
                            </span>
                            <Link
                                href={chart}
                                className={cn(
                                    textLinkClassName,
                                    'min-h-9 text-sm text-[#a6ceff]',
                                )}
                            >
                                Open de koersgrafiek
                            </Link>
                        </div>
                    </figure>
                </section>

                <section
                    id="hoe-het-werkt"
                    aria-labelledby="practice-heading"
                    className="scroll-mt-5 border-t border-[#31445c] pt-6 sm:pt-8"
                >
                    <h2
                        id="practice-heading"
                        className="text-2xl font-semibold sm:text-4xl"
                    >
                        Hoe het werkt
                    </h2>
                    <p className="mt-2 text-base text-[#b8c8db]">
                        Zo werkt oefenen met virtuele orders.
                    </p>
                    <ol className="mt-6 grid gap-5 md:mt-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[#31445c]">
                        {practiceSteps.map((step, index) => (
                            <li
                                key={step.title}
                                className="flex gap-2.5 md:px-5 md:first:ps-0 md:last:pe-0 xl:px-8"
                            >
                                <span
                                    aria-hidden="true"
                                    className="mt-0.5 text-sm font-semibold text-[#a6ceff]"
                                >
                                    {index + 1}.
                                </span>
                                <div>
                                    <h3 className="font-semibold sm:text-lg">
                                        {demoStartUrl && index === 0
                                            ? 'Start de lokale demo'
                                            : step.title}
                                    </h3>
                                    <p className="mt-1.5 text-sm leading-relaxed text-[#b8c8db] sm:text-base">
                                        {step.description}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>

                <section
                    id="replayvoorbeeld"
                    aria-labelledby="replay-heading"
                    className="my-8 grid scroll-mt-5 gap-5 rounded-xl border border-[#31445c] bg-[#17212f] p-4 sm:my-10 sm:p-6 lg:grid-cols-[minmax(0,1.23fr)_minmax(0,1fr)] lg:gap-8 xl:my-12 xl:p-7"
                >
                    <div>
                        <p className="text-sm text-[#a6ceff]">Voorbeeld</p>
                        <h2
                            id="replay-heading"
                            className="mt-1 text-xl font-semibold sm:text-2xl"
                        >
                            Oefen een koersdaling opnieuw
                        </h2>
                        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#b8c8db] sm:text-base">
                            In een historische oefening speel je 24 uur aan
                            Bitcoinkoersen af. Pauzeer bij een daling, plaats
                            een virtuele order en speel verder.
                        </p>
                    </div>
                    <div className="flex min-w-0 flex-col gap-3 border-t border-[#31445c] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            <p className="font-semibold">Historische replay</p>
                            <span className="text-xs text-[#a6ceff] sm:text-sm">
                                Gepauzeerd
                            </span>
                        </div>
                        <div
                            role="img"
                            aria-label="Voorbeeldtijdlijn van 24 uur, gepauzeerd om 12.00 uur"
                            className="pt-1"
                        >
                            <div className="h-1.5 rounded-full bg-[#2b3d54]">
                                <div className="relative h-full w-1/2 rounded-full bg-[#87baff] after:absolute after:-end-1 after:top-1/2 after:size-2.5 after:-translate-y-1/2 after:rounded-full after:bg-[#87baff] after:content-['']" />
                            </div>
                            <div className="mt-2 grid grid-cols-3 text-[0.6875rem] tabular-nums sm:text-xs">
                                <span className="text-[#b8c8db]">00:00</span>
                                <span className="text-center text-[#a6ceff]">
                                    12:00
                                </span>
                                <span className="text-end text-[#b8c8db]">
                                    24:00
                                </span>
                            </div>
                        </div>
                        <p className="text-xs text-[#b8c8db] sm:text-sm">
                            Open de koersgrafiek en kies daarna Historische data
                            om de oefening te starten.
                        </p>
                        <Link
                            href={chart}
                            className={cn(
                                primaryLinkClassName,
                                'self-start lg:self-end',
                            )}
                        >
                            Bekijk de actuele grafiek
                        </Link>
                    </div>
                </section>
            </main>

            <footer className={pageContentClassName}>
                <div className="grid grid-cols-2 gap-6 border-t border-[#31445c] py-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] sm:py-8">
                    <div className="col-span-2 sm:col-span-1">
                        <img
                            src="/tradingtrainer-wordmark.png"
                            alt="TradingTrainer"
                            width={224}
                            height={48}
                            className="h-8 w-auto rounded-md sm:h-10"
                        />
                        <p className="mt-2 text-sm text-[#b8c8db]">
                            Oefen cryptohandel met virtueel geld.
                        </p>
                        <a
                            href="#boven"
                            className={cn(
                                textLinkClassName,
                                'mt-3 min-h-9 text-sm text-[#a6ceff]',
                            )}
                        >
                            Terug naar boven
                            <ArrowUp aria-hidden="true" size={14} />
                        </a>
                    </div>
                    <nav
                        aria-label="Oefenen"
                        className="flex flex-col items-start gap-2 text-sm"
                    >
                        <p className="font-semibold">Oefenen</p>
                        <a href="#hoe-het-werkt" className={textLinkClassName}>
                            Hoe het werkt
                        </a>
                        <a
                            href="#replayvoorbeeld"
                            className={textLinkClassName}
                        >
                            Replayvoorbeeld
                        </a>
                    </nav>
                    <nav
                        aria-label="Accountlinks"
                        className="flex flex-col items-start gap-2 text-sm"
                    >
                        <p className="font-semibold">Account</p>
                        {auth.user ? (
                            <Link
                                href={dashboard()}
                                className={textLinkClassName}
                            >
                                Dashboard
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href={login()}
                                    className={textLinkClassName}
                                >
                                    Inloggen
                                </Link>
                                <Link
                                    href={register()}
                                    className={textLinkClassName}
                                >
                                    Registreren
                                </Link>
                            </>
                        )}
                    </nav>
                </div>
                <p className="border-t border-[#253447] py-4 text-xs text-[#b8c8db]">
                    © {new Date().getFullYear()} TradingTrainer
                </p>
            </footer>
        </div>
    );
}
