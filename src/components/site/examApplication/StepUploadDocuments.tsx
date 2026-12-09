import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Info,
  PenTool,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  formatBytes,
  type DocumentCategoryConfig,
  type DocumentCategoryKey,
  type ExamApplicationFormData,
  type FieldErrors,
  type UploadedDocFile,
} from './types';

interface StepUploadDocumentsProps {
  data: ExamApplicationFormData;
  errors: FieldErrors;
  onUploadDoc: (key: DocumentCategoryKey, file: UploadedDocFile | null) => void;
  onDocError: (key: DocumentCategoryKey, message: string | null) => void;
}

function readAsDataUrl(file: File, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    reader.onload = () => {
      onProgress(100);
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const StepUploadDocuments: React.FC<StepUploadDocumentsProps> = ({
  data,
  errors,
  onUploadDoc,
  onDocError,
}) => {
  const [uploadProgress, setUploadProgress] = useState<Partial<Record<DocumentCategoryKey, number>>>({});
  const inputRefs = useRef<Partial<Record<DocumentCategoryKey, HTMLInputElement | null>>>({});

  const handleFileSelected = async (cfg: DocumentCategoryConfig, file: File | null | undefined) => {
    if (!file) return;
    const mimeLower = (file.type || '').toLowerCase();
    const isAllowed = cfg.allowedMimes.includes(mimeLower);
    if (!isAllowed) {
      onDocError(cfg.key, `${cfg.label} must be ${cfg.formatLabel}.`);
      return;
    }
    if (file.size <= 0) {
      onDocError(cfg.key, 'Selected file is empty.');
      return;
    }
    if (file.size > cfg.maxBytes) {
      onDocError(cfg.key, `File exceeds ${cfg.maxSizeLabel} limit (selected: ${formatBytes(file.size)}).`);
      return;
    }

    onDocError(cfg.key, null);
    setUploadProgress((prev) => ({ ...prev, [cfg.key]: 25 }));
    try {
      const dataUrl = await readAsDataUrl(file, (pct) =>
        setUploadProgress((prev) => ({ ...prev, [cfg.key]: pct })),
      );
      onUploadDoc(cfg.key, {
        fileName: file.name,
        mimeType: mimeLower,
        sizeBytes: file.size,
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    } catch {
      onDocError(cfg.key, 'Could not read the selected file. Please try again.');
    } finally {
      setTimeout(() => {
        setUploadProgress((prev) => {
          const next = { ...prev };
          delete next[cfg.key];
          return next;
        });
      }, 450);
    }
  };

  const iconFor = (key: DocumentCategoryKey) => {
    if (key === 'photograph') return <ImageIcon className="h-5 w-5 text-[#5126A5]" />;
    if (key === 'signature') return <PenTool className="h-5 w-5 text-[#5126A5]" />;
    return <FileText className="h-5 w-5 text-[#351078]" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 border-b border-[#E4E1EF] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#351078]/10 text-[#351078]">
          <Upload className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#201A3B]">Upload Documents</h2>
          <p className="text-xs font-medium text-slate-500">
            Upload clear, legible scans in the specified format and file size. Mandatory documents are marked with *.
          </p>
        </div>
      </div>

      {/* Upload Guidelines Panel */}
      <div className="rounded-2xl border border-[#5126A5]/20 bg-[#351078]/[0.03] p-4">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[#351078]">
          <Info className="h-4 w-4" />
          Document Upload Guidelines
        </div>
        <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
          <li>• Photograph should be recent, front-facing, on a light plain background.</li>
          <li>• Signature must be in dark ink on clean white unruled paper.</li>
          <li>• All marksheets and certificates must be clearly readable without blur.</li>
          <li>• Supported formats: JPG, PNG for photo/signature; PDF, JPG, PNG for certificates.</li>
        </ul>
      </div>

      {/* Configurable Document Upload Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DOCUMENT_CATEGORIES.map((cfg) => {
          const uploaded = data.documents[cfg.key];
          const errorMsg = errors[cfg.key];
          const progress = uploadProgress[cfg.key];
          const isImage = uploaded?.mimeType.startsWith('image/');
          const isRequired =
            cfg.required ||
            (cfg.key === 'categoryCert' && data.category !== '' && data.category !== 'General');

          return (
            <div
              key={cfg.key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileSelected(cfg, e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                errorMsg
                  ? 'border-rose-400 bg-rose-50/40'
                  : uploaded
                    ? 'border-[#15945B]/40 bg-[#15945B]/[0.03]'
                    : 'border-[#E4E1EF] bg-white hover:border-[#5126A5]/40'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F8FC]">
                      {iconFor(cfg.key)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight text-[#201A3B]">
                        {cfg.label} {isRequired && <span className="text-rose-600">*</span>}
                      </p>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                        {cfg.formatLabel} · {cfg.maxSizeLabel}
                      </p>
                    </div>
                  </div>
                  {uploaded && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15945B]" aria-label="Uploaded" />
                  )}
                </div>

                {/* Preview / Drop Area */}
                <div className="mt-3">
                  {uploaded ? (
                    <div className="flex h-28 w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-[#E4E1EF] bg-white p-2">
                      {isImage ? (
                        <img
                          src={uploaded.dataUrl}
                          alt={cfg.label}
                          className="max-h-full max-w-full rounded-md object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-center">
                          <FileText className="h-8 w-8 text-[#5126A5]" />
                          <span className="mt-1 max-w-[140px] truncate text-[11px] font-bold text-[#201A3B]">
                            {uploaded.fileName}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            PDF · {formatBytes(uploaded.sizeBytes)}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => inputRefs.current[cfg.key]?.click()}
                      className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E4E1EF] bg-[#F7F8FC] px-2 text-center transition hover:border-[#5126A5]/50 hover:bg-purple-50/30"
                    >
                      <Upload className="h-5 w-5 text-[#5126A5]" />
                      <span className="text-xs font-bold text-[#351078]">Choose File</span>
                      <span className="text-[10px] text-slate-400">{cfg.hint}</span>
                    </button>
                  )}
                </div>

                {typeof progress === 'number' && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#15945B] transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="mt-2 flex items-start gap-1 text-[11px] font-semibold text-rose-600">
                    <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{errorMsg}</span>
                  </p>
                )}
              </div>

              <input
                ref={(el) => {
                  inputRefs.current[cfg.key] = el;
                }}
                type="file"
                accept={cfg.accept}
                className="sr-only"
                onChange={(e) => {
                  void handleFileSelected(cfg, e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {/* Footer Controls */}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E4E1EF]/80 pt-2.5">
                {uploaded ? (
                  <>
                    <button
                      type="button"
                      onClick={() => inputRefs.current[cfg.key]?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E4E1EF] bg-white px-2 py-1.5 text-[11px] font-bold text-[#351078] transition hover:bg-[#F7F8FC]"
                    >
                      <RefreshCw className="h-3 w-3" /> Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => onUploadDoc(cfg.key, null)}
                      className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-100"
                      aria-label={`Remove ${cfg.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRefs.current[cfg.key]?.click()}
                    className="w-full rounded-lg border border-[#5126A5]/30 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#351078] transition hover:bg-[#351078] hover:text-white"
                  >
                    Choose File
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
