export const TICKET_SECONDS: number;
export const HEARTBEAT_MS: number;
export const LIVE_EXPIRY_MS: number;
export const STATUS_HEADER: string;
export const STATUS_MAX_SKEW_MS: number;
export const STATUS_PATH: string;
export const DEVELOPMENT_SECRET: string;
export function validSecret(secret: unknown): secret is string;
export function createTicket(secret: string, radioId: string, now?: number): string;
export function readTicket(secret: string, ticket: unknown, now?: number): { radioId: string } | null;
export function createStatus(
  secret: string,
  live: string[],
  now?: number,
): { body: string; signature: string };
export function readStatus(
  secret: string,
  body: unknown,
  signature: unknown,
  now?: number,
): { live: string[]; at: number } | null;
