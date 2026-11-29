import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  FolderArchive,
  FolderDown,
  HardDriveDownload,
  Laptop,
  MonitorDown,
  Share,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useApp } from '../context/AppContext';
import { createZipBlob, ZipEntryInput } from '../utils/zipBuilder';
import { OfflineSyncProgress, syncAllAppContentForOffline } from '../lib/offlineSync';
import { buildOfflineFolderPackage } from '../utils/offlineBundleBuilder';

const PUBLISHED_FALLBACK_URL = 'https://mrtech2xx9.github.io/EIRVANO-AI-LAST-VERSION-/';

function getLiveLaunchUrl(): string {
  if (typeof window === 'undefined') return PUBLISHED_FALLBACK_URL;
  const host = window.location.hostname;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.includes('aistudio.google.com') ||
    host.startsWith('ais-dev-')
  ) {
    return PUBLISHED_FALLBACK_URL;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

function triggerBlobDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  triggerBlobDownload(filename, new Blob([content], { type: mimeType }));
}

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  allowInInstalledMode?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  allowInInstalledMode = false,
}) => {
  const { language, siteSettings, subjects, chapters, materials, tests } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingHtml, setDownloadingHtml] = useState(false);
  const [bundleStatus, setBundleStatus] = useState<string | null>(null);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [syncProgress, setSyncProgress] = useState<OfflineSyncProgress | null>(null);
  const [syncDoneMessage, setSyncDoneMessage] = useState<string | null>(null);

  if (isInstalled && !allowInInstalledMode) {
    return null;
  }

  const appTitle =
    siteSettings.siteName && siteSettings.siteName !== 'Smart Study Hub'
      ? siteSettings.siteName
      : 'EIRVANO AI';

  const handlePrimaryClick = () => {
    setModalOpen(true);
  };

  const handleDownloadWindowsShortcut = () => {
    const targetUrl = getLiveLaunchUrl();
    const content = `[InternetShortcut]\r\nURL=${targetUrl}\r\n`;
    triggerFileDownload(`${appTitle}.url`, content, 'application/internet-shortcut');
  };

  const handleDownloadOfflineHtml = async () => {
    setDownloadingHtml(true);
    setBundleStatus(null);
    try {
      const targetUrl = getLiveLaunchUrl();
      const pkg = await buildOfflineFolderPackage({
        appTitle,
        liveUrl: targetUrl,
        siteSettings,
        subjects,
        chapters,
        materials,
        tests,
        embedFilesInsideHtml: true,
        onStatus: setBundleStatus,
      });
      triggerFileDownload(
        `${appTitle.replace(/\s+/g, '-')}-Offline.html`,
        pkg.html,
        'text/html;charset=utf-8'
      );
      setBundleStatus(
        language === 'ml'
          ? 'ഓഫ്‌ലൈൻ ഫയൽ ഡൗൺലോഡ് ചെയ്തു — ഇന്റർനെറ്റ് ഇല്ലാതെ തന്നെ തുറക്കാം!'
          : 'Offline HTML downloaded — tap to open everything offline!'
      );
    } finally {
      setDownloadingHtml(false);
    }
  };

  const handleDownloadFolderZip = async () => {
    setDownloadingZip(true);
    setBundleStatus(null);
    try {
      const targetUrl = getLiveLaunchUrl();
      const folderName = appTitle.replace(/[\\/:*?"<>|]/g, '').trim() || 'EIRVANO AI';

      const pkg = await buildOfflineFolderPackage({
        appTitle,
        liveUrl: targetUrl,
        siteSettings,
        subjects,
        chapters,
        materials,
        tests,
        embedFilesInsideHtml: true,
        onStatus: setBundleStatus,
      });

      const urlShortcut = `[InternetShortcut]\r\nURL=${targetUrl}\r\nIconIndex=0\r\n`;
      const linuxDesktop = `[Desktop Entry]\nEncoding=UTF-8\nName=${appTitle}\nType=Link\nURL=${targetUrl}\nIcon=text-html\n`;
      const readmeText = `${appTitle} - Complete Offline & Online Website Folder\r\n========================================================\r\nLive Website URL: ${targetUrl}\r\n\r\nHow to use (100% Offline & Online):\r\n1. Extract this ZIP folder completely.\r\n2. Double-click or tap "Open ${folderName}.html" (or "index.html") to browse ALL classes, subjects, chapters, saved PDFs, and practice tests EVEN WITHOUT INTERNET.\r\n3. Inside the "files" subfolder you will also find saved offline PDFs/notes.\r\n4. On Windows when online, double-click "Open-Online-Website.url" to jump straight to the live website.\r\n\r\nമലയാളം:\r\n1. ആദ്യം ഈ ZIP ഫോൾഡർ Extract ചെയ്യുക.\r\n2. ഇന്റർനെറ്റ് ഇല്ലാത്തപ്പോഴും എല്ലാം കാണാൻ "Open ${folderName}.html" (അല്ലെങ്കിൽ "index.html") തുറക്കുക.\r\n3. സേവ് ചെയ്ത PDF ഫയലുകൾ "files" എന്ന ഫോൾഡറിനുള്ളിലും ലഭ്യമാണ്.\r\n`;

      const entries: ZipEntryInput[] = [
        { name: `${folderName}/`, isDirectory: true },
        { name: `${folderName}/Open ${folderName}.html`, data: pkg.html },
        { name: `${folderName}/index.html`, data: pkg.html },
        { name: `${folderName}/Open-Online-Website.url`, data: urlShortcut },
        { name: `${folderName}/Open-Online-Website.desktop`, data: linuxDesktop },
        { name: `${folderName}/README.txt`, data: readmeText },
      ];

      if (pkg.logoBytes) {
        entries.push({
          name: `${folderName}/EIRVANO-AI-Logo.png`,
          data: pkg.logoBytes,
        });
      }

      if (pkg.attachedFiles.length > 0) {
        entries.push({ name: `${folderName}/files/`, isDirectory: true });
        for (const f of pkg.attachedFiles) {
          entries.push({
            name: `${folderName}/${f.relativePath}`,
            data: f.bytes,
          });
        }
      }

      const zipBlob = createZipBlob(entries);
      triggerBlobDownload(`${folderName.replace(/\s+/g, '-')}-Offline-Folder.zip`, zipBlob);
      setBundleStatus(
        language === 'ml'
          ? `ഓഫ്‌ലൈൻ ഫോൾഡർ (.zip) തയ്യാറായി (${pkg.attachedFiles.length} ഫയലുകൾ ഉൾപ്പെടുത്തി). Extract ചെയ്ത് "Open ${folderName}.html" തുറക്കുക.`
          : `Offline folder ready (${pkg.attachedFiles.length} attached files). Extract ZIP & open "Open ${folderName}.html".`
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        title={
          language === 'ml'
            ? 'കമ്പ്യൂട്ടറിലേക്ക് ഫോൾഡർ / ഓഫ്‌ലൈൻ ആപ്പ് ഡൗൺലോഡ് ചെയ്യുക'
            : 'Download Offline Folder / Install App'
        }
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#45C8FF]/40 bg-[#45C8FF]/10 hover:bg-[#45C8FF]/20 text-sky-700 dark:text-[#45C8FF] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-w-[40px] min-h-[40px] px-2.5 xl:px-3' : 'min-h-[40px] px-3'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <MonitorDown className="w-4 h-4 shrink-0" />
        <span className={compact ? 'hidden xl:inline' : ''}>
          {language === 'ml' ? 'ഫോൾഡർ / ഓഫ്‌ലൈൻ' : 'Folder / Offline'}
        </span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#0D1324] text-slate-900 dark:text-[#F5F7FF] p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-500/15 text-[#45C8FF]">
                  <Laptop className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold">
                    {language === 'ml'
                      ? 'ഓഫ്‌ലൈൻ ഫോൾഡർ & ആപ്പ്'
                      : `${appTitle} — Offline Folder & App`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                    {language === 'ml'
                      ? 'ഇന്റർനെറ്റ് ഇല്ലാത്തപ്പോഴും തൊട്ടാൽ ഉള്ളിലുള്ള എല്ലാം കാണാം'
                      : 'Open everything offline with one click — even without internet'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={() => void install().then((ok) => ok && setModalOpen(false))}
                className="w-full btn-3d btn-gradient-primary px-4 min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {language === 'ml'
                  ? 'കമ്പ്യൂട്ടർ / ഫോൺ ആപ്പ് ആയി ഇൻസ്റ്റാൾ ചെയ്യുക (Offline Ready)'
                  : `Install ${appTitle} App (Offline Ready)`}
              </button>
            )}

            <div className="space-y-2.5">
              {/* Complete Offline ZIP Folder + Direct Tap HTML */}
              <div className="p-3.5 rounded-xl border border-sky-500/40 bg-sky-500/10 space-y-2.5">
                <div className="text-xs font-semibold flex items-center gap-2 text-sky-700 dark:text-[#45C8FF]">
                  <FolderArchive className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'ml'
                      ? 'മുഴുവൻ വെബ്സൈറ്റും ഓഫ്‌ലൈൻ ഫോൾഡർ ആക്കി ഡൗൺലോഡ് ചെയ്യുക'
                      : 'Download Complete Offline Folder (.zip) or Direct File (.html)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                  {language === 'ml'
                    ? 'ക്ലാസുകൾ, വിഷയങ്ങൾ, അധ്യായങ്ങൾ, PDF-കൾ, ടെസ്റ്റുകൾ എല്ലാം ഇതിനകത്ത് ഉണ്ടാകും. ഫോണിൽ ZIP Extract ചെയ്യാൻ ബുദ്ധിമുട്ടാണെങ്കിൽ താഴെയുള്ള "നേരിട്ട് തുറക്കാവുന്ന ഫയൽ (.html)" ഡൗൺലോഡ് ചെയ്ത് തൊട്ടാൽ മതി!'
                    : 'Includes all classes, subjects, chapters, saved PDFs, and interactive practice tests inside so opening it offline shows everything immediately.'}
                </p>

                {bundleStatus && (
                  <div className="text-[11px] font-medium text-sky-800 dark:text-[#45C8FF] bg-white/70 dark:bg-[#070912]/70 rounded-lg px-2.5 py-2 border border-sky-500/30">
                    {bundleStatus}
                  </div>
                )}

                <button
                  type="button"
                  disabled={downloadingZip || downloadingHtml}
                  onClick={() => void handleDownloadFolderZip()}
                  className="w-full btn-3d btn-gradient-primary px-4 min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FolderDown className="w-4 h-4" />
                  <span>
                    {downloadingZip
                      ? language === 'ml'
                        ? 'ഓഫ്‌ലൈൻ ഫോൾഡർ തയ്യാറാക്കുന്നു...'
                        : 'Building Offline Folder...'
                      : language === 'ml'
                      ? `${appTitle} ഓഫ്‌ലൈൻ ഫോൾഡർ (.zip)`
                      : `Download ${appTitle} Offline Folder (.zip)`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={downloadingZip || downloadingHtml}
                  onClick={() => void handleDownloadOfflineHtml()}
                  className="w-full px-4 min-h-[40px] rounded-xl border border-sky-500/50 bg-white dark:bg-[#171D30] hover:border-[#45C8FF] text-sky-700 dark:text-[#45C8FF] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <FileDown className="w-4 h-4" />
                  <span>
                    {downloadingHtml
                      ? language === 'ml'
                        ? 'ഓഫ്‌ലൈൻ ഫയൽ നിർമ്മിക്കുന്നു...'
                        : 'Building Offline HTML...'
                      : language === 'ml'
                      ? 'നേരിട്ട് തൊട്ട് തുറക്കാവുന്ന ഓഫ്‌ലൈൻ ഫയൽ (.html)'
                      : 'Direct Tap Offline File (.html) — No ZIP Needed'}
                  </span>
                </button>
              </div>

              {/* Offline Browser Cache Sync */}
              <div className="p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 space-y-2">
                <div className="text-xs font-semibold flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <HardDriveDownload className="w-4 h-4 shrink-0" />
                  <span>
                    {language === 'ml'
                      ? 'ബ്രൗസറിൽ ഓഫ്‌ലൈൻ മോഡ് സേവ് ചെയ്യുക'
                      : 'Sync Website Content in Browser for Offline Use'}
                  </span>
                </div>
                {syncDoneMessage && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{syncDoneMessage}</span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={async () => {
                    setSyncingOffline(true);
                    setSyncDoneMessage(null);
                    try {
                      const res = await syncAllAppContentForOffline({
                        materials,
                        tests,
                        includeVideos: true,
                        onProgress: setSyncProgress,
                      });
                      setSyncDoneMessage(
                        language === 'ml'
                          ? `${res.cachedFiles} ഫയലുകളും ${res.cachedTests} ടെസ്റ്റുകളും ഓഫ്‌ലൈൻ മോഡിൽ തയ്യാറാണ്`
                          : `Ready offline: ${res.cachedFiles} study files & ${res.cachedTests} tests cached`
                      );
                    } finally {
                      setSyncingOffline(false);
                    }
                  }}
                  className="w-full px-4 min-h-[38px] rounded-xl border border-emerald-500/40 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <HardDriveDownload className="w-4 h-4" />
                  <span>
                    {syncingOffline && syncProgress
                      ? `${syncProgress.completed}/${syncProgress.total} — ${syncProgress.currentTitle.slice(0, 26)}`
                      : language === 'ml'
                      ? 'ഓഫ്‌ലൈൻ മോഡ് അപ്ഡേറ്റ് ചെയ്യുക'
                      : 'Cache All Lessons & PDFs Offline'}
                  </span>
                </button>
              </div>

              {/* Windows Direct URL Shortcut */}
              <button
                type="button"
                onClick={handleDownloadWindowsShortcut}
                className="w-full px-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-slate-50/70 dark:bg-[#070912]/60 hover:border-[#45C8FF] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#45C8FF]" />
                <span>
                  {language === 'ml'
                    ? 'Windows ഓൺലൈൻ ഷോർട്ട്കട്ട് (.url)'
                    : 'Windows Live Website Shortcut (.url)'}
                </span>
              </button>

              {isIOS && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/70 dark:bg-[#070912]/60 space-y-1 text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-[#45C8FF]" />
                    <span>iPhone / iPad (Safari)</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#A0A8BC]">
                    Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
