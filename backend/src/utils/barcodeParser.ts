/**
 * Format-agnostic Barcode Inspector & Configurable Parser.
 *
 * IMPORTANT IMPLEMENTATION RULE #4:
 * "Never assume the barcode format. Inspect actual scanned values before implementing parsing."
 *
 * By default, the system runs in `raw_exact` mode (zero assumptions, passes exact scanned string).
 * After scanning and inspecting real student ID cards via `/api/v1/barcodes/inspect`,
 * administrators can optionally enable a verified rule (trim, prefix/suffix strip, regex, delimiter)
 * and test it live against captured real card samples.
 */

export type BarcodeParseMode =
  | 'raw_exact'
  | 'trim'
  | 'strip_prefix_suffix'
  | 'regex'
  | 'delimiter';

export interface BarcodeParserRule {
  mode: BarcodeParseMode;
  prefix?: string;
  suffix?: string;
  regexPattern?: string;
  regexCaptureGroup?: number;
  delimiter?: string;
  delimiterIndex?: number;
  uppercase?: boolean;
  lowercase?: boolean;
}

export interface BarcodeInspectionReport {
  rawValue: string;
  length: number;
  byteLength: number;
  hexPreview: string;
  hasLeadingWhitespace: boolean;
  hasTrailingWhitespace: boolean;
  hasControlChars: boolean;
  printablePreview: string;
  characterSummary: {
    digits: number;
    letters: number;
    symbols: number;
    whitespace: number;
    control: number;
  };
}

export interface BarcodeParseResult {
  rawValue: string;
  extractedValue: string;
  modeApplied: BarcodeParseMode;
  matchedRule: boolean;
}

/**
 * Inspects a raw scanned barcode payload without mutating or assuming any format.
 */
export function inspectRawBarcode(rawValue: string): BarcodeInspectionReport {
  const buf = Buffer.from(rawValue, 'utf8');
  const hexPreview = Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');

  let digits = 0;
  let letters = 0;
  let symbols = 0;
  let whitespace = 0;
  let control = 0;

  let printablePreview = '';
  for (const ch of rawValue) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) {
      control += 1;
      if (ch === '\r') printablePreview += '\\r';
      else if (ch === '\n') printablePreview += '\\n';
      else if (ch === '\t') printablePreview += '\\t';
      else printablePreview += `\\x${code.toString(16).padStart(2, '0')}`;
    } else if (/\s/.test(ch)) {
      whitespace += 1;
      printablePreview += '·';
    } else if (/[0-9]/.test(ch)) {
      digits += 1;
      printablePreview += ch;
    } else if (/[a-zA-Z]/.test(ch)) {
      letters += 1;
      printablePreview += ch;
    } else {
      symbols += 1;
      printablePreview += ch;
    }
  }

  return {
    rawValue,
    length: rawValue.length,
    byteLength: buf.length,
    hexPreview,
    hasLeadingWhitespace: rawValue.length > 0 && /^\s/.test(rawValue),
    hasTrailingWhitespace: rawValue.length > 0 && /\s$/.test(rawValue),
    hasControlChars: control > 0,
    printablePreview,
    characterSummary: {
      digits,
      letters,
      symbols,
      whitespace,
      control,
    },
  };
}

/**
 * Applies the currently configured (verified) parsing rule to a raw barcode string.
 */
export function applyBarcodeRule(
  rawValue: string,
  rule: BarcodeParserRule
): BarcodeParseResult {
  let extracted = rawValue;
  let matchedRule = true;

  switch (rule.mode) {
    case 'raw_exact': {
      extracted = rawValue;
      break;
    }
    case 'trim': {
      extracted = rawValue.trim();
      break;
    }
    case 'strip_prefix_suffix': {
      extracted = rawValue.trim();
      if (rule.prefix && extracted.startsWith(rule.prefix)) {
        extracted = extracted.slice(rule.prefix.length);
      }
      if (rule.suffix && extracted.endsWith(rule.suffix)) {
        extracted = extracted.slice(0, extracted.length - rule.suffix.length);
      }
      break;
    }
    case 'regex': {
      if (rule.regexPattern) {
        const regex = new RegExp(rule.regexPattern);
        const match = rawValue.match(regex);
        const groupIdx = rule.regexCaptureGroup ?? 1;
        if (match && match[groupIdx] !== undefined) {
          extracted = match[groupIdx];
        } else if (match && match[0] !== undefined) {
          extracted = match[0];
        } else {
          matchedRule = false;
          extracted = rawValue;
        }
      }
      break;
    }
    case 'delimiter': {
      const delim = rule.delimiter ?? '|';
      const idx = rule.delimiterIndex ?? 0;
      const parts = rawValue.trim().split(delim);
      if (idx >= 0 && idx < parts.length) {
        extracted = parts[idx].trim();
      } else {
        matchedRule = false;
        extracted = rawValue;
      }
      break;
    }
  }

  if (rule.uppercase) {
    extracted = extracted.toUpperCase();
  } else if (rule.lowercase) {
    extracted = extracted.toLowerCase();
  }

  return {
    rawValue,
    extractedValue: extracted,
    modeApplied: rule.mode,
    matchedRule,
  };
}
