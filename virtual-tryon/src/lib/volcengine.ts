import axios, { AxiosError } from 'axios';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';

const API_BASE = 'https://ark.cn-beijing.volces.com/api/v3';
const MODEL = 'doubao-seedream-5-0-260128';

interface GenerationOptions {
  images: string[];
  prompt: string;
  size?: string;
  watermark?: boolean;
}

interface GenerationResult {
  success: true;
  imageUrl: string;
  size: string;
  created: number;
}

interface GenerationError {
  success: false;
  error: string;
  message: string;
  statusCode?: number;
}

type GenerationResponse = GenerationResult | GenerationError;

function log(level: 'info' | 'error' | 'warn', message: string, data?: Record<string, unknown>) {
  const timestamp = new Date().toISOString();
  const logEntry = {
    timestamp,
    level,
    message,
    ...data
  };

  if (process.env.NODE_ENV === 'development') {
    console[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'info'](
      `[${timestamp}] [${level.toUpperCase()}] ${message}`,
      data ? JSON.stringify(data, null, 2) : ''
    );
  }

  const logDir = path.join(process.cwd(), 'logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'volcengine.log');
  writeFileSync(logFile, JSON.stringify(logEntry) + '\n', { flag: 'a' });
}

export class VolcEngineService {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateImage(options: GenerationOptions): Promise<GenerationResponse> {
    const { images, prompt, size = '2K', watermark = false } = options;

    log('info', '开始调用火山引擎图片生成API', {
      model: MODEL,
      imageCount: images.length,
      prompt: prompt.substring(0, 50) + '...',
      size,
      watermark
    });

    const startTime = Date.now();

    try {
      const response = await axios.post(
        `${API_BASE}/images/generations`,
        {
          model: MODEL,
          prompt,
          image: images,
          sequential_image_generation: 'disabled',
          response_format: 'url',
          size,
          stream: false,
          watermark
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`
          },
          timeout: 120000
        }
      );

      const duration = Date.now() - startTime;

      log('info', '火山引擎API调用成功', {
        duration,
        created: response.data.created,
        generatedImages: response.data.usage?.generated_images
      });

      if (response.data?.data?.length > 0) {
        return {
          success: true,
          imageUrl: response.data.data[0].url,
          size: response.data.data[0].size || size,
          created: response.data.created
        };
      }

      log('error', '火山引擎API返回数据格式异常', { responseData: response.data });
      return {
        success: false,
        error: 'INVALID_RESPONSE',
        message: '图片生成失败，未返回有效结果'
      };
    } catch (err) {
      const duration = Date.now() - startTime;
      const axiosError = err as AxiosError<{ error?: { code?: string; message?: string }; message?: string }>;

      let errorType = 'UNKNOWN';
      let errorMessage = '图片生成失败，请稍后重试';
      let statusCode: number | undefined;

      if (axiosError.response) {
        statusCode = axiosError.response.status;

        if (statusCode === 401) {
          errorType = 'AUTH_ERROR';
          errorMessage = 'API 认证失败，请检查 API Key 是否有效';
          log('error', '火山引擎API认证失败', {
            duration,
            statusCode,
            errorCode: axiosError.response.data?.error?.code
          });
        } else if (statusCode === 429) {
          errorType = 'RATE_LIMIT';
          errorMessage = '请求过于频繁，请稍后重试';
          log('warn', '火山引擎API限流', {
            duration,
            statusCode,
            retryAfter: axiosError.response.headers['retry-after']
          });
        } else if (statusCode === 400) {
          errorType = 'BAD_REQUEST';
          errorMessage = axiosError.response.data?.error?.message || '请求参数错误';
          log('error', '火山引擎API请求参数错误', {
            duration,
            statusCode,
            errorMessage: axiosError.response.data?.error?.message
          });
        } else {
          errorType = 'API_ERROR';
          errorMessage = axiosError.response.data?.error?.message || '图片生成失败';
          log('error', '火山引擎API调用失败', {
            duration,
            statusCode,
            errorMessage: axiosError.response.data?.error?.message
          });
        }
      } else if (axiosError.code === 'ECONNABORTED') {
        errorType = 'TIMEOUT';
        errorMessage = '图片生成超时，请稍后重试';
        log('error', '火山引擎API调用超时', { duration });
      } else if (axiosError.code === 'ENOTFOUND' || axiosError.code === 'ECONNREFUSED') {
        errorType = 'NETWORK_ERROR';
        errorMessage = '网络连接失败，请检查网络';
        log('error', '网络连接失败', {
          duration,
          code: axiosError.code
        });
      } else {
        log('error', '火山引擎API调用异常', {
          duration,
          error: axiosError.message,
          code: axiosError.code
        });
      }

      return {
        success: false,
        error: errorType,
        message: errorMessage,
        statusCode
      };
    }
  }
}

export function extractBase64(dataUri: string): string {
  return dataUri.replace(/^data:image\/\w+;base64,/, '');
}

export function dataUriToUrl(dataUri: string): string {
  return dataUri;
}
