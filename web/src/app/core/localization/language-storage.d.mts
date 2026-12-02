type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
export const LANGUAGE_KEY: string;
export const DISPLAYED_LANGUAGE_KEY: string;
export function writeDisplayedLanguage(language: string, storage?: StorageProvider): boolean;
