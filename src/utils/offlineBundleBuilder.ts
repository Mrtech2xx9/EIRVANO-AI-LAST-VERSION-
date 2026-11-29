import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { extractCloudFileId, isCloudFileUrl, resolveCloudFileUrl } from '../lib/cloudFileStorage';
import { getTestQuestionsOfflineCache, saveTestQuestionsOfflineCache } from '../lib/firestoreService';
import { Chapter, Material, SiteSettings, Subject, Test, TestQuestion } from '../types';

export interface OfflineBundleParams {
  appTitle: string;
  liveUrl: string;
  siteSettings: SiteSettings;
  subjects: Subject[];
  chapters: Chapter[];
  materials: Material[];
  tests: Test[];
  embedFilesInsideHtml?: boolean;
  onStatus?: (message: string) => void;
}

export interface OfflineFolderPackage {
  html: string;
  attachedFiles: Array<{ relativePath: string; bytes: Uint8Array }>;
  logoBytes?: Uint8Array;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + sliceSize)));
  }
  return btoa(parts.join(''));
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const mime = blob.type || 'application/octet-stream';
  return `data:${mime};base64,${uint8ToBase64(new Uint8Array(buf))}`;
}

function safeJsonEmbed(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function sanitizeFileSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'study_file';
}

async function loadBlobForOfflineMaterial(material: Material): Promise<Blob | null> {
  try {
    if (isCloudFileUrl(material.fileUrl)) {
      const fileId = extractCloudFileId(material.fileUrl);
      if (fileId && typeof window !== 'undefined' && 'caches' in window) {
        const cache = await window.caches.open('eirvano-offline-cloudfiles-v1');
        const match = await cache.match(
          `https://eirvano-offline.local/cloudfiles/${encodeURIComponent(fileId)}`
        );
        if (match) return await match.blob();
      }
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const objUrl = await resolveCloudFileUrl(material.fileUrl);
        if (objUrl) {
          const resp = await fetch(objUrl);
          if (resp.ok) return await resp.blob();
        }
      }
      return null;
    }

    if (material.fileUrl.startsWith('/api/storage/files/') || material.fileUrl.startsWith('./') || material.fileUrl.startsWith('/assets/')) {
      const absUrl = new URL(material.fileUrl, window.location.href).href;
      if (typeof window !== 'undefined' && 'caches' in window) {
        const match = await window.caches.match(absUrl);
        if (match) return await match.blob();
      }
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const resp = await fetch(absUrl, { credentials: 'same-origin' });
        if (resp.ok) return await resp.blob();
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function buildOfflineFolderPackage(params: OfflineBundleParams): Promise<OfflineFolderPackage> {
  const {
    appTitle,
    liveUrl,
    siteSettings,
    subjects,
    chapters,
    materials,
    tests,
    embedFilesInsideHtml = true,
    onStatus,
  } = params;

  onStatus?.('Collecting logo & branding...');
  let logoDataUrl = '';
  let logoBytes: Uint8Array | undefined;
  try {
    const logoResp = await fetch('./pwa-192x192.png');
    if (logoResp.ok) {
      const logoBlob = await logoResp.blob();
      logoBytes = new Uint8Array(await logoBlob.arrayBuffer());
      logoDataUrl = await blobToDataUrl(logoBlob);
    }
  } catch {
    // optional
  }

  onStatus?.('Preparing tests & questions for offline mode...');
  const publishedTests = tests.filter((t) => t.status === 'published');
  const testQuestionsMap: Record<string, TestQuestion[]> = {};

  for (const test of publishedTests) {
    let qs = getTestQuestionsOfflineCache(test.id);
    if (qs.length === 0 && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'testQuestions'),
            where('testId', '==', test.id),
            where('status', '==', 'published')
          )
        );
        qs = snap.docs
          .map((d) => ({ ...(d.data() as TestQuestion), id: d.id }))
          .sort((a, b) => a.order - b.order);
        if (qs.length > 0) saveTestQuestionsOfflineCache(test.id, qs);
      } catch {
        // ignore
      }
    }
    testQuestionsMap[test.id] = qs;
  }

  onStatus?.('Packaging offline PDFs & notes...');
  const publishedMaterials = materials.filter((m) => m.status === 'published');
  const attachedFiles: Array<{ relativePath: string; bytes: Uint8Array }> = [];
  const inlineDataMap: Record<string, string> = {};
  const relativeFileMap: Record<string, string> = {};

  let totalAttachedBytes = 0;
  let totalInlineBytes = 0;
  const MAX_ATTACHED_BYTES = 28 * 1024 * 1024;
  const MAX_INLINE_BYTES = 10 * 1024 * 1024;

  for (const mat of publishedMaterials) {
    if (mat.fileUrl.startsWith('data:')) {
      inlineDataMap[mat.id] = mat.fileUrl;
      continue;
    }
    const blob = await loadBlobForOfflineMaterial(mat);
    if (!blob || blob.size === 0) continue;

    const extMatch = (mat.fileName || '').match(/\.[a-zA-Z0-9]+$/);
    const fallbackExt =
      mat.mimeType === 'application/pdf'
        ? '.pdf'
        : mat.mimeType?.startsWith('image/')
        ? '.png'
        : mat.mimeType?.startsWith('video/')
        ? '.mp4'
        : '.bin';
    const fileName = `${sanitizeFileSegment(mat.title)}_${sanitizeFileSegment(mat.id).slice(-8)}${extMatch ? extMatch[0] : fallbackExt}`;

    if (totalAttachedBytes + blob.size <= MAX_ATTACHED_BYTES) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      attachedFiles.push({ relativePath: `files/${fileName}`, bytes });
      relativeFileMap[mat.id] = `./files/${fileName}`;
      totalAttachedBytes += bytes.length;
    }

    if (embedFilesInsideHtml && totalInlineBytes + blob.size <= MAX_INLINE_BYTES) {
      inlineDataMap[mat.id] = await blobToDataUrl(blob);
      totalInlineBytes += blob.size;
    }
  }

  onStatus?.('Generating offline portal...');

  const payload = {
    appTitle,
    tagline: siteSettings.tagline || 'Classes 1–10 Kerala SCERT & CBSE NCERT',
    liveUrl,
    logoDataUrl,
    generatedAt: new Date().toISOString(),
    subjects: subjects.filter((s) => s.isPublic !== false),
    chapters: chapters.filter((c) => c.isPublic !== false),
    materials: publishedMaterials.map((m) => ({
      ...m,
      offlineDataUrl: inlineDataMap[m.id] || '',
      offlineRelPath: relativeFileMap[m.id] || '',
    })),
    tests: publishedTests,
    testQuestionsMap,
  };

  const safeTitle = appTitle.replace(/[<>&"]/g, '');
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Offline Portal</title>
  <style>
    :root {
      --bg: #070912;
      --surface: #0f1526;
      --surface2: #161e35;
      --border: rgba(79, 140, 255, 0.25);
      --text: #f5f7ff;
      --muted: #9aa5c4;
      --accent: #45c8ff;
      --accent2: #4f8cff;
      --ok: #10b981;
      --warn: #f59e0b;
    }
    body.light {
      --bg: #f4f7fb;
      --surface: #ffffff;
      --surface2: #eef3fb;
      --border: rgba(15, 23, 42, 0.12);
      --text: #0f172a;
      --muted: #475569;
      --accent: #0284c7;
      --accent2: #2563eb;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 10px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }
    .brand img { width: 34px; height: 34px; border-radius: 999px; border: 1px solid var(--accent); object-fit: cover; }
    .badge { font-size: 11px; padding: 3px 8px; border-radius: 6px; background: rgba(16,185,129,0.16); color: #34d399; border: 1px solid rgba(16,185,129,0.35); font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    button, .btn {
      font-family: inherit;
      cursor: pointer;
      border: 1px solid var(--border);
      background: var(--surface2);
      color: var(--text);
      border-radius: 8px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-primary {
      background: linear-gradient(135deg, var(--accent2), var(--accent));
      color: #fff;
      border-color: transparent;
    }
    .container { max-width: 1180px; margin: 0 auto; padding: 16px; }
    .controls {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    label { display: block; font-size: 11px; color: var(--muted); margin-bottom: 4px; font-weight: 600; }
    select, input[type="text"], textarea {
      width: 100%;
      padding: 9px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface2);
      color: var(--text);
      font-size: 13px;
    }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .tab.active { background: linear-gradient(135deg, var(--accent2), var(--accent)); color: #fff; border-color: transparent; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
    }
    .card h3 { margin: 0; font-size: 15px; line-height: 1.35; }
    .meta { font-size: 12px; color: var(--muted); line-height: 1.4; }
    .pill {
      display: inline-block;
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 5px;
      background: rgba(79,140,255,0.14);
      color: var(--accent);
      border: 1px solid var(--border);
    }
    .viewer {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      margin-top: 16px;
    }
    .viewer iframe, .viewer video { width: 100%; height: 520px; border: 1px solid var(--border); border-radius: 10px; background: #fff; }
    .viewer video { background: #000; height: auto; max-height: 520px; }
    .empty {
      background: var(--surface);
      border: 1px dashed var(--border);
      border-radius: 14px;
      padding: 28px;
      text-align: center;
      color: var(--muted);
      font-size: 13px;
    }
    .quiz-q {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 12px;
    }
    .quiz-opt {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface2);
      margin-top: 6px;
      cursor: pointer;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span id="logoWrap"></span>
      <span id="appTitle">EIRVANO AI</span>
      <span class="badge" id="offlineBadge">Offline Ready</span>
    </div>
    <div class="actions">
      <button type="button" id="langBtn">മലയാളം / EN</button>
      <button type="button" id="themeBtn">Theme</button>
      <a id="liveLink" class="btn btn-primary" href="#" target="_blank" rel="noopener noreferrer">Open Live Website</a>
    </div>
  </header>

  <main class="container">
    <div class="controls">
      <div>
        <label id="lblCurr">Curriculum</label>
        <select id="selCurr">
          <option value="kerala_scert">Kerala State (SCERT)</option>
          <option value="cbse_ncert">CBSE (NCERT)</option>
        </select>
      </div>
      <div>
        <label id="lblClass">Class</label>
        <select id="selClass"></select>
      </div>
      <div>
        <label id="lblSub">Subject</label>
        <select id="selSub"></select>
      </div>
      <div>
        <label id="lblSearch">Search</label>
        <input type="text" id="searchInput" placeholder="Search chapters, notes, tests..." />
      </div>
    </div>

    <div class="tabs">
      <button type="button" class="tab active" data-tab="subjects" id="tabSubjects">Subjects &amp; Chapters</button>
      <button type="button" class="tab" data-tab="library" id="tabLibrary">Study Library (PDFs &amp; Notes)</button>
      <button type="button" class="tab" data-tab="videos" id="tabVideos">Video Lessons</button>
      <button type="button" class="tab" data-tab="tests" id="tabTests">Practice Tests</button>
    </div>

    <div id="contentArea"></div>
    <div id="viewerArea"></div>
  </main>

  <script id="eirvano-data" type="application/json">${safeJsonEmbed(payload)}</script>
  <script>
    (function() {
      var data = JSON.parse(document.getElementById('eirvano-data').textContent || '{}');
      var state = {
        lang: 'ml',
        curr: 'kerala_scert',
        cls: 10,
        subId: '',
        chapId: '',
        tab: 'subjects',
        search: '',
        activeDoc: null,
        activeTest: null,
        quizAnswers: {},
        quizResult: null
      };

      var labels = {
        en: {
          offlineBadge: 'Offline Mode Ready',
          liveLink: 'Open Live Website',
          curr: 'Curriculum',
          cls: 'Class',
          sub: 'Subject',
          allSubs: 'All Subjects',
          search: 'Search',
          tabSubjects: 'Subjects & Chapters',
          tabLibrary: 'Study Library (PDFs & Notes)',
          tabVideos: 'Video Lessons',
          tabTests: 'Practice Tests',
          openFile: 'Open Document',
          downloadFile: 'Download File',
          startTest: 'Start Offline Test',
          submitTest: 'Submit Test',
          backTests: 'Back to Tests',
          noItems: 'No items match this Class/Subject selection yet.'
        },
        ml: {
          offlineBadge: 'ഓഫ്‌ലൈൻ മോഡ് റെഡി',
          liveLink: 'ഓൺലൈൻ വെബ്സൈറ്റ് തുറക്കുക',
          curr: 'സിലബസ്',
          cls: 'ക്ലാസ്',
          sub: 'വിഷയം',
          allSubs: 'എല്ലാ വിഷയങ്ങളും',
          search: 'തിരയുക',
          tabSubjects: 'വിഷയങ്ങളും അധ്യായങ്ങളും',
          tabLibrary: 'PDF-കളും നോട്ടുകളും',
          tabVideos: 'വീഡിയോ ക്ലാസുകൾ',
          tabTests: 'പ്രാക്ടീസ് ടെസ്റ്റുകൾ',
          openFile: 'തുറക്കുക',
          downloadFile: 'ഡൗൺലോഡ്',
          startTest: 'ടെസ്റ്റ് തുടങ്ങുക',
          submitTest: 'ഉത്തരങ്ങൾ സമർപ്പിക്കുക',
          backTests: 'ടെസ്റ്റ് ലിസ്റ്റിലേക്ക് മടങ്ങുക',
          noItems: 'ഈ ക്ലാസ്സിലോ വിഷയത്തിലോ ഇപ്പോൾ ഫയലുകൾ ഇല്ല.'
        }
      };

      document.getElementById('appTitle').textContent = data.appTitle || 'EIRVANO AI';
      document.getElementById('liveLink').href = data.liveUrl || 'https://mrtech2xx9.github.io/EIRVANO-AI-LAST-VERSION-/';
      if (data.logoDataUrl) {
        var img = document.createElement('img');
        img.src = data.logoDataUrl;
        img.alt = 'Logo';
        document.getElementById('logoWrap').appendChild(img);
      }

      var selCurr = document.getElementById('selCurr');
      var selClass = document.getElementById('selClass');
      var selSub = document.getElementById('selSub');
      var searchInput = document.getElementById('searchInput');

      for (var c = 1; c <= 10; c++) {
        var opt = document.createElement('option');
        opt.value = String(c);
        opt.textContent = 'Class ' + c;
        if (c === 10) opt.selected = true;
        selClass.appendChild(opt);
      }

      function esc(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function getFilteredSubjects() {
        return (data.subjects || []).filter(function(s) {
          return s.curriculumId === state.curr && Number(s.classNumber) === Number(state.cls);
        });
      }

      function populateSubjects() {
        var t = labels[state.lang];
        var subs = getFilteredSubjects();
        selSub.innerHTML = '';
        var allOpt = document.createElement('option');
        allOpt.value = '';
        allOpt.textContent = t.allSubs + ' (' + subs.length + ')';
        selSub.appendChild(allOpt);
        subs.forEach(function(s) {
          var o = document.createElement('option');
          o.value = s.id;
          o.textContent = s.nameMl ? s.name + ' (' + s.nameMl + ')' : s.name;
          selSub.appendChild(o);
        });
        if (!subs.some(function(s) { return s.id === state.subId; })) {
          state.subId = '';
        }
        selSub.value = state.subId;
      }

      function resolveOfflineSource(m) {
        if (m.offlineRelPath && window.location.protocol === 'file:') return m.offlineRelPath;
        if (m.offlineDataUrl) return m.offlineDataUrl;
        if (m.offlineRelPath) return m.offlineRelPath;
        return m.fileUrl || '';
      }

      function hasOfflineLocalFile(m) {
        return Boolean(m.offlineDataUrl || m.offlineRelPath || (m.fileUrl && m.fileUrl.indexOf('data:') === 0));
      }

      function updateTexts() {
        var t = labels[state.lang];
        document.getElementById('offlineBadge').textContent = t.offlineBadge;
        document.getElementById('liveLink').textContent = t.liveLink;
        document.getElementById('lblCurr').textContent = t.curr;
        document.getElementById('lblClass').textContent = t.cls;
        document.getElementById('lblSub').textContent = t.sub;
        document.getElementById('lblSearch').textContent = t.search;
        document.getElementById('tabSubjects').textContent = t.tabSubjects;
        document.getElementById('tabLibrary').textContent = t.tabLibrary;
        document.getElementById('tabVideos').textContent = t.tabVideos;
        document.getElementById('tabTests').textContent = t.tabTests;
      }

      function renderViewer() {
        var viewer = document.getElementById('viewerArea');
        viewer.innerHTML = '';
        var m = state.activeDoc;
        if (!m) return;
        var src = resolveOfflineSource(m);
        var isSaved = hasOfflineLocalFile(m);
        var box = document.createElement('div');
        box.className = 'viewer';

        var header = '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">'
          + '<div><h3 style="margin:0">' + esc(m.title) + '</h3>'
          + '<div class="meta">' + esc(m.materialType) + ' · Class ' + esc(m.classNumber) + (isSaved ? ' · Saved Offline' : ' · External Link') + '</div></div>'
          + '<div class="actions">'
          + (src ? '<a class="btn btn-primary" href="' + esc(src) + '" target="_blank" rel="noopener noreferrer">' + labels[state.lang].openFile + '</a>' : '')
          + (src && isSaved ? '<a class="btn" href="' + esc(src) + '" download="' + esc(m.fileName || m.title) + '">' + labels[state.lang].downloadFile + '</a>' : '')
          + '<button type="button" id="closeViewerBtn">✕</button>'
          + '</div></div>';

        var body = '';
        if (!src) {
          body = '<div class="empty">No file source attached.</div>';
        } else if (!isSaved && !navigator.onLine) {
          body = '<div class="empty">This item points to an external online URL (' + esc(src) + '). Connect to the internet to open external links, or use the offline-saved files marked "Saved Offline".</div>';
        } else if (m.materialType === 'video' && isSaved) {
          body = '<video controls playsinline src="' + esc(src) + '"></video>';
        } else if ((m.mimeType || '').indexOf('image/') === 0) {
          body = '<img src="' + esc(src) + '" alt="' + esc(m.title) + '" style="max-width:100%;border-radius:10px;" />';
        } else {
          body = '<iframe src="' + esc(src) + '" title="' + esc(m.title) + '"></iframe>';
        }

        box.innerHTML = header + body;
        viewer.appendChild(box);
        document.getElementById('closeViewerBtn').onclick = function() {
          state.activeDoc = null;
          renderViewer();
        };
      }

      function render() {
        updateTexts();
        var area = document.getElementById('contentArea');
        area.innerHTML = '';
        var t = labels[state.lang];
        var q = (state.search || '').trim().toLowerCase();

        if (state.tab === 'subjects') {
          var subs = getFilteredSubjects().filter(function(s) {
            return !q || (s.name || '').toLowerCase().indexOf(q) >= 0 || (s.nameMl || '').toLowerCase().indexOf(q) >= 0;
          });
          var chaps = (data.chapters || []).filter(function(ch) {
            if (ch.curriculumId !== state.curr || Number(ch.classNumber) !== Number(state.cls)) return false;
            if (state.subId && ch.subjectId !== state.subId) return false;
            if (q && (ch.name || '').toLowerCase().indexOf(q) < 0 && (ch.nameMl || '').toLowerCase().indexOf(q) < 0) return false;
            return true;
          }).sort(function(a, b) { return (a.chapterNumber || a.order || 0) - (b.chapterNumber || b.order || 0); });

          if (!state.subId && subs.length > 0) {
            var sGrid = document.createElement('div');
            sGrid.className = 'grid';
            sGrid.style.marginBottom = '16px';
            subs.forEach(function(s) {
              var count = (data.chapters || []).filter(function(ch) { return ch.subjectId === s.id; }).length;
              var matsCount = (data.materials || []).filter(function(m) { return m.subjectId === s.id; }).length;
              var card = document.createElement('div');
              card.className = 'card';
              card.innerHTML = '<div><span class="pill">' + esc(s.code || 'SUBJECT') + '</span>'
                + '<h3 style="margin-top:8px">' + esc(s.name) + (s.nameMl ? ' · ' + esc(s.nameMl) : '') + '</h3>'
                + '<div class="meta">' + count + ' chapters · ' + matsCount + ' files</div></div>'
                + '<button type="button" class="btn-primary">Open Subject</button>';
              card.querySelector('button').onclick = function() {
                state.subId = s.id;
                selSub.value = s.id;
                render();
              };
              sGrid.appendChild(card);
            });
            area.appendChild(sGrid);
          }

          if (chaps.length > 0) {
            var cGrid = document.createElement('div');
            cGrid.className = 'grid';
            chaps.forEach(function(ch) {
              var chMats = (data.materials || []).filter(function(m) { return m.chapterId === ch.id; });
              var card = document.createElement('div');
              card.className = 'card';
              card.innerHTML = '<div><span class="pill">Chapter ' + esc(ch.chapterNumber) + '</span>'
                + '<h3 style="margin-top:8px">' + esc(ch.name) + (ch.nameMl ? ' · ' + esc(ch.nameMl) : '') + '</h3>'
                + '<div class="meta">' + esc(ch.summary || '') + '</div>'
                + '<div class="meta" style="margin-top:6px">' + chMats.length + ' materials attached</div></div>'
                + '<button type="button">View Materials</button>';
              card.querySelector('button').onclick = function() {
                state.subId = ch.subjectId;
                state.chapId = ch.id;
                state.tab = 'library';
                setActiveTabBtn('library');
                render();
              };
              cGrid.appendChild(card);
            });
            area.appendChild(cGrid);
          } else if (subs.length === 0) {
            area.innerHTML = '<div class="empty">' + t.noItems + '</div>';
          }
          return;
        }

        if (state.tab === 'library' || state.tab === 'videos') {
          var isVideoTab = state.tab === 'videos';
          var list = (data.materials || []).filter(function(m) {
            if (m.curriculumId !== state.curr || Number(m.classNumber) !== Number(state.cls)) return false;
            if (state.subId && m.subjectId !== state.subId) return false;
            if (state.chapId && m.chapterId !== state.chapId) return false;
            if (isVideoTab && m.materialType !== 'video') return false;
            if (!isVideoTab && m.materialType === 'video') return false;
            if (q && (m.title || '').toLowerCase().indexOf(q) < 0 && (m.description || '').toLowerCase().indexOf(q) < 0) return false;
            return true;
          });
          if (list.length === 0) {
            area.innerHTML = '<div class="empty">' + t.noItems + '</div>';
            return;
          }
          var mGrid = document.createElement('div');
          mGrid.className = 'grid';
          list.forEach(function(m) {
            var saved = hasOfflineLocalFile(m);
            var card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = '<div><div style="display:flex;justify-content:space-between;gap:6px;align-items:center">'
              + '<span class="pill">' + esc(m.materialType) + '</span>'
              + '<span class="meta">' + (saved ? 'Offline Ready' : 'Online Link') + '</span></div>'
              + '<h3 style="margin-top:8px">' + esc(m.title) + '</h3>'
              + '<div class="meta">' + esc(m.chapterName || '') + '</div></div>'
              + '<button type="button" class="btn-primary">' + t.openFile + '</button>';
            card.querySelector('button').onclick = function() {
              state.activeDoc = m;
              renderViewer();
              document.getElementById('viewerArea').scrollIntoView({ behavior: 'smooth' });
            };
            mGrid.appendChild(card);
          });
          area.appendChild(mGrid);
          return;
        }

        if (state.tab === 'tests') {
          if (state.activeTest) {
            var test = state.activeTest;
            var qs = (data.testQuestionsMap && data.testQuestionsMap[test.id]) || [];
            var wrap = document.createElement('div');
            var topRow = document.createElement('div');
            topRow.className = 'card';
            topRow.style.marginBottom = '12px';
            topRow.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
              + '<div><h3>' + esc(test.title) + '</h3><div class="meta">' + qs.length + ' questions · ' + esc(test.totalMarks) + ' marks</div></div>'
              + '<button type="button" id="backTestsBtn">' + t.backTests + '</button></div>';
            wrap.appendChild(topRow);

            if (qs.length === 0) {
              var emptyQ = document.createElement('div');
              emptyQ.className = 'empty';
              emptyQ.textContent = 'No questions cached for this test yet.';
              wrap.appendChild(emptyQ);
            } else if (state.quizResult) {
              var resCard = document.createElement('div');
              resCard.className = 'card';
              resCard.innerHTML = '<h3>Score: ' + state.quizResult.score + ' / ' + state.quizResult.total + ' (' + state.quizResult.pct + '%)</h3>';
              state.quizResult.items.forEach(function(it, idx) {
                var div = document.createElement('div');
                div.className = 'quiz-q';
                div.innerHTML = '<div><strong>Q' + (idx + 1) + '. ' + esc(it.prompt) + '</strong></div>'
                  + '<div class="meta">Your Answer: ' + esc(it.userAns || '(none)') + ' · Correct: ' + esc(it.correct) + ' — ' + (it.ok ? '✓ Correct' : '✗ Incorrect') + '</div>'
                  + (it.explanation ? '<div class="meta" style="margin-top:4px">' + esc(it.explanation) + '</div>' : '');
                resCard.appendChild(div);
              });
              wrap.appendChild(resCard);
            } else {
              qs.forEach(function(question, idx) {
                var qBox = document.createElement('div');
                qBox.className = 'quiz-q';
                qBox.innerHTML = '<div><strong>Q' + (idx + 1) + '. ' + esc(question.prompt) + '</strong> <span class="meta">(' + esc(question.marks || 1) + ' marks)</span></div>';
                var opts = Array.isArray(question.options) && question.options.length > 0
                  ? question.options
                  : (question.questionType === 'true_false' ? ['True', 'False'] : []);
                if (opts.length > 0) {
                  opts.forEach(function(optVal) {
                    var lbl = document.createElement('label');
                    lbl.className = 'quiz-opt';
                    var radio = document.createElement('input');
                    radio.type = 'radio';
                    radio.name = 'q_' + question.id;
                    radio.value = optVal;
                    radio.checked = state.quizAnswers[question.id] === optVal;
                    radio.onchange = function() { state.quizAnswers[question.id] = optVal; };
                    lbl.appendChild(radio);
                    lbl.appendChild(document.createTextNode(optVal));
                    qBox.appendChild(lbl);
                  });
                } else {
                  var inp = document.createElement('input');
                  inp.type = 'text';
                  inp.placeholder = 'Type your answer...';
                  inp.style.marginTop = '8px';
                  inp.value = state.quizAnswers[question.id] || '';
                  inp.oninput = function(ev) { state.quizAnswers[question.id] = ev.target.value; };
                  qBox.appendChild(inp);
                }
                wrap.appendChild(qBox);
              });
              var subBtn = document.createElement('button');
              subBtn.type = 'button';
              subBtn.className = 'btn-primary';
              subBtn.textContent = t.submitTest;
              subBtn.onclick = function() {
                var score = 0;
                var total = 0;
                var items = qs.map(function(question) {
                  var ans = (state.quizAnswers[question.id] || '').trim();
                  var corr = (question.correctAnswer || '').trim();
                  var ok = ans.toLowerCase() === corr.toLowerCase();
                  var marks = Number(question.marks || 1);
                  total += marks;
                  if (ok) score += marks;
                  return { prompt: question.prompt, userAns: ans, correct: corr, ok: ok, explanation: question.explanation || '' };
                });
                state.quizResult = { score: score, total: total || 1, pct: Math.round((score / (total || 1)) * 100), items: items };
                render();
              };
              wrap.appendChild(subBtn);
            }
            area.appendChild(wrap);
            document.getElementById('backTestsBtn').onclick = function() {
              state.activeTest = null;
              state.quizAnswers = {};
              state.quizResult = null;
              render();
            };
            return;
          }

          var tList = (data.tests || []).filter(function(test) {
            if (test.curriculumId !== state.curr || Number(test.classNumber) !== Number(state.cls)) return false;
            if (state.subId && test.subjectId !== state.subId) return false;
            if (q && (test.title || '').toLowerCase().indexOf(q) < 0) return false;
            return true;
          });
          if (tList.length === 0) {
            area.innerHTML = '<div class="empty">' + t.noItems + '</div>';
            return;
          }
          var tGrid = document.createElement('div');
          tGrid.className = 'grid';
          tList.forEach(function(test) {
            var card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = '<div><span class="pill">' + esc(test.category) + '</span>'
              + '<h3 style="margin-top:8px">' + esc(test.title) + '</h3>'
              + '<div class="meta">' + esc(test.questionCount) + ' questions · ' + esc(test.durationMinutes) + ' mins</div></div>'
              + '<button type="button" class="btn-primary">' + t.startTest + '</button>';
            card.querySelector('button').onclick = function() {
              state.activeTest = test;
              state.quizAnswers = {};
              state.quizResult = null;
              render();
            };
            tGrid.appendChild(card);
          });
          area.appendChild(tGrid);
        }
      }

      function setActiveTabBtn(tabId) {
        document.querySelectorAll('.tab').forEach(function(el) {
          el.classList.toggle('active', el.getAttribute('data-tab') === tabId);
        });
      }

      selCurr.onchange = function() { state.curr = selCurr.value; state.chapId = ''; populateSubjects(); render(); };
      selClass.onchange = function() { state.cls = Number(selClass.value); state.chapId = ''; populateSubjects(); render(); };
      selSub.onchange = function() { state.subId = selSub.value; state.chapId = ''; render(); };
      searchInput.oninput = function() { state.search = searchInput.value; render(); };

      document.getElementById('langBtn').onclick = function() {
        state.lang = state.lang === 'ml' ? 'en' : 'ml';
        populateSubjects();
        render();
      };
      document.getElementById('themeBtn').onclick = function() {
        document.body.classList.toggle('light');
      };
      document.querySelectorAll('.tab').forEach(function(btn) {
        btn.onclick = function() {
          state.tab = btn.getAttribute('data-tab');
          state.chapId = '';
          setActiveTabBtn(state.tab);
          render();
        };
      });

      populateSubjects();
      render();
    })();
  </script>
</body>
</html>`;

  return { html, attachedFiles, logoBytes };
}
