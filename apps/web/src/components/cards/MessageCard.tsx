'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Mic,
  MinusCircle,
  Send,
  Square,
  Upload,
  XCircle,
} from 'lucide-react';
import { AudioPlayer } from '@/components/AudioPlayer';
import { blobToBase64, formatInr, formatProcrastinationType, validateUploadFile } from '@/lib/helpers';
import type { UiLabels } from '@/lib/i18n';
import type {
  CardType,
  ChatMessage,
  DiagnosisCardPayload,
  DownscaleCardPayload,
  EnvelopeDto,
  FirstStepCardPayload,
  PracticalityCardPayload,
  ProcrastinationType,
  ProofRequestCardPayload,
  RecalibrateCardPayload,
  VerificationResultCardPayload,
} from '@/lib/types';

export interface CardActionHandlers {
  onRespondDownscale: (envelopeId: string, accept: boolean, messageId?: string) => Promise<void>;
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
  onPrefillText?: (text: string) => void;
  onRecordingChange?: (recording: boolean) => void;
  onAudioPlayingChange?: (playing: boolean) => void;
}

interface MessageCardProps {
  message: ChatMessage;
  labels: UiLabels;
  isLatestVerification: boolean;
  resolvedProofMessageIds: ReadonlySet<string>;
  decidedEnvelopes: ReadonlyMap<string, boolean>;
  envelopesById: ReadonlyMap<string, EnvelopeDto>;
  recalibratedMessageIds: ReadonlySet<string>;
  busyActionId: string | null;
  actions: CardActionHandlers;
}

export function MessageCard({
  message,
  labels,
  isLatestVerification,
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
      return (
        <DiagnosisCard
          payload={message.cardPayload as DiagnosisCardPayload}
          labels={labels}
        />
      );
    case 'practicality':
      return (
        <PracticalityCard
          payload={message.cardPayload as PracticalityCardPayload}
          labels={labels}
          onPrefillText={actions.onPrefillText}
        />
      );
    case 'first_step':
      return (
        <FirstStepCard
          payload={message.cardPayload as FirstStepCardPayload}
          labels={labels}
          onAudioPlayingChange={actions.onAudioPlayingChange}
        />
      );
    case 'downscale': {
      const p = message.cardPayload as DownscaleCardPayload;
      const decision = decidedEnvelopes.get(message.id);
      const envelope = envelopesById.get(p.envelopeId);
      return (
        <DownscaleCard
          payload={p}
          labels={labels}
          decision={decision}
          envelope={envelope}
          busy={busyActionId === `downscale:${message.id}` || busyActionId === `downscale:${p.envelopeId}`}
          onRespond={(envelopeId, accept) =>
            actions.onRespondDownscale(envelopeId, accept, message.id)
          }
        />
      );
    }
    case 'proof_request': {
      const p = message.cardPayload as ProofRequestCardPayload;
      return (
        <ProofRequestCard
          payload={p}
          labels={labels}
          resolved={resolvedProofMessageIds.has(message.id)}
          busy={busyActionId === `proof:${p.submissionId}`}
          onSubmitFollowup={actions.onSubmitFollowup}
          onSubmitRetake={actions.onSubmitRetake}
          onOpenCamera={() => actions.onOpenRetakeCamera(p.submissionId)}
          onRecordingChange={actions.onRecordingChange}
        />
      );
    }
    case 'verification_result':
      return (
        <VerificationResultCard
          payload={message.cardPayload as VerificationResultCardPayload}
          labels={labels}
          defaultChecksOpen={isLatestVerification}
        />
      );
    case 'recalibrate':
      return (
        <RecalibrateCard
          messageId={message.id}
          payload={message.cardPayload as RecalibrateCardPayload}
          labels={labels}
          completed={recalibratedMessageIds.has(message.id)}
          busy={busyActionId === `recalibrate:${message.id}`}
          onRecalibrate={actions.onRecalibrate}
        />
      );
    default:
      return null;
  }
}

