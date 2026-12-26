'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Mic,
  MinusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  XCircle,
} from 'lucide-react';
import { AudioPlayer } from '@/components/AudioPlayer';
import { blobToBase64, formatInr, formatProcrastinationType, validateUploadFile } from '@/lib/helpers';
import type {
  CardType,
  ChatMessage,
  DiagnosisCardPayload,
  DownscaleCardPayload,
  EnvelopeDto,
  FirstStepCardPayload,
  ProcrastinationType,
  ProofRequestCardPayload,
  RecalibrateCardPayload,
  VerificationResultCardPayload,
} from '@/lib/types';

export interface CardActionHandlers {
  onRespondDownscale: (envelopeId: string, accept: boolean) => Promise<void>;
  onSubmitFollowup: (
    submissionId: string,
    payload: { answerText?: string; audioBase64?: string; mimeType?: string }
  ) => Promise<void>;
  onSubmitRetake: (
    submissionId: string,
    payload: { imageBase64: string; mimeType: string }
  ) => Promise<void>;
  onRecalibrate: (
    messageId: string,
    action: 'shrink_goal' | 'update_diagnosis' | 'keep_going',
    options?: { newDailyBudgetInr?: number; procrastinationType?: ProcrastinationType }
  ) => Promise<void>;
  onOpenRetakeCamera: (submissionId: string) => void;
}

interface MessageCardProps {
  message: ChatMessage;
  resolvedProofMessageIds: ReadonlySet<string>;
  decidedEnvelopes: ReadonlyMap<string, boolean>;
  envelopesById: ReadonlyMap<string, EnvelopeDto>;
  recalibratedMessageIds: ReadonlySet<string>;
  busyActionId: string | null;
  actions: CardActionHandlers;
}

export function MessageCard({
  message,
  resolvedProofMessageIds,
  decidedEnvelopes,
  envelopesById,
  recalibratedMessageIds,
  busyActionId,
  actions,
}: MessageCardProps) {
  if (!message.cardType || !message.cardPayload) return null;

  switch (message.cardType as CardType) {
    case 'diagnosis':
      return <DiagnosisCard payload={message.cardPayload as DiagnosisCardPayload} />;
    case 'first_step':
      return <FirstStepCard payload={message.cardPayload as FirstStepCardPayload} />;
    case 'downscale': {
      const p = message.cardPayload as DownscaleCardPayload;
      const decision = decidedEnvelopes.get(p.envelopeId);
      const envelope = envelopesById.get(p.envelopeId);
      return (
        <DownscaleCard
          payload={p}
          decision={decision}
          envelope={envelope}
          busy={busyActionId === `downscale:${p.envelopeId}`}
          onRespond={actions.onRespondDownscale}
        />
      );
    }
    case 'proof_request': {
      const p = message.cardPayload as ProofRequestCardPayload;
      return (
        <ProofRequestCard
          payload={p}
          resolved={resolvedProofMessageIds.has(message.id)}
          busy={busyActionId === `proof:${p.submissionId}`}
          onSubmitFollowup={actions.onSubmitFollowup}
          onSubmitRetake={actions.onSubmitRetake}
          onOpenCamera={() => actions.onOpenRetakeCamera(p.submissionId)}
        />
      );
    }
    case 'verification_result':
      return (
        <VerificationResultCard
          payload={message.cardPayload as VerificationResultCardPayload}
        />
      );
    case 'recalibrate':
      return (
        <RecalibrateCard
          messageId={message.id}
          payload={message.cardPayload as RecalibrateCardPayload}
          completed={recalibratedMessageIds.has(message.id)}
          busy={busyActionId === `recalibrate:${message.id}`}
          onRecalibrate={actions.onRecalibrate}
        />
      );
    default:
      return null;
  }
}

function DiagnosisCard({ payload }: { payload: DiagnosisCardPayload }) {
  const pct = Math.round(payload.confidence <= 1 ? payload.confidence * 100 : payload.confidence);

  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
          <Brain className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          <span>{payload.title}</span>
        </div>
        <span className="tabular-nums shrink-0 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
          {pct}% match
        </span>
      </div>

      <div className="mt-1.5 inline-block rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--ink-secondary)]">
        Pattern: {formatProcrastinationType(payload.procrastinationType)}
      </div>

      <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.summary}
      </p>

      <div className="mt-2.5 rounded-xl bg-[var(--bg-canvas)] px-3 py-2 text-[12.5px]">
        <span className="font-semibold text-[var(--ink-primary)]">Daily coaching: </span>
        <span className="text-[var(--ink-secondary)]">{payload.dailyBehavior}</span>
      </div>
    </div>
  );
}

