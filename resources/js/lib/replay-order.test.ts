import { describe, expect, it } from 'vitest';
import {
    formatOrderDecimal,
    normalizeOrderAmount,
    previewReplayOrder,
} from './replay-order';

describe('replay order preview', () => {
    it('accepts a Dutch decimal comma and rejects invalid euro amounts', () => {
        expect(normalizeOrderAmount(' 120,50 ')).toBe('120.50');
        expect(normalizeOrderAmount('0,00')).toBeNull();
        expect(normalizeOrderAmount('1,001')).toBeNull();
        expect(normalizeOrderAmount('1e2')).toBeNull();
    });

    it('truncates the quantity to twelve decimals and rounds the total to cents', () => {
        const preview = previewReplayOrder('1.00', '60000.00000000');

        expect(preview).toEqual({
            quantity: 16_666_666n,
            price: 60_000_000_000_000_000n,
            total: 100n,
        });
        expect(formatOrderDecimal(16_666_666n, 12, 0)).toBe('0,000016666666');
        expect(formatOrderDecimal(100n, 2, 2)).toBe('1,00');
        expect(formatOrderDecimal('0.001280677651', 12, 0)).toBe(
            '0,001280677651',
        );
        expect(formatOrderDecimal('62.00', 2, 2)).toBe('62,00');
    });

    it('cannot quote an order when no coin quantity can be bought', () => {
        expect(previewReplayOrder('0.01', '100000000000.00')).toBeNull();
    });
});