function DiagnosisCard({
  payload,
  labels,
}: {
  payload: DiagnosisCardPayload;
  labels: UiLabels;
}) {
  const pct = Math.round(payload.confidence <= 1 ? payload.confidence * 100 : payload.confidence);

  return (
    <div className="mt-3 border-t border-[var(--border-subtle)] pt-3.5">
      <h3 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ink-primary)]">
        {payload.title}
      </h3>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.summary}
      </p>

      <div className="mt-3.5 border-l-2 border-l-[var(--accent-primary)] pl-3 text-[13.5px]">
        <span className="font-semibold text-[var(--ink-primary)]">
          {labels.recommendedApproach}:{' '}
        </span>
        <span className="text-[var(--ink-secondary)]">{payload.dailyBehavior}</span>
      </div>

      <details className="mt-3 text-[12px] text-[var(--ink-muted)]">
        <summary className="cursor-pointer font-medium transition-colors hover:text-[var(--accent-primary)]">
          {labels.patternDetails}
        </summary>
        <p className="mt-1.5 text-[12.5px] text-[var(--ink-secondary)]">
          {formatProcrastinationType(payload.procrastinationType, labels)} · {labels.modelEstimate}{' '}
          {pct}%
        </p>
      </details>
    </div>
  );
}

function PracticalityCard({
  payload,
  labels,
  onPrefillText,
}: {
  payload: PracticalityCardPayload;
  labels: UiLabels;
  onPrefillText?: (text: string) => void;
}) {
  const score = Math.max(0, Math.min(100, Math.round(payload.score)));
  const accepted = payload.verdict === 'accepted';
  const stakeNote =
    payload.allocatedInr === 200 && payload.totalDays === 10
      ? labels.plan10DayStake
      : `${formatInr(payload.allocatedInr)} ${labels.locked} · ${payload.totalDays}d`;

  return (
    <div className="mt-2">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            {labels.practicalityScore}
          </span>
          <h3 className="font-display mt-0.5 text-[21px] font-semibold leading-snug tracking-[-0.015em] text-[var(--ink-primary)]">
            {payload.title}
          </h3>
        </div>
        <div
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 ${
            accepted
              ? 'bg-[var(--state-verified-bg)] text-[var(--state-verified)]'
              : 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
          }`}
        >
          {accepted ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <XCircle className="h-3.5 w-3.5" />
          )}
          <span className="tabular-nums text-[15px] font-semibold leading-none">{score}%</span>
        </div>
      </div>

      {/* Slim precision meter */}
      <div className="mt-3">
        <div
          role="progressbar"
          aria-label={labels.practicalityScore}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={score}
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
        >
          <div
            className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
              accepted ? 'bg-[var(--state-verified)]' : 'bg-[var(--state-danger)]'
            }`}
            style={{ transform: `scaleX(${score / 100})` }}
          />
        </div>
        <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
          {payload.reason}
        </p>
      </div>

      {accepted ? (
        <div className="mt-4 space-y-3.5">
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="tabular-nums rounded-full bg-[var(--state-verified-bg)] px-2.5 py-1 font-semibold text-[var(--state-verified)]">
              {stakeNote}
            </span>
            {payload.dailyMinutes > 0 && (
              <span className="tabular-nums rounded-full bg-[var(--bg-canvas)] px-2.5 py-1 font-medium text-[var(--ink-secondary)]">
                {payload.dailyMinutes} {labels.minutesUnit}
                {labels.perDay}
              </span>
            )}
          </div>

          {payload.summary && (
            <p className="border-l-2 border-l-[var(--accent-primary)]/45 pl-3.5 text-[13.5px] leading-relaxed text-[var(--ink-primary)]">
              {payload.summary}
            </p>
          )}

          {payload.todayItems.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-3">
              <div className="mb-1 text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {labels.todaysChecklist}
              </div>
              <ol className="divide-y divide-[var(--border-subtle)]">
                {payload.todayItems.map((item, idx) => (
                  <li
                    key={`${idx}-${item.title}`}
                    className="flex items-start gap-3 py-2.5 text-[13.5px]"
                  >
                    <span className="tabular-nums mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent-primary)]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--ink-primary)]">{item.title}</div>
                      {item.proofRequirement && (
                        <div className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                          {item.proofRequirement}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      ) : (
        payload.counterProposal && (
          <div className="mt-3.5 rounded-xl bg-[var(--state-warn-bg)] px-4 py-3 text-[13px]">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--state-warn)] uppercase">
              {labels.counterProposal}
            </div>
            <p className="mt-1 text-[14px] leading-relaxed text-[var(--ink-primary)]">
              {payload.counterProposal}
            </p>
            {onPrefillText && (
              <button
                type="button"
                onClick={() => onPrefillText(payload.counterProposal ?? '')}
                className="mt-2.5 min-h-[40px] rounded-xl bg-[var(--bg-elevated)] px-3.5 text-[12.5px] font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                {labels.trySmallerTarget}
              </button>
            )}
          </div>
        )
      )}
    </div>
  );
}

function FirstStepCard({
  payload,
  labels,
  onAudioPlayingChange,
}: {
  payload: FirstStepCardPayload;
  labels: UiLabels;
  onAudioPlayingChange?: (playing: boolean) => void;
}) {
  const [showScript, setShowScript] = useState(false);

  return (
    <div className="mt-3 border-t border-[var(--border-subtle)] pt-3.5">
      <h3 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ink-primary)]">
        {payload.goalTitle}
      </h3>
      {payload.extractedSummary && (
        <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
          {payload.extractedSummary}
        </p>
      )}

      {payload.audioUrl && (
        <AudioPlayer
          audioUrl={payload.audioUrl}
          label={labels.playBrief}
          unavailableLabel={labels.audioUnavailable}
          durationHintSeconds={payload.durationSeconds}
          onPlayingChange={onAudioPlayingChange}
        />
      )}

      {payload.steps.length > 0 && (
        <ol className="mt-3.5 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {payload.steps.map((step, idx) => (
            <li
              key={`${idx}-${step.title}`}
              className="flex items-start justify-between gap-3 py-2.5 text-[13.5px]"
            >
              <span
                className={`flex items-start gap-2.5 text-[var(--ink-primary)] ${
                  idx === 0 ? 'font-semibold' : 'font-normal'
                }`}
              >
                <span
                  className={`tabular-nums mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    idx === 0
                      ? 'bg-[var(--accent-primary)] text-[var(--on-accent)]'
                      : 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  }`}
                >
                  {idx + 1}
                </span>
                <span>{step.title}</span>
              </span>
              <span className="tabular-nums shrink-0 text-[12px] font-medium text-[var(--ink-muted)]">
                {step.minutes} {labels.minutesUnit}
              </span>
            </li>
          ))}
        </ol>
      )}

      {payload.briefScript && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowScript((prev) => !prev)}
            className="flex min-h-[38px] items-center gap-1 text-[12.5px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            {showScript ? (
              <>
                <ChevronUp className="h-4 w-4" />
                <span>{labels.hideBrief}</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                <span>{labels.readBrief}</span>
              </>
            )}
          </button>
          {showScript && (
            <p className="mt-1.5 rounded-xl bg-[var(--bg-canvas)] p-3.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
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
  labels,
  decision,
  envelope,
  busy,
  onRespond,
}: {
  payload: DownscaleCardPayload;
  labels: UiLabels;
  decision: boolean | undefined;
  envelope: EnvelopeDto | undefined;
  busy: boolean;
  onRespond: (envelopeId: string, accept: boolean) => Promise<void>;
}) {
  const envelopeDownscaleAccepted = envelope?.downscaleAccepted === true;
  const envelopeNonLocked = Boolean(envelope && envelope.status !== 'locked');
  const effectiveDeclined = decision === false;
  const effectiveAccepted =
    !effectiveDeclined &&
    (payload.accepted ||
      decision === true ||
      envelopeDownscaleAccepted ||
      envelope?.status === 'partial_downscale');
  const effectiveSettled = !effectiveAccepted && !effectiveDeclined && envelopeNonLocked;

  return (
    <div className="mt-3 border-t border-[var(--border-subtle)] pt-3.5">
      <div className="text-[12.5px] text-[var(--ink-muted)] line-through">
        {payload.originalGoal}
      </div>
      <h3 className="font-display mt-1 text-[20px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ink-primary)]">
        {payload.miniGoal}
      </h3>
      <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.reason}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3 text-[12.5px]">
        <span className="font-semibold text-[var(--ink-secondary)]">{labels.ifVerified}</span>
        <span className="tabular-nums rounded-full bg-[var(--state-verified-bg)] px-2.5 py-0.5 font-semibold text-[var(--state-verified)]">
          {formatInr(payload.unlockInr)} {labels.unlockWord}
        </span>
        <span className="tabular-nums rounded-full bg-[var(--state-warn-bg)] px-2.5 py-0.5 font-semibold text-[var(--state-warn)]">
          {payload.rolloverInr > 0
            ? `${formatInr(payload.rolloverInr)} ${labels.toBuffer}`
            : labels.noRollover}
        </span>
      </div>

      {effectiveAccepted || effectiveSettled ? (
        <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--state-verified-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{labels.smallerGoalAccepted}</span>
        </div>
      ) : effectiveDeclined ? (
        <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-canvas)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-secondary)]">
          <span>{labels.keptOriginalGoal}</span>
        </div>
      ) : (
        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond(payload.envelopeId, true)}
            className="min-h-[44px] rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-[13.5px] font-semibold text-[var(--on-accent)] shadow-[var(--shadow-pill)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            {busy ? labels.saving : labels.acceptSmallerGoal}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onRespond(payload.envelopeId, false)}
            className="min-h-[44px] rounded-xl bg-[var(--bg-canvas)] px-4 py-2 text-[13.5px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            {labels.keepOriginal}
          </button>
        </div>
      )}
    </div>
  );
}

