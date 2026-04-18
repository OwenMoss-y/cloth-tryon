import { writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';

async function logRating(ratingData: Record<string, unknown>) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    type: 'rating',
    ...ratingData
  };

  const logDir = path.join(process.cwd(), 'logs');
  if (!existsSync(logDir)) {
    mkdirSync(logDir, { recursive: true });
  }

  const logFile = path.join(logDir, 'ratings.log');
  writeFileSync(logFile, JSON.stringify(logEntry) + '\n', { flag: 'a' });
}

export async function POST(request: Request) {
  try {
    const { requestId, rating } = await request.json();

    if (!requestId || rating === undefined) {
      return Response.json({
        success: false,
        error: 'MISSING_PARAMS',
        message: '缺少请求ID或评分'
      }, { status: 400 });
    }

    if (rating < 1 || rating > 5) {
      return Response.json({
        success: false,
        error: 'INVALID_RATING',
        message: '评分需在 1-5 之间'
      }, { status: 400 });
    }

    await logRating({ requestId, rating });

    return Response.json({ success: true });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Rating log error:', errorMessage);
    return Response.json({
      success: false,
      error: 'LOG_ERROR',
      message: '评分记录失败'
    }, { status: 500 });
  }
}
