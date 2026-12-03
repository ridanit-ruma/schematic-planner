import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AttachmentsService } from './attachments.service.js';
import { contentDisposition, servedInline } from './storage.js';

@Controller()
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  /** The raw bytes of one file as the body; its name in the query. */
  @Post('plans/:planId/attachments')
  upload(
    @CurrentUser() user: AuthUser,
    @Param('planId') planId: string,
    @Query('name') name: string | undefined,
    @Req() request: Request,
  ) {
    if (name === undefined || name === '') throw new BadRequestException('A file name is required');
    const declared = Number(request.headers['content-length']);
    return this.attachments.upload(
      user.id,
      planId,
      name,
      request,
      Number.isFinite(declared) ? declared : null,
    );
  }

  @Get('me/storage')
  storage(@CurrentUser() user: AuthUser) {
    return this.attachments.list(user.id);
  }

  @Delete('attachments/:token')
  remove(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    return this.attachments.remove(user.id, token);
  }

  /**
   * Public, like avatars: the token is the secret, so a share page, an export
   * and an agent can all show a picture without a session. The name in the
   * path is for whoever saves the file and is not looked at.
   */
  @Public()
  @Get('files/:token/:name')
  async serve(@Param('token') token: string, @Res() response: Response): Promise<void> {
    const file = await this.attachments.load(token);
    if (file === null) throw new NotFoundException('No such file');

    const inline = servedInline(file.mime);
    response.setHeader('Content-Type', file.mime);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Disposition',
      contentDisposition(inline ? 'inline' : 'attachment', file.name),
    );
    // Nothing served here may run as a page on this origin, whatever it is.
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const stream = createReadStream(file.path);
    stream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
      else response.destroy();
    });
    stream.pipe(response);
  }
}
