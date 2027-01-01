import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

export class ApiError extends Error {
  constructor(
    public code: string,
    public message: string,
    public statusCode: number = 400,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static badRequest(message: string, details?: Record<string, unknown>) {
    return new ApiError('BAD_REQUEST', message, 400, details);
  }

  static unauthorized(message: string = 'Unauthorized') {
    return new ApiError('UNAUTHORIZED', message, 401);
  }

  static forbidden(message: string = 'Forbidden') {
    return new ApiError('FORBIDDEN', message, 403);
  }

  static notFound(message: string = 'Not found') {
    return new ApiError('NOT_FOUND', message, 404);
  }

  static conflict(message: string, details?: Record<string, unknown>) {
    return new ApiError('CONFLICT', message, 409, details);
  }

  static tooManyRequests(message: string = 'Too many requests') {
    return new ApiError('RATE_LIMITED', message, 429);
  }

  static internal(message: string = 'Internal server error') {
    return new ApiError('INTERNAL_ERROR', message, 500);
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  console.error(`[${req.id}] Error:`, err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Invalid request data',
      details: err.flatten().fieldErrors,
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err instanceof PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[]) || [];
      return res.status(409).json({
        code: 'CONFLICT',
        message: `A record with this ${target.join(', ')} already exists`,
        details: { fields: target },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        code: 'NOT_FOUND',
        message: 'Record not found',
      });
    }
  }

  return res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  });
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.path} not found`,
  });
}