function FirstStepCard({ payload }: { payload: FirstStepCardPayload }) {
  const [showScript, setShowScript] = useState(false);

  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          <span>{payload.goalTitle}</span>
        </div>
        {payload.durationSeconds > 0 && (
          <span className="tabular-nums shrink-0 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
            {payload.durationSeconds}s brief
          </span>
        )}
      </div>

      {payload.extractedSummary && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
          {payload.extractedSummary}
        </p>
      )}

      {payload.steps.length > 0 && (
        <ol className="mt-2.5 space-y-1.5">
          {payload.steps.map((step, idx) => (
            <li
              key={`${idx}-${step.title}`}
              className="flex items-start justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] px-2.5 py-2 text-[12.5px]"
            >
              <span className="flex items-start gap-2 text-[var(--ink-primary)]">
                <span className="tabular-nums mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[10.5px] font-bold text-white">
                  {idx + 1}
                </span>
                <span>{step.title}</span>
              </span>
              <span className="tabular-nums shrink-0 text-[11.5px] font-medium text-[var(--ink-muted)]">
                {step.minutes}m
              </span>
            </li>
          ))}
        </ol>
      )}

      {payload.audioUrl && (
        <AudioPlayer
          audioUrl={payload.audioUrl}
          label="First-step audio brief"
          durationHintSeconds={payload.durationSeconds}
        />
      )}

      {payload.briefScript && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowScript((prev) => !prev)}
            className="flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            {showScript ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Hide audio script</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Read audio script</span>
              </>
            )}
          </button>
          {showScript && (
            <p className="mt-1.5 rounded-xl bg-[var(--bg-canvas)] p-2.5 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
              {payload.briefScript}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function DownscaleCard({
  payload,
  decision,
  envelope,
  busy,
  onRespond,
}: {
  payload: DownscaleCardPayload;
  decision: boolean | undefined;
  envelope: EnvelopeDto | undefined;
  busy: boolean;
  onRespond: (envelopeId: string, accept: boolean) => Promise<void>;
}) {
  const overloadPct = Math.round(
    payload.overloadScore <= 1 ? payload.overloadScore * 100 : payload.overloadScore
  );
  const envelopeDownscaleAccepted = envelope?.downscaleAccepted === true;
  const envelopeNonLocked = Boolean(envelope && envelope.status !== 'locked');
  const effectiveAccepted =
    payload.accepted || decision === true || envelopeDownscaleAccepted || envelope?.status === 'partial_downscale';
  const effectiveDeclined = !effectiveAccepted && decision === false;
  const effectiveSettled = !effectiveAccepted && !effectiveDeclined && envelopeNonLocked;

  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--state-warn)]" />
          <span>Smart Downscale Offer</span>
        </div>
        <span className="tabular-nums shrink-0 rounded-md bg-[var(--state-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--state-warn)]">
          {overloadPct}% overload
        </span>
      </div>

      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.reason}
      </p>

      <div className="mt-2.5 space-y-1.5 rounded-xl bg-[var(--bg-canvas)] p-2.5 text-[12.5px]">
        <div className="text-[var(--ink-muted)] line-through">{payload.originalGoal}</div>
        <div className="font-semibold text-[var(--ink-primary)]">{payload.miniGoal}</div>
        <div className="tabular-nums flex flex-wrap gap-2 pt-1 text-[11.5px] font-medium">
          <span className="rounded bg-[var(--state-verified-bg)] px-2 py-0.5 text-[var(--state-verified)]">
            Unlock +{formatInr(payload.unlockInr)}
          </span>
          <span className="rounded bg-[var(--state-warn-bg)] px-2 py-0.5 text-[var(--state-warn)]">
            Rollover {formatInr(payload.rolloverInr)} buffer
          </span>
        </div>
      </div>

      {effectiveAccepted ? (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--state-verified-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Mini-goal accepted — send proof when done</span>
        </div>
      ) : effectiveDeclined ? (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--ink-secondary)]">
          <span>Full daily goal kept</span>
        </div>
      ) : effectiveSettled ? (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--state-verified-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Envelope resolved ({envelope?.status})</span>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond(payload.envelopeId, true)}
            className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            {busy ? 'Saving...' : `Accept mini-goal (+${formatInr(payload.unlockInr)})`}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond(payload.envelopeId, false)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            Keep full goal
          </button>
        </div>
      )}
    </div>
  );
}

