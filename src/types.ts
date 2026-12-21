export interface StoryPage {
  id: string;
  chineseText: string;
  manualPinyin?: string;
  translation: string;
  imageUrl: string;
  notes?: string;
  audioId?: string;
  audioUrl?: string;
  audioFileName?: string;
  audioSize?: number;
}

export interface Story {
  id: string;
  title: string;
  titlePinyin?: string;
  titleTranslation: string;
  coverImage: string;
  level?: 'Principiante (HSK 1-2)' | 'Intermedio (HSK 3-4)' | 'Avanzato (HSK 5+)';
  pages: StoryPage[];
  createdAt: number;
  updatedAt: number;
}

export type PinyinColor = 'vermilion' | 'blue' | 'neutral' | 'green';
export type CharacterSize = 'medium' | 'large' | 'xlarge';
export type ChineseFontFamily = 'serif' | 'sans' | 'calligraphy';

export interface DisplaySettings {
  showPinyin: boolean;
  pinyinColor: PinyinColor;
  characterSize: CharacterSize;
  fontFamily: ChineseFontFamily;
  showTranslation: boolean;
  blurTranslation: boolean;
}

export interface VoiceOption {
  name: string;
  lang: string;
  voiceURI: string;
  isGoogle: boolean;
  provider: 'google' | 'microsoft' | 'apple' | 'system';
}

export interface AudioSettings {
  voiceURI: string;
  rate: number;
  pitch: number;
  highlightWhileSpeaking: boolean;
  googleApiKey?: string;
  useGoogleCloud?: boolean;
}

export type ViewMode = 'library' | 'reader' | 'editor';
