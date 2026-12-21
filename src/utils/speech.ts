import { VoiceOption } from '../types';

export interface SpeechCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: any) => void;
  onBoundary?: (charIndex: number, length: number) => void;
}

let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudioElement: HTMLAudioElement | null = null;

/**
 * Returns all available Chinese voices in the browser,
 * prioritizing Google voices.
 */
export function getAvailableChineseVoices(): Promise<VoiceOption[]> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }

    const extractVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      const chineseVoices = allVoices.filter((v) => {
        const lang = v.lang.toLowerCase();
        return (
          lang.startsWith('zh') ||
          lang.includes('cmn') ||
          lang.includes('yue') ||
          v.name.includes('Chinese') ||
          v.name.includes('普通话') ||
          v.name.includes('國語') ||
          v.name.includes('粤语')
        );
      });

      const mapped: VoiceOption[] = chineseVoices.map((v) => {
        const isGoogle =
          v.name.toLowerCase().includes('google') ||
          v.voiceURI.toLowerCase().includes('google');
        const isMicrosoft =
          v.name.toLowerCase().includes('microsoft') ||
          v.name.toLowerCase().includes('natural');
        const isApple =
          v.name.toLowerCase().includes('ting-ting') ||
          v.name.toLowerCase().includes('sin-ji') ||
          v.name.toLowerCase().includes('mei-jia');

        let provider: VoiceOption['provider'] = 'system';
        if (isGoogle) provider = 'google';
        else if (isMicrosoft) provider = 'microsoft';
        else if (isApple) provider = 'apple';

        return {
          name: v.name,
          lang: v.lang,
          voiceURI: v.voiceURI,
          isGoogle,
          provider,
        };
      });

      // Sort Google voices first, then Microsoft/Apple, then others
      mapped.sort((a, b) => {
        if (a.isGoogle && !b.isGoogle) return -1;
        if (!a.isGoogle && b.isGoogle) return 1;
        if (a.lang.startsWith('zh-CN') && !b.lang.startsWith('zh-CN')) return -1;
        return a.name.localeCompare(b.name);
      });

      return mapped;
    };

    const initial = extractVoices();
    if (initial.length > 0) {
      resolve(initial);
      return;
    }

    // Wait for voices to load in browsers like Chrome
    const handler = () => {
      const voices = extractVoices();
      window.speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(voices);
    };

    window.speechSynthesis.addEventListener('voiceschanged', handler);

    // Fallback timeout in case onvoiceschanged does not fire
    setTimeout(() => {
      resolve(extractVoices());
    }, 800);
  });
}

/**
 * Speaks text using the Web Speech API
 */
export function speakWebSpeech(
  text: string,
  options: {
    voiceURI?: string;
    rate?: number;
    pitch?: number;
  },
  callbacks?: SpeechCallbacks
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onError?.(new Error('Sintesi vocale non supportata nel browser.'));
    return;
  }

  stopSpeech();

  // Clean Chinese punctuation marks that might cause unnecessary pauses
  const cleanText = text.trim();
  if (!cleanText) {
    callbacks?.onEnd?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = 'zh-CN';
  utterance.rate = Math.max(0.5, Math.min(1.5, options.rate ?? 0.9));
  utterance.pitch = Math.max(0.7, Math.min(1.3, options.pitch ?? 1.0));

  if (options.voiceURI) {
    const voices = window.speechSynthesis.getVoices();
    const found = voices.find((v) => v.voiceURI === options.voiceURI);
    if (found) {
      utterance.voice = found;
      utterance.lang = found.lang || 'zh-CN';
    }
  } else {
    // Default to Google Chinese voice if available
    const voices = window.speechSynthesis.getVoices();
    const googleVoice = voices.find(
      (v) =>
        v.lang.startsWith('zh') &&
        (v.name.includes('Google') || v.voiceURI.includes('Google'))
    );
    if (googleVoice) {
      utterance.voice = googleVoice;
      utterance.lang = googleVoice.lang;
    }
  }

  utterance.onstart = () => {
    callbacks?.onStart?.();
  };

  utterance.onend = () => {
    activeUtterance = null;
    callbacks?.onEnd?.();
  };

  utterance.onerror = (evt) => {
    if (evt.error !== 'interrupted' && evt.error !== 'canceled') {
      callbacks?.onError?.(evt);
    }
    activeUtterance = null;
  };

  utterance.onboundary = (evt) => {
    if (evt.name === 'word' || evt.name === 'sentence') {
      callbacks?.onBoundary?.(evt.charIndex, evt.charLength || 1);
    }
  };

  activeUtterance = utterance;
  window.speechSynthesis.speak(utterance);
}

/**
 * Speaks an individual character or word quickly (for interactive clicking on ruby)
 */
export function speakSingleCharacter(char: string, voiceURI?: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(char);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.85; // Slightly clearer for learning
  utterance.pitch = 1.0;

  if (voiceURI) {
    const voices = window.speechSynthesis.getVoices();
    const found = voices.find((v) => v.voiceURI === voiceURI);
    if (found) utterance.voice = found;
  }

  window.speechSynthesis.speak(utterance);
}

/**
 * Plays a custom audio file (MP3, WAV, M4A, OGG) from an object URL, data URL, or external URL
 */
