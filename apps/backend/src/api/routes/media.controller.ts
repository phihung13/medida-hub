import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  UsePipes,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { Organization } from '@prisma/client';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { ApiTags } from '@nestjs/swagger';
import handleR2Upload from '@gitroom/nestjs-libraries/upload/r2.uploader';
import { FileInterceptor } from '@nestjs/platform-express';
import { CustomFileValidationPipe } from '@gitroom/nestjs-libraries/upload/custom.upload.validation';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { DOC_MAX_BYTES, saveDocFile } from '@gitroom/nestjs-libraries/upload/doc.upload';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { SaveMediaInformationDto } from '@gitroom/nestjs-libraries/dtos/media/save.media.information.dto';
import { GenerateAiCaptionDto } from '@gitroom/nestjs-libraries/dtos/media/generate.ai.caption.dto';
import { VideoDto } from '@gitroom/nestjs-libraries/dtos/videos/video.dto';
import { VideoFunctionDto } from '@gitroom/nestjs-libraries/dtos/videos/video.function.dto';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { HttpException } from '@nestjs/common';
import { User } from '@prisma/client';
import {
  assertFotoOwlUrl,
  fotoOwlConnect,
  fotoOwlDisconnect,
  fotoOwlEvents,
  fotoOwlPhotos,
  fotoOwlStatus,
} from '@gitroom/nestjs-libraries/fotoowl/fotoowl.client';

@ApiTags('Media')
@Controller('/media')
export class MediaController {
  private storage = UploadFactory.createStorage();
  constructor(
    private _mediaService: MediaService,
    private _subscriptionService: SubscriptionService
  ) {}

  // ==== Foto Owl: chọn ảnh từ tài khoản Foto Owl → nhập vào thư viện ====
  // Khai báo TRƯỚC @Delete('/:id') / @Post('/:endpoint') catch-all.
  @Get('/fotoowl/status')
  fotoOwlStatus() {
    return fotoOwlStatus();
  }

  @Post('/fotoowl/connect')
  fotoOwlConnect(
    @GetUserFromRequest() user: User,
    @Body() body: { refreshToken: string; apiKey?: string }
  ) {
    if (!user?.isSuperAdmin) {
      throw new HttpException('Chỉ quản trị hệ thống mới kết nối Foto Owl.', 403);
    }
    return fotoOwlConnect(body?.refreshToken, body?.apiKey);
  }

  @Post('/fotoowl/disconnect')
  fotoOwlDisconnect(@GetUserFromRequest() user: User) {
    if (!user?.isSuperAdmin) {
      throw new HttpException('Chỉ quản trị hệ thống mới ngắt Foto Owl.', 403);
    }
    return fotoOwlDisconnect();
  }

  @Get('/fotoowl/events')
  fotoOwlEvents(@Query('search') search: string, @Query('page') page: string) {
    return fotoOwlEvents(search || '', Number(page) || 0);
  }

  @Get('/fotoowl/photos')
  fotoOwlPhotos(
    @Query('eventId') eventId: string,
    @Query('search') search: string,
    @Query('page') page: string,
    @Query('asc') asc: string
  ) {
    return fotoOwlPhotos(eventId, search || '', Number(page) || 0, asc === '1');
  }

  @Post('/fotoowl/import')
  async fotoOwlImport(
    @GetOrgFromRequest() org: Organization,
    @Body() body: { urls: string[] }
  ) {
    const urls = (body?.urls || []).slice(0, 30).map(assertFotoOwlUrl);
    const out: { id: string; path: string; name: string }[] = [];
    const failed: string[] = [];
    for (const u of urls) {
      try {
        out.push(await this._mediaService.downloadFromUrl(org.id, u));
      } catch {
        failed.push(u);
      }
    }
    return { media: out, failed: failed.length };
  }

  @Delete('/:id')
  deleteMedia(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._mediaService.deleteMedia(org.id, id);
  }

  @Post('/generate-video')
  generateVideo(
    @GetOrgFromRequest() org: Organization,
    @Body() body: VideoDto
  ) {
    console.log('hello');
    return this._mediaService.generateVideo(org, body);
  }

  @Post('/generate-image')
  async generateImage(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @Body('prompt') prompt: string,
    isPicturePrompt = false
  ) {
    const total = await this._subscriptionService.checkCredits(org);
    if (process.env.STRIPE_PUBLISHABLE_KEY && total.credits <= 0) {
      return false;
    }

    return {
      output:
        'data:image/png;base64,' +
        (await this._mediaService.generateImage(prompt, org, isPicturePrompt)),
    };
  }

  @Post('/generate-image-with-prompt')
  async generateImageFromText(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @Body('prompt') prompt: string
  ) {
    const image = await this.generateImage(org, req, prompt, true);
    if (!image) {
      return false;
    }

    const file = await this.storage.uploadSimple(image.output);

    return this._mediaService.saveFile(org.id, file.split('/').pop(), file);
  }

