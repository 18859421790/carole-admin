import { BadRequestException, Injectable } from '@nestjs/common';
import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { URL } from 'url';
import { CrawlerRequestDto, CrawlerRegexRuleDto } from '../dto';

type CrawlerResponse = {
  url: string;
  finalUrl: string;
  status: number;
  statusText: string;
  headers: Record<string, any>;
  size: number;
  duration: number;
  contentType: string;
  body?: string;
  extracted?: Record<string, any>;
  redirects: string[];
};

@Injectable()
export class CrawlerService {
  private readonly defaultHeaders = {
    'user-agent':
      'Mozilla/5.0 (compatible; CaroleCrawler/1.0; +https://carole-admin.local)',
    accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,text/plain;q=0.7,*/*;q=0.5',
  };

  async crawl(dto: CrawlerRequestDto): Promise<CrawlerResponse> {
    const start = Date.now();
    const method = dto.method || 'GET';
    const timeout = dto.timeout || 10000;
    const maxBodyLength = dto.maxBodyLength || 50000;
    const redirects: string[] = [];
    let currentUrl = dto.url;
    let response: AxiosResponse<Buffer>;

    for (let i = 0; i < 4; i++) {
      await this.validateUrl(currentUrl);
      response = await this.request(currentUrl, dto, method, timeout);

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.location
      ) {
        currentUrl = new URL(response.headers.location, currentUrl).toString();
        redirects.push(currentUrl);
        continue;
      }

      break;
    }

    const contentType = String(response.headers['content-type'] || '');
    const body = this.decodeBody(response.data, contentType);
    const result: CrawlerResponse = {
      url: dto.url,
      finalUrl: currentUrl,
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
      size: response.data.byteLength,
      duration: Date.now() - start,
      contentType,
      redirects,
    };

    if (dto.includeBody !== false) {
      result.body = body.slice(0, maxBodyLength);
    }

    if (dto.extractCommon !== false || dto.regexRules?.length) {
      result.extracted = {
        ...(dto.extractCommon !== false ? this.extractCommon(body, currentUrl) : {}),
        ...this.extractByRegex(body, dto.regexRules || []),
      };
    }

    return result;
  }

  private async request(
    url: string,
    dto: CrawlerRequestDto,
    method: 'GET' | 'POST',
    timeout: number,
  ) {
    const config: AxiosRequestConfig = {
      url,
      method,
      headers: {
        ...this.defaultHeaders,
        ...(dto.headers || {}),
      },
      timeout,
      responseType: 'arraybuffer',
      maxRedirects: 0,
      maxContentLength: 5 * 1024 * 1024,
      validateStatus: (status) => status < 400,
    };

    if (method === 'POST') {
      config.data = dto.body || '';
    }

    try {
      return await axios.request<Buffer>(config);
    } catch (error) {
      throw new BadRequestException(
        `抓取失败：${error?.response?.status || ''} ${error?.message || '未知错误'}`,
      );
    }
  }

  private async validateUrl(url: string) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch (error) {
      throw new BadRequestException('目标地址格式不正确！');
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('仅支持 http 和 https 地址！');
    }

    if (parsed.username || parsed.password) {
      throw new BadRequestException('目标地址不允许包含用户名或密码！');
    }

    const hostname = parsed.hostname;
    const addresses = isIP(hostname)
      ? [{ address: hostname }]
      : await lookup(hostname, { all: true });

    if (addresses.some((item) => this.isPrivateAddress(item.address))) {
      throw new BadRequestException('目标地址不允许指向内网或本机地址！');
    }
  }

  private isPrivateAddress(address: string) {
    if (address === '::1' || address === '0:0:0:0:0:0:0:1') return true;
    if (address.startsWith('fc') || address.startsWith('fd')) return true;
    if (address.startsWith('fe80:')) return true;

    const parts = address.split('.').map((v) => Number(v));
    if (parts.length !== 4 || parts.some((v) => Number.isNaN(v))) return false;

    const [a, b] = parts;
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }

  private decodeBody(buffer: Buffer, contentType: string) {
    const charset = /charset=([^;]+)/i.exec(contentType)?.[1]?.trim();
    if (charset && !/utf-?8/i.test(charset)) {
      return buffer.toString('latin1');
    }
    return buffer.toString('utf8');
  }

  private extractCommon(html: string, baseUrl: string) {
    const title = this.firstMatch(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const description = this.firstMatch(
      html,
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["'][^>]*>/i,
    );
    const keywords = this.firstMatch(
      html,
      /<meta[^>]+name=["']keywords["'][^>]+content=["']([^"']*)["'][^>]*>/i,
    );
    const links = this.matchAttrs(html, /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi, baseUrl, 50);
    const images = this.matchAttrs(
      html,
      /<img\b[^>]*src=["']([^"']+)["'][^>]*>/gi,
      baseUrl,
      50,
    );

    return {
      title,
      description,
      keywords,
      links,
      images,
    };
  }

  private extractByRegex(html: string, rules: CrawlerRegexRuleDto[]) {
    const result = {};
    for (const [index, rule] of rules.entries()) {
      try {
        const flags = rule.multiple ? 'gi' : 'i';
        const regex = new RegExp(rule.pattern, flags);
        const group = rule.group ?? 1;
        const key = rule.name || `field${index + 1}`;
        if (rule.multiple) {
          result[key] = [...html.matchAll(regex)]
            .map((match) => this.cleanText(match[group] || match[0]))
            .filter(Boolean);
        } else {
          const match = regex.exec(html);
          result[key] = this.cleanText(match?.[group] || match?.[0] || '');
        }
      } catch (error) {
        result[rule.name || `field${index + 1}`] = `正则错误：${error.message}`;
      }
    }
    return result;
  }

  private firstMatch(html: string, pattern: RegExp) {
    return this.cleanText(pattern.exec(html)?.[1] || '');
  }

  private matchAttrs(html: string, pattern: RegExp, baseUrl: string, limit: number) {
    const values = [];
    let match: RegExpExecArray;
    while ((match = pattern.exec(html)) && values.length < limit) {
      try {
        values.push(new URL(match[1], baseUrl).toString());
      } catch (error) {
        values.push(match[1]);
      }
    }
    return [...new Set(values)];
  }

  private cleanText(value: string) {
    return value
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
