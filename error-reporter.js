(function (root) {
  'use strict';

  const GITHUB_REPO_URL = 'https://github.com/zephinax/flow-pass';
  const GITHUB_ISSUES_NEW_URL = `${GITHUB_REPO_URL}/issues/new`;
  const MAX_STORED_ERRORS = 20;
  const MAX_ISSUE_URL_LENGTH = 7500;
  const DEDUPE_WINDOW_MS = 10000;

  /**
   * Sanitizes arbitrary text by stripping query strings from URLs,
   * redacting auth tokens/emails, and truncating to maxLen.
   */
  function sanitizeText(value, maxLen = 400) {
    if (value === null || value === undefined) return '';
    let text = String(value).trim();
    if (!text) return '';

    // Strip query strings and fragments from URLs to avoid leaking tokens/params
    text = text.replace(/https?:\/\/[^\s"'<>]+/gi, (rawUrl) => {
      try {
        const parsed = new URL(rawUrl);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return rawUrl.split('?')[0].split('#')[0];
      }
    });

    // Redact Bearer tokens and email addresses
    text = text.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
    text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');

    if (text.length > maxLen) {
      text = `${text.slice(0, Math.max(0, maxLen - 1))}…`;
    }
    return text;
  }

  /**
   * Normalizes a raw error object or Error instance into a bounded, sanitized log entry.
   */
  function normalizeErrorEntry(raw = {}) {
    const source = sanitizeText(raw.source || 'extension', 40) || 'extension';
    const code = sanitizeText(raw.code || 'UNKNOWN_ERROR', 60) || 'UNKNOWN_ERROR';
    const message = sanitizeText(raw.message || 'Unknown error', 300) || 'Unknown error';
    const detail = sanitizeText(raw.detail || '', 400);
    const stack = sanitizeText(raw.stack || '', 600);
    const timestamp = Number.isFinite(raw.timestamp) ? raw.timestamp : Date.now();

    let context = null;
    if (raw.context && typeof raw.context === 'object') {
      context = {};
      for (const [k, v] of Object.entries(raw.context).slice(0, 8)) {
        const key = sanitizeText(k, 40);
        if (key) context[key] = sanitizeText(v, 120);
      }
    }

    return {
      id: `${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp,
      isoTime: new Date(timestamp).toISOString(),
      source,
      code,
      message,
      ...(detail ? { detail } : {}),
      ...(stack ? { stack } : {}),
      ...(context && Object.keys(context).length > 0 ? { context } : {}),
    };
  }

  /**
   * Prepends an error entry to an existing log array while deduplicating
   * identical consecutive errors within DEDUPE_WINDOW_MS and capping length.
   */
  function appendErrorLog(existingLogs, rawError, maxItems = MAX_STORED_ERRORS) {
    const logs = Array.isArray(existingLogs) ? existingLogs.slice() : [];
    const entry = normalizeErrorEntry(rawError);
    const latest = logs[0];

    if (
      latest &&
      latest.source === entry.source &&
      latest.code === entry.code &&
      latest.message === entry.message &&
      Math.abs(entry.timestamp - (latest.timestamp || 0)) < DEDUPE_WINDOW_MS
    ) {
      return logs;
    }

    logs.unshift(entry);
    return logs.slice(0, maxItems);
  }

  function formatErrorMarkdown(entry, includeStack = true) {
    const lines = [
      `- **[${entry.isoTime || new Date(entry.timestamp).toISOString()}]** \`${entry.source}\` / \`${entry.code}\`: ${entry.message}`,
    ];
    if (entry.detail) {
      lines.push(`  - Detail: \`${entry.detail}\``);
    }
    if (entry.context) {
      const ctxStr = Object.entries(entry.context)
        .map(([k, v]) => `${k}=${v}`)
        .join(', ');
      if (ctxStr) lines.push(`  - Context: \`${ctxStr}\``);
    }
    if (includeStack && entry.stack) {
      lines.push('  ```');
      lines.push(`  ${entry.stack.replace(/\n/g, '\n  ')}`);
      lines.push('  ```');
    }
    return lines.join('\n');
  }

  /**
   * Builds a GitHub issue title and markdown body from extension diagnostics.
   */
  function buildIssuePayload({
    version = 'unknown',
    diagnostic = null,
    otaMeta = null,
    spec = null,
    errors = [],
    userAgent = '',
    customNote = '',
  } = {}) {
    const safeVersion = sanitizeText(version, 32) || 'unknown';
    const safeErrors = Array.isArray(errors) ? errors : [];
    const latestError = safeErrors[0] || null;
    const diagState = sanitizeText(diagnostic?.state || 'unknown', 80);

    let title;
    if (diagState.startsWith('schema mismatch')) {
      title = `[Bug]: Schema mismatch on flow.google.com (v${safeVersion})`;
    } else if (latestError) {
      const shortMsg = sanitizeText(latestError.message, 60);
      title = `[Bug]: ${latestError.source}: ${shortMsg} (v${safeVersion})`;
    } else {
      title = `[Bug]: Issue report (v${safeVersion})`;
    }

    const buildBody = (maxErrors, includeStack, truncatedNote = false) => {
      const noteText = sanitizeText(customNote, 1000) || '_Describe what happened or what you expected to see._';
      const specVer = spec?.v ?? otaMeta?.specVersion ?? 'unknown';
      const otaStatus = otaMeta?.status || 'unknown';
      const appliedCount = typeof diagnostic?.applied === 'boolean'
        ? (diagnostic.applied ? 'yes' : 'no')
        : (diagnostic?.applied ?? 'unknown');

      const sections = [
        '### Description',
        noteText,
        '',
        '### Environment',
        `- **Extension Version:** \`${safeVersion}\``,
        `- **Engine State:** \`${diagState}\` (applied: \`${appliedCount}\`)`,
        `- **OTA Spec:** \`v${specVer}\` (status: \`${otaStatus}\`)`,
        `- **User Agent:** \`${sanitizeText(userAgent || 'unknown', 220)}\``,
        '',
        '### Recent Errors',
      ];

      if (safeErrors.length === 0) {
        sections.push('_No local errors recorded._');
      } else {
        const subset = safeErrors.slice(0, maxErrors);
        sections.push(...subset.map((e) => formatErrorMarkdown(e, includeStack)));
        if (safeErrors.length > maxErrors) {
          sections.push(`_…and ${safeErrors.length - maxErrors} older error(s) omitted._`);
        }
      }

      if (truncatedNote) {
        sections.push('', '_Note: Diagnostic output was shortened to fit GitHub URL limits. Use "Copy Diagnostics" in FlowPass to paste the full log._');
      }

      sections.push(
        '',
        '### Steps to Reproduce',
        '1. ',
        '2. ',
        '3. '
      );

      return sections.join('\n');
    };

    const fullMarkdown = buildBody(5, true, false);
    return {
      title,
      body: fullMarkdown,
      labels: ['bug'],
      buildBody,
    };
  }

  /**
   * Builds a pre-filled GitHub new-issue URL, automatically trimming diagnostics
   * if the URL exceeds MAX_ISSUE_URL_LENGTH.
   */
  function buildGitHubIssueUrl(options = {}) {
    const payload = buildIssuePayload(options);
    const makeUrl = (bodyText) => {
      const params = new URLSearchParams({
        labels: payload.labels.join(','),
        title: payload.title,
        body: bodyText,
      });
      return `${GITHUB_ISSUES_NEW_URL}?${params.toString()}`;
    };

    let url = makeUrl(payload.body);
    let truncated = false;

    if (url.length > MAX_ISSUE_URL_LENGTH) {
      truncated = true;
      const attempts = [
        payload.buildBody(3, false, true),
        payload.buildBody(1, false, true),
        payload.buildBody(0, false, true),
      ];
      for (const candidate of attempts) {
        const candidateUrl = makeUrl(candidate);
        url = candidateUrl;
        if (candidateUrl.length <= MAX_ISSUE_URL_LENGTH) {
          break;
        }
      }
    }

    return {
      url,
      truncated,
      title: payload.title,
      fullMarkdown: payload.body,
    };
  }

  const api = {
    GITHUB_REPO_URL,
    GITHUB_ISSUES_NEW_URL,
    MAX_STORED_ERRORS,
    MAX_ISSUE_URL_LENGTH,
    sanitizeText,
    normalizeErrorEntry,
    appendErrorLog,
    buildIssuePayload,
    buildGitHubIssueUrl,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.FlowPassErrorReporter = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
