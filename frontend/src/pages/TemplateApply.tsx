/*
 * @Author: your name
 * @Date: 2026-04-05 23:22:17
 * @LastEditTime: 2026-04-05 23:22:17
 * @LastEditors: your name
 * @Description: In User Settings Edit
 * @FilePath: /XCXHY-Watermark/frontend/src/pages/TemplateApply.tsx
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  Copy,
  Download,
  FolderOpen,
  Loader2,
  RefreshCcw,
  Settings2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { batchApi } from '@/api/batch';
import { templateApi } from '@/api/template';
import type { Template, WatermarkConfig } from '@/types';
import {
  ensureDirectoryPermission,
  loadDirectoryHandle,
  saveDirectoryHandle,
} from '@/utils/directoryHandle';

type TemplateConfig = Template['config'];
type WorkflowStep = 'select' | 'adjust';

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
};

type SelectedImage = {
  file: File;
  localPreviewUrl: string;
  width: number;
  height: number;
};


function cloneConfig<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }

  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeTemplateConfig(config: Template['config']): TemplateConfig {
  return cloneConfig({
    watermarks: config.watermarks ?? [],
    frame: config.frame ? cloneConfig(config.frame) : undefined,
  });
}

function getWatermarkLabel(watermark: WatermarkConfig, index: number): string {
  if (watermark.type === 'image') {
    return `图片水印 ${index + 1}`;
  }

  if (watermark.subType === 'exif') {
    return `EXIF 水印 ${index + 1}`;
  }

  const content = watermark.content?.trim();
  if (content) {
    return `文本水印 ${index + 1}`;
  }

  return `水印 ${index + 1}`;
}

function isTextWatermark(watermark: WatermarkConfig): boolean {
  return watermark.type === 'text';
}

function isImageWatermark(watermark: WatermarkConfig): boolean {
  return watermark.type === 'image';
}

async function fetchImageBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`下载失败: ${response.status}`);
  }

  return response.blob();
}

async function createSelectedImage(file: File): Promise<SelectedImage> {
  const localPreviewUrl = URL.createObjectURL(file);

  const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error(`读取图片尺寸失败: ${file.name}`));
    image.src = localPreviewUrl;
  });

  return {
    file,
    localPreviewUrl,
    width: dimensions.width,
    height: dimensions.height,
  };
}


export default function TemplateApply() {
  const { templateId } = useParams<{ templateId: string }>();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const [template, setTemplate] = useState<Template | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<WorkflowStep>('select');
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);


  const [baseConfig, setBaseConfig] = useState<TemplateConfig | null>(null);
  const [imageOverrides, setImageOverrides] = useState<Record<number, TemplateConfig>>({});
  const [baseAdjustmentConfirmed, setBaseAdjustmentConfirmed] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [selectedFolderName, setSelectedFolderName] = useState('');

  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const [exportSummary, setExportSummary] = useState<string | null>(null);
  const [exportErrors, setExportErrors] = useState<string[]>([]);
  const completedCountRef = useRef(0);

  useEffect(() => {
    let active = true;

    async function loadPageData() {
      if (!templateId) {
        setError('模板不存在');
        setLoading(false);
        return;
      }

      try {
        const templateData = await templateApi.getTemplate(templateId);
        if (!active) {
          return;
        }

        setTemplate(templateData);
        setBaseConfig(normalizeTemplateConfig(templateData.config));
        setSelectedElementId(null);

        try {
          const savedDirectory = await loadDirectoryHandle(`template-export-dir:${templateId}`);
          if (savedDirectory && active) {
            setDirectoryHandle(savedDirectory.handle);
            setSelectedFolderName(savedDirectory.name);
          }
        } catch (directoryError) {
          console.warn('恢复导出目录失败:', directoryError);
        }
      } catch (loadError) {
        console.error('加载模板失败:', loadError);
        if (active) {
          setError('模板加载失败，请返回模板列表重试');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPageData();

    return () => {
      active = false;
    };
  }, [templateId]);

  useEffect(() => {
    previewUrlsRef.current = selectedImages.map((item) => item.localPreviewUrl);
  }, [selectedImages]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  const currentConfig = baseConfig
    ? imageOverrides[activeImageIndex] ?? baseConfig
    : null;

  // 仅校验当前选中元素是否仍然有效，无效时清空为 null
  useEffect(() => {
    if (!currentConfig) {
      setSelectedElementId(null);
      return;
    }

    if (selectedElementId === 'frame' && !currentConfig.frame) {
      setSelectedElementId(null);
    }

    if (selectedElementId?.startsWith('wm-')) {
      const watermarkIndex = Number(selectedElementId.replace('wm-', ''));
      if (Number.isNaN(watermarkIndex) || !currentConfig.watermarks[watermarkIndex]) {
        setSelectedElementId(null);
      }
    }
  }, [currentConfig, selectedElementId]);

  // Preview is now CSS-based (client-side), no server round-trip needed.

  function updateCurrentConfig(mutator: (draft: TemplateConfig) => void) {
    if (!baseConfig) {
      return;
    }
    setExportDone(false);

    const applyMutation = (source: TemplateConfig) => {
      const nextConfig = cloneConfig(source);
      mutator(nextConfig);
      return nextConfig;
    };

    if (!baseAdjustmentConfirmed) {
      setBaseConfig((prev) => (prev ? applyMutation(prev) : prev));
      return;
    }

    setImageOverrides((prev) => ({
      ...prev,
      [activeImageIndex]: applyMutation(prev[activeImageIndex] ?? baseConfig),
    }));
  }

  async function handleSelectFolder(forceReselect = false): Promise<FileSystemDirectoryHandle | null> {
    if (!templateId) {
      return null;
    }

    if (!forceReselect && directoryHandle) {
      const granted = await ensureDirectoryPermission(directoryHandle, false);
      if (granted) {
        return directoryHandle;
      }
    }

    try {
      const pickerWindow = window as DirectoryPickerWindow;
      if (!pickerWindow.showDirectoryPicker) {
        return null;
      }

      const pickerId = `te-${templateId}`.replace(/[^a-zA-Z0-9-]/g, '-').slice(0, 32);
      const handle = await pickerWindow.showDirectoryPicker({
        id: pickerId,
        mode: 'readwrite',
        startIn: 'downloads',
      });

      setDirectoryHandle(handle);
      setSelectedFolderName(handle.name);
      await saveDirectoryHandle(`template-export-dir:${templateId}`, handle, handle.name);
      return handle;
    } catch (selectError: any) {
      if (selectError?.name === 'AbortError') {
        return null;
      }
      console.error('选择导出文件夹失败:', selectError);
      return null;
    }
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) {
      return;
    }

    try {
      const nextImages = await Promise.all(files.map((file) => createSelectedImage(file)));
      setSelectedImages((prev) => {
        const combined = [...prev, ...nextImages];
        if (combined.length > 10) {
          alert(`最多支持 10 张图片，已自动截取前 10 张。`);
          return combined.slice(0, 10);
        }
        return combined;
      });
      setExportSummary(null);
      setError(null);
    } catch (fileError) {
      console.error('读取图片失败:', fileError);
      alert('有图片读取失败，请重新选择');
    } finally {
      if (event.target) {
        event.target.value = '';
      }
    }
  }

  function removeImage(index: number) {
    setSelectedImages((prev) => {
      const item = prev[index];
      if (item) {
        URL.revokeObjectURL(item.localPreviewUrl);
      }
      return prev.filter((_, currentIndex) => currentIndex !== index);
    });

    setImageOverrides((prev) => {
      const next: Record<number, TemplateConfig> = {};
      Object.entries(prev).forEach(([key, value]) => {
        const numericKey = Number(key);
        if (numericKey < index) {
          next[numericKey] = value;
        }
        if (numericKey > index) {
          next[numericKey - 1] = value;
        }
      });
      return next;
    });

    setActiveImageIndex((prev) => {
      if (prev > index) {
        return prev - 1;
      }
      if (prev === index) {
        return Math.max(0, prev - 1);
      }
      return prev;
    });
  }

  function handleEnterAdjustment() {
    if (!baseConfig || selectedImages.length === 0) {
      return;
    }

    setStep('adjust');
    setActiveImageIndex(0);
    setBaseAdjustmentConfirmed(true);
    setImageOverrides({});
    setSelectedElementId(null);
    setExportSummary(null);
  }

  function handleResetCurrentImage() {
    if (!baseAdjustmentConfirmed) {
      return;
    }

    setExportDone(false);
    setImageOverrides((prev) => {
      const next = { ...prev };
      delete next[activeImageIndex];
      return next;
    });
  }

  function handleApplyCurrentToAllImages() {
    if (!currentConfig) {
      return;
    }

    setExportDone(false);
    setBaseConfig(cloneConfig(currentConfig));
    setImageOverrides({});
    setBaseAdjustmentConfirmed(true);
    setExportSummary('已将当前图片的微调同步到全部图片');
  }

  async function handleExport() {
    if (!baseConfig || selectedImages.length === 0 || !templateId) {
      return;
    }

    let exportDirectory = directoryHandle;

    // Try to use existing directory handle, or prompt user to pick one
    if (exportDirectory) {
      const granted = await ensureDirectoryPermission(exportDirectory, true);
      if (!granted) {
        exportDirectory = null;
      }
    }

    // If no valid directory yet, prompt user to select (still in click gesture context)
    if (!exportDirectory) {
      exportDirectory = await handleSelectFolder(true);
      if (exportDirectory) {
        const granted = await ensureDirectoryPermission(exportDirectory, true);
        if (!granted) {
          exportDirectory = null;
        }
      }
    }

    if (!exportDirectory) {
      return;
    }

    const targetDirectory = exportDirectory;

    setExporting(true);
    setExportDone(false);
    setExportProgress({ current: 0, total: selectedImages.length });
    setExportSummary(null);
    setExportErrors([]);
    completedCountRef.current = 0;

    const savedFiles: Array<{ url: string; filename: string }> = [];
    const errors: string[] = [];

    try {
      await batchApi.processBatchWithConfig(
        selectedImages.map((item) => item.file),
        baseConfig,
        Object.keys(imageOverrides).length > 0 ? imageOverrides : undefined,
        // onImageDone: 每处理完一张图，立即 fetch 并保存
        async (_index, _total, filename, fileUrl) => {
          try {
            const blob = await fetchImageBlob(fileUrl);

            // 解决文件名冲突
            const dotIdx = filename.lastIndexOf('.');
            const stem = dotIdx >= 0 ? filename.slice(0, dotIdx) : filename;
            const fileExt = dotIdx >= 0 ? filename.slice(dotIdx) : '';
            let resolvedName = filename;
            let counter = 1;
            while (true) {
              try {
                await targetDirectory.getFileHandle(resolvedName);
                resolvedName = `${stem}-${counter}${fileExt}`;
                counter += 1;
              } catch {
                break;
              }
            }

            const fileHandle = await targetDirectory.getFileHandle(resolvedName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();

            savedFiles.push({ url: fileUrl, filename: resolvedName });
          } catch (saveError) {
            console.error(`保存图片 ${filename} 失败:`, saveError);
            errors.push(`${filename} 保存失败`);
          }
          completedCountRef.current += 1;
          setExportProgress({ current: completedCountRef.current, total: selectedImages.length });
        },
        // onError: 单张图片处理失败
        (_index, filename, _error) => {
          errors.push(`${filename}: ${_error}`);
          completedCountRef.current += 1;
          setExportProgress({ current: completedCountRef.current, total: selectedImages.length });
        }
      );

      // 增加模板使用次数（仅在有成功处理的图片时）
      if (savedFiles.length > 0) {
        await templateApi.incrementUsage(templateId);
      }

      if (errors.length > 0) {
        setExportErrors(errors);
      }

      setExportSummary(`已导出 ${savedFiles.length} 张图片到 ${targetDirectory.name}`);
      setExportDone(true);
    } catch (exportError) {
      console.error('导出失败:', exportError);
      alert('批量导出失败，请重试');
    } finally {
      setExporting(false);
    }
  }

  const selectedWatermark =
    currentConfig && selectedElementId?.startsWith('wm-')
      ? currentConfig.watermarks[Number(selectedElementId.replace('wm-', ''))]
      : null;

  const selectedFrame = selectedElementId === 'frame' ? currentConfig?.frame ?? null : null;

  const activeImage = selectedImages[activeImageIndex];
  const currentHasOverride = baseAdjustmentConfirmed && Boolean(imageOverrides[activeImageIndex]);
  const currentFrame = currentConfig?.frame;
  const yMin = currentFrame ? -Math.round(currentFrame.topWidth) : 0;
  const yMax = currentFrame ? 100 + Math.round(currentFrame.bottomWidth) : 100;

  const [displaySize, setDisplaySize] = useState<{ width: number; height: number } | null>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  function handleUpdateSelectedElement(mutator: (draft: TemplateConfig) => void) {
    updateCurrentConfig(mutator);
  }

  function handleUpdateWatermarkPosition(index: number, x: number, y: number) {
    handleUpdateSelectedElement((draft) => {
      const watermark = draft.watermarks[index];
      if (watermark) {
        watermark.x = x;
        watermark.y = y;
      }
    });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fafafa]">
        <Loader2 className="h-8 w-8 animate-spin text-gray-600" />
      </div>
    );
  }

  if (error && !template) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#fafafa] px-4">
        <p className="mb-4 text-red-500">{error}</p>
        <button
          onClick={() => navigate('/templates')}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          返回模板列表
        </button>
      </div>
    );
  }

  return (
    <div className={`${step === 'adjust' ? 'h-screen overflow-hidden flex flex-col' : 'min-h-screen'} bg-[#fafafa]`}>
      <header className="shrink-0 border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/templates" className="flex shrink-0 items-center text-gray-500 hover:text-gray-900 transition-colors">
            <ArrowLeft className="mr-2 h-5 w-5" />
            返回模板列表
          </Link>

          {template && (
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {template.thumbnail && (
                <img
                  src={template.thumbnail}
                  alt={template.name}
                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">{template.name}</p>
                <p className="text-xs text-gray-400">
                  {template.config.watermarks.length} 个水印{template.config.frame ? ' · 含边框' : ''}
                </p>
              </div>
            </div>
          )}

          {step === 'adjust' && (
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => handleSelectFolder(true)}
                disabled={exporting}
                className="flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
                {selectedFolderName ? selectedFolderName : '选择目录'}
              </button>

              {exportDone && !exporting ? (
                <>
                  <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white">
                    <CheckCircle className="h-3.5 w-3.5" />
                    导出成功
                  </div>
                  <button
                    onClick={() => { setExportDone(false); handleExport(); }}
                    disabled={selectedImages.length === 0}
                    className="flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    再次导出
                  </button>
                </>
              ) : (
                <button
                  onClick={handleExport}
                  disabled={exporting || selectedImages.length === 0}
                  className="flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  {exporting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
                  批量导出
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <main className={`${step === 'adjust' ? 'flex-1 overflow-hidden' : ''} mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8`}>
        {step === 'select' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.8fr)]">
            <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-4 shadow-sm">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50"
              >
                <Upload className="h-5 w-5 flex-shrink-0 text-gray-400" />
                <div className="text-left">
                  <p className="text-sm font-semibold text-gray-900">选择要应用模板的图片</p>
                  <p className="text-xs text-gray-500">支持 JPG、PNG、WebP，最多 10 张</p>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileSelect}
                className="hidden"
              />

              {selectedImages.length > 0 && (
                <div className="mt-4 grid grid-cols-5 gap-2">
                  {selectedImages.map((item, index) => (
                    <div key={`${item.file.name}-${index}`} className="group relative overflow-hidden rounded-xl border border-gray-200 bg-white">
                      <img
                        src={item.localPreviewUrl}
                        alt={item.file.name}
                        className="h-20 w-full object-cover"
                      />
                      <button
                        onClick={() => removeImage(index)}
                        className="absolute right-1 top-1 rounded-full bg-black/50 p-0.5 text-white opacity-0 transition group-hover:opacity-100"
                        title="移除图片"
                      >
                        <X className="h-3 w-3" />
                      </button>
                      <p className="truncate px-1 py-0.5 text-[10px] text-gray-500">{item.file.name}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <aside className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h3 className="text-lg font-semibold text-gray-900">确认流程</h3>
              <div className="mt-4 space-y-3 text-sm text-gray-600">
                <p>1. 选图后进入模板微调页。</p>
                <p>2. 默认先渲染第一张，确认基础水印位置与细节。</p>
                <p>3. 再切换单张照片做独立调整。</p>
                <p>4. 导出时按模板记住上一次使用的文件夹。</p>
              </div>

              <div className="mt-6 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-700">
                当前已选 {selectedImages.length} 张图片
              </div>

              <button
                onClick={handleEnterAdjustment}
                disabled={selectedImages.length === 0 || !baseConfig}
                className="mt-6 flex w-full items-center justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                <Wand2 className="mr-2 h-4 w-4" />
                确认并进入微调
              </button>
            </aside>
          </div>
        )}

        {step === 'adjust' && currentConfig && activeImage && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4 h-full">
            <aside className="lg:col-span-1 h-full overflow-y-auto">
              <fieldset disabled={exporting} className="rounded-lg border border-gray-200 bg-white p-4 shadow">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-gray-900 mb-0">🛠️ 编辑水印</h3>
                  <button
                    onClick={() => setStep('select')}
                    className="text-sm text-indigo-600 hover:text-indigo-800"
                  >
                    返回选图
                  </button>
                </div>

                <div className="mt-4 border-t pt-4 space-y-4">
                  {selectedWatermark && (
                    <>
                      <h4 className="text-sm font-medium text-gray-700">
                        {selectedWatermark.type === 'text' ? '✍️ 文字水印' : '🖼️ 图片水印'}
                      </h4>

                      {isTextWatermark(selectedWatermark) && selectedWatermark.subType === 'custom' && (
                        <div>
                          <label className="mb-1 block text-xs text-gray-600">文字内容</label>
                          <textarea
                            value={selectedWatermark.content ?? ''}
                            onChange={(event) => {
                              const nextValue = event.target.value;
                              handleUpdateSelectedElement((draft) => {
                                const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                                if (watermark) {
                                  watermark.content = nextValue;
                                }
                              });
                            }}
                            rows={3}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                          />
                        </div>
                      )}

                      <div>
                        <label className="text-xs text-gray-600">水平位置: {selectedWatermark.x}%</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={selectedWatermark.x}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                              if (watermark) {
                                watermark.x = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-gray-600">垂直位置: {selectedWatermark.y}%</label>
                        <input
                          type="range"
                          min={yMin}
                          max={yMax}
                          value={selectedWatermark.y}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                              if (watermark) {
                                watermark.y = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-gray-600">透明度: {Math.round(selectedWatermark.opacity * 100)}%</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={Math.round(selectedWatermark.opacity * 100)}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value) / 100;
                            handleUpdateSelectedElement((draft) => {
                              const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                              if (watermark) {
                                watermark.opacity = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <label className="text-xs text-gray-600">旋转角度: {selectedWatermark.rotation ?? 0}°</label>
                        <input
                          type="range"
                          min="-180"
                          max="180"
                          value={selectedWatermark.rotation ?? 0}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                              if (watermark) {
                                watermark.rotation = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>

                      {isTextWatermark(selectedWatermark) && (
                        <>
                          <div>
                            <label className="text-xs text-gray-600">字号: {selectedWatermark.fontSize ?? 3}%</label>
                            <input
                              type="range"
                              min="1"
                              max="20"
                              value={selectedWatermark.fontSize ?? 3}
                              onChange={(event) => {
                                const nextValue = Number(event.target.value);
                                handleUpdateSelectedElement((draft) => {
                                  const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                                  if (watermark) {
                                    watermark.fontSize = nextValue;
                                  }
                                });
                              }}
                              className="w-full"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs text-gray-600">文字颜色</label>
                            <input
                              type="color"
                              value={selectedWatermark.color ?? '#ffffff'}
                              onChange={(event) => {
                                const nextValue = event.target.value;
                                handleUpdateSelectedElement((draft) => {
                                  const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                                  if (watermark) {
                                    watermark.color = nextValue;
                                  }
                                });
                              }}
                              className="h-10 w-full rounded border border-gray-300 bg-white px-2"
                            />
                          </div>
                        </>
                      )}

                      {isImageWatermark(selectedWatermark) && (
                        <>
                          <div>
                            <label className="text-xs text-gray-600">宽度比例: {selectedWatermark.width ?? 20}%</label>
                            <input
                              type="range"
                              min="1"
                              max="60"
                              value={selectedWatermark.width ?? 20}
                              onChange={(event) => {
                                const nextValue = Number(event.target.value);
                                handleUpdateSelectedElement((draft) => {
                                  const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                                  if (watermark) {
                                    watermark.width = nextValue;
                                  }
                                });
                              }}
                              className="w-full"
                            />
                          </div>

                          <div>
                            <label className="text-xs text-gray-600">高度比例: {selectedWatermark.height ?? 20}%</label>
                            <input
                              type="range"
                              min="1"
                              max="60"
                              value={selectedWatermark.height ?? 20}
                              onChange={(event) => {
                                const nextValue = Number(event.target.value);
                                handleUpdateSelectedElement((draft) => {
                                  const watermark = draft.watermarks[Number(selectedElementId?.replace('wm-', ''))];
                                  if (watermark) {
                                    watermark.height = nextValue;
                                  }
                                });
                              }}
                              className="w-full"
                            />
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {selectedFrame && (
                    <>
                      <h4 className="text-sm font-medium text-gray-700">边框设置</h4>
                      <div>
                        <label className="text-xs text-gray-600">上边框: {selectedFrame.topWidth}%</label>
                        <input
                          type="range"
                          min="0"
                          max="20"
                          value={selectedFrame.topWidth}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              if (draft.frame) {
                                draft.frame.topWidth = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-600">下边框: {selectedFrame.bottomWidth}%</label>
                        <input
                          type="range"
                          min="0"
                          max="35"
                          value={selectedFrame.bottomWidth}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              if (draft.frame) {
                                draft.frame.bottomWidth = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-600">左右边框: {selectedFrame.sideWidth}%</label>
                        <input
                          type="range"
                          min="0"
                          max="20"
                          value={selectedFrame.sideWidth}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              if (draft.frame) {
                                draft.frame.sideWidth = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-gray-600">圆角: {selectedFrame.borderRadius}%</label>
                        <input
                          type="range"
                          min="0"
                          max="15"
                          value={selectedFrame.borderRadius}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            handleUpdateSelectedElement((draft) => {
                              if (draft.frame) {
                                draft.frame.borderRadius = nextValue;
                              }
                            });
                          }}
                          className="w-full"
                        />
                      </div>
                    </>
                  )}

                  {!selectedWatermark && !selectedFrame && (
                    <div className="rounded bg-gray-50 px-3 py-4 text-center text-sm text-gray-500">
                      请选择左侧要编辑的模板元素。
                    </div>
                  )}
                </div>
              </fieldset>
            </aside>

            <section className="lg:col-span-2 flex flex-col h-full overflow-hidden">
              <div className="flex flex-col flex-1 min-h-0 rounded-lg border border-gray-200 bg-white p-4 shadow-lg overflow-hidden">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700 truncate max-w-[60%]">
                    {activeImage.file.name}
                    {currentHasOverride && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">独立微调</span>}
                  </p>
                  <button
                    onClick={handleResetCurrentImage}
                    disabled={!currentHasOverride}
                    className="flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RefreshCcw className="h-3 w-3" />
                    恢复默认
                  </button>
                </div>

              <div className="rounded-3xl bg-gray-100 p-3">

                <div className="flex items-center justify-center overflow-hidden rounded-3xl border border-white/70 bg-[radial-gradient(circle_at_top,_#f8fafc,_#e5e7eb)] shadow-[0_30px_80px_rgba(15,23,42,0.12)]" style={{ height: 'calc(100vh - 280px)' }}>
                  {/* CSS-based real-time preview, same approach as Editor.tsx */}
                  {(() => {
                    const fc = currentFrame;
                    if (fc && displaySize) {
                      const topWidthPx = (fc.topWidth / 100) * displaySize.height;
                      const bottomWidthPx = (fc.bottomWidth / 100) * displaySize.height;
                      const sideWidthPx = (fc.sideWidth / 100) * displaySize.width;
                      const borderRadiusPx = (fc.borderRadius / 100) * Math.min(displaySize.width, displaySize.height);

                      let borderStyle: React.CSSProperties = {
                        paddingTop: `${topWidthPx}px`,
                        paddingBottom: `${bottomWidthPx}px`,
                        paddingLeft: `${sideWidthPx}px`,
                        paddingRight: `${sideWidthPx}px`,
                        display: 'block',
                        position: 'relative',
                      };

                      if (fc.colorType === 'white') {
                        borderStyle.backgroundColor = '#FFFFFF';
                      } else if (fc.colorType === 'black') {
                        borderStyle.backgroundColor = '#000000';
                      } else if (fc.colorType === 'solid') {
                        borderStyle.backgroundColor = fc.solidColor;
                      } else if (fc.colorType === 'gradient') {
                        const direction = fc.gradientDirection === 'horizontal' ? 'to right' : fc.gradientDirection === 'diagonal' ? 'to bottom right' : 'to bottom';
                        borderStyle.backgroundImage = `linear-gradient(${direction}, ${fc.gradientStart || '#ffffff'}, ${fc.gradientEnd || '#e5e7eb'})`;
                      }

                      const imageContainerStyle: React.CSSProperties = {
                        borderRadius: `${borderRadiusPx}px`,
                        overflow: 'hidden',
                        display: 'block',
                        lineHeight: 0,
                        position: 'relative',
                        zIndex: 1,
                      };

                      return (
                        <div className="flex h-full w-full items-center justify-center p-4">
                          <div style={borderStyle} className="relative">
                            {fc.colorType === 'blur' && (
                              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', zIndex: 0 }}>
                                <div style={{
                                  position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                                  backgroundImage: `url(${activeImage.localPreviewUrl})`,
                                  backgroundSize: 'cover', backgroundPosition: 'center',
                                  filter: `blur(${(fc.blurAmount || 20) * (displaySize.width / (activeImage.width || 1))}px)`,
                                  transform: 'scale(1.2)',
                                }} />
                              </div>
                            )}
                            <div style={imageContainerStyle} className="relative">
                              <img
                                ref={previewImageRef}
                                src={activeImage.localPreviewUrl}
                                alt={activeImage.file.name}
                              className="block object-contain" style={{ maxHeight: 'calc(100vh - 310px)', maxWidth: '100%', width: 'auto', height: 'auto' }}
                                onLoad={() => {
                                  if (previewImageRef.current) {
                                    setDisplaySize({ width: previewImageRef.current.offsetWidth, height: previewImageRef.current.offsetHeight });
                                  }
                                }}
                              />
                            </div>
                            {/* Watermark overlay */}
                            <div style={{
                              position: 'absolute',
                              top: `${topWidthPx}px`,
                              left: `${sideWidthPx}px`,
                              width: displaySize ? `${displaySize.width}px` : '100%',
                              height: displaySize ? `${displaySize.height}px` : '100%',
                              overflow: 'visible',
                              zIndex: 2,
                              pointerEvents: 'none',
                            }}>
                              {currentConfig.watermarks.map((wm, idx) => {
                                if (wm.type === 'image' && wm.imageUrl) {
                                  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || '';
                                  const imgSrc = /^https?:\/\//.test(wm.imageUrl) ? wm.imageUrl : `${apiBase}${wm.imageUrl}`;
                                  return (
                                    <div
                                      key={idx}
                                      className={selectedElementId === `wm-${idx}` ? 'ring-2 ring-blue-500' : ''}
                                      style={{
                                        position: 'absolute',
                                        left: `${wm.x}%`, top: `${wm.y}%`,
                                        width: `${wm.width ?? 20}%`, height: `${wm.height ?? 20}%`,
                                        opacity: wm.opacity,
                                        transform: `translate(-${wm.x}%, -${wm.y}%) rotate(${wm.rotation ?? 0}deg)`,
                                        pointerEvents: 'none',
                                      }}
                                    >
                                      <img src={imgSrc} alt={getWatermarkLabel(wm, idx)} className="w-full h-full object-contain" />
                                    </div>
                                  );
                                }
                                // Text / EXIF watermark
                                let displayText = wm.content || '';
                                if (wm.subType === 'exif' && wm.exifConfig) {
                                  displayText = wm.exifConfig.fields.join(wm.exifConfig.separator || ' | ');
                                }
                                const fontSize = displaySize ? (((wm.fontSize ?? 3) / 100) * displaySize.width) : (wm.fontSize ?? 3);
                                return (
                                  <div
                                    key={idx}
                                    className={selectedElementId === `wm-${idx}` ? 'ring-2 ring-blue-400 ring-offset-1' : ''}
                                    style={{
                                      position: 'absolute',
                                      left: `${wm.x}%`, top: `${wm.y}%`,
                                      fontSize: `${fontSize}px`,
                                      color: wm.color ?? '#ffffff',
                                      opacity: wm.opacity,
                                      transform: `translate(-${wm.x}%, -${wm.y}%) rotate(${wm.rotation ?? 0}deg)`,
                                      fontFamily: wm.fontFamily || 'Arial',
                                      fontWeight: wm.fontWeight || 'normal',
                                      whiteSpace: 'nowrap',
                                      pointerEvents: 'none',
                                    }}
                                  >
                                    {displayText || getWatermarkLabel(wm, idx)}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // No frame – just image + watermarks
                    return (
                      <div className="flex h-full w-full items-center justify-center p-4">
                        <div className="relative">
                          <img
                            ref={previewImageRef}
                            src={activeImage.localPreviewUrl}
                            alt={activeImage.file.name}
                            className="rounded-2xl object-contain shadow-xl"
                            style={{ maxHeight: 'calc(100vh - 310px)', maxWidth: '100%', width: 'auto', height: 'auto' }}
                          onLoad={() => {
                            if (previewImageRef.current) {
                              setDisplaySize({ width: previewImageRef.current.offsetWidth, height: previewImageRef.current.offsetHeight });
                            }
                          }}
                        />
                        {displaySize && (
                          <div style={{
                            position: 'absolute', top: 0, left: 0,
                            width: `${displaySize.width}px`, height: `${displaySize.height}px`,
                            overflow: 'visible', pointerEvents: 'none',
                          }}>
                            {currentConfig.watermarks.map((wm, idx) => {
                              if (wm.type === 'image' && wm.imageUrl) {
                                const apiBase = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || '';
                                const imgSrc = /^https?:\/\//.test(wm.imageUrl) ? wm.imageUrl : `${apiBase}${wm.imageUrl}`;
                                return (
                                  <div
                                    key={idx}
                                    className={selectedElementId === `wm-${idx}` ? 'ring-2 ring-blue-500' : ''}
                                    style={{
                                      position: 'absolute',
                                      left: `${wm.x}%`, top: `${wm.y}%`,
                                      width: `${wm.width ?? 20}%`, height: `${wm.height ?? 20}%`,
                                      opacity: wm.opacity,
                                      transform: `translate(-${wm.x}%, -${wm.y}%) rotate(${wm.rotation ?? 0}deg)`,
                                      pointerEvents: 'none',
                                    }}
                                  >
                                    <img src={imgSrc} alt={getWatermarkLabel(wm, idx)} className="w-full h-full object-contain" />
                                  </div>
                                );
                              }
                              let displayText = wm.content || '';
                              if (wm.subType === 'exif' && wm.exifConfig) {
                                displayText = wm.exifConfig.fields.join(wm.exifConfig.separator || ' | ');
                              }
                              const fontSize = displaySize ? (((wm.fontSize ?? 3) / 100) * displaySize.width) : (wm.fontSize ?? 3);
                              return (
                                <div
                                  key={idx}
                                  className={selectedElementId === `wm-${idx}` ? 'ring-2 ring-blue-400 ring-offset-1' : ''}
                                  style={{
                                    position: 'absolute',
                                    left: `${wm.x}%`, top: `${wm.y}%`,
                                    fontSize: `${fontSize}px`,
                                    color: wm.color ?? '#ffffff',
                                    opacity: wm.opacity,
                                    transform: `translate(-${wm.x}%, -${wm.y}%) rotate(${wm.rotation ?? 0}deg)`,
                                    fontFamily: wm.fontFamily || 'Arial',
                                    fontWeight: wm.fontWeight || 'normal',
                                    whiteSpace: 'nowrap',
                                    pointerEvents: 'none',
                                  }}
                                >
                                  {displayText || getWatermarkLabel(wm, idx)}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

                {(exporting || exportSummary) && (
                  <div className="mt-4 space-y-3 rounded-2xl border border-gray-200 bg-gray-50 p-4">
                  {exporting && (
                    <div>
                      <div className="mb-2 flex items-center justify-between text-sm text-gray-700">
                        <span>正在处理并保存</span>
                        <span>{exportProgress.current} / {exportProgress.total}</span>
                      </div>
                      <div className="h-2 rounded-full bg-gray-200">
                        <div
                          className="h-2 rounded-full bg-indigo-600 transition-all"
                          style={{
                            width: `${exportProgress.total === 0 ? 0 : (exportProgress.current / exportProgress.total) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  {exportErrors.length > 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {exportErrors.length} 张图片处理失败：{exportErrors.join('，')}
                    </div>
                  )}
                  {exportSummary && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                      {exportSummary}
                    </div>
                  )}
                  </div>
                )}

                {/* 横向图片切换条 */}
                <div className="mt-2 flex gap-1.5 overflow-x-auto shrink-0" style={{ scrollSnapType: 'x mandatory' }}>
                  {selectedImages.map((item, index) => {
                    const isActive = index === activeImageIndex;
                    const hasOverride = Boolean(imageOverrides[index]);
                    const aspectRatio = item.width && item.height ? item.width / item.height : 1;
                    return (
                      <button
                        key={`thumb-${index}`}
                        onClick={() => setActiveImageIndex(index)}
                        style={{ scrollSnapAlign: 'start', width: `${Math.round(aspectRatio * 8)}vh` }}
                        className={`relative shrink-0 rounded-lg border-2 flex items-center justify-center bg-gray-100 transition ${
                          isActive ? 'border-indigo-500' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <img src={item.localPreviewUrl} alt={item.file.name} style={{ height: '8vh' }} className="w-auto object-contain rounded-md" />
                        {hasOverride && (
                          <span className="absolute right-0.5 top-0.5 rounded-full bg-emerald-500 px-1 py-px text-[9px] font-medium text-white leading-none">调</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <aside className="lg:col-span-1 h-full flex flex-col overflow-hidden">
              <div className="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-4 shadow overflow-hidden">
                <fieldset disabled={exporting} className="flex h-full flex-col">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-5 w-5 text-indigo-600" />
                  <h3 className="font-semibold text-gray-900">📝 已添加的水印</h3>
                </div>

                <button
                  onClick={handleApplyCurrentToAllImages}
                  disabled={!currentConfig}
                  className="mt-4 flex w-full items-center justify-center rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Copy className="mr-2 h-4 w-4" />
                  同步调整到全部图片
                </button>

                <div className="mt-4 flex-1 space-y-3 overflow-y-auto min-h-0">
                  {currentConfig.watermarks.map((watermark, index) => {
                    const isSelected = selectedElementId === `wm-${index}`;
                    return (
                      <div
                        key={`summary-${index}`}
                        className={`rounded border-2 p-3 transition ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50 shadow-md'
                            : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                        }`}
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-gray-900">{getWatermarkLabel(watermark, index)}</span>
                          <button
                            onClick={() => setSelectedElementId(`wm-${index}`)}
                            className={`rounded px-2 py-1 text-xs ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'bg-blue-100 text-blue-600 hover:bg-blue-200'
                            }`}
                          >
                            {isSelected ? '编辑中...' : '编辑'}
                          </button>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="flex gap-1">
                            <button
                              onClick={() => handleUpdateWatermarkPosition(index, 0, watermark.y)}
                              className={`flex-1 rounded px-1 py-0.5 ${watermark.x === 0 ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                            >
                              左对齐
                            </button>
                            <button
                              onClick={() => handleUpdateWatermarkPosition(index, 50, watermark.y)}
                              className={`flex-1 rounded px-1 py-0.5 ${watermark.x === 50 ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                            >
                              居中
                            </button>
                            <button
                              onClick={() => handleUpdateWatermarkPosition(index, 100, watermark.y)}
                              className={`flex-1 rounded px-1 py-0.5 ${watermark.x === 100 ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                            >
                              右对齐
                            </button>
                          </div>

                          <div>
                            <label className="text-gray-600">水平位置: {watermark.x}%</label>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={watermark.x}
                              onChange={(event) => handleUpdateWatermarkPosition(index, Number(event.target.value), watermark.y)}
                              className="w-full"
                            />
                          </div>

                          <div>
                            <label className="text-gray-600">垂直位置: {watermark.y}%</label>
                            <input
                              type="range"
                              min={yMin}
                              max={yMax}
                              value={watermark.y}
                              onChange={(event) => handleUpdateWatermarkPosition(index, watermark.x, Number(event.target.value))}
                              className="w-full"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {currentConfig.frame && (
                    <div
                      className={`rounded border-2 p-3 transition ${
                        selectedElementId === 'frame'
                          ? 'border-blue-500 bg-blue-50 shadow-md'
                          : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-gray-900">🖼️ 相框边框</span>
                        <button
                          onClick={() => setSelectedElementId('frame')}
                          className={`rounded px-2 py-1 text-xs ${
                            selectedElementId === 'frame'
                              ? 'bg-blue-600 text-white'
                              : 'bg-blue-100 text-blue-600 hover:bg-blue-200'
                          }`}
                        >
                          {selectedElementId === 'frame' ? '编辑中...' : '编辑'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                </fieldset>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}