import { ApiUnprocessableEntityResponse } from '@nestjs/swagger';

/** The PIN check's refusal (P-6): the void / comp status, documented on every delete. */
export function ApiPinRefused(): MethodDecorator & ClassDecorator {
  return ApiUnprocessableEntityResponse({
    description: 'PIN_INVALID — the PIN matches nobody, or its owner lacks finance:manage',
    schema: { $ref: '#/components/schemas/ApiError' },
  });
}
