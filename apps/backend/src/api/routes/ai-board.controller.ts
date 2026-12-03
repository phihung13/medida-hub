import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Organization, User } from '@prisma/client';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { AiBoardService } from '@gitroom/nestjs-libraries/database/prisma/ai-board/ai-board.service';
import {
  AiBoardConfigDto,
  AiCommentDto,
  AiProjectDto,
} from '@gitroom/nestjs-libraries/dtos/ai-board/ai-board.dto';

@ApiTags('AI Board')
@Controller('/ai-board')
export class AiBoardController {
  constructor(private _aiBoardService: AiBoardService) {}

  @Get('/config')
  getConfig(@GetOrgFromRequest() org: Organization) {
    return this._aiBoardService.getConfig(org.id);
  }

  @Put('/config')
  saveConfig(@GetOrgFromRequest() org: Organization, @Body() body: AiBoardConfigDto) {
    return this._aiBoardService.saveConfig(org.id, body);
  }

  @Get('/projects')
  listProjects(@GetOrgFromRequest() org: Organization) {
    return this._aiBoardService.listProjects(org.id);
  }

  @Post('/projects')
  createProject(@GetOrgFromRequest() org: Organization, @Body() body: AiProjectDto) {
    return this._aiBoardService.saveProject(org.id, null, body);
  }

  @Post('/seed')
  seed(@GetOrgFromRequest() org: Organization) {
    return this._aiBoardService.seed(org.id);
  }

  @Get('/seed-comments')
  pendingSeedComments(@GetOrgFromRequest() org: Organization) {
    return this._aiBoardService.seedComments(org.id, true);
  }

  @Post('/seed-comments')
  seedComments(@GetOrgFromRequest() org: Organization) {
    return this._aiBoardService.seedComments(org.id);
  }

  @Patch('/projects/:id')
  updateProject(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string,
    @Body() body: AiProjectDto
  ) {
    return this._aiBoardService.saveProject(org.id, id, body);
  }

  @Delete('/projects/:id')
  deleteProject(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._aiBoardService.deleteProject(org.id, id);
  }

  @Get('/projects/:id/comments')
  listComments(@GetOrgFromRequest() org: Organization, @Param('id') id: string) {
    return this._aiBoardService.listComments(org.id, id);
  }

  @Post('/projects/:id/comments')
  addComment(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Param('id') id: string,
    @Body() body: AiCommentDto
  ) {
    return this._aiBoardService.addComment(
      org.id,
      id,
      user.id,
      user.name || user.email.split('@')[0],
      body.content
    );
  }

  @Delete('/comments/:id')
  deleteComment(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Param('id') id: string
  ) {
    return this._aiBoardService.deleteComment(org.id, id, user.id);
  }
}
