import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Patch,
  Query,
  Res,
} from '@nestjs/common';
import { exportFileName } from '@schematic/exporter';
import type { Response } from 'express';

import type { AuthUser } from '../auth/auth.types.js';
import { AgentReadable } from '../auth/agent-readable.decorator.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { StrictRateLimit } from '../common/throttle.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { VocabularyService } from '../projects/vocabulary.service.js';
import { PlansService } from './plans.service.js';
import { sharePreviewHtml } from './share-preview.js';
import {
  applyOpsSchema,
  createPlanSchema,
  layoutSchema,
  shareSchema,
  movePlanSchema,
  updatePlanSchema,
  type ApplyOpsInput,
  type CreatePlanInput,
  type LayoutInput,
  type MovePlanInput,
  type ShareInput,
  type UpdatePlanInput,
} from './plans.dto.js';

@Controller()
export class PlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly vocabulary: VocabularyService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('projects/:projectId/plans')
  list(@CurrentUser() user: AuthUser, @Param('projectId') projectId: string) {
    return this.plans.list(user.id, projectId);
  }

  @Get('projects/:projectId/links')
  findLinks(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Query('q') query?: string,
  ) {
    return this.plans.findLinks(user.id, projectId, (query ?? '').slice(0, 200));
  }

  @Post('projects/:projectId/plans')
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Body(new ZodPipe(createPlanSchema)) body: CreatePlanInput,
  ) {
    return this.plans.create(user.id, projectId, body);
  }

  /** What the caller has been working on lately, across every workspace. */
  @Get('recent')
  recent(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    const take = Number.parseInt(limit ?? '', 10);
    return this.plans.recent(user.id, Number.isFinite(take) ? Math.min(Math.max(take, 1), 50) : 20);
  }

  @Get('plans/:id')
  read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.plans.read(user.id, id);
  }

  /**
   * What the plan is at, for a caller that will write against what it read.
   *
   * Its own route rather than a field on the plan: the document is what
   * `GET plans/:id` returns and the revision is about the document rather than
   * part of it — and a caller polling for drift should not have to fetch every
   * node to learn one string.
   */
  @Get('plans/:id/revision')
  async revision(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.plans.read(user.id, id);
    return { revision: await this.plans.revision(id) };
  }

  /** The plans this one says it was written from, each resolved now, and the plans that cite it. */
  @Get('plans/:id/provenance')
  provenance(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.plans.provenance(user.id, id);
  }

  /** The workspace tree around this plan, for the switcher on the canvas. */
  @Get('plans/:id/navigation')
  navigation(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.plans.navigation(user.id, id);
  }

  /** The whole tree of a workspace, for the explorer, with no plan open. */
  @Get('workspaces/:workspaceId/navigation')
  workspaceNavigation(@CurrentUser() user: AuthUser, @Param('workspaceId') workspaceId: string) {
    return this.plans.workspaceNavigation(user.id, workspaceId);
  }

  /** Who changed what, newest first. */
  @Get('plans/:id/changes')
  changes(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('limit') limit?: string) {
    const take = Number.parseInt(limit ?? '', 10);
    return this.plans.changes(
      user.id,
      id,
      Number.isFinite(take) ? Math.min(Math.max(take, 1), 200) : 100,
    );
  }

  @Patch('plans/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(updatePlanSchema)) body: UpdatePlanInput,
  ) {
    return this.plans.update(user.id, id, body);
  }

  /** To another project, possibly in another workspace. */
  @Post('plans/:id/move')
  move(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(movePlanSchema)) body: MovePlanInput,
  ) {
    return this.plans.move(user.id, id, body.projectId, body.folderId ?? null);
  }

  @Delete('plans/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.plans.remove(user.id, id);
  }

  /** The REST twin of the MCP `apply_ops` tool. Same schema, same code path. */
  @Post('plans/:id/ops')
  async applyOps(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(applyOpsSchema)) body: ApplyOpsInput,
  ) {
    const applied = await this.plans.applyOps(
      user.id,
      id,
      body.ops,
      { userId: user.id },
      body.expectedRevision,
    );
    return applied.doc;
  }

  @Post('plans/:id/layout')
  layout(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(layoutSchema)) body: LayoutInput,
  ) {
    return this.plans.layout(user.id, id, body);
  }

  /* The link `export_plan` hands an agent has to open with the key it was
     asked with. The content is the same content `get_plan` already returns. */
  @AgentReadable()
  @Get('plans/:id/export')
  async exportZip(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const { doc, zip } = await this.plans.exportZip(user.id, id);
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Content-Disposition', `attachment; filename="${exportFileName(doc)}"`);
    response.end(Buffer.from(zip));
  }

  @Post('plans/:id/share')
  share(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(shareSchema)) body: ShareInput,
  ) {
    return this.plans.share(user.id, id, body);
  }

  @Delete('plans/:id/share')
  unshare(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.plans.unshare(user.id, id);
  }

  @Public()
  @StrictRateLimit()
  @Get('share/:token')
  readShared(@Param('token') token: string) {
    return this.plans.readShared(token);
  }

  /**
   * The card a link unfurler is shown. The proxy sends one here and sends a
   * person to the application, so this is never what a reader sees.
   */
  @Public()
  @StrictRateLimit()
  @Get('share/:token/preview')
  async preview(@Param('token') token: string, @Res() response: Response): Promise<void> {
    const doc = await this.plans.readShared(token);
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    // The token is a capability. Caching this anywhere shared would hand the
    // plan's name to whoever asks the cache next.
    response.setHeader('Cache-Control', 'private, no-store');
    response.end(
      sharePreviewHtml({
        title: doc.title,
        description: doc.description,
        nodeCount: doc.nodes.length,
        url: `${this.config.appPublicUrl}/share/${encodeURIComponent(token)}`,
        image: `${this.config.appPublicUrl}/assets/og.png`,
      }),
    );
  }

  @Public()
  @StrictRateLimit()
  @Get('share/:token/export')
  async exportShared(@Param('token') token: string, @Res() response: Response): Promise<void> {
    const doc = await this.plans.readShared(token);
    const vocabulary = await this.vocabulary.ofPlan(doc.id);
    const { exportPlanToZip } = await import('@schematic/exporter');
    response.setHeader('Content-Type', 'application/zip');
    response.setHeader('Content-Disposition', `attachment; filename="${exportFileName(doc)}"`);
    // Charts as pictures too, but none over another plan: a share shows one plan.
    response.end(Buffer.from(await exportPlanToZip(doc, { vocabulary, chartImages: true })));
  }
}
