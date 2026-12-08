import { useId } from 'react';
import { formatOrderDecimal } from '@/lib/replay-order';
import type { ReplayAccount } from '@/lib/replay-order';

const marketDate = new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Amsterdam',
});

const marketTime = new Intl.DateTimeFormat('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Amsterdam',
});

export function RecentReplayOrders({
    orders,
    pairs,
}: {
    orders: ReplayAccount['orders'];
    pairs: Record<string, string>;
}) {
    const headingId = useId();

    return (
        <section
            aria-labelledby={headingId}
            className="min-w-0 self-start rounded-xl border border-[#2b3d54] bg-[#111a26] p-3 sm:p-5"
        >
            <h2 id={headingId} className="text-lg font-semibold">
                Recente orders
            </h2>
            {orders.length === 0 ? (
                <p className="mt-3 text-sm text-[#a9bbd1]">
                    Nog geen orders in deze simulatie.
                </p>
            ) : (
                <table
                    aria-labelledby={headingId}
                    className="mt-3 w-full table-fixed text-left text-xs tabular-nums sm:text-sm"
                >
                    <thead className="text-[#a9bbd1]">
                        <tr>
                            <th
                                scope="col"
                                className="w-[18%] pr-2 pb-2 font-medium"
                            >
                                Tijd
                                <span className="sr-only">
                                    {' '}
                                    in de simulatie
                                </span>
                            </th>
                            <th
                                scope="col"
                                className="w-[21%] pr-2 pb-2 font-medium"
                            >
                                Order
                            </th>
                            <th
                                scope="col"
                                className="w-[36%] pr-2 pb-2 font-medium"
                            >
                                Hoeveelheid
                            </th>
                            <th
                                scope="col"
                                className="w-[25%] pb-2 text-right font-medium"
                            >
                                Bedrag
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {orders.map((order) => {
                            const date = new Date(order.marketAt);
                            const pair = pairs[order.pair] ?? order.pair;
                            const coin = pair.split('/')[0];

                            return (
                                <tr
                                    key={order.id}
                                    className="border-t border-[#2b3d54] align-top"
                                >
                                    <td className="py-2 pr-2">
                                        <time dateTime={order.marketAt}>
                                            {marketDate.format(date)}{' '}
                                            <span className="block text-[#a9bbd1] sm:inline">
                                                {marketTime.format(date)}
                                            </span>
                                        </time>
                                    </td>
                                    <td className="py-2 pr-2">
                                        {order.side === 'buy'
                                            ? 'Koop'
                                            : 'Verkoop'}
                                        <span className="block text-[#a9bbd1]">
                                            {pair}
                                        </span>
                                    </td>
                                    <td className="py-2 pr-2 break-words">
                                        {formatOrderDecimal(
                                            order.quantity,
                                            12,
                                            0,
                                        )}{' '}
                                        {coin}
                                    </td>
                                    <td className="py-2 text-right break-words">
                                        €{' '}
                                        {formatOrderDecimal(
                                            order.totalEur,
                                            2,
                                            2,
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </section>
    );
}
