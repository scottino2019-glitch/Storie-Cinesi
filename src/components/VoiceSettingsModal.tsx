import React, { useState } from 'react';
import { X, Volume2, Check, Sparkles, Key, Info, Play, Sliders } from 'lucide-react';
import { VoiceOption, AudioSettings } from '../types';
import { speakSingleCharacter, speakWebSpeech, GOOGLE_CLOUD_VOICES, speakGoogleCloudTTS } from '../utils/speech';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  voices: VoiceOption[];
  audioSettings: AudioSettings;
  onUpdateAudioSettings: (settings: AudioSettings) => void;
}

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  onClose,
  voices,
  audioSettings,
  onUpdateAudioSettings,
}) => {
  const [testText, setTestText] = useState('你好！欢迎来到中文有声故事。');
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [activeTab, setActiveTab] = useState<'browser' | 'cloud'>('browser');
  const [apiKeyInput, setApiKeyInput] = useState(audioSettings.googleApiKey || '');

  if (!isOpen) return null;

  const handleTestVoice = (voiceURI?: string) => {
    setIsPlayingTest(true);

    if (audioSettings.useGoogleCloud && audioSettings.googleApiKey) {
      speakGoogleCloudTTS(
        testText,
        audioSettings.googleApiKey,
        audioSettings.voiceURI || GOOGLE_CLOUD_VOICES[0].id,
        audioSettings.rate,
        {
          onEnd: () => setIsPlayingTest(false),
          onError: () => setIsPlayingTest(false),
        }
      );
    } else {
      speakWebSpeech(
        testText,
        {
          voiceURI: voiceURI || audioSettings.voiceURI,
          rate: audioSettings.rate,
          pitch: audioSettings.pitch,
        },
        {
          onEnd: () => setIsPlayingTest(false),
          onError: () => setIsPlayingTest(false),
        }
      );
    }
  };

  const googleVoices = voices.filter((v) => v.isGoogle);
  const otherVoices = voices.filter((v) => !v.isGoogle);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center text-red-600">
              <Volume2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Voci e Sintesi Vocale Google
              </h2>
              <p className="text-xs text-stone-500">
                Ampia scelta di voci cinesi senza server
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1.5 rounded-lg hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab selection */}
        <div className="flex border-b border-stone-200 bg-stone-100/60 px-6 pt-2 gap-2 text-xs font-semibold">
          <button
            onClick={() => {
              setActiveTab('browser');
              onUpdateAudioSettings({ ...audioSettings, useGoogleCloud: false });
            }}
            className={`pb-2.5 px-3 border-b-2 transition-all ${
              activeTab === 'browser'
                ? 'border-red-600 text-red-700'
                : 'border-transparent text-stone-500 hover:text-stone-700'
            }`}
          >
            Voci Google del Browser (Automatiche)
          </button>
          <button
            onClick={() => setActiveTab('cloud')}
            className={`pb-2.5 px-3 border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'cloud'
                ? 'border-red-600 text-red-700'
                : 'border-transparent text-stone-500 hover:text-stone-700'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            Google Cloud TTS (Opzionale API Key)
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-stone-800">
          {activeTab === 'browser' ? (
            <>
              {/* Voice list */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                  Seleziona Voce Cinese
                </label>

                {voices.length === 0 ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Caricamento delle voci di sistema in corso... Se utilizzi Chrome,
                      le voci Google 普通话 (Mandarino) e 粤语 (Cantonese) sono disponibili automaticamente.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {/* Google Voices */}
                    {googleVoices.length > 0 && (
                      <div className="mb-2">
                        <div className="text-[11px] font-bold text-red-700 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-red-600" />
                          Voci Google Ufficiali
                        </div>
                        <div className="space-y-1.5">
                          {googleVoices.map((voice) => {
                            const isSelected =
                              !audioSettings.useGoogleCloud &&
                              audioSettings.voiceURI === voice.voiceURI;
                            return (
                              <button
                                key={voice.voiceURI}
                                onClick={() => {
                                  onUpdateAudioSettings({
                                    ...audioSettings,
                                    voiceURI: voice.voiceURI,
                                    useGoogleCloud: false,
                                  });
                                  handleTestVoice(voice.voiceURI);
                                }}
                                className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                                  isSelected
                                    ? 'border-red-500 bg-red-50/60 ring-2 ring-red-200'
                                    : 'border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <div
                                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                      isSelected
                                        ? 'bg-red-600 text-white'
                                        : 'bg-stone-100 text-stone-600'
                                    }`}
                                  >
                                    语
                                  </div>
                                  <div>
                                    <div className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                                      {voice.name}
                                      <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.2 rounded font-medium">
                                        Google
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-stone-500">
                                      {voice.lang.includes('TW')
                                        ? 'Taiwan (cmn-TW)'
                                        : voice.lang.includes('HK')
                                        ? 'Hong Kong Cantonese (yue-HK)'
                                        : 'Mandarino Standard (zh-CN)'}
                                    </div>
                                  </div>
                                </div>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-red-600 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Other system / browser voices */}
                    {otherVoices.length > 0 && (
                      <div>
                        <div className="text-[11px] font-bold text-stone-500 uppercase tracking-wider mb-1.5">
                          Altre Voci di Sistema
                        </div>
                        <div className="space-y-1.5">
                          {otherVoices.map((voice) => {
                            const isSelected =
                              !audioSettings.useGoogleCloud &&
                              audioSettings.voiceURI === voice.voiceURI;
                            return (
                              <button
                                key={voice.voiceURI}
                                onClick={() => {
                                  onUpdateAudioSettings({
                                    ...audioSettings,
                                    voiceURI: voice.voiceURI,
                                    useGoogleCloud: false,
                                  });
                                  handleTestVoice(voice.voiceURI);
                                }}
                                className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                                  isSelected
                                    ? 'border-stone-700 bg-stone-100 ring-1 ring-stone-400'
                                    : 'border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <div className="text-xs font-semibold text-stone-800">
                                    {voice.name}
                                  </div>
                                  <span className="text-[10px] bg-stone-100 text-stone-600 px-1.5 py-0.2 rounded">
                                    {voice.lang}
                                  </span>
                                </div>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-stone-800 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Cloud TTS Tab */
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 leading-relaxed">
                <strong>Nessun server richiesto:</strong> Se possiedi una chiave Google Cloud TTS API,
                puoi incollarla qui sotto per utilizzare direttamente i modelli vocali Neural2 e Wavenet ad alta definizione di Google.
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Google Cloud API Key (opzionale)
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-mono"
                  />
                  <button
                    onClick={() => {
                      onUpdateAudioSettings({
                        ...audioSettings,
                        googleApiKey: apiKeyInput,
                        useGoogleCloud: !!apiKeyInput,
                      });
                    }}
                    className="px-3 py-2 bg-stone-900 text-white rounded-xl text-xs font-medium hover:bg-stone-800"
                  >
                    Salva Chiave
                  </button>
                </div>
              </div>

              {apiKeyInput && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                    Voci Google Cloud Disponibili
                  </label>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {GOOGLE_CLOUD_VOICES.map((v) => {
                      const isSelected =
                        audioSettings.useGoogleCloud && audioSettings.voiceURI === v.id;
                      return (
                        <button
                          key={v.id}
                          onClick={() => {
                            onUpdateAudioSettings({
                              ...audioSettings,
                              voiceURI: v.id,
                              useGoogleCloud: true,
                            });
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-lg border text-left text-xs ${
                            isSelected
                              ? 'border-red-500 bg-red-50'
                              : 'border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          <div>
                            <span className="font-semibold text-stone-900">{v.name}</span>
                            <span className="text-stone-400 ml-2 font-mono text-[10px]">
                              {v.id}
                            </span>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-red-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Playback Controls (Speed & Pitch) */}
          <div className="border-t border-stone-200 pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Velocità Lettura
              </span>
              <span className="text-xs font-bold text-stone-800">
                {audioSettings.rate}x
              </span>
            </div>

            <div className="flex items-center gap-2">
              {[0.7, 0.85, 1.0, 1.25].map((rateVal) => (
                <button
                  key={rateVal}
                  onClick={() =>
                    onUpdateAudioSettings({ ...audioSettings, rate: rateVal })
                  }
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                    audioSettings.rate === rateVal
                      ? 'bg-red-600 text-white border-red-600 shadow-xs'
                      : 'border-stone-200 hover:border-stone-300 text-stone-700 bg-stone-50'
                  }`}
                >
                  {rateVal === 0.7
                    ? 'Lento (0.7x)'
                    : rateVal === 1.0
                    ? 'Normale (1.0x)'
                    : `${rateVal}x`}
                </button>
              ))}
            </div>

            <input
              type="range"
              min="0.5"
              max="1.5"
              step="0.05"
              value={audioSettings.rate}
              onChange={(e) =>
                onUpdateAudioSettings({
                  ...audioSettings,
                  rate: parseFloat(e.target.value),
                })
              }
              className="w-full accent-red-600 cursor-pointer"
            />
          </div>

          {/* Test Sound Box */}
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 flex items-center gap-3">
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className="flex-1 bg-white border border-stone-200 rounded-lg px-3 py-1.5 text-xs font-chinese text-stone-800 focus:outline-none focus:ring-1 focus:ring-red-500"
              placeholder="Frase di prova..."
            />
            <button
              onClick={() => handleTestVoice()}
              disabled={isPlayingTest}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isPlayingTest ? 'In riproduzione...' : 'Ascolta'}</span>
            </button>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-stone-200 bg-stone-50 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-stone-900 text-white text-xs font-semibold rounded-xl hover:bg-stone-800 transition-colors shadow-xs"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
};
