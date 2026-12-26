# Sarvam API contracts

Verified 2026-12-27 against Sarvam's public references, the public model catalog, and `sarvamai@1.1.25`. JSON examples use illustrative values. Authenticated execution and latency remain unmeasured. See [[API]] for PakkaKar's separate client contract.

## Authentication and errors

Resolve all paths below against `https://api.sarvam.ai`. Send `api-subscription-key: <SARVAM_API_KEY>` server-side. Chat V2, Decisions, STT, TTS and text translation also accept `Authorization: Bearer <SARVAM_API_KEY>`. Document AI requires the subscription-key header. Use `Content-Type: application/json` for JSON POSTs. For multipart POSTs, let `FormData` set the header and boundary.

| Status | Meaning |
| --- | --- |
| `400`, `422` | Invalid request. REST STT uses `400` for validation. Decisions uses `422` for invalid questions. |
| `401`, `403` | Missing or invalid key gives `401` on Document AI and `403` on the other routes here. `403` can also mean forbidden. |
| `402` | Credits exhausted. Retry after topping up. |
| `404`, `409`, `413` | Unknown resource, job output unavailable yet, or payload too large, where applicable. |
| `429`, `500`, `502`, `503` | Rate limit, capacity, seat budget or upstream failure. Back off for transient failures. Seat-budget exhaustion needs a top-up. |

