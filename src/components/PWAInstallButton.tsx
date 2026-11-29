import React, { useState } from 'react';
import { Download, ExternalLink, FolderDown, Laptop, MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useApp } from '../context/AppContext';

const PUBLISHED_FALLBACK_URL = 'https://mrtech2xx9.github.io/EIRVANO-AI-LAST-VERSION-/';

function getLiveLaunchUrl(): string {
  if (typeof window === 'undefined') return PUBLISHED_FALLBACK_URL;
  const host = window.location.hostname;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.includes('aistudio.google.com')
  ) {
    return PUBLISHED_FALLBACK_URL;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { language, siteSettings } = useApp();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  const appTitle =
    siteSettings.siteName && siteSettings.siteName !== 'Smart Study Hub'
      ? siteSettings.siteName
      : 'EIRVANO AI';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setModalOpen(true);
  };

  const handleDownloadWindowsShortcut = () => {
    const targetUrl = getLiveLaunchUrl();
    const content = `[InternetShortcut]\r\nURL=${targetUrl}\r\n`;
    triggerFileDownload(`${appTitle}.url`, content, 'application/internet-shortcut');
  };

  const handleDownloadUniversalLauncher = () => {
    const targetUrl = getLiveLaunchUrl();
    const safeUrl = targetUrl.replace(/"/g, '&quot;');
    const safeTitle = appTitle.replace(/[<>&"]/g, '');
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="refresh" content="0;url=${safeUrl}" />
  <title>${safeTitle} – Direct Launcher</title>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</head>
<body style="font-family:system-ui,sans-serif;background:#070912;color:#f5f7ff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;">
  <div>
    <h2>Opening ${safeTitle}...</h2>
    <p><a href="${safeUrl}" style="color:#45C8FF;">Click here if not redirected automatically</a></p>
  </div>
</body>
</html>`;
    triggerFileDownload(`${appTitle.replace(/\s+/g, '-')}-Shortcut.html`, html, 'text/html');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        title={language === 'ml' ? 'കമ്പ്യൂട്ടറിലേക്ക് ആപ്പ് / ഷോർട്ട്കട്ട് ചേർക്കുക' : 'Install App or Save Computer Shortcut'}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#45C8FF]/40 bg-[#45C8FF]/10 hover:bg-[#45C8FF]/20 text-sky-700 dark:text-[#45C8FF] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-w-[40px] min-h-[40px] px-2.5' : 'min-h-[40px] px-3'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <MonitorDown className="w-4 h-4 shrink-0" />
        {!compact && (
          <span>{language === 'ml' ? 'ഡെസ്ക്ടോപ്പ് ആപ്പ്' : 'Install App'}</span>
        )}
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#0D1324] text-slate-900 dark:text-[#F5F7FF] p-5 sm:p-6 shadow-2xl space-y-4"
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
                      ? 'കമ്പ്യൂട്ടർ / ഫോൺ ഹോം സ്ക്രീനിൽ ചേർക്കുക'
                      : `Add ${appTitle} to Computer`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                    {language === 'ml'
                      ? 'ഒറ്റ ക്ലിക്കിൽ നേരിട്ട് വെബ്സൈറ്റ് തുറക്കാൻ'
                      : 'Open directly from a Desktop icon or Folder'}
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
                {language === 'ml' ? 'ഇപ്പോൾ ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക' : `Install ${appTitle} Now`}
              </button>
            )}

            <div className="space-y-2.5">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/70 dark:bg-[#070912]/60 space-y-2.5">
                <div className="text-xs font-semibold flex items-center gap-2">
                  <FolderDown className="w-4 h-4 text-[#45C8FF]" />
                  <span>
                    {language === 'ml'
                      ? 'ഡയറക്ട് ഷോർട്ട്കട്ട് ഫയൽ ഡൗൺലോഡ് ചെയ്യുക'
                      : 'Save Clickable Shortcut to Desktop / Folder'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                  {language === 'ml'
                    ? 'താഴെ കൊടുത്തിരിക്കുന്ന ഫയൽ ഡൗൺലോഡ് ചെയ്ത് കമ്പ്യൂട്ടറിലെ ഏതെങ്കിലും ഫോൾഡറിലോ ഡെസ്ക്ടോപ്പിലോ ഇടുക. അതിൽ ഡബിൾ-ക്ലിക്ക് ചെയ്താൽ നേരിട്ട് വെബ്സൈറ്റിലേക്ക് പോകും.'
                    : 'Download and place this file on your Desktop or inside any folder. Double-clicking it launches the website immediately.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadWindowsShortcut}
                    className="px-3 min-h-[38px] rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-[#45C8FF] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Windows Shortcut (.url)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadUniversalLauncher}
                    className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] hover:border-[#45C8FF] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>All Computers (.html)</span>
                  </button>
                </div>
              </div>

              {isIOS ? (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/70 dark:bg-[#070912]/60 space-y-1.5 text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-[#45C8FF]" />
                    <span>iPhone / iPad (Safari)</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#A0A8BC]">
                    Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/70 dark:bg-[#070912]/60 space-y-1 text-xs">
                  <div className="font-semibold">
                    {language === 'ml'
                      ? 'Chrome / Edge വഴി ഡെസ്ക്ടോപ്പ് ആപ്പ് ആക്കാൻ:'
                      : 'Install as Native Desktop App (Chrome / Edge):'}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                    {language === 'ml'
                      ? 'ബ്രൗസർ മുകളിലുള്ള ⋮ മെനു തുറന്ന് "Cast, save, and share" → "Install page as app" (അല്ലെങ്കിൽ "Create shortcut") ക്ലിക്ക് ചെയ്യുക.'
                      : 'Click browser menu (⋮) → Cast, save, and share → Install page as app (or Create shortcut → Open as window).'}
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