export function playCustomAudio(
  src: string,
  options: { rate?: number },
  callbacks?: SpeechCallbacks & {
    onTimeUpdate?: (currentTime: number, duration: number) => void;
  }
): HTMLAudioElement {
  stopSpeech();

  const audio = new Audio(src);
  const clampedRate = Math.max(0.5, Math.min(2.0, options.rate ?? 1.0));
  audio.playbackRate = clampedRate;
  if ('preservesPitch' in audio) {
    (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
  }

  activeAudioElement = audio;

  audio.onplay = () => {
    callbacks?.onStart?.();
  };

  audio.ontimeupdate = () => {
    if (isFinite(audio.duration) && audio.duration > 0) {
      callbacks?.onTimeUpdate?.(audio.currentTime, audio.duration);
    }
  };

  audio.onloadedmetadata = () => {
    if (isFinite(audio.duration) && audio.duration > 0) {
      callbacks?.onTimeUpdate?.(audio.currentTime, audio.duration);
    }
  };

  audio.onended = () => {
    activeAudioElement = null;
    callbacks?.onEnd?.();
  };

  audio.onerror = (e) => {
    activeAudioElement = null;
    callbacks?.onError?.(e);
  };

  audio.play().catch((err) => {
    activeAudioElement = null;
    callbacks?.onError?.(err);
  });

  return audio;
}

/**
 * Updates playback rate of the currently playing custom audio element
 */
export function setActiveAudioRate(rate: number) {
  if (activeAudioElement) {
    activeAudioElement.playbackRate = Math.max(0.5, Math.min(2.0, rate));
  }
}

/**
 * Seeks the currently playing custom audio element to the given time (seconds)
 */
export function seekActiveAudio(time: number) {
  if (activeAudioElement && isFinite(activeAudioElement.duration)) {
    activeAudioElement.currentTime = Math.max(0, Math.min(activeAudioElement.duration, time));
  }
}

/**
 * Stops any current playback (both Web Speech and Audio element)
 */
export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    activeUtterance = null;
  }
  if (activeAudioElement) {
    activeAudioElement.onended = null;
    activeAudioElement.onerror = null;
    activeAudioElement.ontimeupdate = null;
    activeAudioElement.pause();
    activeAudioElement.currentTime = 0;
    activeAudioElement = null;
  }
}

/**
 * List of available Google Cloud Text-to-Speech voices for Chinese
 * for users who configure a Google Cloud API Key
 */
export const GOOGLE_CLOUD_VOICES = [
  { id: 'cmn-CN-Wavenet-A', name: 'Google Wavenet A (Femminile)', gender: 'FEMALE', lang: 'zh-CN' },
  { id: 'cmn-CN-Wavenet-B', name: 'Google Wavenet B (Maschile)', gender: 'MALE', lang: 'zh-CN' },
  { id: 'cmn-CN-Wavenet-C', name: 'Google Wavenet C (Maschile)', gender: 'MALE', lang: 'zh-CN' },
  { id: 'cmn-CN-Wavenet-D', name: 'Google Wavenet D (Femminile)', gender: 'FEMALE', lang: 'zh-CN' },
  { id: 'cmn-CN-Neural2-C', name: 'Google Neural2 C (Maschile HD)', gender: 'MALE', lang: 'zh-CN' },
  { id: 'cmn-CN-Neural2-F', name: 'Google Neural2 F (Femminile HD)', gender: 'FEMALE', lang: 'zh-CN' },
  { id: 'cmn-TW-Wavenet-A', name: 'Google Wavenet A (Taiwan - Femminile)', gender: 'FEMALE', lang: 'zh-TW' },
  { id: 'cmn-TW-Wavenet-B', name: 'Google Wavenet B (Taiwan - Maschile)', gender: 'MALE', lang: 'zh-TW' },
  { id: 'yue-HK-Standard-A', name: 'Google Standard A (Cantonese - Femminile)', gender: 'FEMALE', lang: 'yue-HK' },
  { id: 'yue-HK-Standard-B', name: 'Google Standard B (Cantonese - Maschile)', gender: 'MALE', lang: 'yue-HK' },
];

/**
 * Synthesizes audio using Google Cloud Text-to-Speech REST API (client-side)
 */
export async function speakGoogleCloudTTS(
  text: string,
  apiKey: string,
  voiceName: string,
  rate: number,
  callbacks?: SpeechCallbacks
) {
  stopSpeech();
  try {
    callbacks?.onStart?.();
    const voiceMeta = GOOGLE_CLOUD_VOICES.find((v) => v.id === voiceName) || GOOGLE_CLOUD_VOICES[0];

    const response = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text },
          voice: {
            languageCode: voiceMeta.lang,
            name: voiceMeta.id,
            ssmlGender: voiceMeta.gender,
          },
          audioConfig: {
            audioEncoding: 'MP3',
            speakingRate: rate,
          },
        }),
      }
    );

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `Errore Google TTS (${response.status})`);
    }

    const data = await response.json();
    if (!data.audioContent) {
      throw new Error('Nessun contenuto audio restituito da Google Cloud TTS.');
    }

    const audioUrl = `data:audio/mp3;base64,${data.audioContent}`;
    const audio = new Audio(audioUrl);
    activeAudioElement = audio;

    audio.onended = () => {
      callbacks?.onEnd?.();
      activeAudioElement = null;
    };

    audio.onerror = (e) => {
      callbacks?.onError?.(e);
      activeAudioElement = null;
    };

    await audio.play();
  } catch (err: any) {
    callbacks?.onError?.(err);
  }
}
