import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  FileCode,
  Code2,
  ExternalLink,
  BookOpen,
  Volume2,
  Sparkles,
  MousePointerClick,
  CheckCircle2,
  Music,
  Loader2,
} from 'lucide-react';
import { Story, DisplaySettings, AudioSettings } from '../types';
import { generateStandaloneHtml, getRubyHtml } from '../utils/pinyin';
import { getAudioDataUrl, formatAudioSize, hasCustomAudio } from '../utils/audioStorage';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  story: Story | null;
  audioSettings?: AudioSettings;
  displaySettings?: DisplaySettings;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  story,
  audioSettings,
  displaySettings,
}) => {
  const [copiedRuby, setCopiedRuby] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [exportStory, setExportStory] = useState<Story | null>(story);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);

  const mp3Count = useMemo(
    () => (story ? story.pages.filter((p) => hasCustomAudio(p)).length : 0),
    [story]
  );

  const localMp3Count = useMemo(
    () => (story ? story.pages.filter((p) => Boolean(p.audioId)).length : 0),
    [story]
  );

  // Resolve any local IndexedDB MP3 files into Base64 data URLs for offline standalone export
  useEffect(() => {
    if (!isOpen || !story) {
      setExportStory(story);
      setIsPreparingAudio(false);
      return;
    }

    const needsEncoding = story.pages.some((p) => Boolean(p.audioId));
    if (!needsEncoding) {
      setExportStory(story);
      setIsPreparingAudio(false);
      return;
    }

    let cancelled = false;
    setIsPreparingAudio(true);

    Promise.all(
      story.pages.map(async (page) => {
        if (!page.audioId) return page;
        const dataUrl = await getAudioDataUrl(page.audioId);
        if (!dataUrl) return page;
        return {
          ...page,
          audioId: undefined,
          audioUrl: dataUrl,
        };
      })
    )
      .then((preparedPages) => {
        if (!cancelled) {
          setExportStory({ ...story, pages: preparedPages });
          setIsPreparingAudio(false);
        }
      })
      .catch((err) => {
        console.error('Errore preparazione audio per esportazione:', err);
        if (!cancelled) {
          setExportStory(story);
          setIsPreparingAudio(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, story]);

  const activeDisplaySettings: DisplaySettings = displaySettings || {
    showPinyin: true,
    pinyinColor: 'vermilion',
    characterSize: 'large',
    fontFamily: 'serif',
    showTranslation: true,
    blurTranslation: false,
  };

  const standaloneHtml = useMemo(() => {
    if (!exportStory) return '';
    return generateStandaloneHtml(exportStory, activeDisplaySettings, audioSettings);
  }, [exportStory, activeDisplaySettings, audioSettings]);

  if (!isOpen || !story) return null;

  const estimatedSizeBytes = new Blob([standaloneHtml]).size;

  const handleDownloadHtml = () => {
    const blob = new Blob([standaloneHtml], {
      type: 'text/html;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeTitle =
      story.title.replace(/[^\w\u4e00-\u9fa5]/g, '_') || 'libro_cinese_audio';
    link.download = `${safeTitle}_libro_interattivo.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleOpenPreviewInTab = () => {
    const blob = new Blob([standaloneHtml], {
      type: 'text/html;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  const handleDownloadJson = () => {
    const target = exportStory || story;
    const jsonStr = JSON.stringify(target, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${story.id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyRubyOnly = () => {
    const allRuby = story.pages
      .map(
        (p, i) =>
          `<!-- Scena ${i + 1} -->\n<p>${getRubyHtml(p.chineseText, p.manualPinyin)}</p>\n<p>${p.translation}</p>${
            p.notes ? `\n<p><small><strong>Note:</strong> ${p.notes}</small></p>` : ''
          }`
      )
      .join('\n\n');

    navigator.clipboard.writeText(allRuby).then(() => {
      setCopiedRuby(true);
      setTimeout(() => setCopiedRuby(false), 2000);
    });
  };

  const handleCopyFullHtml = () => {
    navigator.clipboard.writeText(standaloneHtml).then(() => {
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 2000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-100 flex items-center justify-center text-red-600 border border-red-200 shadow-xs">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">
                Esporta "{story.title}"
              </h3>
              <p className="text-xs text-stone-500">
                Libro digitale interattivo con audio Google e pinyin ruby
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-2 rounded-xl hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Export Options Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Primary Option: Interactive Book Standalone HTML with Audio */}
          <div className="p-5 rounded-2xl border-2 border-red-200 bg-linear-to-b from-red-50/40 to-amber-50/20 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-red-600 text-white shrink-0 shadow-xs">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-stone-900">
                      Libro Digitale Interattivo (.html)
                    </h4>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-red-100 text-red-700 px-2 py-0.5 rounded-full border border-red-200">
                      Consigliato
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                    Un vero libro sfogliabile autonomo con copertina, illustrazioni, pinyin ruby e <strong>sintesi vocale Google integrata</strong>. Funziona in qualsiasi browser (Chrome, Edge, Safari, Firefox su PC, Mac, Android o iPhone) anche senza connessione o server!
                  </p>
                </div>
              </div>
            </div>

            {/* Feature highlights bullets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-stone-700 bg-white/80 p-3 rounded-xl border border-stone-200/80">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Sfoglia-pagine</strong> o scorrimento</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {mp3Count > 0 ? (
                    <>
                      <strong>{mp3Count} audio MP3</strong> inclusi nel file
                    </>
                  ) : (
                    <>
                      <strong>Audio vocale Google</strong> per ogni scena
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Clicca sui singoli caratteri</strong> per ascoltarli</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Audiolibro continuo</strong> sequenziale</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Nascondi pinyin & traduzione sfocabile</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span><strong>Note & Vocabolario</strong> con pulsante attiva/disattiva</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Temi pergamena, chiaro e notte</span>
              </div>
            </div>

            {mp3Count > 0 && (
              <div className="flex items-center gap-2 text-xs bg-emerald-50 text-emerald-900 border border-emerald-200 px-3 py-2 rounded-xl">
                {isPreparingAudio ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 shrink-0" />
                    <span>Inclusione di {localMp3Count} file MP3 nel libro HTML...</span>
                  </>
                ) : (
                  <>
                    <Music className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      <strong>{mp3Count} {mp3Count === 1 ? 'scena usa' : 'scene usano'} i tuoi MP3</strong>
                      {localMp3Count > 0 ? ' (incorporati per funzionare anche offline)' : ''}
                      {estimatedSizeBytes > 0 ? ` • Dimensione stimata: ${formatAudioSize(estimatedSizeBytes)}` : ''}
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-1 flex-wrap">
              <button
                onClick={handleDownloadHtml}
                disabled={isPreparingAudio}
                id="btn-download-interactive-book"
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 active:scale-98 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>{isPreparingAudio ? 'Preparazione...' : 'Scarica Libro (.html)'}</span>
              </button>

              <button
                onClick={handleOpenPreviewInTab}
                disabled={isPreparingAudio}
                id="btn-preview-interactive-book"
                className="px-3.5 py-2.5 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all shadow-xs"
                title="Apri immediatamente il libro interattivo in una nuova scheda del browser"
              >
                <ExternalLink className="w-3.5 h-3.5 text-stone-300" />
                <span>Apri Anteprima nel Browser</span>
              </button>

              <button
                onClick={handleCopyFullHtml}
                disabled={isPreparingAudio}
                className="px-3 py-2.5 border border-stone-300 hover:bg-stone-100 disabled:opacity-50 text-stone-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all"
              >
                {copiedHtml ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Codice Copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-stone-500" />
                    <span>Copia Tutto il Codice</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Option 2: Copy Ruby HTML snippet */}
          <div className="p-4 rounded-xl border border-stone-200 hover:border-stone-300 transition-all">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-stone-100 text-stone-700 shrink-0 mt-0.5">
                  <Code2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-stone-900">
                    Copia Tag Ruby HTML
                  </h4>
                  <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                    Copia solo i frammenti HTML con i tag &lt;ruby&gt; e &lt;rt&gt; per incollarli su siti, documenti Word o flashcard Anki.
                  </p>
                </div>
              </div>
              <button
                onClick={handleCopyRubyOnly}
                className="shrink-0 px-3 py-1.5 border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                {copiedRuby ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiato!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-stone-500" />
                    <span>Copia Ruby</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Option 3: Download JSON Backup */}
          <div className="p-4 rounded-xl border border-stone-200 hover:border-stone-300 transition-all">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-lg bg-amber-100 text-amber-800 shrink-0 mt-0.5">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-stone-900">
                    Backup Dati JSON (.json)
                  </h4>
                  <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                    Salva la struttura della storia in formato JSON per conservarla o re-importarla in seguito nell'applicazione.
                  </p>
                </div>
              </div>
              <button
                onClick={handleDownloadJson}
                disabled={isPreparingAudio}
                className="shrink-0 px-3 py-1.5 border border-stone-200 hover:bg-stone-100 disabled:opacity-50 text-stone-800 text-xs font-semibold rounded-xl flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-stone-500" />
                <span>{isPreparingAudio ? 'Attendi...' : 'Salva .json'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
          <span className="text-xs text-stone-500">
            {story.pages.length} scene illustrate incluse
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-stone-900 text-white text-xs font-semibold rounded-xl hover:bg-stone-800"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};

