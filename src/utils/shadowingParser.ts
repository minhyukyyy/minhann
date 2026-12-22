export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Strictly extracts an 11-character YouTube video ID from an allowlisted YouTube URL.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (VIDEO_ID_RE.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/live/')) {
    candidate = parsed.pathname.split('/')[2] || '';
  } else {
    candidate = parsed.searchParams.get('v') || '';
  }

  return VIDEO_ID_RE.test(candidate) ? candidate : null;
}

export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseClockToSeconds(clock: string): number {
  const clean = clock.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

/**
 * Parses SRT, VTT, inline timestamped lines (`[01:23] ...` / `1:23 ...`),
 * or plain Korean lines into normalized SubtitleCue items.
 */
export function parseSubtitleText(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  // Strip optional WEBVTT header
  const body = normalized.replace(/^WEBVTT[^\n]*\n+/i, '').trim();
  if (!body) return [];

  const cues: SubtitleCue[] = [];

  // Case 1: SRT / VTT cue blocks containing `-->`
  if (body.includes('-->')) {
    const blocks = body.split(/\n{2,}/);
    blocks.forEach((block, idx) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeLineIdx === -1) return;
      const [startRaw, endPart] = lines[timeLineIdx].split('-->');
      const endRaw = (endPart || '').trim().split(/\s+/)[0] || startRaw;
      const startSec = parseClockToSeconds(startRaw);
      const endSec = Math.max(startSec + 1, parseClockToSeconds(endRaw));
      const text = lines
        .slice(timeLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) {
        cues.push({ id: `cue-${idx + 1}`, startSec, endSec, text });
      }
    });
    return cues;
  }

  // Case 2: YouTube copy-pasted alternating timestamp lines (`0:05\n안녕하세요`)
  const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
  const standaloneClockRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]?$/;
  const hasAlternatingTimestamps = lines.some((l) => standaloneClockRe.test(l));

  if (hasAlternatingTimestamps) {
    let currentStart: number | null = null;
    let buffer: string[] = [];
    const flushCue = () => {
      const joined = buffer.join(' ').replace(/\s+/g, ' ').trim();
      if (currentStart !== null && joined) {
        cues.push({
          id: `cue-${cues.length + 1}`,
          startSec: currentStart,
          endSec: currentStart + 4,
          text: joined,
        });
      }
      buffer = [];
    };

    for (const line of lines) {
      const clockMatch = line.match(standaloneClockRe);
      if (clockMatch) {
        flushCue();
        currentStart = parseClockToSeconds(clockMatch[1]);
      } else {
        buffer.push(line);
      }
    }
    flushCue();

    for (let i = 0; i < cues.length - 1; i++) {
      if (cues[i + 1].startSec > cues[i].startSec) {
        cues[i].endSec = cues[i + 1].startSec;
      }
    }
    if (cues.length > 0) return cues;
  }

  // Case 3: Inline timestamps like `[00:15] 안녕하세요` or `01:02.5 안녕하세요`
  const inlineRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]?\s*[-–]?\s*(.+)$/;
  const hasInlineTimestamps = lines.some((l) => inlineRe.test(l));

  if (hasInlineTimestamps) {
    lines.forEach((line, idx) => {
      const match = line.match(inlineRe);
      if (match) {
        const startSec = parseClockToSeconds(match[1]);
        cues.push({
          id: `cue-${idx + 1}`,
          startSec,
          endSec: startSec + 4,
          text: match[2].trim(),
        });
      }
    });
    for (let i = 0; i < cues.length - 1; i++) {
      if (cues[i + 1].startSec > cues[i].startSec) {
        cues[i].endSec = cues[i + 1].startSec;
      }
    }
    return cues;
  }

  // Case 3: Plain Korean lines (each line becomes a cue with sequential timing)
  lines.forEach((line, idx) => {
    const cleaned = line.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    cues.push({
      id: `cue-${idx + 1}`,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      text: cleaned,
    });
  });
  return cues;
}

export function normalizeKoreanAnswer(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'“”‘’()[\]{}~·…\-]/g, '')
    .replace(/\s+/g, '');
}

export function isClozeAnswerCorrect(userValue: string, expectedValue: string): boolean {
  const normUser = normalizeKoreanAnswer(userValue);
  const normExpected = normalizeKoreanAnswer(expectedValue);
  if (!normUser || !normExpected) return false;
  return normUser === normExpected;
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function parseYouTubeTimedTextXml(xml: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  // Format A: <text start="1.23" dur="2.34">...</text>
  const textTagRe = /<text\s+[^>]*start="([0-9.]+)"(?:\s+dur="([0-9.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = textTagRe.exec(xml)) !== null) {
    const startSec = parseFloat(match[1]) || 0;
    const dur = parseFloat(match[2] || '3') || 3;
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      cues.push({ id: `yt-${idx++}`, startSec, endSec: startSec + dur, text });
    }
  }
  if (cues.length > 0) return cues;

  // Format B: srv3 <p t="1230" d="2340">...</p>
  const pTagRe = /<p\s+[^>]*t="(\d+)"(?:\s+d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
  while ((match = pTagRe.exec(xml)) !== null) {
    const startSec = (parseInt(match[1], 10) || 0) / 1000;
    const dur = (parseInt(match[2] || '3000', 10) || 3000) / 1000;
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      cues.push({ id: `yt-${idx++}`, startSec, endSec: startSec + dur, text });
    }
  }
  return cues;
}
