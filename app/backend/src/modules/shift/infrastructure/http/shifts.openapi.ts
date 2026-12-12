import { applyDecorators } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { SHIFT_MAX_PERIOD_DAYS } from '@bar/contracts';

const businessDate = { type: 'string', format: 'date' } as const;

export function ApiShiftPeriod(): MethodDecorator {
  const range = `Shift business date (venue cut-off, Asia/Bangkok), inclusive; from ≤ to, at most ${SHIFT_MAX_PERIOD_DAYS} days.`;
  return applyDecorators(
    ApiQuery({ name: 'from', required: true, schema: businessDate, description: range }),
    ApiQuery({ name: 'to', required: true, schema: businessDate, description: range }),
  );
}
