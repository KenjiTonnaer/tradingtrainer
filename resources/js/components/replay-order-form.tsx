import { useHttp } from '@inertiajs/react';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
    formatOrderDecimal,
    normalizeOrderAmount,
    previewReplayOrder,
} from '@/lib/replay-order';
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

type OrderResponse = { order: { side: Side } };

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
}: {
    sessionId: number;
    pair: string;
    pairLabel: string;
    timeframe: string;
    replayTime: number | null;
    closingPrice: string | null;
}) {
    const amountId = useId();
    const [side, setSide] = useState<Side>('buy');
    const [input, setInput] = useState('');
    const [pending, setPending] = useState<{
        request: OrderRequest;
        closingPrice: string;
    } | null>(null);
    const [feedback, setFeedback] = useState<{
        text: string;
        error: boolean;
    } | null>(null);
    const inFlight = useRef(false);
    const form = useHttp<OrderRequest, OrderResponse>();
    const amount = pending?.request.amount ?? normalizeOrderAmount(input);
    const price = pending?.closingPrice ?? closingPrice;
    const preview = amount && price ? previewReplayOrder(amount, price) : null;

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
                onSuccess: ({ order: placedOrder }) => {
                    setFeedback({
                        text:
                            placedOrder.side === 'buy'
                                ? 'Kooporder uitgevoerd.'
                                : 'Verkooporder uitgevoerd.',
                        error: false,
                    });
                    setPending(null);
                    setInput('');
                },
                onError: (errors) => {
                    const message = Object.values(errors).flat()[0];
                    setFeedback({
                        text:
                            message ??
                            'Controleer je order en probeer het opnieuw.',
                        error: true,
                    });
                    setPending(null);
                },
                onHttpException: (response) => {
                    if (response.status === 404 || response.status === 419) {
                        setFeedback({
                            text: 'Open de lokale demo opnieuw om een order te plaatsen.',
                            error: true,
                        });
                        setPending(null);
                    } else {
                        setFeedback({
                            text: 'De order kon niet worden bevestigd. Probeer dezelfde order opnieuw.',
                            error: true,
                        });
                    }

                    return false;
                },
                onNetworkError: () => {
                    setFeedback({
                        text: 'Verbinding weggevallen. Probeer dezelfde order opnieuw.',
                        error: true,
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

    const coin = pairLabel.split('/')[0];

    return (
        <section
            aria-labelledby={amountId + '-heading'}
            className="self-start rounded-xl border border-[#2b3d54] bg-[#111a26] p-4 sm:p-5"
        >
            <h2 id={amountId + '-heading'} className="text-lg font-semibold">
                Virtuele order
            </h2>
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
                    <input
                        id={amountId}
                        type="text"
                        inputMode="decimal"
                        value={input}
                        placeholder="0,00"
                        disabled={pending !== null}
                        aria-invalid={input.trim() !== '' && !amount}
                        onChange={(event) => {
                            setInput(event.target.value);
                            setFeedback(null);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#40546d] bg-[#152438] px-3 py-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#a6ceff]"
                    />
                </div>
                {preview ? (
                    <dl className="space-y-2 border-t border-[#2b3d54] pt-3 text-sm tabular-nums">
                        <div className="flex flex-wrap justify-between gap-x-3">
                            <dt className="text-[#a9bbd1]">Aantal coins</dt>
                            <dd>
                                {formatOrderDecimal(preview.quantity, 12, 0)}{' '}
                                {coin}
                            </dd>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3">
                            <dt className="text-[#a9bbd1]">
                                Slotkoers per {coin}
                            </dt>
                            <dd>
                                € {formatOrderDecimal(preview.price, 12, 2)}
                            </dd>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3 font-medium">
                            <dt>Orderwaarde</dt>
                            <dd>€ {formatOrderDecimal(preview.total, 2, 2)}</dd>
                        </div>
                    </dl>
                ) : (
                    <p className="text-sm text-[#a9bbd1]">
                        {!closingPrice
                            ? 'Wacht op de eerste afgeronde candle.'
                            : amount
                              ? 'Dit bedrag is te klein voor deze order.'
                              : 'Vul een positief bedrag in met maximaal twee decimalen.'}
                    </p>
                )}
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
                            ? 'Kooporder plaatsen'
                            : 'Verkooporder plaatsen'}
                </button>
                {feedback && (
                    <p
                        role={feedback.error ? 'alert' : 'status'}
                        className={
                            feedback.error
                                ? 'text-sm text-[#ffc784]'
                                : 'text-sm text-[#a6ceff]'
                        }
                    >
                        {feedback.text}
                    </p>
                )}
            </form>
        </section>
    );
}
