import { emojiPrefix, isEmojiPart } from './tree.js';
export { emojiPrefix, isEmojiPart };
export type EmojiPart = {
    text: string;
    /**
     * The slot's number, in reading order.
     */
    slot: number;
    /**
     * The part's leaf, in reading order.
     */
    leaf: number;
    /**
     * Whether it is mirrored across each axis by ⿾ and ⿿ above it.
     */
    flip?: [boolean, boolean];
    /**
     * How far ⿿ with an angle turns it after that, in degrees clockwise.
     */
    turn?: number;
    /**
     * Whether ㇯ cuts it away.
     */
    cut?: boolean;
    /**
     * Whether a subtraction inside the cut part puts it back.
     */
    restored?: boolean;
    /**
     * Whether ⿻ lays it over another part.
     */
    overlay?: boolean;
};
/**
 * An Emoji part of a draft: its text and the slot it stands in.
 * @typedef {object} EmojiPart
 * @property {string} text
 * @property {number} slot The slot's number, in reading order.
 * @property {number} leaf The part's leaf, in reading order.
 * @property {[boolean, boolean]} [flip] Whether it is mirrored across each axis by ⿾ and ⿿ above it.
 * @property {number} [turn] How far ⿿ with an angle turns it after that, in degrees clockwise.
 * @property {boolean} [cut] Whether ㇯ cuts it away.
 * @property {boolean} [restored] Whether a subtraction inside the cut part puts it back.
 * @property {boolean} [overlay] Whether ⿻ lays it over another part.
 */
/**
 * A draft with its Emoji parts turned into slots, and what each was: `{ sequence, emoji }`, the
 * sequence the composer draws (every Emoji a ⬚) and the Emoji in reading order, each with its slot.
 * A draft that does not read is its own sequence with no Emoji. When `keep` returns true for an
 * Emoji part, it stays as a component in `sequence` instead of becoming a slot.
 * @param {string} sequence
 * @param {{ keep?: (part: string) => boolean }} [options]
 * @returns {{ sequence: string, emoji: EmojiPart[] }}
 */
export declare function emojiSlots(sequence: string, { keep }?: {
    keep?: (part: string) => boolean;
}): {
    sequence: string;
    emoji: EmojiPart[];
};
/**
 * A drawing as the caller asked for it: its Emoji drawn back where the slots were, each a piece of
 * its own so a view can select it, and the slots that remain the ones the caller wrote.
 * @template {{ d: string, slots?: { index: number, box: number[], leaf?: number }[], parts?: { leaf?: number, origin: string, box: number[], d: string, cut?: boolean, operandOnly?: boolean, strokes?: [number, number[]][] }[] }} D
 * @param {D} drawn
 * @param {EmojiPart[]} emoji
 * @param {{ index: number, box: number[], empty: boolean }[] | null} sketch
 */
export declare function withEmoji<D extends {
    d: string;
    slots?: {
        index: number;
        box: number[];
        leaf?: number;
    }[];
    parts?: {
        leaf?: number;
        origin: string;
        box: number[];
        d: string;
        cut?: boolean;
        operandOnly?: boolean;
        strokes?: [number, number[]][];
    }[];
}>(drawn: D, emoji: EmojiPart[], sketch: {
    index: number;
    box: number[];
    empty: boolean;
}[] | null): {
    drawn: D;
    sketch: {
        index: number;
        box: number[];
        empty: boolean;
    }[] | null;
};
