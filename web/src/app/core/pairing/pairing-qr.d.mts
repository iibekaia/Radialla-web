import type { toDataURL } from 'qrcode';
export function qrCodeApi(module: unknown): { toDataURL: typeof toDataURL };
export function pairingPayload(
  base: string,
  origin: string,
  code: string,
  expiresAt: number,
): string;
