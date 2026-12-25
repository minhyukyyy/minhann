export interface JsonExtractResult {
  data: Record<string, unknown>;
  repaired: boolean;
}

/**
 * Checks whether a JSON string has balanced braces/brackets outside string literals
 * to reliably detect truncated AI outputs before reporting parse errors.
 */
export function isJsonTruncated(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;

  let inString = false;
  let escape = false;
  const stack: string[] = [];

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length === 0 || stack[stack.length - 1] !== ch) {
        return false; // Malformed nesting, not simply truncated
      }
      stack.pop();
    }
  }

  return inString || stack.length > 0;
}

/**
 * Strips trailing commas safely before closing braces/brackets outside strings.
 */
function stripTrailingCommas(json: string): string {
  let out = '';
  let inString = false;
  let escape = false;

  for (let i = 0; i < json.length; i++) {
    const ch = json[i];
    if (inString) {
      out += ch;
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < json.length && /\s/.test(json[j])) j++;
      if (j < json.length && (json[j] === '}' || json[j] === ']')) {
        continue; // Drop trailing comma
      }
    }
    out += ch;
  }
  return out;
}

/**
 * Extracts and validates a JSON object from raw LLM output.
 * Distinguishes truncated output (throws with code 'JSON_TRUNCATED') so callers
 * can retry safely without caching partial data.
 */
export function extractJsonObjectSafe(raw: string): JsonExtractResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    const err = new Error('AI không trả về dữ liệu JSON.');
    (err as Error & { code?: string }).code = 'JSON_EMPTY';
    throw err;
  }

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // 1. Direct parse
  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: parsed as Record<string, unknown>, repaired: false };
    }
  } catch {
    // Fall through to safe extraction/repair
  }

  // 2. Extract outermost object braces
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  const candidate = start !== -1 && end > start ? unfenced.slice(start, end + 1) : unfenced;

  // 3. Detect truncation explicitly
  if (isJsonTruncated(start !== -1 ? unfenced.slice(start) : unfenced)) {
    const err = new Error('Phản hồi AI bị cắt ngang giữa chừng (JSON chưa hoàn chỉnh).');
    (err as Error & { code?: string }).code = 'JSON_TRUNCATED';
    throw err;
  }

  // 4. Retry parse after extracting braces + stripping trailing commas
  try {
    const cleaned = stripTrailingCommas(candidate);
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { data: parsed as Record<string, unknown>, repaired: true };
    }
  } catch {
    // Fall through to final error
  }

  const err = new Error('Không thể giải mã JSON hợp lệ từ phản hồi của AI.');
  (err as Error & { code?: string }).code = 'JSON_INVALID';
  throw err;
}
