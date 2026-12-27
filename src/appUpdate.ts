import { APP_VERSION, DEFAULT_GITHUB_REPO } from './appVersion';

const UPDATE_REPO_STORAGE_KEY = 'wicksy_update_github_repo_v1';
const DISMISSED_VERSION_STORAGE_KEY = 'wicksy_dismissed_update_version_v1';

export interface AppUpdateInfo {
  version: string;
  tagName: string;
  title: string;
  notes: string;
  downloadUrl: string;
  publishedAt?: string;
}

export function normalizeGithubRepo(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const match = trimmed.match(/^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/);
  return match ? match[1] : '';
}

export function getSavedUpdateRepo(): string {
  try {
    const saved = window.localStorage.getItem(UPDATE_REPO_STORAGE_KEY);
    if (saved) {
      const normalized = normalizeGithubRepo(saved);
      if (normalized) return normalized;
    }
  } catch {
    // ignore storage errors
  }
  return normalizeGithubRepo(DEFAULT_GITHUB_REPO);
}

export function saveUpdateRepo(raw: string): string {
  const normalized = normalizeGithubRepo(raw);
  try {
    if (normalized) {
      window.localStorage.setItem(UPDATE_REPO_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(UPDATE_REPO_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function normalizeVersionString(raw: string): string {
  const dotted = raw.match(/(\d+\.\d+(?:\.\d+)?)/);
  if (dotted) return dotted[1];
  const single = raw.match(/(\d+)/);
  // Map legacy single-number tags (e.g. v1, v2, v15) onto 0.x so they compare cleanly with 0.14+
  if (single) return `0.${Number(single[1])}`;
  return '';
}

export function compareAppVersions(a: string, b: string): number {
  const pa = normalizeVersionString(a).split('.').map((n) => Number(n) || 0);
  const pb = normalizeVersionString(b).split('.').map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function getDismissedUpdateVersion(): string {
  try {
    const val = window.localStorage.getItem(DISMISSED_VERSION_STORAGE_KEY) || '';
    return normalizeVersionString(val);
  } catch {
    return '';
  }
}

export function dismissUpdateVersion(version: string): void {
  try {
    const normalized = normalizeVersionString(version);
    if (normalized) {
      window.localStorage.setItem(DISMISSED_VERSION_STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
}

function parseReleaseVersion(tag: string, title?: string): string {
  const fromTag = normalizeVersionString(tag);
  if (fromTag) return fromTag;
  return normalizeVersionString(title || '');
}

export async function checkForAppUpdate(options?: {
  repoOverride?: string;
  ignoreDismissed?: boolean;
}): Promise<{
  status: 'unconfigured' | 'up_to_date' | 'update_available' | 'error';
  currentVersion: string;
  repo: string;
  update?: AppUpdateInfo;
  errorMessage?: string;
}> {
  const repo = options?.repoOverride !== undefined
    ? normalizeGithubRepo(options.repoOverride)
    : getSavedUpdateRepo();

  if (!repo) {
    return { status: 'unconfigured', currentVersion: APP_VERSION, repo: '' };
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });

    if (res.status === 404) {
      return {
        status: 'up_to_date',
        currentVersion: APP_VERSION,
        repo,
      };
    }

    if (!res.ok) {
      return {
        status: 'error',
        currentVersion: APP_VERSION,
        repo,
        errorMessage: `GitHub returned status ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const tagName = data.tag_name || '';
    const title = data.name || tagName || 'New Update';
    const remoteVersion = parseReleaseVersion(tagName, title);

    if (!remoteVersion || compareAppVersions(remoteVersion, APP_VERSION) <= 0) {
      return { status: 'up_to_date', currentVersion: APP_VERSION, repo };
    }

    const dismissed = getDismissedUpdateVersion();
    if (!options?.ignoreDismissed && dismissed && compareAppVersions(remoteVersion, dismissed) <= 0) {
      return { status: 'up_to_date', currentVersion: APP_VERSION, repo };
    }

    const apkAsset = Array.isArray(data.assets)
      ? data.assets.find(
          (a) =>
            typeof a.name === 'string' &&
            a.name.toLowerCase().endsWith('.apk') &&
            typeof a.browser_download_url === 'string'
        )
      : undefined;

    const downloadUrl = apkAsset?.browser_download_url || data.html_url || '';
    if (!downloadUrl) {
      return {
        status: 'error',
        currentVersion: APP_VERSION,
        repo,
        errorMessage: 'Release found, but no APK download link was attached.',
      };
    }

    return {
      status: 'update_available',
      currentVersion: APP_VERSION,
      repo,
      update: {
        version: remoteVersion,
        tagName: tagName || `v${remoteVersion}`,
        title,
        notes: (data.body || '').trim(),
        downloadUrl,
        publishedAt: data.published_at,
      },
    };
  } catch {
    return {
      status: 'error',
      currentVersion: APP_VERSION,
      repo,
      errorMessage: 'Could not reach GitHub. Check your internet connection.',
    };
  }
}