function ProofRequestCard({
  payload,
  labels,
  resolved,
  busy,
  onSubmitFollowup,
  onSubmitRetake,
  onOpenCamera,
  onRecordingChange,
}: {
  payload: ProofRequestCardPayload;
  labels: UiLabels;
  resolved: boolean;
  busy: boolean;
  onSubmitFollowup: CardActionHandlers['onSubmitFollowup'];
  onSubmitRetake: CardActionHandlers['onSubmitRetake'];
  onOpenCamera: () => void;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const [answer, setAnswer] = useState('');
  const [recording, setRecording] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const setRecordingWithNotify = (next: boolean) => {
    setRecording(next);
    onRecordingChange?.(next);
  };

  const handleAnswerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = answer.trim();
    if (!trimmed) {
      setLocalError(labels.errWriteAnswer);
      return;
    }
    setLocalError(null);
    await onSubmitFollowup(payload.submissionId, { answerText: trimmed });
  };

  const toggleVoiceAnswer = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecordingWithNotify(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setLocalError(labels.errVoiceUnsupported);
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
        } catch {
          setLocalError(labels.errVoiceReply);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordingWithNotify(true);
    } catch {
      setLocalError(labels.errMicDenied);
    }
  };

  const handleRetakeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateUploadFile(file);
    if (!check.ok || check.kind !== 'image') {
      setLocalError(check.ok ? labels.errChooseImage : labels[check.errorKey]);
      return;
    }
    setLocalError(null);
    const imageBase64 = await blobToBase64(file);
    await onSubmitRetake(payload.submissionId, { imageBase64, mimeType: check.mimeType });
  };

  return (
    <div className="mt-3 border-l-2 border-l-[var(--accent-primary)] pl-3.5">
      <p className="font-display text-[19px] font-semibold leading-snug text-[var(--ink-primary)]">
        {payload.question}
      </p>
      {payload.instruction && (
        <p className="mt-1 text-[13.5px] text-[var(--ink-secondary)]">{payload.instruction}</p>
      )}

      {resolved ? (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--state-verified-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{labels.responseSubmitted}</span>
        </div>
      ) : payload.mode === 'followup' ? (
        <form onSubmit={handleAnswerSubmit} className="mt-3.5 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <input
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              disabled={busy || recording}
              placeholder={labels.writeOneLine}
              aria-label={labels.writeOneLine}
              className="min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[16px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] sm:text-[14px]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={toggleVoiceAnswer}
              aria-label={recording ? labels.stopBtn : labels.voiceBtn}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-medium transition-colors ${
                recording
                  ? 'bg-[var(--state-danger-bg)] text-[var(--state-danger)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />}
              <span>{recording ? labels.stopBtn : labels.voiceBtn}</span>
            </button>
            <button
              type="submit"
              disabled={busy || recording}
              aria-label={labels.replyBtn}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-[13.5px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{busy ? labels.checking : labels.replyBtn}</span>
            </button>
          </div>
          {recording && (
            <p className="text-[12px] font-medium text-[var(--state-danger)]">
              {labels.recordingPrompt}
            </p>
          )}
        </form>
      ) : !payload.retryAllowed ? (
        <p className="mt-2.5 text-[12.5px] font-medium text-[var(--state-danger)]">
          {labels.dailyRetakeUsed}
        </p>
      ) : (
        <div className="mt-3.5 flex flex-wrap gap-2">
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
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-[13.5px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            <span>{busy ? labels.uploading : labels.takePhoto}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--bg-canvas)] px-4 py-2 text-[13.5px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            <span>{labels.uploadPhoto}</span>
          </button>
        </div>
      )}

      {localError && <p className="mt-1.5 text-[12.5px] text-[var(--state-danger)]">{localError}</p>}
    </div>
  );
}

function VerificationResultCard({
  payload,
  labels,
  defaultChecksOpen,
}: {
  payload: VerificationResultCardPayload;
  labels: UiLabels;
  defaultChecksOpen: boolean;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(payload.confidence)));
  const isVerified = payload.verdict === 'verified';
  const isHeld = payload.verdict === 'held';
  const isClarify = payload.verdict === 'clarify';
  const isWarnTone = isClarify || isHeld;
  const isDhashReject =
    payload.verdict === 'rejected' &&
    pct === 0 &&
    payload.steps.some((s) => s.key === 'dhash' && s.status === 'failed');

  const outcomeHeadline = isVerified
    ? `${formatInr(payload.unlockedInr)} ${labels.unlockedPast}`
    : isHeld
      ? labels.rewardHeld
      : isClarify
        ? labels.anotherCheckNeeded
        : labels.proofRejected;

  const sealText = isVerified
    ? labels.sealVerified
    : isHeld
      ? labels.heldStatus
      : isClarify
        ? labels.sealClarify
        : labels.sealRejected;

  const stampStyle = isVerified
    ? 'border-[var(--state-verified)]/45 bg-[var(--state-verified-bg)] text-[var(--state-verified)]'
    : isWarnTone
      ? 'border-[var(--state-warn)]/45 bg-[var(--state-warn-bg)] text-[var(--state-warn)]'
      : 'border-[var(--state-danger)]/45 bg-[var(--state-danger-bg)] text-[var(--state-danger)]';

  const barColor = isVerified
    ? 'bg-[var(--state-verified)]'
    : isWarnTone
      ? 'bg-[var(--state-warn)]'
      : 'bg-[var(--state-danger)]';

  const pctColor = isVerified
    ? 'text-[var(--state-verified)]'
    : isWarnTone
      ? 'text-[var(--state-warn)]'
      : 'text-[var(--state-danger)]';

  const refCode = payload.submissionId.slice(-8).toUpperCase();

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-dashed border-[var(--border-hairline)] pb-3.5 sm:flex-nowrap sm:gap-3">
        <div className="min-w-0">
          <div className={`tabular-nums text-[12px] font-semibold ${pctColor}`}>
            {outcomeHeadline}
          </div>
          <h3 className="font-display mt-0.5 text-[21px] font-semibold leading-snug tracking-[-0.015em] text-[var(--ink-primary)]">
            {payload.title}
          </h3>
        </div>
        <span
          className={`animate-stamp-pop inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-[11.5px] font-semibold ${stampStyle}`}
        >
          {isVerified ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : isWarnTone ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <XCircle className="h-3.5 w-3.5" />
          )}
          <span>{sealText}</span>
        </span>
      </div>

      <p className="mt-3 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.reason}
      </p>

      {payload.rolledOverInr > 0 && (
        <p className="tabular-nums mt-1.5 text-[12.5px] font-semibold text-[var(--state-warn)]">
          +{formatInr(payload.rolledOverInr)} {labels.rolledOverToBuffer}
        </p>
      )}

      <div className="mt-3.5 border-b border-dashed border-[var(--border-hairline)] pb-3.5">
        {isDhashReject ? (
          <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
            {labels.proofScoreUnavailable}
          </p>
        ) : (
          <>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                {isHeld ? labels.confidenceLabel : labels.proofScore}
              </span>
              <span className={`tabular-nums text-[18px] font-semibold leading-none ${pctColor}`}>
                {pct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={isHeld ? labels.confidenceLabel : labels.proofScore}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
            >
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${barColor}`}
                style={{ transform: `scaleX(${pct / 100})` }}
              />
              {/* 80% deterministic verification threshold marker */}
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-[80%] w-[2px] -translate-x-1/2 bg-[var(--ink-primary)]/45"
              />
            </div>
            <p className="mt-1.5 text-[11.5px] text-[var(--ink-muted)]">{labels.thresholdNote}</p>
          </>
        )}
      </div>

      {payload.steps.length > 0 && (
        <details open={defaultChecksOpen} className="mt-3">
          <summary className="cursor-pointer py-1 text-[12.5px] font-semibold text-[var(--accent-primary)] hover:underline">
            {labels.view5Checks}
          </summary>
          <ul className="mt-1.5 divide-y divide-[var(--border-subtle)]">
            {payload.steps.map((step, index) => {
              const statusText =
                step.status === 'passed'
                  ? labels.statusPassed
                  : step.status === 'failed'
                    ? labels.statusFailed
                    : step.status === 'skipped'
                      ? labels.statusSkipped
                      : labels.statusInfo;
              const statusTone =
                step.status === 'passed'
                  ? 'text-[var(--state-verified)]'
                  : step.status === 'failed'
                    ? 'text-[var(--state-danger)]'
                    : 'text-[var(--ink-muted)]';

              return (
                <li
                  key={step.key}
                  className="flex items-start justify-between gap-2 py-2 text-[12.5px] leading-snug"
                >
                  <div className="flex min-w-0 items-start gap-2">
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
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {index + 1}. {step.label}:{' '}
                      </span>
                      <span className="text-[var(--ink-secondary)]">{step.detail}</span>
                    </div>
                  </div>
                  <span className={`shrink-0 text-[11.5px] font-semibold ${statusTone}`}>
                    {statusText}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="font-mono-tabular mt-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--ink-muted)]">
            {labels.refLabel}: PK-{refCode}
          </p>
        </details>
      )}
    </div>
  );
}

function RecalibrateCard({
  messageId,
  payload,
  labels,
  completed,
  busy,
  onRecalibrate,
}: {
  messageId: string;
  payload: RecalibrateCardPayload;
  labels: UiLabels;
  completed: boolean;
  busy: boolean;
  onRecalibrate: CardActionHandlers['onRecalibrate'];
}) {
  const [pickingStyle, setPickingStyle] = useState(false);
  const [chosenStyle, setChosenStyle] = useState<ProcrastinationType>('overwhelm');

  const coachingStyles: { value: ProcrastinationType; label: string }[] = [
    { value: 'blank_page_freeze', label: labels.patternBlankPage },
    { value: 'overwhelm', label: labels.patternOverwhelm },
    { value: 'distraction_loop', label: labels.patternDistraction },
    { value: 'perfectionism', label: labels.patternPerfectionism },
  ];

  return (
    <div className="mt-3 border-t border-[var(--border-subtle)] pt-3.5">
      <h3 className="font-display text-[20px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ink-primary)]">
        {labels.recalibrateHeading}
      </h3>
      <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
        {payload.message}
      </p>

      <div className="tabular-nums mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[13px] text-[var(--ink-secondary)]">
        <span>
          {formatInr(payload.currentDailyBudgetInr)}
          {labels.perDay} →{' '}
          <strong className="font-semibold text-[var(--ink-primary)]">
            {formatInr(payload.suggestedDailyBudgetInr)}
            {labels.perDay}
          </strong>
        </span>
        <span className="text-[12px] text-[var(--ink-muted)]">
          {payload.consecutiveMisses} {labels.missedDays}
        </span>
      </div>

      {completed ? (
        <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--state-verified-bg)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--state-verified)]">
          <CheckCircle2 className="h-4 w-4" />
          <span>{labels.planUpdated}</span>
        </div>
      ) : (
        <div className="mt-3.5 space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onRecalibrate(messageId, 'shrink_goal', {
                newDailyBudgetInr: payload.suggestedDailyBudgetInr,
              })
            }
            className="min-h-[44px] w-full rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-left text-[13.5px] font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-60"
          >
            {labels.trySmallerTarget} ({formatInr(payload.suggestedDailyBudgetInr)}
            {labels.perDay})
          </button>

          {pickingStyle ? (
            <div className="space-y-2.5 rounded-xl bg-[var(--bg-canvas)] p-3.5">
              <label className="block text-[12.5px] font-medium text-[var(--ink-primary)]">
                {labels.chooseCoachingStyle}
              </label>
              <select
                value={chosenStyle}
                onChange={(e) => setChosenStyle(e.target.value as ProcrastinationType)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-[13.5px] text-[var(--ink-primary)]"
              >
                {coachingStyles.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPickingStyle(false)}
                  className="min-h-[40px] rounded-xl px-3 text-[13px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  {labels.cancel}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    onRecalibrate(messageId, 'update_diagnosis', {
                      procrastinationType: chosenStyle,
                    })
                  }
                  className="min-h-[40px] rounded-xl bg-[var(--accent-primary)] px-3.5 text-[13px] font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-primary-hover)]"
                >
                  {labels.applyStyle}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setPickingStyle(true)}
              className="min-h-[44px] w-full rounded-xl bg-[var(--bg-canvas)] px-4 py-2 text-left text-[13.5px] font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-60"
            >
              {labels.changeCoachingStyle}
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onRecalibrate(messageId, 'keep_going')}
            className="min-h-[44px] w-full rounded-xl px-4 py-2 text-left text-[13.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-60"
          >
            {labels.keepCurrentPlan}
          </button>
        </div>
      )}
    </div>
  );
}
