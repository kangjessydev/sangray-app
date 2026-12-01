import { Controller, Get, Module, Query, UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/http.common';
import { DatabaseModule } from '../../database/database.module';
import { AdminAuthGuard, AuthModule, Roles, RolesGuard } from '../auth/auth.module';
import {
  AnalyticsOverviewQueryDto,
  analyticsOverviewQuerySchema,
} from './analytics.dto';
import { AnalyticsService } from './analytics.service';

@Controller('admin/analytics')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles('owner', 'manager', 'staff')
export class AdminAnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  getOverview(
    @Query(new ZodValidationPipe(analyticsOverviewQuerySchema))
    query: AnalyticsOverviewQueryDto,
  ) {
    return this.analyticsService.getOverview(query.range);
  }
}

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AdminAnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
