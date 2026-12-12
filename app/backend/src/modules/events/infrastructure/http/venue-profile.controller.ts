import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  AddVenuePhotoSchema,
  CreateImageUploadUrlSchema,
  ImageUploadUrlSchema,
  RemovedVenuePhotoSchema,
  ReorderVenuePhotosSchema,
  UuidSchema,
  VenuePhotoListSchema,
  VenuePhotoSchema,
  VenueProfileSchema,
  VenueProfileWriteSchema,
  type ImageUploadUrl,
  type RemovedVenuePhoto,
  type VenuePhoto,
  type VenueProfile,
} from '@bar/contracts';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../../../../common/decorators/current-user.types.js';
import { RequirePermissions } from '../../../../common/decorators/require-permissions.decorator.js';
import { requireUuid, staffAccess } from '../../../../common/http/http-input.js';
import { idempotencyKey } from '../../../../common/idempotency/idempotency-key.js';
import { IdempotencyService } from '../../../../common/idempotency/idempotency.service.js';
import { requestHash } from '../../../../common/idempotency/request-hash.js';
import { ApiEnvelopedCreated, ApiEnvelopedOk } from '../../../../common/openapi/api-enveloped.js';
import { zodToOpenApi } from '../../../../common/openapi/zod-to-openapi.js';
import { VenueProfileService } from '../../application/venue-profile.service.js';

const PHOTO_SCOPE = 'venue-photo';

@ApiTags('events')
@Controller('venue-profile')
export class VenueProfileController {
  public constructor(
    private readonly profileService: VenueProfileService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Get()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'The venue profile for the public page, with its gallery and booking settings',
    description: `${staffAccess('event:manage')} Photo URLs are presigned for 1 hour (null when signing fails).`,
  })
  @ApiEnvelopedOk(VenueProfileSchema)
  public async get(): Promise<VenueProfile> {
    return await this.profileService.get();
  }

  @Put()
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Save the venue profile (whole form) and the venue booking settings',
    description:
      `${staffAccess('event:manage')} \`coverPhotoKey\`: a \`tmp/…\` key from image-upload-url attaches a cover, null removes it, ` +
      'the current key keeps it, anything else → 400. Deposit per head, show-before minutes and the booking horizon are written to the venue.',
  })
  @ApiBody({ schema: zodToOpenApi(VenueProfileWriteSchema) })
  @ApiEnvelopedOk(VenueProfileSchema)
  public async put(@Body() body: unknown): Promise<VenueProfile> {
    return await this.profileService.put(VenueProfileWriteSchema.parse(body));
  }

  @Post('image-upload-url')
  @HttpCode(200)
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Presigned POST for a cover, gallery or poster photo',
    description:
      `${staffAccess('event:manage')} Valid 5 minutes. POST the form (\`fields\` first, then the file) to \`url\`; ` +
      'S3 rejects any other Content-Type and files over 5 MB. Then send the returned `key` when saving.',
  })
  @ApiBody({ schema: zodToOpenApi(CreateImageUploadUrlSchema) })
  @ApiEnvelopedOk(ImageUploadUrlSchema)
  public async createImageUploadUrl(@Body() body: unknown): Promise<ImageUploadUrl> {
    return await this.profileService.createImageUploadUrl(CreateImageUploadUrlSchema.parse(body));
  }

  @Post('photos')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Add a gallery photo (added last)',
    description:
      `${staffAccess('event:manage')} Optional Idempotency-Key (DR-017): a replay returns the same photo. ` +
      '`key` must be a `tmp/…` upload. More than 8 active photos → 409 VENUE_PHOTO_LIMIT.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, schema: zodToOpenApi(UuidSchema) })
  @ApiBody({ schema: zodToOpenApi(AddVenuePhotoSchema) })
  @ApiEnvelopedCreated(VenuePhotoSchema)
  public async addPhoto(@Body() body: unknown, @Headers('idempotency-key') header: string | undefined): Promise<VenuePhoto> {
    const parsed = AddVenuePhotoSchema.parse(body);
    const key = idempotencyKey(header);
    const hash = requestHash(parsed);
    const gate = await this.idempotencyService.begin<VenuePhoto>({ scope: PHOTO_SCOPE, key, hash });
    if (gate.kind === 'replay') return gate.body;
    return await this.addNewPhoto(parsed.key, key, hash);
  }

  @Put('photos/order')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Save the gallery order (DR-055)',
    description:
      `${staffAccess('event:manage')} Send every active photo id in the new order; each gets sort order = its index. ` +
      'A list that is not exactly the active gallery (missing, unknown, removed or repeated id) → 400 VALIDATION_ERROR, nothing saved.',
  })
  @ApiBody({ schema: zodToOpenApi(ReorderVenuePhotosSchema) })
  @ApiEnvelopedOk(VenuePhotoListSchema)
  public async reorderPhotos(@Body() body: unknown): Promise<VenuePhoto[]> {
    return await this.profileService.reorderPhotos(ReorderVenuePhotosSchema.parse(body).ids);
  }

  @Delete('photos/:id')
  @RequirePermissions('event:manage')
  @ApiOperation({
    summary: 'Remove a gallery photo',
    description: `${staffAccess('event:manage')} Soft delete; the stored object stays. Unknown or removed id → 404.`,
  })
  @ApiParam({ name: 'id', schema: zodToOpenApi(UuidSchema) })
  @ApiEnvelopedOk(RemovedVenuePhotoSchema)
  public async removePhoto(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload): Promise<RemovedVenuePhoto> {
    return await this.profileService.removePhoto(requireUuid(id, 'ไม่พบรูป'), user.sub);
  }

  private async addNewPhoto(photoKey: string, key: string | null, hash: string): Promise<VenuePhoto> {
    try {
      const photo = await this.profileService.addPhoto(photoKey);
      await this.idempotencyService.finish({ scope: PHOTO_SCOPE, key, hash, body: photo });
      return photo;
    } catch (error) {
      await this.idempotencyService.cancel(PHOTO_SCOPE, key);
      throw error;
    }
  }
}
