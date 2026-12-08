export type ReplayAccount = {
    cashBalanceEur: string;
    heldQuantity: string;
    orders: {
        id: number;
        pair: string;
        side: 'buy' | 'sell';
        quantity: string;
        totalEur: string;
        marketAt: string;
    }[];
};

const coinScale = 1_000_000_000_000n;
const priceScale = coinScale;

export function normalizeOrderAmount(input: string): string | null {
    const amount = input.trim().replace(',', '.');

    return /^\d{1,22}(?:\.\d{1,2})?$/.test(amount) && /[1-9]/.test(amount)
        ? amount
        : null;
}

function scaledInteger(value: string, places: number): bigint {
    const [whole, fraction = ''] = value.split('.');

    return BigInt(whole + fraction.padEnd(places, '0').slice(0, places));
}

export function previewReplayOrder(amount: string, closingPrice: string) {
    if (!/^\d+(?:\.\d+)?$/.test(closingPrice)) {
        return null;
    }

    const price = scaledInteger(closingPrice, 12);
    if (price === 0n) {
        return null;
    }

    // Work in cents and units of 0.000000000001 coin to match the server.
    const cents = scaledInteger(amount, 2);
    const quantity = (cents * coinScale * priceScale) / (100n * price);
    const divisor = coinScale * priceScale;
    const total = (quantity * price * 100n + divisor / 2n) / divisor;

    return total > 0n ? { quantity, price, total } : null;
}

export function formatOrderDecimal(
    value: bigint | string,
    places: number,
    minPlaces: number,
) {
    const scaledValue =
        typeof value === 'string' ? scaledInteger(value, places) : value;
    const digits = scaledValue.toString().padStart(places + 1, '0');
    const whole = BigInt(digits.slice(0, -places)).toLocaleString('nl-NL');
    const fraction = digits
        .slice(-places)
        .replace(/0+$/, '')
        .padEnd(minPlaces, '0');

    return fraction ? whole + ',' + fraction : whole;
}
