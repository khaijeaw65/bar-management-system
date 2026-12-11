interface ScaledDecimal {
  scaled: bigint;
  scale: number;
}

function parseDecimal(value: string): ScaledDecimal {
  const [integerPart = '0', fractionalPart = ''] = value.split('.');
  return {
    scaled: BigInt(`${integerPart}${fractionalPart}`),
    scale: fractionalPart.length,
  };
}

function formatScaled(value: bigint, scale: number): string {
  if (scale === 0) return value.toString();
  const digits = value.toString().padStart(scale + 1, '0');
  const splitAt = digits.length - scale;
  return `${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
}

/** Formats a decimal string without trailing fractional zeros or grouping separators. */
export function trimDecimal(value: string): string {
  if (!value.includes('.')) return BigInt(value).toString();
  const [integerPart = '0', fractionalPart = ''] = value.split('.');
  const trimmedFraction = fractionalPart.replace(/0+$/, '');
  const normalizedInt = BigInt(integerPart).toString();
  return trimmedFraction.length > 0 ? `${normalizedInt}.${trimmedFraction}` : normalizedInt;
}

/** Exact BigInt multiplication with trailing decimal zeros removed (no JS float). */
export function multiplyTrimmed(left: string, right: string): string {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  return trimDecimal(formatScaled(a.scaled * b.scaled, a.scale + b.scale));
}

/** Exact BigInt multiplication rounded half-up to 2 decimal places (money). */
export function multiplyMoneyHalfUp(qty: string, unitCost: string): string {
  const a = parseDecimal(qty);
  const b = parseDecimal(unitCost);
  const product = a.scaled * b.scaled;
  const totalScale = a.scale + b.scale;

  let cents: bigint;
  if (totalScale <= 2) {
    cents = product * 10n ** BigInt(2 - totalScale);
  } else {
    const divisor = 10n ** BigInt(totalScale - 2);
    const quotient = product / divisor;
    const remainder = product % divisor;
    cents = remainder * 2n >= divisor ? quotient + 1n : quotient;
  }

  return formatScaled(cents, 2);
}

/** Exact BigInt sum of 2-decimal money strings ('0.00' when empty). */
export function sumMoney(values: readonly string[]): string {
  let totalCents = 0n;
  for (const value of values) {
    const parsed = parseDecimal(value);
    const cents =
      parsed.scale <= 2
        ? parsed.scaled * 10n ** BigInt(2 - parsed.scale)
        : parsed.scaled / 10n ** BigInt(parsed.scale - 2);
    totalCents += cents;
  }
  return formatScaled(totalCents, 2);
}
