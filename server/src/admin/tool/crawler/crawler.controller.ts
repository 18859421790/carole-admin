import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorator/require-premission.decorator';
import Result from '@/common/result/Result';
import { CrawlerRequestDto } from './dto';
import { CrawlerService } from './service/crawler.service';

@ApiTags('通用爬虫')
@ApiBearerAuth()
@Controller('tool/crawler')
export class CrawlerController {
  constructor(private crawlerService: CrawlerService) {}

  @ApiOperation({ summary: '执行通用爬虫抓取' })
  @ApiBody({ type: CrawlerRequestDto })
  @ApiResponse({ type: Result<any> })
  @RequirePermission('tool:crawler:query')
  @Post('/run')
  async run(@Body() dto: CrawlerRequestDto) {
    return Result.ok(await this.crawlerService.crawl(dto));
  }
}
