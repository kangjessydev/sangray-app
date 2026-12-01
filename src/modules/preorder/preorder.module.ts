import { Module } from '@nestjs/common';
import { PreorderController } from './preorder.controller';
import { PreorderService } from './preorder.service';
import { DatabaseModule } from '../../database/database.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [PreorderController],
  providers: [PreorderService],
  exports: [PreorderService],
})
export class PreorderModule {}