  @Post('/upload-server')
  @UseInterceptors(FileInterceptor('file'))
  @UsePipes(new CustomFileValidationPipe())
  async uploadServer(
    @GetOrgFromRequest() org: Organization,
    @UploadedFile() file: Express.Multer.File
  ) {
    const originalName = file?.originalname || '';
    const uploadedFile = await this.storage.uploadFile(file);
    return this._mediaService.saveFile(
      org.id,
      uploadedFile.originalname,
      uploadedFile.path,
      originalName
    );
  }

  @Post('/save-media')
  async saveMedia(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @Body('name') name: string,
    @Body('originalName') originalName: string
  ) {
    if (!name) {
      return false;
    }
    return this._mediaService.saveFile(
      org.id,
      name,
      process.env.CLOUDFLARE_BUCKET_URL + '/' + name,
      originalName || undefined
    );
  }

  @Post('/information')
  saveMediaInformation(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SaveMediaInformationDto
  ) {
    return this._mediaService.saveMediaInformation(org.id, body);
  }

  // Dán link (Google Drive / URL công khai) ở màn soạn bài → tải file về thư
  // viện media, trả về media record để gắn làm media chính của bài (video
  // YouTube). Phải khai báo TRƯỚC @Post('/:endpoint') catch-all bên dưới.
  @Post('/upload-from-url')
  uploadFromUrl(
    @GetOrgFromRequest() org: Organization,
    @Body('url') url: string
  ) {
    return this._mediaService.downloadFromUrl(org.id, url);
  }

  // Nút "bút phép thuật" composer: AI đọc ảnh → caption bài + caption từng ảnh.
  // Phải khai báo TRƯỚC @Post('/:endpoint') catch-all bên dưới.
  @Post('/ai-caption')
  generateAiCaption(
    @GetOrgFromRequest() org: Organization,
    @Body() body: GenerateAiCaptionDto
  ) {
    return this._mediaService.generateAiCaptions(org, body);
  }

  // YouTube: AI xem video (khung hình qua ChatGPT / video native qua Gemini) →
  // viết tiêu đề + mô tả.
  @Post('/youtube-ai-content')
  youtubeAiContent(
    @GetOrgFromRequest() org: Organization,
    @Body()
    body: {
      engine?: 'chatgpt' | 'gemini';
      context?: string;
      frames?: string[];
      videoPath?: string;
    }
  ) {
    return this._mediaService.generateYoutubeContent(org, body);
  }

  // YouTube: AI tạo thumbnail 16:9 (Gemini nano banana / OpenAI) → lưu media.
  @Post('/youtube-thumbnail')
  youtubeThumbnail(
    @GetOrgFromRequest() org: Organization,
    @Body() body: { engine?: 'gemini' | 'openai'; prompt?: string }
  ) {
    return this._mediaService.generateYoutubeThumbnail(org, body);
  }

  // Tải file tài liệu (PRD…) khi không có link. Không tạo bản ghi thư viện media.
  @Post('/upload-doc')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: DOC_MAX_BYTES } }))
  async uploadDoc(@UploadedFile('file') file: Express.Multer.File) {
    return { path: saveDocFile(file) };
  }

  @Post('/upload-simple')
  @UseInterceptors(FileInterceptor('file'))
  @UsePipes(new CustomFileValidationPipe())
  async uploadSimple(
    @GetOrgFromRequest() org: Organization,
    @UploadedFile('file') file: Express.Multer.File,
    @Body('preventSave') preventSave: string = 'false'
  ) {
    const originalName = file.originalname;
    const getFile = await this.storage.uploadFile(file);

    if (preventSave === 'true') {
      const { path } = getFile;
      return { path };
    }

    return this._mediaService.saveFile(
      org.id,
      getFile.originalname,
      getFile.path,
      originalName
    );
  }

  @Post('/:endpoint')
  async uploadFile(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @Res() res: Response,
    @Param('endpoint') endpoint: string
  ) {
    const upload = await handleR2Upload(endpoint, req, res);
    if (endpoint !== 'complete-multipart-upload') {
      return upload;
    }

    // @ts-ignore
    const name = upload.Location.split('/').pop();
    const originalName = req.body?.file?.name;

    const saveFile = await this._mediaService.saveFile(
      org.id,
      name,
      // @ts-ignore
      upload.Location,
      originalName || undefined
    );

    res.status(200).json({ ...upload, saved: saveFile });
  }

  @Get('/')
  getMedia(
    @GetOrgFromRequest() org: Organization,
    @Query('page') page: number,
    @Query('search') search?: string
  ) {
    return this._mediaService.getMedia(org.id, page, search);
  }

  @Get('/video-options')
  getVideos() {
    return this._mediaService.getVideoOptions();
  }

  @Post('/video/function')
  videoFunction(
    @Body() body: VideoFunctionDto
  ) {
    return this._mediaService.videoFunction(body.identifier, body.functionName, body.params);
  }

  @Get('/generate-video/:type/allowed')
  generateVideoAllowed(
    @GetOrgFromRequest() org: Organization,
    @Param('type') type: string
  ) {
    return this._mediaService.generateVideoAllowed(org, type);
  }
}
