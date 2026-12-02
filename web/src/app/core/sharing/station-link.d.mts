export function stationIdFromLink(href: string): string | null;
export function stationSlug(name: string | null | undefined): string;
export function stationLink(href: string, id: string, name?: string | null): string;
export function linkWithoutStation(href: string): string;
export function stationPreviewLink(
  serverBase: string | null | undefined,
  language: string | null,
  id: string,
  name: string | null | undefined,
  pageHref: string,
): string | null;
export function facebookShareLink(url: string): string;
export function xShareLink(url: string, text?: string | null): string;
export function copyStationLink(
  url: string,
  browser?: Pick<Navigator, 'clipboard'>,
): Promise<'copied' | 'manual'>;
export function shareStationLink(
  url: string,
  title: string,
  browser?: Pick<Navigator, 'share' | 'clipboard'>,
): Promise<'shared' | 'cancelled' | 'copied' | 'manual'>;
