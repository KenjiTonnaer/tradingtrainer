import { useHttp } from '@inertiajs/react';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
    formatOrderDecimal,
    normalizeOrderAmount,
    previewReplayOrder,
} from '@/lib/replay-order';
import type { ReplayAccount } from '@/lib/replay-order';
import { store } from '@/routes/market/replay-orders';

type Side = 'buy' | 'sell';

type OrderRequest = {
    session_id: number;
    client_order_id: string;
    pair: string;
    timeframe: string;
    side: Side;
    amount: string;
    replay_time: number;
};

type OrderResponse = {
    order: { side: Side; quantity: string; total_eur: string };
    account: ReplayAccount | null;
};

const candleCloseTime = new Intl.DateTimeFormat('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Amsterdam',
});

function createClientOrderId() {
    // getRandomValues is also available on the local HTTP demo domain.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;

    return Array.from(bytes, (byte, index) => {
        const separator = [4, 6, 8, 10].includes(index) ? '-' : '';

        return separator + byte.toString(16).padStart(2, '0');
    }).join('');
}

export function ReplayOrderForm({
    sessionId,
    pair,
    pairLabel,
    timeframe,
    replayTime,
    closingPrice,
    account,
    onAccountUpdated,
}: {
    sessionId: number;
    pair: string;
    pairLabel: string;
    timeframe: string;
    replayTime: number | null;
    closingPrice: string | null;
    account: ReplayAccount;
    onAccountUpdated: (account: ReplayAccount | null) => void;
}) {
    const amountId = useId();
    const amountErrorId = amountId + '-error';
    const coin = pairLabel.split('/')[0];
    const [side, setSide] = useState<Side>('buy');
    const [input, setInput] = useState('');
    const [pending, setPending] = useState<{
        request: OrderRequest;
        closingPrice: string;
    } | null>(null);
    const [feedback, setFeedback] = useState<{
        text: string;
        kind: 'success' | 'amount' | 'request';
    } | null>(null);
    const inFlight = useRef(false);
    const form = useHttp<OrderRequest, OrderResponse>();
    const amount = pending?.request.amount ?? normalizeOrderAmount(input);
    const price = pending?.closingPrice ?? closingPrice;
    const quoteTime = pending?.request.replay_time ?? replayTime;
    const preview = amount && price ? previewReplayOrder(amount, price) : null;
    const amountError =
        feedback?.kind === 'amount'
            ? feedback.text
            : input.trim() && !amount
              ? 'Vul een positief bedrag in met maximaal twee decimalen.'
              : amount && price && !preview
                ? 'Dit bedrag is te klein voor deze order.'
                : null;

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (
            inFlight.current ||
            !amount ||
            !price ||
            !preview ||
            replayTime === null
        ) {
            return;
        }

        const order = pending ?? {
            request: {
                session_id: sessionId,
                client_order_id: createClientOrderId(),
                pair,
                timeframe,
                side,
                amount,
                replay_time: replayTime,
            },
            closingPrice: price,
        };
        inFlight.current = true;
        setPending(order);
        setFeedback(null);
        form.transform(() => order.request);

        try {
            await form.post(store.url(), {
                onSuccess: ({
                    order: placedOrder,
                    account: updatedAccount,
                }) => {
                    onAccountUpdated(updatedAccount);
                    const quantity = formatOrderDecimal(
                        placedOrder.quantity,
                        12,
                        0,
                    );
                    const value = formatOrderDecimal(
                        placedOrder.total_eur,
                        2,
                        2,
                    );
                    const action =
                        placedOrder.side === 'buy' ? 'gekocht' : 'verkocht';

                    setFeedback({
                        text:
                            [quantity, coin, action, 'voor €', value].join(
                                ' ',
                            ) + '.',
                        kind: 'success',
                    });
                    setPending(null);
                    setInput('');
                },
                onError: (errors) => {
                    const message =
                        [errors.amount].flat()[0] ??
                        Object.values(errors).flat()[0];
                    setFeedback({
                        text:
                            message ??
                            'Controleer je order en probeer het opnieuw.',
                        kind: errors.amount ? 'amount' : 'request',
                    });
                    setPending(null);
                },
                onHttpException: (response) => {
                    if (response.status === 404 || response.status === 419) {
                        setFeedback({
                            text: 'Open de lokale demo opnieuw om een order te plaatsen.',
                            kind: 'request',
                        });
                        setPending(null);
                    } else {
                        setFeedback({
                            text: 'De order kon niet worden bevestigd. Probeer dezelfde order opnieuw.',
                            kind: 'request',
                        });
                    }

                    return false;
                },
                onNetworkError: () => {
                    setFeedback({
                        text: 'Verbinding weggevallen. Probeer dezelfde order opnieuw.',
                        kind: 'request',
                    });

                    return false;
                },
            });
        } catch {
            // useHttp reports the error through the callbacks above.
        } finally {
            inFlight.current = false;
        }
    }

    return (
        <section
            aria-labelledby={amountId + '-heading'}
            className="self-start rounded-xl border border-[#2b3d54] bg-[#111a26] p-4 sm:p-5"
        >
            <h2 id={amountId + '-heading'} className="text-lg font-semibold">
                Virtuele order
            </h2>
            <dl className="mt-4 space-y-2 border-b border-[#2b3d54] pb-3 text-sm tabular-nums">
                <div className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-[#a9bbd1]">Beschikbaar saldo</dt>
                    <dd>
                        € {formatOrderDecimal(account.cashBalanceEur, 2, 2)}
                    </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-[#a9bbd1]">In bezit</dt>
                    <dd>
                        {formatOrderDecimal(account.heldQuantity, 12, 0)} {coin}
                    </dd>
                </div>
            </dl>
            <form onSubmit={submit} className="mt-4 space-y-4">
                <fieldset
                    disabled={pending !== null}
                    className="grid grid-cols-2 gap-2"
                >
                    <legend className="sr-only">Orderrichting</legend>
                    {(['buy', 'sell'] as const).map((option) => (
                        <label
                            key={option}
                            className="cursor-pointer rounded-lg border border-[#40546d] px-3 py-2 text-center text-sm font-medium has-checked:border-[#a6ceff] has-checked:bg-[#294563] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#a6ceff]"
                        >
                            <input
                                type="radio"
                                name="side"
                                value={option}
                                checked={side === option}
                                onChange={() => {
                                    setSide(option);
                                    setFeedback(null);
                                }}
                                className="sr-only"
                            />
                            {option === 'buy' ? 'Kopen' : 'Verkopen'}
                        </label>
                    ))}
                </fieldset>
                <div>
                    <label htmlFor={amountId} className="text-sm font-medium">
                        Bedrag in euro
                    </label>
                    <div className="relative mt-1">
                        <input
                            id={amountId}
                            type="text"
                            inputMode="decimal"
                            value={input}
                            placeholder="0,00"
                            disabled={pending !== null}
                            aria-invalid={amountError !== null}
                            aria-describedby={
                                amountError ? amountErrorId : undefined
                            }
                            onChange={(event) => {
                                setInput(event.target.value);
                                setFeedback(null);
                            }}
                            className="w-full rounded-lg border border-[#40546d] bg-[#152438] py-2 pr-16 pl-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#a6ceff] aria-invalid:border-[#ffc784]"
                        />
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-[#a9bbd1]"
                        >
                            EUR
                        </span>
                    </div>
                    {amountError && (
                        <p
                            id={amountErrorId}
                            role="alert"
                            className="mt-2 text-sm text-[#ffc784]"
                        >
                            {amountError}
                        </p>
                    )}
                </div>
                <div className="space-y-2 border-t border-[#2b3d54] pt-3">
                    <h3 className="text-sm font-semibold">Ordervoorbeeld</h3>
                    <dl className="space-y-2 text-sm tabular-nums">
                        <div className="flex flex-wrap justify-between gap-x-3">
                            <dt className="text-[#a9bbd1]">Hoeveelheid</dt>
                            <dd>
                                {preview
                                    ? formatOrderDecimal(
                                          preview.quantity,
                                          12,
                                          0,
                                      ) +
                                      ' ' +
                                      coin
                                    : '–'}
                            </dd>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3">
                            <dt className="text-[#a9bbd1]">
                                Slotkoers per {coin}
                            </dt>
                            <dd>
                                {preview
                                    ? '€ ' +
                                      formatOrderDecimal(preview.price, 12, 2)
                                    : '–'}
                            </dd>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3 font-medium">
                            <dt>Orderwaarde</dt>
                            <dd>
                                {preview
                                    ? '€ ' +
                                      formatOrderDecimal(preview.total, 2, 2)
                                    : '–'}
                            </dd>
                        </div>
                    </dl>
                    {price && quoteTime !== null && (
                        <p className="text-xs text-[#a9bbd1]">
                            Laatste candle gesloten om{' '}
                            <time
                                dateTime={new Date(
                                    quoteTime * 1_000,
                                ).toISOString()}
                            >
                                {candleCloseTime.format(quoteTime * 1_000)}
                            </time>
                        </p>
                    )}
                </div>
                <button
                    type="submit"
                    disabled={!preview || form.processing}
                    className="min-h-11 w-full rounded-lg bg-[#a6ceff] px-4 py-2 font-semibold text-[#111a26] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a6ceff] enabled:cursor-pointer disabled:opacity-45"
                >
                    {form.processing
                        ? 'Order verwerken…'
                        : pending
                          ? 'Dezelfde order opnieuw proberen'
                          : side === 'buy'
                            ? 'Koop ' + coin
                            : 'Verkoop ' + coin}
                </button>
                {!closingPrice && (
                    <p className="text-sm text-[#a9bbd1]">
                        Handelen kan zodra de eerste candle is afgerond.
                    </p>
                )}
                {feedback?.kind === 'success' && (
                    <div
                        role="status"
                        className="rounded-lg border border-[#40546d] bg-[#152438] p-3 text-sm"
                    >
                        <p className="font-medium text-[#a6ceff]">
                            Order uitgevoerd
                        </p>
                        <p className="mt-1">{feedback.text}</p>
                    </div>
                )}
                {feedback?.kind === 'request' && (
                    <p role="alert" className="text-sm text-[#ffc784]">
                        {feedback.text}
                    </p>
                )}
            </form>
        </section>
    );
}
