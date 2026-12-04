import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AdminService } from './admin.service.js';
import { InstanceOwnerGuard } from './instance-owner.guard.js';
import {
  createInviteSchema,
  tierSchema,
  updateAccountSchema,
  updateTierSchema,
  type CreateInviteInput,
  type TierInput,
  type UpdateAccountInput,
  type UpdateTierInput,
} from './admin.dto.js';

/** Everything about the instance rather than about a workspace. Owner only. */
@Controller('admin')
@UseGuards(InstanceOwnerGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('usage')
  usage() {
    return this.admin.usage();
  }

  @Get('invites')
  invites() {
    return this.admin.listInvites();
  }

  /** The token comes back once. Only its hash is kept. */
  @Post('invites')
  createInvite(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(createInviteSchema)) body: CreateInviteInput,
  ) {
    return this.admin.createInvite(user.id, body);
  }

  /** Stops it working and keeps the record of who it let in. */
  @Post('invites/:id/withdraw')
  withdrawInvite(@Param('id') id: string) {
    return this.admin.revokeInvite(id);
  }

  /** Forgets it. A second, deliberate act, the way deleting a plan is. */
  @Delete('invites/:id')
  deleteInvite(@Param('id') id: string) {
    return this.admin.deleteInvite(id);
  }

  @Get('accounts')
  accounts() {
    return this.admin.listAccounts();
  }

  @Patch('accounts/:id')
  updateAccount(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(updateAccountSchema)) body: UpdateAccountInput,
  ) {
    return this.admin.updateAccount(user.id, id, body);
  }

  @Get('tiers')
  tiers() {
    return this.admin.listTiers();
  }

  @Post('tiers')
  createTier(@Body(new ZodPipe(tierSchema)) body: TierInput) {
    return this.admin.createTier(body);
  }

  @Patch('tiers/:id')
  updateTier(@Param('id') id: string, @Body(new ZodPipe(updateTierSchema)) body: UpdateTierInput) {
    return this.admin.updateTier(id, body);
  }

  /** Its accounts fall back to the default tier. */
  @Delete('tiers/:id')
  deleteTier(@Param('id') id: string) {
    return this.admin.deleteTier(id);
  }
}