function ProofRequestCard({
  payload,
  resolved,
  busy,
  onSubmitFollowup,
  onSubmitRetake,
  onOpenCamera,
}: {
  payload: ProofRequestCardPayload;
  resolved: boolean;
  busy: boolean;
  onSubmitFollowup: CardActionHandlers['onSubmitFollowup'];
  onSubmitRetake: CardActionHandlers['onSubmitRetake'];
  onOpenCamera: () => void;
}) {
  const [answer, setAnswer] = useState('');
  const [recording, setRecording] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = answer.trim();
    if (!trimmed) {
      setLocalError('Write a brief answer or record a voice reply.');
      return;
    }
    setLocalError(null);
    await onSubmitFollowup(payload.submissionId, { answerText: trimmed });
  };

  const toggleVoiceAnswer = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setLocalError('Voice recording is unavailable in this browser. Type your reply instead.');
      return;
    }
    try {
      setLocalError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size === 0) return;
        try {
          const audioBase64 = await blobToBase64(blob);
          await onSubmitFollowup(payload.submissionId, { audioBase64, mimeType });
        } catch (err) {
          setLocalError(err instanceof Error ? err.message : 'Could not send voice reply.');
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setLocalError('Microphone permission denied. Type your answer below.');
    }
  };

  const handleRetakeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateUploadFile(file);
    if (!check.ok || check.kind !== 'image') {
      setLocalError(check.ok ? 'Please choose an image file (JPG, PNG, WebP).' : check.error);
      return;
    }
    setLocalError(null);
    const imageBase64 = await blobToBase64(file);
    await onSubmitRetake(payload.submissionId, { imageBase64, mimeType: check.mimeType });
  };

  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-primary)]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
          <span>{payload.mode === 'followup' ? 'Content Cross-Check' : 'Borderline Retake Check'}</span>
        </span>
        <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
          {payload.mode === 'followup' ? '1 quick answer' : '1 photo retry'}
        </span>
      </div>

      <p className="mt-2 text-[13.5px] font-medium text-[var(--ink-primary)]">
        {payload.question}
      </p>
      {payload.instruction && (
        <p className="mt-1 text-[12px] text-[var(--ink-secondary)]">{payload.instruction}</p>
      )}

      {resolved ? (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--state-verified-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Response submitted</span>
        </div>
      ) : payload.mode === 'followup' ? (
        <form onSubmit={handleAnswerSubmit} className="mt-2.5 space-y-2">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={busy || recording}
              placeholder="Answer in one line..."
              aria-label="Follow-up answer"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={toggleVoiceAnswer}
              aria-label={recording ? 'Stop voice answer' : 'Record voice answer'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                recording
                  ? 'border-[var(--state-danger)] bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="submit"
              disabled={busy || recording}
              aria-label="Submit follow-up answer"
              className="flex h-9 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 text-[12.5px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? 'Checking...' : 'Reply'}</span>
            </button>
          </div>
          {recording && (
            <p className="text-[11.5px] font-medium text-[var(--state-danger)]">
              Recording voice answer... tap stop to submit.
            </p>
          )}
        </form>
      ) : !payload.retryAllowed ? (
        <p className="mt-2.5 text-[12px] font-medium text-[var(--state-danger)]">
          Daily retake limit (1 per goal per day) already used.
        </p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleRetakeFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={onOpenCamera}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{busy ? 'Uploading...' : 'Take live photo'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload retake</span>
          </button>
        </div>
      )}

      {localError && <p className="mt-1.5 text-[12px] text-[var(--state-danger)]">{localError}</p>}
    </div>
  );
}

