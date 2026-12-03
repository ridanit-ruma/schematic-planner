import { Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';

const SWEEP_EVERY_MS = 60 * 60_000;

@Module({
  controllers: [AttachmentsController],
  providers: [AttachmentsService],
  exports: [AttachmentsService],
})
export class AttachmentsModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AttachmentsModule.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly attachments: AttachmentsService) {}

  /**
   * Destroying a plan — alone, with its project, by emptying the trash or with
   * its workspace — removes its attachment rows by cascade, which frees the
   * account's storage at once. The bytes on disk are freed here, for all of
   * those paths, rather than by each of them.
   */
  onModuleInit(): void {
    const sweep = () => {
      this.attachments
        .sweep()
        .then((removed) => {
          if (removed > 0) this.logger.log(`removed ${removed} orphaned attachment file(s)`);
        })
        .catch((error: unknown) => this.logger.warn(`attachment sweep failed: ${String(error)}`));
    };
    sweep();
    this.timer = setInterval(sweep, SWEEP_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }
}
