// Reusable client-side file upload validator for Grow India NGO public forms (BUG-003).
// Enforces non-empty files, 5 MB default cap, allowed MIME types, and matching extensions.

export type UploadLang = 'en' | 'hi';

export interface UploadValidationOptions {
  maxBytes?: number;
  allowedMimeTypes?: string[];
  allowedExtensions?: string[];
  lang?: UploadLang;
}

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

export const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const DEFAULT_ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

function getExtension(filename: string): string {
  const trimmed = filename.trim().toLowerCase();
  const dot = trimmed.lastIndexOf('.');
  return dot >= 0 ? trimmed.slice(dot) : '';
}

export function validateUploadFile(
  file: File | null | undefined,
  options: UploadValidationOptions = {},
): UploadValidationResult {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const allowedMimes = options.allowedMimeTypes ?? DEFAULT_ALLOWED_MIME_TYPES;
  const allowedExts = options.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
  const isHi = options.lang === 'hi';
  const maxMbLabel = (maxBytes / (1024 * 1024)).toFixed(maxBytes % (1024 * 1024) === 0 ? 0 : 1);

  if (!file) {
    return {
      valid: false,
      error: isHi ? 'कृपया अपलोड करने के लिए एक फ़ाइल चुनें।' : 'Please select a file to upload.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: isHi
        ? `"${file.name}" खाली फ़ाइल है (0 KB)। कृपया एक मान्य दस्तावेज़ अपलोड करें।`
        : `"${file.name}" is an empty file (0 KB). Please upload a valid document.`,
    };
  }

  if (file.size > maxBytes) {
    const actualMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: isHi
        ? `"${file.name}" का आकार ${actualMb} MB है। अधिकतम अनुमत आकार ${maxMbLabel} MB है।`
        : `"${file.name}" is ${actualMb} MB. Maximum allowed size is ${maxMbLabel} MB.`,
    };
  }

  const ext = getExtension(file.name);
  const mime = (file.type || '').trim().toLowerCase();

  const extAllowed = allowedExts.length === 0 || (ext !== '' && allowedExts.includes(ext));
  const mimeAllowed = allowedMimes.length === 0 || (mime !== '' ? allowedMimes.includes(mime) : extAllowed);

  if (!extAllowed || !mimeAllowed) {
    const extList = allowedExts.map((e) => e.replace('.', '').toUpperCase()).join(', ');
    return {
      valid: false,
      error: isHi
        ? `"${file.name}" अमान्य फ़ाइल प्रकार है। केवल ${extList} फ़ाइलें अनुमत हैं।`
        : `"${file.name}" is not a supported file type. Allowed formats: ${extList}.`,
    };
  }

  return { valid: true };
}

export function validateUploadFiles(
  files: FileList | File[] | null | undefined,
  options: UploadValidationOptions = {},
): { validFiles: File[]; errors: string[] } {
  if (!files || files.length === 0) {
    return { validFiles: [], errors: [] };
  }
  const list = Array.isArray(files) ? files : Array.from(files);
  const validFiles: File[] = [];
  const errors: string[] = [];
  for (const file of list) {
    const result = validateUploadFile(file, options);
    if (result.valid) {
      validFiles.push(file);
    } else if (result.error) {
      errors.push(result.error);
    }
  }
  return { validFiles, errors };
}