Errors on Chat, Decisions, STT, TTS and Translate normally expose `error.code`, `error.message` and `error.request_id` when present. Decisions validation can include `error.param`. Document AI uses top-level `title`, `status`, `code`, `message` and `request_id` for auth errors. Branch on the HTTP status before parsing. [Authentication](https://docs.sarvam.ai/api-reference/authentication) · [Errors](https://docs.sarvam.ai/api/getting-started/errors-troubleshooting)

## Chat · Sarvam 105B Conversations

`POST /v2/chat/completions` with JSON. Required `model` and `messages`. Use text messages with `role` and `content`. `max_tokens`, `stream`, `temperature`, `top_p`, `response_format`, `tools` and `tool_choice` are optional. Omit `stream` or set `false` for JSON. With `true` the route sends SSE. The older `/v1/chat/completions` is legacy. [Chat V2 reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2)

```json
{
  "model": "sarvam-105b-conversations",
  "messages": [{ "role": "user", "content": "Pick one five-minute step to start studying. Return JSON." }],
  "max_tokens": 256,
  "response_format": {
    "type": "json_schema",
    "json_schema": {
      "name": "first_step",
      "strict": true,
      "schema": {
        "type": "object",
        "properties": { "step": { "type": "string" } },
        "required": ["step"],
        "additionalProperties": false
      }
    }
  }
}
```

```json
{
  "id": "chatcmpl_example",
  "object": "chat.completion",
  "created": 1798320000,
  "model": "sarvam-105b-conversations",
  "choices": [{ "index": 0, "message": { "role": "assistant", "content": "{\"step\":\"Open the chapter and list its headings.\"}" }, "finish_reason": "stop" }],
  "usage": { "prompt_tokens": 24, "completion_tokens": 15, "total_tokens": 39 }
}
```

`response_format: {"type":"json_object"}` requests valid JSON without a schema. For either mode, parse `choices[0].message.content` as a string and validate it. Handle missing content and `finish_reason: "length"`. Conversations has a 32,000-token context and reasoning stays off. Set `max_tokens` explicitly. The endpoint reference and catalog show a default of 2,048, while the guide describes uncapped V2 generation for this model. The model targets interactive latency. The reviewed sources give no cold-start guarantee. [Chat guide](https://docs.sarvam.ai/api/token-factory/chat-completions) · [Model](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b)

## Decisions · Prism and Clef

`POST /v2/systemone` with JSON. Both models require `model`, `state` (string, object or array) and a nonempty `questions` map keyed by caller-defined IDs. Each question requires `type`. `instructions` can be a string, object or array. `noul` requires `instructions` or at least one of the optional `criteria.true` and `criteria.false` descriptions. `choice` requires a map of option IDs to descriptions or `null`. `score` requires an array of descriptions in ascending order. [Decisions reference](https://docs.sarvam.ai/api-reference/decisions/systemone) · [Question and answer schema](https://docs.sarvam.ai/api/token-factory/decisions-api)

```json
{
  "model": "sarvam-prism",
  "state": { "goal": "Summarize page 4", "ocr": "Plants turn light into chemical energy." },
  "questions": {
    "relevant": { "type": "noul", "instructions": "Does the text address the goal?" },
    "verdict": { "type": "choice", "instructions": "Classify the evidence.", "criteria": { "verified": "Sufficient evidence", "clarify": "Need more detail", "rejected": "Unrelated or invalid" } },
    "quality": { "type": "score", "instructions": "Rate the evidence.", "criteria": ["weak", "strong"] }
  }
}
```

```json
{
  "model": "sarvam-prism",
  "answers": {
    "relevant": { "type": "noul", "noul": 0.93 },
    "verdict": { "type": "choice", "choice": "verified", "confidence": 0.835, "probabilities": { "verified": 0.89, "clarify": 0.09, "rejected": 0.02 } },
    "quality": { "type": "score", "score": 0.88, "confidence": 0.76, "legend": { "0": "weak", "1": "strong" }, "probabilities": { "0": 0.12, "1": 0.88 } }
  },
  "usage": { "input_tokens": 151, "output_tokens": 0 }
}
```

`noul` is P(yes). `choice` is the top option ID. `score` is the expected zero-based level. `confidence` measures decisiveness. Use `100 * answers.verdict.probabilities.verified` as the evidence probability for PakkaKar's deterministic gate. Prism accepts text/JSON only. Its limits are 32,768 tokens per question (state + question + options), 2–255 choice options, 2–10 score levels and 60 seconds per request. [Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism)

```json
{
  "model": "clef",
  "state": "The goal is to clear the desk.",
  "images": ["data:image/jpeg;base64,<JPEG_BASE64>"],
  "questions": {
    "matches": { "type": "noul", "instructions": "Does the photo show a cleared desk?" }
  }
}
```

Clef returns the same envelope with `model: "clef"` and `answers.matches` shaped as `{"type":"noul","noul":0.91}` for this request. `images` is an optional top-level array of base64 image data URIs. The docs demonstrate JPEG, reject remote URLs with `400`, and say `videos` is ignored. They do not establish a JPEG-only restriction or give a separate image-count or byte limit. Use JPEG for PakkaKar. Clef allows 65,536 tokens total per request, 1–255 choice options and 1–10 score levels. Both models return synchronous JSON. The public catalog labels Clef `supports_image_input: false` despite the documented `images` contract. Test inline JPEG with a key before relying on it in the demo. [Clef](https://docs.sarvam.ai/api/token-factory/models/clef) · [Public catalog](https://api.sarvam.ai/v2/models)

## Document AI · Parse PDFs and notebook photos

`POST /doc-ai/v1/job/parse` as multipart, subscription-key header only. Supply exactly one input source: repeatable binary `file` parts, `upload_ids` as a comma-separated string from `POST /doc-ai/v1/job/upload`, or HTTPS `source_url`. For a study PDF send `file` (PDF), `language` (e.g. `en-IN`), `content_type=printed`, `output_format=md`. For a notebook photo send `file` (JPEG or PNG), the notebook's `language`, `content_type=handwritten` and `output_format=json`. Parse is the OCR path for both. `model` defaults to `sarvam-vision-v1`. `content_type` defaults to `printed` and also accepts `mixed`. `output_format` defaults to `html`. If `language` is omitted, OCR uses `indic`. Optional controls include `config_id`, `digital_text`, `text_layout`, `anchoring`, `auto_orient`, `webhook_url` and `webhook_secret`. [Parse reference](https://docs.sarvam.ai/api-reference/doc-ai/job/parse) · [Handwriting](https://docs.sarvam.ai/doc-ai/parse/languages-and-handwriting)

Submit returns HTTP `201` and `{"job_id":"job-example","status":"pending","run_id":"run-example"}`. Poll `GET /doc-ai/v1/job/{job_id}/status` every few seconds until `completed`, `partially_completed`, `failed` or `rejected`. The status includes `job_id`, `status`, `pipeline: "digitise"` and `usage` page counts. The OCR job runs asynchronously. The reviewed sources give no fixed completion time. Handle partial output using page status and `usage.pages_failed`. [Status](https://docs.sarvam.ai/api-reference/doc-ai/job/status) · [Polling](https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/best-practices)

`GET /doc-ai/v1/job/{job_id}/results` gives JSON blocks regardless of `output_format`:

```json
{
  "job_id": "job-example",
  "type": "digitise",
  "status": "completed",
  "usage": { "pages_total": 1, "pages_processed": 1, "pages_succeeded": 1, "pages_failed": 0 },
  "documents": [{
    "filename": "notes.jpg", "page_count": 1, "language": "hi-IN", "status": "completed", "partial": false, "warnings": [],
    "pages": [{ "page_num": 1, "status": "completed", "image_width": 1000, "image_height": 1200, "blocks": [{
      "block_id": "block-1", "text": "पौधे प्रकाश से ऊर्जा बनाते हैं।", "layout_tag": "paragraph", "reading_order": 1,
      "coordinates": { "x1": 10, "y1": 12, "x2": 900, "y2": 120 }, "bbox_norm": [0.01, 0.01, 0.9, 0.1]
    }] }]
  }]
}
```

`GET /doc-ai/v1/job/{job_id}/download-url` returns `{"method":"GET","url":"https://storage.example/output.zip","expires_at":"2026-12-27T06:00:00Z"}` plus optional `headers`. Download the ZIP with the supplied method and headers to read the requested Markdown, HTML or JSON. The results and download routes return `409` before the job reaches a terminal state. Parse accepts PDF, JPEG, PNG, TIFF, DOCX and flat ZIPs with JPG/PNG page images. Cap requests at 20 pages and 10 files, 100 MiB per file and about 100 MiB total for direct multipart uploads. For schema-based fields, use `POST /doc-ai/v1/job/extract`. [Response format](https://docs.sarvam.ai/doc-ai/parse/response-format) · [Limits](https://docs.sarvam.ai/doc-ai/api/document-intelligence/languages-formats-limits)

## Speech to text · Saaras v4

`POST /speech-to-text` as multipart. Required `file` is one binary audio file with its filename and MIME type. Send `model=saaras:v4` and optionally `mode=transcribe` (default), `translate` (English output), `verbatim`, `translit` or `codemix`. Omit `language_code` or use `unknown` for detection. `timestamp_granularity` can request `segment` or `word`; `with_timestamps` is legacy. `input_audio_codec` is optional, and raw PCM requires 16 kHz. Optional `keyterms` is a JSON-serialized array in one multipart field, up to 50 terms of 64 characters each. [STT reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) · [REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api)

```json
{ "request_id": "stt-example", "transcript": "आज मैंने पढ़ाई की।", "language_code": "hi-IN", "language_probability": 0.98 }
```

`language_code` can be `null`. `language_probability` is detection confidence and may be absent or null when a specific language was supplied. `words`, `segments` or legacy `timestamps` appear when requested. The synchronous REST limit is 30 seconds. A separate REST byte limit is undocumented in the reviewed sources. WAV, MP3, M4A and browser WebM are supported. Use Batch for longer files (up to two hours per file) or diarization. [Saaras](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)

## Text to speech · Bulbul v4 Flash

`POST /text-to-speech` with JSON. Required `text` and `language_code`. Send `model: "bulbul:v4-flash"` explicitly because the API defaults to v3. `speaker` is optional and uses a v4 persona ID. Optional fields include `pace` (0.5–2), `pitch` (−0.5 to 0.5), `loudness` (0.1–2.5), `temperature` (0.01–1), `enable_preprocessing`, `dict_id`, `speech_sample_rate`, and `output_audio_codec`. [TTS reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert) · [Bulbul voices](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)

```json
{ "text": "अब पहला पन्ना खोलें।", "language_code": "hi-IN", "model": "bulbul:v4-flash", "speaker": "shubh_hi_ecomm", "output_audio_codec": "wav", "speech_sample_rate": 22050 }
```

```json
{ "request_id": "tts-example", "audios": ["<BASE64_WAV>"] }
```

REST accepts 1–2,500 characters. Decode `audios[0]` as bytes. WAV and 22,050 Hz are the defaults. Allowed rates in Hz are 8000, 16000, 22050, 24000, 32000, 44100 and 48000. Codecs are `wav`, `mp3`, `linear16`, `mulaw`, `alaw`, `opus`, `flac` and `aac`. Opus requires 8000, 16000, 24000 or 48000 Hz. [Output format](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/set-audio-format-for-output)

## Text translation · Mayura and Sarvam Translate

`POST /translate` with JSON. Required `input` (one string, up to 2,000 characters), `source_language_code` and `target_language_code`. `model` defaults to `mayura:v1`, which accepts `source_language_code: "auto"`. `sarvam-translate:v1` covers 22 Indian languages plus English and takes explicit source language and formal mode. Optional `speaker_gender` is `Male` or `Female`. Optional `mode` takes `formal`, `modern-colloquial`, `classic-colloquial` or `code-mixed` as supported by the model. `output_script` and `numerals_format` are also optional. The endpoint has no array/batch field. PakkaKar's array route needs one upstream request per string. [Translate reference](https://docs.sarvam.ai/api-reference/text/translate-text) · [Model selection](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/overview)

```json
{ "input": "Open the first page.", "source_language_code": "en-IN", "target_language_code": "hi-IN", "model": "mayura:v1", "mode": "formal" }
```

```json
{ "request_id": "translate-example", "translated_text": "पहला पन्ना खोलें।", "source_language_code": "en-IN" }
```

## Language codes

| Language | STT REST `language_code` | TTS `language_code` | Translate source/target | Document AI `language` |
| --- | --- | --- | --- | --- |
| Hindi | `hi-IN` | `hi-IN` | `hi-IN` | `hi-IN` |
| Marathi | `mr-IN` | `mr-IN` | `mr-IN` | `mr-IN` |
| Tamil | `ta-IN` | `ta-IN` | `ta-IN` | `ta-IN` |
| Telugu | `te-IN` | `te-IN` | `te-IN` | `te-IN` |
| Bengali | `bn-IN` | `bn-IN` | `bn-IN` | `bn-IN` |
| Gujarati | `gu-IN` | `gu-IN` | `gu-IN` | `gu-IN` |
| Kannada | `kn-IN` | `kn-IN` | `kn-IN` | `kn-IN` |
| Malayalam | `ml-IN` | `ml-IN` | `ml-IN` | `ml-IN` |
| Punjabi | `pa-IN` | `pa-IN` | `pa-IN` | `pa-IN` |
| Odia | `od-IN` | `od-IN` | `od-IN` | `od-IN` |

PakkaKar uses `od-IN` directly for Odia across its client, API and provider calls. Sarvam Realtime STT (`/speech-to-text-realtime/ws`), Dictate, Dubbing and Document Translation use `or-IN`. Legacy STT WebSocket and Batch use `od-IN`. [Supported languages](https://docs.sarvam.ai/api/getting-started/supported-languages) · [Parse languages](https://docs.sarvam.ai/doc-ai/parse/languages-and-handwriting)

## SDK coverage and REST choice

`npm view sarvamai version` returned `1.1.25`. Verified the published declarations and relevant request serialization. Use the SDK when its types fit. Direct `fetch` works for each documented endpoint and keeps Clef's `images` explicit. In `1.1.25`, `SystemOneRequest` has no `images` field, but `decisions.create(request, { additionalBodyParameters: { images } })` merges the field into JSON. No endpoint here requires raw REST on that version. The presigned ZIP download uses a separate HTTP request. [SDK documentation](https://docs.sarvam.ai/api/getting-started/sdks) · [Published package](https://www.npmjs.com/package/sarvamai/v/1.1.25)

| API | `SarvamAIClient` method in `1.1.25` |
| --- | --- |
| Chat V2 | `chat.completionsV2` |
| Prism / Clef | `decisions.create` |
| Document AI | `docAi.parse`, `docAi.getStatus(jobId)`, `docAi.getResults(jobId)`, `docAi.getDownloadUrl(jobId)` |
| STT | `speechToText.transcribe` |
| TTS | `textToSpeech.convert` |
| Translate | `text.translate` |

## Differences from PakkaKar's spec

- Section 5's chat, STT and TTS model names agree with the published IDs. The current TTS wire field is `language_code`, and v4 requires a v4-compatible persona if `speaker` is supplied. `target_language_code` still belongs to `/translate`.
- Section 5 names Clef correctly. Resolve the `Cleo/Clef` ambiguity in [[Roadmap]] to `clef`. Keep JPEG normalization as the project input format. Official docs confirm inline JPEG and do not establish JPEG exclusivity. The catalog flag conflicts with the endpoint docs.
- Section 5's OCR flow uses async Parse for both PDFs and notebook images. Budget for polling and partial results. The spec's 4–10 seconds is a UX assumption. Measure cold starts and job completion once credentials are available.
- Section 5's Prism gate needs a probability from `probabilities` (or `noul` for a binary question). `confidence` is a different signal. PakkaKar's [[API]] uses `od-IN` among the 10 Indian language codes and also accepts `en-IN`.
