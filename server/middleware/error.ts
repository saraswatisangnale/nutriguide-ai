import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const messages = err.issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`);
    res.status(400).json({
      error: 'Please check your input and try again.',
      details: messages,
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  // Never expose stack traces or raw API secrets to clients
  const safeStatus = (err as { status?: number })?.status || 500;
  const safeToExpose = Boolean((err as { safeToExpose?: boolean })?.safeToExpose);
  console.error('[API Error]', safeStatus, message);

  res.status(safeStatus).json({
    error:
      safeStatus < 500 || safeToExpose
        ? message
        : 'Something went wrong on the server. Please try again in a moment.',
  });
}
