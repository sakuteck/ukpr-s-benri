import React from 'react';

interface LicenseModalProps {
  licenseTab: 'app' | 'oss';
  onChangeTab: (tab: 'app' | 'oss') => void;
  onClose: () => void;
}

const OSS_LIST = [
  {
    name: 'React / React DOM',
    license: 'MIT',
    copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates.',
  },
  {
    name: 'Framer Motion',
    license: 'MIT',
    copyright: 'Copyright (c) 2018 Framer B.V.',
  },
  {
    name: 'Tailwind CSS',
    license: 'MIT',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
  },
  {
    name: 'Lucide React',
    license: 'ISC',
    copyright: 'Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026.',
  },
  {
    name: 'canvas-confetti',
    license: 'ISC',
    copyright: 'Copyright (c) 2020, Kiril Vatev',
  },
  {
    name: 'jsPDF',
    license: 'MIT',
    copyright: 'Copyright (c) 2010-2025 James Hall, (c) 2015-2025 yWorks GmbH',
  },
  {
    name: 'smplr',
    license: 'MIT',
    copyright: 'Copyright (c) 2022-present danigb (Dani Guerrero).',
  },
  {
    name: 'SplendidGrandPiano Samples (Steinway Model D)',
    license: 'Public Domain',
    copyright: 'Public domain Akai Steinway grand piano samples mapped by sfzinstruments contributors.',
  },
  {
    name: 'fflate',
    license: 'MIT',
    copyright: 'Copyright (c) 2023 Arjun Barrett',
  },
  {
    name: 'pdf-lib',
    license: 'MIT',
    copyright: 'Copyright (c) 2019 Andrew Dillon',
  },
  {
    name: '@pdfsmaller/pdf-encrypt-lite',
    license: 'MIT',
    copyright: 'Copyright (c) 2025 PDFSmaller.com',
  },
  {
    name: 'sql.js',
    license: 'MIT',
    copyright: 'Copyright (c) 2012-2024 Alon Zakai and sql.js contributors',
  },
  {
    name: 'pdfjs-dist (PDF.js)',
    license: 'Apache-2.0',
    copyright: 'Copyright Mozilla Foundation and PDF.js contributors. Licensed under the Apache License, Version 2.0.',
  },
  {
    name: 'Tesseract.js',
    license: 'Apache-2.0',
    copyright: 'Copyright Tesseract.js contributors. Licensed under the Apache License, Version 2.0.',
  },
  {
    name: 'VexFlow',
    license: 'MIT',
    copyright: 'Copyright (c) Mohit Muthanna Cheppudira and VexFlow contributors.',
  },
  {
    name: 'vite-plugin-pwa',
    license: 'MIT',
    copyright: 'Copyright (c) 2020-present Anthony Fu and contributors.',
  },
  {
    name: 'Google Fonts (Zen Maru Gothic / Kiwi Maru / Yomogi)',
    license: 'SIL OFL 1.1',
    copyright: 'Licensed under the SIL Open Font License, Version 1.1.',
  },
];

const LicenseModal: React.FC<LicenseModalProps> = ({
  licenseTab,
  onChangeTab,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 max-w-2xl w-full overflow-hidden animate-slide-up-sheet sm:animate-scale-up flex flex-col max-h-[85dvh] safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40 shrink-0">
          <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm sm:text-base flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-600 dark:text-indigo-400"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
            ライセンス情報・利用規約
          </h3>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer flex items-center justify-center"
            aria-label="閉じる"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div className="flex border-b border-slate-100 dark:border-slate-800 px-5 sm:px-6 pt-2 bg-slate-50/30 dark:bg-slate-900 shrink-0 overflow-x-auto no-scrollbar">
          <button
            onClick={() => onChangeTab('app')}
            className={`min-h-[40px] pb-2.5 px-3 text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
              licenseTab === 'app'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
          >
            利用規約・利用許諾
          </button>
          <button
            onClick={() => onChangeTab('oss')}
            className={`min-h-[40px] pb-2.5 px-3 text-xs font-bold whitespace-nowrap transition-all border-b-2 cursor-pointer ${
              licenseTab === 'oss'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
          >
            サードパーティOSSライセンス
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 text-slate-600 dark:text-slate-300 text-left text-sm leading-relaxed space-y-5 font-sans">
          {licenseTab === 'app' ? (
            <>
              <div>
                <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">1. 利用許諾</h4>
                <p className="text-slate-500 dark:text-slate-400">
                  本ツールは、個人利用・商用利用を問わず、どなたでも無料で自由にご利用いただけます。
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">2. 生成物の扱い</h4>
                <p className="text-slate-500 dark:text-slate-400">
                  本ツールを使用して生成された成果物の権利は利用者に帰属します。成果物にクレジットやライセンス表記を記載するかどうかは任意（自由）です。
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-slate-800 dark:text-slate-100 text-sm mb-1.5">3. 再配布の制限</h4>
                <ul className="space-y-1 list-disc list-inside text-slate-500 dark:text-slate-400">
                  <li>
                    本ツール自体（改変されたものを含む）を再配布する場合は、事前に開発者（
                    <a
                      href="https://ukpr-s.pages.dev"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-500 dark:text-slate-300 hover:text-indigo-600 font-semibold underline"
                    >
                      UKPR-S
                    </a>{' '}
                    &amp; Ys-tecks）の許可が必要です。
                  </li>
                  <li>本ツール自体の商用目的での再配布は、いかなる場合も禁止します。</li>
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs font-mono font-bold text-slate-400">
                <span>
                  著作権表示：© 2026{' '}
                  <a
                    href="https://ukpr-s.pages.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 hover:text-indigo-600 underline"
                  >
                    UKPR-S
                  </a>{' '}
                  &amp; Ys-tecks
                </span>
              </div>
            </>
          ) : (
            <div className="space-y-4 text-xs">
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                本ウェブアプリケーションは、以下のオープンソースソフトウェア（OSS）およびフォントを使用しています。各ソフトウェアの著作権および使用許諾条件を以下に明記します。
              </p>

              <div className="space-y-2.5">
                {OSS_LIST.map((item) => (
                  <div
                    key={item.name}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-slate-800 dark:text-slate-100 mb-1">
                      <span>{item.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {item.license}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.copyright}</p>
                  </div>
                ))}
              </div>

              <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                <summary className="cursor-pointer font-bold text-slate-700 dark:text-slate-200 select-none">
                  MIT / ISC / Apache-2.0 / OFL-1.1 ライセンス全文条項を表示
                </summary>
                <div className="mt-3 space-y-3 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-mono whitespace-pre-wrap">
                  {`[MIT License]
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

[ISC License]
Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

[Apache License, Version 2.0]
Licensed under the Apache License, Version 2.0 (the "License"); you may not use these files except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

[SIL Open Font License, Version 1.1]
Permission is hereby granted, free of charge, to any person obtaining a copy of the Font Software, to use, study, copy, merge, embed, modify, redistribute, and sell modified and unmodified copies of the Font Software, subject to the conditions of the SIL Open Font License 1.1 (https://openfontlicense.org/). THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.`}
                </div>
              </details>
            </div>
          )}
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 text-sm sm:text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl transition-all shadow-md shadow-indigo-600/10 cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};

export default LicenseModal;
