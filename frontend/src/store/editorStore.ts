import { create } from 'zustand';
import type { WatermarkConfig, FrameConfig } from '@/types';

interface EditorState {
  currentImage: string | null;
  watermarks: WatermarkConfig[];
  frame: FrameConfig | null;
  selectedElement: number | null;
  
  setCurrentImage: (url: string | null) => void;
  addWatermark: (watermark: WatermarkConfig) => void;
  updateWatermark: (index: number, watermark: Partial<WatermarkConfig>) => void;
  removeWatermark: (index: number) => void;
  setWatermarks: (watermarks: WatermarkConfig[]) => void;
  setFrame: (frame: FrameConfig | null) => void;
  setSelectedElement: (index: number | null) => void;
  reset: () => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  currentImage: null,
  watermarks: [],
  frame: null,
  selectedElement: null,

  setCurrentImage: (url) => set({ currentImage: url }),
  
  addWatermark: (watermark) =>
    set((state) => ({ watermarks: [...state.watermarks, watermark] })),
  
  updateWatermark: (index, watermark) =>
    set((state) => ({
      watermarks: state.watermarks.map((w, i) =>
        i === index ? { ...w, ...watermark } : w
      ),
    })),
  
  removeWatermark: (index) =>
    set((state) => ({
      watermarks: state.watermarks.filter((_, i) => i !== index),
    })),

  setWatermarks: (watermarks) => set({ watermarks }),

  setFrame: (frame) => set({ frame }),
  
  setSelectedElement: (index) => set({ selectedElement: index }),
  
  reset: () =>
    set({
      currentImage: null,
      watermarks: [],
      frame: null,
      selectedElement: null,
    }),
}));
