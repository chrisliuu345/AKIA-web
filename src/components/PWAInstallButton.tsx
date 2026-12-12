import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: 'zh' | 'en';
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang, compact = false }) => {
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
    } else {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#4F73DC]/45 bg-[#4F73DC]/12 px-2.5 py-1 text-xs text-[#8EABEA] hover:border-[#4F73DC] hover:bg-[#4F73DC]/20"
        title={
          lang === 'zh'
            ? '将 AKIA-web 安装为桌面/移动端离线应用 (PWA)'
            : 'Install AKIA-web as an offline desktop/mobile app (PWA)'
        }
      >
        <Download className="h-3.5 w-3.5" />
        {!compact && <span className="hidden xl:inline">{lang === 'zh' ? '安装离线版' : 'Install App'}</span>}
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-[2px]"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="akia-modal-enter w-full max-w-[440px] rounded-xl border border-[#333333] bg-[#181818] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
              <div className="flex items-center gap-2">
                <img src="/assets/logo.png" alt="AKIA" className="h-6 w-6 object-contain" />
                <h3 className="text-sm font-semibold text-[#EDEDED]">
                  {lang === 'zh' ? '安装 AKIA-web 离线应用' : 'Install AKIA-web Offline App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-md p-1 text-[#737373] hover:bg-[#242424] hover:text-[#EDEDED]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#A3A3A3]">
              {isIOS ? (
                <>
                  <p>
                    {lang === 'zh'
                      ? '在 iOS / iPadOS Safari 中按以下步骤添加到主屏幕，即可断网独立运行：'
                      : 'Follow these steps in Safari on iOS / iPadOS to install for offline use:'}
                  </p>
                  <ol className="list-decimal space-y-2 pl-5 text-[#EDEDED]">
                    <li className="flex items-center gap-1.5">
                      <span>{lang === 'zh' ? '点击底部工具栏的「分享」图标' : 'Tap the Share button in Safari'}</span>
                      <Share className="inline h-3.5 w-3.5 text-[#8EABEA]" />
                    </li>
                    <li>
                      {lang === 'zh'
                        ? '向下滑动并选择「添加到主屏幕 (Add to Home Screen)」'
                        : 'Scroll down and choose "Add to Home Screen"'}
                    </li>
                    <li>
                      {lang === 'zh'
                        ? '点击右上角「添加」，即可在桌面以全屏窗口离线打开 AKIA-web'
                        : 'Tap "Add" to launch AKIA-web standalone even when offline'}
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p>
                    {lang === 'zh'
                      ? 'AKIA-web 已内置 Service Worker 离线资源缓存。若当前预览窗口未触发浏览器自动安装弹窗，可在独立浏览器标签页中：'
                      : 'AKIA-web includes an auto-updating offline Service Worker cache. To install from a standalone browser tab:'}
                  </p>
                  <ol className="list-decimal space-y-2 pl-5 text-[#EDEDED]">
                    <li>
                      {lang === 'zh'
                        ? 'Chrome / Edge：点击地址栏右侧的「安装应用」图标，或在菜单中选择「将网页作为应用安装」'
                        : 'Chrome / Edge: Click the Install App icon in the address bar or open Menu → Install AKIA-web'}
                    </li>
                    <li>
                      {lang === 'zh'
                        ? '离线能力：安装后所有统计引擎、Data Explorer、VSM 画布与报告导出均可完全断网运行'
                        : 'Offline Ready: All analysis engines, Data Explorer, VSM canvas, and report exports run 100% offline'}
                    </li>
                  </ol>
                </>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="akia-btn-primary rounded-lg bg-[#E8E8E8] px-4 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
              >
                {lang === 'zh' ? '知道了' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
