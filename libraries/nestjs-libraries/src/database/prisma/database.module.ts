import { Global, Module } from '@nestjs/common';
import { PrismaRepository, PrismaService, PrismaTransaction } from './prisma.service';
import { OrganizationRepository } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.repository';
import { OrganizationService } from '@gitroom/nestjs-libraries/database/prisma/organizations/organization.service';
import { UsersService } from '@gitroom/nestjs-libraries/database/prisma/users/users.service';
import { UsersRepository } from '@gitroom/nestjs-libraries/database/prisma/users/users.repository';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { SubscriptionRepository } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.repository';
import { NotificationService } from '@gitroom/nestjs-libraries/database/prisma/notifications/notification.service';
import { IntegrationService } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.service';
import { IntegrationRepository } from '@gitroom/nestjs-libraries/database/prisma/integrations/integration.repository';
import { PostsService } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.service';
import { PostsRepository } from '@gitroom/nestjs-libraries/database/prisma/posts/posts.repository';
import { DraftExpiryService } from '@gitroom/nestjs-libraries/database/prisma/posts/draft-expiry.service';
import { IntegrationManager } from '@gitroom/nestjs-libraries/integrations/integration.manager';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { MediaRepository } from '@gitroom/nestjs-libraries/database/prisma/media/media.repository';
import { NotificationsRepository } from '@gitroom/nestjs-libraries/database/prisma/notifications/notifications.repository';
import { EmailService } from '@gitroom/nestjs-libraries/services/email.service';
import { StripeService } from '@gitroom/nestjs-libraries/services/stripe.service';
import { ExtractContentService } from '@gitroom/nestjs-libraries/openai/extract.content.service';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';
import { GeminiService } from '@gitroom/nestjs-libraries/openai/gemini.service';
import { AgenciesService } from '@gitroom/nestjs-libraries/database/prisma/agencies/agencies.service';
import { AgenciesRepository } from '@gitroom/nestjs-libraries/database/prisma/agencies/agencies.repository';
import { TrackService } from '@gitroom/nestjs-libraries/track/track.service';
import { ShortLinkService } from '@gitroom/nestjs-libraries/short-linking/short.link.service';
import { WebhooksRepository } from '@gitroom/nestjs-libraries/database/prisma/webhooks/webhooks.repository';
import { WebhooksService } from '@gitroom/nestjs-libraries/database/prisma/webhooks/webhooks.service';
import { ShareStatsRepository } from '@gitroom/nestjs-libraries/database/prisma/share-stats/share-stats.repository';
import { ShareStatsService } from '@gitroom/nestjs-libraries/database/prisma/share-stats/share-stats.service';
import { ShareReportRepository } from '@gitroom/nestjs-libraries/database/prisma/share-stats/share-report.repository';
import { ShareReportService } from '@gitroom/nestjs-libraries/database/prisma/share-stats/share-report.service';
import { ShareMetricsCollector } from '@gitroom/nestjs-libraries/database/prisma/share-stats/share-metrics.collector';
import { SignatureRepository } from '@gitroom/nestjs-libraries/database/prisma/signatures/signature.repository';
import { SignatureService } from '@gitroom/nestjs-libraries/database/prisma/signatures/signature.service';
import { AiCreditRepository } from '@gitroom/nestjs-libraries/database/prisma/ai-credits/ai.credit.repository';
import { AiCreditService } from '@gitroom/nestjs-libraries/database/prisma/ai-credits/ai.credit.service';
import { ViralRepository } from '@gitroom/nestjs-libraries/database/prisma/viral/viral.repository';
import { ViralService } from '@gitroom/nestjs-libraries/database/prisma/viral/viral.service';
import { ViralGroupRepository } from '@gitroom/nestjs-libraries/database/prisma/viral/viral-group.repository';
import { ViralGroupService } from '@gitroom/nestjs-libraries/database/prisma/viral/viral-group.service';
import { StreakRepository } from '@gitroom/nestjs-libraries/database/prisma/streak/streak.repository';
import { StreakService } from '@gitroom/nestjs-libraries/database/prisma/streak/streak.service';
import { AutopostRepository } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.repository';
import { AutopostService } from '@gitroom/nestjs-libraries/database/prisma/autopost/autopost.service';
import { SetsService } from '@gitroom/nestjs-libraries/database/prisma/sets/sets.service';
import { SetsRepository } from '@gitroom/nestjs-libraries/database/prisma/sets/sets.repository';
import { MediaBoardService } from '@gitroom/nestjs-libraries/database/prisma/media-board/media-board.service';
import { MediaBoardRepository } from '@gitroom/nestjs-libraries/database/prisma/media-board/media-board.repository';
import { AiBoardService } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.service';
import { AiBoardRepository } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.repository';
import { ThirdPartyRepository } from '@gitroom/nestjs-libraries/database/prisma/third-party/third-party.repository';
import { ThirdPartyService } from '@gitroom/nestjs-libraries/database/prisma/third-party/third-party.service';
import { VideoManager } from '@gitroom/nestjs-libraries/videos/video.manager';
import { FalService } from '@gitroom/nestjs-libraries/openai/fal.service';
import { RefreshIntegrationService } from '@gitroom/nestjs-libraries/integrations/refresh.integration.service';
import { OAuthRepository } from '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.repository';
import { OAuthService } from '@gitroom/nestjs-libraries/database/prisma/oauth/oauth.service';
import { AnnouncementsRepository } from '@gitroom/nestjs-libraries/database/prisma/announcements/announcements.repository';
import { AnnouncementsService } from '@gitroom/nestjs-libraries/database/prisma/announcements/announcements.service';
import { UsageRepository } from '@gitroom/nestjs-libraries/database/prisma/usage/usage.repository';
import { UsageService } from '@gitroom/nestjs-libraries/database/prisma/usage/usage.service';
import { McpKeyRepository } from '@gitroom/nestjs-libraries/database/prisma/mcp-keys/mcp-key.repository';
import { McpKeyService } from '@gitroom/nestjs-libraries/database/prisma/mcp-keys/mcp-key.service';
import { ContentStatsRepository } from '@gitroom/nestjs-libraries/database/prisma/usage/content-stats.repository';
import { ErrorsRepository } from '@gitroom/nestjs-libraries/database/prisma/errors/errors.repository';
import { ErrorsService } from '@gitroom/nestjs-libraries/database/prisma/errors/errors.service';
import { AdminStatsRepository } from '@gitroom/nestjs-libraries/database/prisma/admin-stats/admin-stats.repository';
import { AdminStatsService } from '@gitroom/nestjs-libraries/database/prisma/admin-stats/admin-stats.service';
import { ExternalPostRepository } from '@gitroom/nestjs-libraries/database/prisma/content/external-post.repository';
import { ContentSyncService } from '@gitroom/nestjs-libraries/database/prisma/content/content-sync.service';
import { BulkImportService } from '@gitroom/nestjs-libraries/database/prisma/content/bulk-import.service';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [
    PrismaService,
    PrismaRepository,
    PrismaTransaction,
    UsersService,
    UsersRepository,
    OrganizationService,
    OrganizationRepository,
    SubscriptionService,
    SubscriptionRepository,
    NotificationService,
    NotificationsRepository,
    WebhooksRepository,
    WebhooksService,
    ShareStatsRepository,
    ShareStatsService,
    ShareReportRepository,
    ShareReportService,
    ShareMetricsCollector,
    IntegrationService,
    IntegrationRepository,
    PostsService,
    PostsRepository,
    DraftExpiryService,
    StripeService,
    SignatureRepository,
    AutopostRepository,
    AutopostService,
    ExternalPostRepository,
    ContentSyncService,
    BulkImportService,
    SignatureService,
    AiCreditRepository,
    AiCreditService,
    ViralRepository,
    ViralService,
    ViralGroupRepository,
    ViralGroupService,
    StreakRepository,
    StreakService,
    MediaService,
    MediaRepository,
    AgenciesService,
    AgenciesRepository,
    IntegrationManager,
    RefreshIntegrationService,
    ExtractContentService,
    OpenaiService,
    GeminiService,
    FalService,
    EmailService,
    TrackService,
    ShortLinkService,
    SetsService,
    SetsRepository,
    MediaBoardService,
    MediaBoardRepository,
    AiBoardService,
    AiBoardRepository,
    ThirdPartyRepository,
    ThirdPartyService,
    OAuthRepository,
    OAuthService,
    VideoManager,
    AnnouncementsRepository,
    AnnouncementsService,
    UsageRepository,
    ContentStatsRepository,
    UsageService,
    McpKeyRepository,
    McpKeyService,
    ErrorsRepository,
    ErrorsService,
    AdminStatsRepository,
    AdminStatsService,
  ],
  get exports() {
    return this.providers;
  },
})
export class DatabaseModule {}
