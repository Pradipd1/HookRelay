import { z } from 'zod';

// User types
export const UserRole = z.enum(['user', 'admin']);
export type UserRole = z.infer<typeof UserRole>;

export const UserSchema = z.object({
  id: z.string().cuid(),
  email: z.string().email(),
  passwordHash: z.string(),
  role: UserRole.default('user'),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type User = z.infer<typeof UserSchema>;

export const UserPublicSchema = UserSchema.omit({ passwordHash: true });
export type UserPublic = z.infer<typeof UserPublicSchema>;

// Auth types
export const RegisterInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});
export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const TokenPayloadSchema = z.object({
  sub: z.string().cuid(),
  email: z.string().email(),
  role: UserRole,
  type: z.enum(['access', 'refresh']),
  jti: z.string().uuid(),
});
export type TokenPayload = z.infer<typeof TokenPayloadSchema>;

export const AccessTokenPayloadSchema = TokenPayloadSchema.extend({
  type: z.literal('access'),
});
export type AccessTokenPayload = z.infer<typeof AccessTokenPayloadSchema>;

export const RefreshTokenPayloadSchema = TokenPayloadSchema.extend({
  type: z.literal('refresh'),
});
export type RefreshTokenPayload = z.infer<typeof RefreshTokenPayloadSchema>;

// Endpoint types
export const EndpointSchema = z.object({
  id: z.string().cuid(),
  userId: z.string().cuid(),
  name: z.string().min(1).max(100),
  slug: z.string().min(3).max(64).regex(/^[a-z0-9-]+$/),
  destinationUrl: z.string().url(),
  secretEncrypted: z.string(),
  verifySignature: z.boolean().default(false),
  paused: z.boolean().default(false),
  rateLimit: z.number().int().positive().default(100),
  rateLimitWindowMs: z.number().int().positive().default(60000),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Endpoint = z.infer<typeof EndpointSchema>;

export const CreateEndpointInputSchema = z.object({
  name: z.string().min(1).max(100),
  destinationUrl: z.string().url(),
  verifySignature: z.boolean().default(false),
  rateLimit: z.number().int().positive().max(10000).default(100),
  rateLimitWindowMs: z.number().int().positive().max(3600000).default(60000),
});
export type CreateEndpointInput = z.infer<typeof CreateEndpointInputSchema>;

export const UpdateEndpointInputSchema = CreateEndpointInputSchema.partial().extend({
  paused: z.boolean().optional(),
});
export type UpdateEndpointInput = z.infer<typeof UpdateEndpointInputSchema>;

export const EndpointPublicSchema = EndpointSchema.omit({ secretEncrypted: true });
export type EndpointPublic = z.infer<typeof EndpointPublicSchema>;

// Event types
export const EventStatus = z.enum(['pending', 'delivered', 'retrying', 'dead']);
export type EventStatus = z.infer<typeof EventStatus>;

export const EventSchema = z.object({
  id: z.string().cuid(),
  endpointId: z.string().cuid(),
  headers: z.record(z.string()),
  body: z.string(),
  idempotencyKey: z.string().nullable(),
  status: EventStatus.default('pending'),
  attemptCount: z.number().int().nonnegative().default(0),
  nextRetryAt: z.date().nullable(),
  receivedAt: z.date(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type Event = z.infer<typeof EventSchema>;

export const EventListQuerySchema = z.object({
  endpointId: z.string().cuid().optional(),
  status: EventStatus.optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type EventListQuery = z.infer<typeof EventListQuerySchema>;

// Attempt types
export const AttemptStatus = z.enum(['success', 'failed', 'timeout']);
export type AttemptStatus = z.infer<typeof AttemptStatus>;

export const AttemptSchema = z.object({
  id: z.string().cuid(),
  eventId: z.string().cuid(),
  number: z.number().int().positive(),
  status: AttemptStatus,
  statusCode: z.number().int().nullable(),
  responseSnippet: z.string().nullable(),
  error: z.string().nullable(),
  durationMs: z.number().int().nonnegative(),
  createdAt: z.date(),
});
export type Attempt = z.infer<typeof AttemptSchema>;

// Stats types
export const StatsSchema = z.object({
  totalEvents: z.number().int().nonnegative(),
  deliveredEvents: z.number().int().nonnegative(),
  pendingEvents: z.number().int().nonnegative(),
  deadEvents: z.number().int().nonnegative(),
  successRate: z.number(),
  avgLatencyMs: z.number(),
  p95LatencyMs: z.number(),
});
export type Stats = z.infer<typeof StatsSchema>;

export const TimeSeriesPointSchema = z.object({
  timestamp: z.date(),
  value: z.number(),
});
export type TimeSeriesPoint = z.infer<typeof TimeSeriesPointSchema>;

export const ChartDataSchema = z.object({
  volume: z.array(TimeSeriesPointSchema),
  successRate: z.array(TimeSeriesPointSchema),
  latencyMedian: z.array(TimeSeriesPointSchema),
  latencyP95: z.array(TimeSeriesPointSchema),
});
export type ChartData = z.infer<typeof ChartDataSchema>;

// WebSocket events
export const WSEventType = z.enum([
  'event:created',
  'event:updated',
  'event:deleted',
  'attempt:created',
  'stats:updated',
]);
export type WSEventType = z.infer<typeof WSEventType>;

export const WSEventSchema = z.object({
  type: WSEventType,
  payload: z.unknown(),
  timestamp: z.date(),
});
export type WSEvent = z.infer<typeof WSEventSchema>;

// Ingest types
export const IngestEventSchema = z.object({
  headers: z.record(z.string()),
  body: z.string(),
  idempotencyKey: z.string().optional(),
  signature: z.string().optional(),
  timestamp: z.string().optional(),
});
export type IngestEvent = z.infer<typeof IngestEventSchema>;

// Pagination
export const PaginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    meta: z.object({
      page: z.number().int().positive(),
      limit: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    }),
  });
export type PaginatedResponse<T> = z.infer<ReturnType<typeof PaginatedResponseSchema<z.ZodTypeAny>> & { data: T[] }>;

// Error types
export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;