function VerificationResultCard({ payload }: { payload: VerificationResultCardPayload }) {
  const pct = Math.max(0, Math.min(100, Math.round(payload.confidence)));
  const isVerified = payload.verdict === 'verified';
  const isClarify = payload.verdict === 'clarify';

  const stampLabel = isVerified
    ? payload.rolledOverInr > 0
      ? `Partial +${formatInr(payload.unlockedInr)}`
      : `Verified +${formatInr(payload.unlockedInr)}`
    : isClarify
      ? 'Needs Check'
      : 'Rejected';

  const stampStyle = isVerified
    ? 'border-[var(--state-verified)]/30 bg-[var(--state-verified-bg)] text-[var(--state-verified)]'
    : isClarify
      ? 'border-[var(--state-warn)]/30 bg-[var(--state-warn-bg)] text-[var(--state-warn)]'
      : 'border-[var(--state-danger)]/30 bg-[var(--state-danger-bg)] text-[var(--state-danger)]';

  const barColor = isVerified
    ? 'bg-[var(--state-verified)]'
    : isClarify
      ? 'bg-[var(--state-warn)]'
      : 'bg-[var(--state-danger)]';

  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-[13.5px] font-semibold text-[var(--ink-primary)]">{payload.title}</h4>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">{payload.reason}</p>
        </div>
        <span
          className={`tabular-nums inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[12px] font-bold ${stampStyle}`}
        >
          {isVerified ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : isClarify ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <XCircle className="h-3.5 w-3.5" />
          )}
          <span>{stampLabel}</span>
        </span>
      </div>

      {payload.rolledOverInr > 0 && (
        <p className="tabular-nums mt-1.5 text-[11.5px] font-medium text-[var(--state-warn)]">
          +{formatInr(payload.rolledOverInr)} rolled over into buffer envelope
        </p>
      )}

      {/* Prism confidence meter */}
      <div className="mt-2.5 rounded-xl bg-[var(--bg-canvas)] p-2.5">
        <div className="mb-1 flex items-center justify-between text-[11.5px] font-medium">
          <span className="text-[var(--ink-secondary)]">Prism confidence</span>
          <span className="tabular-nums font-bold text-[var(--ink-primary)]">{pct}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Prism verification confidence"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]"
        >
          <div
            className={`h-full w-full origin-left ${barColor}`}
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
      </div>

      {/* 5-layer checklist */}
      {payload.steps.length > 0 && (
        <ul className="mt-2.5 space-y-1.5">
          {payload.steps.map((step) => (
            <li
              key={step.key}
              className="flex items-start gap-2 text-[12px] leading-snug"
            >
              {step.status === 'passed' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--state-verified)]" />
              ) : step.status === 'failed' ? (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--state-danger)]" />
              ) : step.status === 'skipped' ? (
                <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              ) : (
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
              )}
              <div className="min-w-0">
                <span className="font-semibold text-[var(--ink-primary)]">{step.label}: </span>
                <span className="text-[var(--ink-secondary)]">{step.detail}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RecalibrateCard({
  messageId,
  payload,
  completed,
  busy,
  onRecalibrate,
}: {
  messageId: string;
  payload: RecalibrateCardPayload;
  completed: boolean;
  busy: boolean;
  onRecalibrate: CardActionHandlers['onRecalibrate'];
}) {
  return (
    <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink-primary)]">
          <RefreshCw className="h-4 w-4 shrink-0 text-[var(--state-warn)]" />
          <span>{payload.title}</span>
        </div>
        <span className="tabular-nums shrink-0 rounded-md bg-[var(--state-warn-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--state-warn)]">
          {payload.consecutiveMisses} missed
        </span>
      </div>

      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.message}
      </p>

      <div className="tabular-nums mt-2 rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12px] text-[var(--ink-secondary)]">
        Daily budget: {formatInr(payload.currentDailyBudgetInr)}/day → suggested{' '}
        <span className="font-semibold text-[var(--ink-primary)]">
          {formatInr(payload.suggestedDailyBudgetInr)}/day
        </span>
      </div>

      {completed ? (
        <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[var(--state-verified-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Strategy updated</span>
        </div>
      ) : (
        <div className="mt-2.5 space-y-1.5">
          {payload.options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              disabled={busy}
              onClick={() =>
                onRecalibrate(
                  messageId,
                  opt.key,
                  opt.key === 'shrink_goal'
                    ? { newDailyBudgetInr: payload.suggestedDailyBudgetInr }
                    : undefined
                )
              }
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-60"
            >
              <div className="text-[12.5px] font-semibold text-[var(--ink-primary)]">
                {opt.label}
              </div>
              <div className="text-[11.5px] text-[var(--ink-secondary)]">{opt.description}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
