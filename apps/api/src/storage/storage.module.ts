import { Global, Module } from '@nestjs/common';

import { StorageService } from './storage.service.js';

/** Global, like access: plans, attachments and the admin pages all ask it. */
@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
