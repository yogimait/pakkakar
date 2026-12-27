'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import { blobToBase64, extractBase64FromDataUrl, validateUploadFile } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';

interface CameraCaptureModalProps {
  open: boolean;
  labels: UiLabels;
  onClose: () => void;
  onCapture: (payload: { imageBase64: string; mimeType: string }) => void;
}

export function CameraCaptureModal({
  open,
  labels,
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    setReady(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(labels.cameraUnavailable);
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setReady(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setError(labels.cameraDenied);
      });

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, labels.cameraUnavailable, labels.cameraDenied]);

  if (!open) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    onCapture({
      imageBase64: extractBase64FromDataUrl(dataUrl),
      mimeType: 'image/jpeg',
    });
    onClose();
  };

  const handleFallbackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateUploadFile(file);
    if (!check.ok || check.kind !== 'image') {
      setError(check.ok ? labels.errChooseImage : labels[check.errorKey]);
      return;
    }
    const imageBase64 = await blobToBase64(file);
    onCapture({ imageBase64, mimeType: check.mimeType });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={labels.liveProofPhoto}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--backdrop)] p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
    >
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleFallbackFile(e)}
        className="hidden"
      />
      <div className="animate-msg-enter w-full max-w-[440px] overflow-hidden rounded-t-3xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-overlay)] sm:rounded-3xl sm:pb-0">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            {labels.liveProofPhoto}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {error ? (
            <div className="space-y-4 rounded-2xl bg-[var(--bg-canvas)] p-6 text-center">
              <p className="text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">{error}</p>
              <button
                type="button"
                onClick={() => fallbackInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] hover:bg-[var(--accent-primary-hover)]"
              >
                <Upload className="h-4 w-4" />
                <span>{labels.choosePhotoFile}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-2xl bg-[var(--bg-desktop)]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => fallbackInputRef.current?.click()}
                  className="min-h-[44px] rounded-xl bg-[var(--bg-canvas)] px-4 py-2 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  {labels.chooseFile}
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={handleCapture}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  <span>{labels.captureProof}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
