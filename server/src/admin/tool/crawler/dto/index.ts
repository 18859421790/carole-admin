import { ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';

export class CrawlerRegexRuleDto {
  @ApiProperty({ description: '字段名称', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ description: '正则表达式' })
  @IsNotEmpty({ message: '正则表达式不能为空' })
  @IsString()
  pattern: string;

  @ApiProperty({ description: '返回分组下标', required: false, default: 1 })
  @IsOptional()
  @IsNumber()
  group?: number;

  @ApiProperty({ description: '是否返回全部匹配', required: false })
  @IsOptional()
  @IsBoolean()
  multiple?: boolean;
}

export class CrawlerRequestDto {
  @ApiProperty({ description: '目标地址' })
  @IsNotEmpty({ message: '目标地址不能为空' })
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
    },
    { message: '请输入 http 或 https 开头的合法地址' },
  )
  url: string;

  @ApiProperty({ description: '请求方式', required: false, default: 'GET' })
  @IsOptional()
  @IsIn(['GET', 'POST'])
  method?: 'GET' | 'POST';

  @ApiProperty({ description: '请求头', required: false })
  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @ApiProperty({ description: '请求体', required: false })
  @IsOptional()
  body?: string | Record<string, any>;

  @ApiProperty({ description: '超时时间（毫秒）', required: false })
  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(30000)
  timeout?: number;

  @ApiProperty({ description: '是否返回响应正文', required: false })
  @IsOptional()
  @IsBoolean()
  includeBody?: boolean;

  @ApiProperty({ description: '正文最大返回字符数', required: false })
  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(200000)
  maxBodyLength?: number;

  @ApiProperty({ description: '是否提取页面常用信息', required: false })
  @IsOptional()
  @IsBoolean()
  extractCommon?: boolean;

  @ApiProperty({ description: '自定义正则提取规则', required: false })
  @IsOptional()
  @IsArray()
  regexRules?: CrawlerRegexRuleDto[];
}
