'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, FileText, Image as ImageIcon, Mic, Paperclip, Send, Square, X } from 'lucide-react';
import { blobToBase64, formatInr, localizeAppError, validateUploadFile, type FundedGoalOption } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type { LanguageCode } from '@/lib/types';

interface ChatComposerProps {
  disabled: boolean;
  busy: boolean;
  language: LanguageCode;
  labels: UiLabels;
  activeTarget: FundedGoalOption | null;
  hasActiveGoals: boolean;
  proofBlockedHint: string | null;
  prefillRequest: { text: string; seq: number } | null;
  proofTriggerSeq?: number;
  onSendText: (text: string) => Promise<void>;
  onTranscribeAudio: (payload: { audioBase64: string; mimeType: string }) => Promise<string>;
  onSubmitProofImage: (goalId: string, payload: { imageBase64: string; mimeType: string }) => Promise<void>;
  onSubmitPdfFirstStep: (payload: { pdfBase64: string; mimeType: string; goalTitle?: string }) => Promise<void>;
  onOpenCamera: () => void;
  onRecordingChange?: (recording: boolean) => void;
}

export function ChatComposer({
  disabled,
  busy,
  language,
  labels,
  activeTarget,
  hasActiveGoals,
  proofBlockedHint,
  prefillRequest,
  proofTriggerSeq,
  onSendText,
  onTranscribeAudio,
  onSubmitProofImage,
  onSubmitPdfFirstStep,
  onOpenCamera,
  onRecordingChange,
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRecordRef = useRef(false);

  const adjustTextareaHeight = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  useEffect(() => {
    if (!prefillRequest) return;
    setText(prefillRequest.text);
    window.setTimeout(() => {
      adjustTextareaHeight(textareaRef.current);
      textareaRef.current?.focus();
    }, 0);
  }, [prefillRequest]);

  useEffect(() => {
    if (!proofTriggerSeq) return;
    imageInputRef.current?.click();
  }, [proofTriggerSeq]);

  useEffect(() => {
    onRecordingChange?.(recording);
    return () => {
      onRecordingChange?.(false);
    };
  }, [recording, onRecordingChange]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || disabled || busy) return;
    setNotice(null);
    setText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    try {
      await onSendText(trimmed);
    } catch (err) {
      setText(trimmed);
      setNotice(localizeAppError(err, language, labels));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const stopRecording = (cancel: boolean) => {
    cancelledRecordRef.current = cancel;
    recorderRef.current?.stop();
    setRecording(false);
  };

  const handleToggleMic = async () => {
    if (disabled || busy) return;
    if (recording) {
      stopRecording(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setNotice(labels.errVoiceUnsupported);
      return;
    }

    try {
      setNotice(null);
      cancelledRecordRef.current = false;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelledRecordRef.current) return;
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size === 0) return;
        setTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const transcript = await onTranscribeAudio({ audioBase64, mimeType });
          if (transcript) {
            setText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            window.setTimeout(() => {
              adjustTextareaHeight(textareaRef.current);
              textareaRef.current?.focus();
            }, 0);
          }
        } catch (err) {
          setNotice(localizeAppError(err, language, labels));
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setNotice(labels.errMicDenied);
    }
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    expected: 'image' | 'pdf'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachOpen(false);
    if (!file) return;

    const check = validateUploadFile(file);
    if (!check.ok) {
      setNotice(labels[check.errorKey]);
      return;
    }

    if (check.kind !== expected) {
      setNotice(expected === 'image' ? labels.errSelectImage : labels.errSelectPdf);
      return;
    }

    setNotice(null);
    const base64 = await blobToBase64(file);

    if (check.kind === 'pdf') {
      const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      await onSubmitPdfFirstStep({
        pdfBase64: base64,
        mimeType: check.mimeType,
        goalTitle: cleanName || undefined,
      });
      return;
    }

    const targetGoalId = activeTarget?.goal.id ?? null;
    if (!targetGoalId) {
      setNotice(proofBlockedHint ?? labels.settledHint);
      return;
    }

    await onSubmitProofImage(targetGoalId, {
      imageBase64: base64,
      mimeType: check.mimeType,
    });
  };

  const canUploadProof = activeTarget !== null;

  return (
    <footer className="relative z-10 shrink-0 px-2.5 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 xl:px-3.5">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleFileChange(e, 'image')}
        className="hidden"
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        onChange={(e) => void handleFileChange(e, 'pdf')}
        className="hidden"
      />

      <div className="mx-auto w-full max-w-[680px]">
        {notice && (
          <div className="animate-msg-enter mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/25 bg-[var(--state-danger-bg)] px-3.5 py-2 text-[12.5px] text-[var(--state-danger)]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={labels.cancel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {recording && (
          <div className="animate-msg-enter mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/25 bg-[var(--state-danger-bg)] px-3.5 py-2 text-[12.5px] text-[var(--state-danger)]">
            <span className="flex items-center gap-2 font-medium">
              <span
                aria-hidden="true"
                className="animate-pulse-soft h-2 w-2 rounded-full bg-[var(--state-danger)]"
              />
              <span className="tabular-nums">
                {labels.recordingLabel} ({recordSeconds}s)…
              </span>
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="min-h-[36px] font-medium text-[var(--ink-secondary)] hover:underline"
              >
                {labels.cancel}
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="min-h-[36px] font-semibold hover:underline"
              >
                {labels.stopBtn}
              </button>
            </div>
          </div>
        )}

        {transcribing && (
          <p className="mb-2 px-2 text-[12.5px] font-medium text-[var(--accent-primary)]">
            {labels.transcribing}
          </p>
        )}

        {attachOpen && (
          <div className="animate-msg-enter mb-2 space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2 shadow-[var(--shadow-card)]">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!canUploadProof}
                title={proofBlockedHint ?? labels.cameraBtn}
                onClick={() => {
                  setAttachOpen(false);
                  onOpenCamera();
                }}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Camera className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{labels.cameraBtn}</span>
              </button>
              <button
                type="button"
                disabled={!canUploadProof}
                title={proofBlockedHint ?? labels.proofPhotoBtn}
                onClick={() => imageInputRef.current?.click()}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ImageIcon className="h-4 w-4 text-[var(--state-verified)]" />
                <span>{labels.proofPhotoBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <FileText className="h-4 w-4 text-[var(--accent-gold)]" />
                <span>{labels.pdfStarterBtn}</span>
              </button>
            </div>
            {!canUploadProof && proofBlockedHint && (
              <p className="px-2 pb-1 text-[11.5px] text-[var(--ink-muted)]">{proofBlockedHint}</p>
            )}
          </div>
        )}

        {/* Elevated floating composer dock */}
        <div className="overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/95 shadow-[var(--shadow-composer)] backdrop-blur-md">
          {activeTarget && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-1.5 text-[11.5px]">
              <span className="truncate text-[var(--ink-muted)]">
                {labels.proofFor}{' '}
                <strong className="font-semibold text-[var(--ink-primary)]">
                  {activeTarget.goal.title}
                </strong>
              </span>
              <span className="tabular-nums shrink-0 font-semibold text-[var(--accent-primary)]">
                {formatInr(activeTarget.envelope.amountInr)}
              </span>
            </div>
          )}

          {hasActiveGoals && !canUploadProof && proofBlockedHint && (
            <p className="border-b border-[var(--border-subtle)] px-4 py-1.5 text-[11.5px] text-[var(--ink-muted)]">
              {proofBlockedHint}
            </p>
          )}

          <div className="flex items-end gap-1 p-1.5">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => setAttachOpen((prev) => !prev)}
              aria-expanded={attachOpen}
              aria-label={labels.pdfStarterBtn}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-50 ${
                attachOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              disabled={disabled}
              onChange={(e) => {
                setText(e.target.value);
                adjustTextareaHeight(e.target);
              }}
              onKeyDown={handleKeyDown}
              placeholder={labels.composerPlaceholder}
              aria-label={labels.composerPlaceholder}
              className="max-h-[120px] min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-[16px] leading-snug text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none disabled:opacity-60 sm:text-[15px]"
            />

            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => void handleToggleMic()}
              aria-label={recording ? labels.stopBtn : labels.voiceBtn}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-50 ${
                recording
                  ? 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              disabled={disabled || busy || !text.trim()}
              onClick={() => void handleSend()}
              aria-label={labels.replyBtn}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-muted)]"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
