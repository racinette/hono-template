import { z } from 'zod';

/** A whole number as a URL has it: digits, and nothing else that JavaScript would read as a number. */
export const wholeNumber = ({
  min,
  max,
}: {
  readonly min: number;
  readonly max: number;
}) =>
  z
    .codec(
      z.string().regex(/^(0|[1-9][0-9]*)$/, 'Write it in digits.'),
      z.number().int().min(min).max(max),
      { decode: Number, encode: String },
    )
    .meta({ type: 'integer', minimum: min, maximum: max });
