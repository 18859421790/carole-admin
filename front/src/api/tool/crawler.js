import request from '@/utils/request'

// 执行通用爬虫抓取
export function runCrawler(data) {
  return request({
    url: '/tool/crawler/run',
    method: 'post',
    data
  })
}
