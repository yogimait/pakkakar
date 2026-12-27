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
  fundedGoals: FundedGoalOption[];
  hasActiveGoals: boolean;
  proofBlockedHint: string | null;
  selectedGoalId: string | null;
  prefillRequest: { text: string; seq: number } | null;
  proofTriggerSeq?: number;
  onSelectGoal: (goalId: string) => void;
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
  fundedGoals,
  hasActiveGoals,
  proofBlockedHint,
  selectedGoalId,
  prefillRequest,
  proofTriggerSeq,
  onSelectGoal,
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
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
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

    const targetGoalId =
      fundedGoals.find((fg) => fg.goal.id === selectedGoalId)?.goal.id ??
      fundedGoals[0]?.goal.id ??
      null;
    if (!targetGoalId) {
      setNotice(proofBlockedHint ?? labels.settledHint);
      return;
    }

    await onSubmitProofImage(targetGoalId, {
      imageBase64: base64,
      mimeType: check.mimeType,
    });
  };

  const canUploadProof = fundedGoals.length > 0;
  const activeTarget = fundedGoals.find((fg) => fg.goal.id === selectedGoalId) ?? fundedGoals[0];

  return (
    <footer className="relative border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6">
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

      {fundedGoals.length === 1 && activeTarget && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[12px]">
          <span className="truncate text-[var(--ink-secondary)]">
            {labels.proofFor}{' '}
            <strong className="text-[var(--ink-primary)]">{activeTarget.goal.title}</strong>
          </span>
          <span className="tabular-nums shrink-0 font-semibold text-[var(--accent-primary)]">
            {formatInr(activeTarget.envelope.amountInr)}
          </span>
        </div>
      )}

      {fundedGoals.length > 1 && (
        <div className="no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto">
          <span className="shrink-0 text-[12px] font-medium text-[var(--ink-muted)]">
            {labels.proofFor}
          </span>
          {fundedGoals.map(({ goal, envelope }) => {
            const active = goal.id === activeTarget?.goal.id;
            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => onSelectGoal(goal.id)}
                className={`min-h-[36px] shrink-0 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]'
                }`}
              >
                {goal.title} ({formatInr(envelope.amountInr)})
              </button>
            );
          })}
        </div>
      )}

      {hasActiveGoals && !canUploadProof && proofBlockedHint && (
        <p className="mb-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[12px] text-[var(--ink-secondary)]">
          {proofBlockedHint}
        </p>
      )}

      {notice && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--state-danger)]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={labels.cancel}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {recording && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] px-3 py-2 text-[12.5px] text-[var(--state-danger)]">
          <span className="tabular-nums font-medium">
            {labels.recordingLabel} ({recordSeconds}s)…
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => stopRecording(true)}
              className="min-h-[36px] font-medium text-[var(--ink-secondary)] underline"
            >
              {labels.cancel}
            </button>
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="min-h-[36px] font-semibold underline"
            >
              {labels.stopBtn}
            </button>
          </div>
        </div>
      )}

      {transcribing && (
        <p className="mb-2 text-[12.5px] font-medium text-[var(--accent-primary)]">
          {labels.transcribing}
        </p>
      )}

      {attachOpen && (
        <div className="mb-2 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={!canUploadProof}
              title={proofBlockedHint ?? labels.cameraBtn}
              onClick={() => {
                setAttachOpen(false);
                onOpenCamera();
              }}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Camera className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{labels.cameraBtn}</span>
            </button>
            <button
              type="button"
              disabled={!canUploadProof}
              title={proofBlockedHint ?? labels.proofPhotoBtn}
              onClick={() => imageInputRef.current?.click()}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ImageIcon className="h-4 w-4 text-[var(--state-verified)]" />
              <span>{labels.proofPhotoBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--accent-soft)]"
            >
              <FileText className="h-4 w-4 text-[var(--state-warn)]" />
              <span>{labels.pdfStarterBtn}</span>
            </button>
          </div>
          {!canUploadProof && proofBlockedHint && (
            <p className="px-1 text-[11.5px] text-[var(--ink-secondary)]">{proofBlockedHint}</p>
          )}
        </div>
      )}

      <div className="flex items-end gap-1.5">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => setAttachOpen((prev) => !prev)}
          aria-expanded={attachOpen}
          aria-label={labels.pdfStarterBtn}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
            attachOpen
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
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
          className="max-h-[108px] min-h-[44px] flex-1 resize-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[15px] leading-snug text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] disabled:opacity-60"
        />

        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => void handleToggleMic()}
          aria-label={recording ? labels.stopBtn : labels.voiceBtn}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
            recording
              ? 'border-[var(--state-danger)] bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <button
          type="button"
          disabled={disabled || busy || !text.trim()}
          onClick={() => void handleSend()}
          aria-label={labels.replyBtn}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </footer>
  );
}
