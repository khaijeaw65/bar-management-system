import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  ContainerOpenResultSchema,
  OpenContainerRequestSchema,
  UndoOpenResultSchema,
  UuidSchema,
  type ContainerOpenResult,
  type UndoOpenResult,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { ApiEnvelopedOk, ApiStandardErrors } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { ContainerOpenService } from '../../application/container-open.service.js';
import { ContainerUndoService } from '../../application/container-undo.service.js';
import type { IOpenResult } from '../../domain/container-open.types.js';

@ApiTags('inventory')
@ApiStandardErrors()
@Controller('inventory')
export class ContainerOpensController {
  public constructor(
    private readonly containerOpenService: ContainerOpenService,
    private readonly containerUndoService: ContainerUndoService,
  ) {}

  @Post('items/:id/open')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('inventory:open_container')
  @ApiOperation({
    summary: 'Open a new container ("เปิดของใหม่")',
    description:
      `${staffAccess('inventory:open_container')} Measures the container just finished: used = sold + comp + waste ` +
      'since the previous open; missing is written off as a `loss` row and settles open "ยังมีของ" overrides. ' +
      '`previous` is null on the first open. The same clientKey on the same item returns the stored result; on another ' +
      'item → 409 IDEMPOTENCY_KEY_REUSED. No container or category C → 400 VALIDATION_ERROR · archived → 409 ' +
      'INVENTORY_ITEM_ARCHIVED · unknown → 404.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(OpenContainerRequestSchema) })
  @ApiEnvelopedOk(ContainerOpenResultSchema)
  public async open(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: CurrentUserPayload,
  ): Promise<ContainerOpenResult> {
    const parsed = OpenContainerRequestSchema.parse(body);
    const inventoryItemId = requireUuid(id, 'ไม่พบรายการสต็อก');
    const opened = await this.containerOpenService.open({ inventoryItemId, clientKey: parsed.clientKey, staffId: user.sub });
    return this.toOpenResponse(opened);
  }

  @Delete('opens/:id')
  @RequirePermissions('inventory:open_container')
  @ApiOperation({
    summary: 'Undo a container open (≤ 5 s, same opener)',
    description:
      `${staffAccess('inventory:open_container')} Puts back the open's loss row and the overrides it resolved. ` +
      'Someone other than the opener → 403 FORBIDDEN · older than 5 s or not the item\'s latest open → 409 ' +
      'UNDO_WINDOW_EXPIRED · already undone → 200 with the stored result.',
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(UndoOpenResultSchema)
  public async undo(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload): Promise<UndoOpenResult> {
    const openId = requireUuid(id, 'ไม่พบการเปิดของ');
    const undone = await this.containerUndoService.undo({ openId, staffId: user.sub });
    return { id: undone.id, undoneAt: undone.undoneAt.toISOString() };
  }

  private toOpenResponse(opened: IOpenResult): ContainerOpenResult {
    return { id: opened.id, openedAt: opened.openedAt.toISOString(), previous: opened.previous };
  }
}
