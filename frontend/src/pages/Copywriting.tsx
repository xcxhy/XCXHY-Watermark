import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Plus, Save, Image as ImageIcon, Building2, MapPin, X, ZoomIn } from 'lucide-react';
import { ensureDirectoryPermission } from '@/utils/directoryHandle';

// ─── Types ────────────────────────────────────────────────────────

interface CityEntry {
  name: string;
  spots: string[];
}

/** Directory-level classification: multiple cities, each with multiple spots */
interface DirClassification {
  dirHandle: FileSystemDirectoryHandle | null;
  dirName: string;
  cities: CityEntry[];
}

/** Lightweight thumbnail info */
interface ImageThumb {
  relPath: string;
  filename: string;
  thumbUrl: string | null;
  _handle?: FileSystemFileHandle;
}

// ─── IndexedDB helpers ────────────────────────────────────────────

const DB_NAME = 'xcxhy-watermark-fs';
const CITY_STORE = 'city-locations';

function openLocationDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CITY_STORE)) {
        db.createObjectStore(CITY_STORE, { keyPath: 'name' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadCities(): Promise<CityEntry[]> {
  const db = await openLocationDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CITY_STORE, 'readonly');
    const store = tx.objectStore(CITY_STORE);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as CityEntry[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function saveCity(entry: CityEntry): Promise<void> {
  const db = await openLocationDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CITY_STORE, 'readwrite');
    const store = tx.objectStore(CITY_STORE);
    store.put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ─── Thumbnail generation ─────────────────────────────────────────

const THUMB_SIZE = 220;

/** Fast thumbnail using createImageBitmap + resize (browser native, much faster than canvas) */
function createThumbnail(file: File): Promise<string> {
  return new Promise((resolve) => {
    const fileUrl = URL.createObjectURL(file);
    const cleanup = () => URL.revokeObjectURL(fileUrl);

    const img = new Image();
    img.onload = () => {
      cleanup();
      const canvas = document.createElement('canvas');
      const ratio = Math.min(THUMB_SIZE / img.width, THUMB_SIZE / img.height, 1);
      canvas.width = img.width * ratio;
      canvas.height = img.height * ratio;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        resolve(blob ? URL.createObjectURL(blob) : URL.createObjectURL(file));
      }, 'image/jpeg', 0.7);
    };
    img.onerror = () => {
      cleanup();
      resolve('');
    };
    img.src = fileUrl;
  });
}

// ─── Lazy thumbnail cell ──────────────────────────────────────────

interface ThumbCellProps {
  img: ImageThumb;
  index: number;
  fileHandles: Map<string, FileSystemFileHandle>;
  openPreview: (index: number) => void;
}

function ThumbCell({ img, index, fileHandles, openPreview }: ThumbCellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const loadingRef = useRef(false);

  useEffect(() => {
    if (thumbUrl) return; // already loaded
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingRef.current && !thumbUrl) {
          loadingRef.current = true;
          const handle = fileHandles.get(img.relPath);
          if (handle) {
            handle.getFile().then(file =>
              createThumbnail(file).then(url => {
                setThumbUrl(url || '');
              }).catch(() => setThumbUrl(''))
            ).catch(() => setThumbUrl(''));
          } else {
            setThumbUrl('');
          }
        }
      },
      { rootMargin: '200px' } // preload 200px before visible
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    };
  }, [thumbUrl, img.relPath, fileHandles]);

  return (
    <div ref={ref} className="bg-black rounded-lg overflow-hidden border border-white/10">
      <div
        className="aspect-square bg-white/5 overflow-hidden relative group cursor-zoom-in"
        onClick={() => openPreview(index)}
      >
        {thumbUrl === null ? (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
          </div>
        ) : thumbUrl === '' ? (
          <div className="w-full h-full flex items-center justify-center text-white/20">
            <ImageIcon className="w-8 h-8" />
          </div>
        ) : (
          <>
            <img src={thumbUrl} alt={img.filename} className="w-full h-full object-cover" loading="lazy" />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
              <ZoomIn className="w-8 h-8 text-white opacity-0 group-hover:opacity-80 transition-opacity drop-shadow" />
            </div>
          </>
        )}
      </div>
      <div className="px-2 py-1">
        <p className="text-xs text-white/40 truncate" title={img.relPath}>{img.relPath}</p>
      </div>
    </div>
  );
}

// ─── Directory scanning ───────────────────────────────────────────

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp']);

// ─── Fuzzy match helpers ──────────────────────────────────────────

/** Simple substring match */
function substringMatch(query: string, target: string): boolean {
  return target.toLowerCase().includes(query.toLowerCase());
}

/** Check if query shares 3+ consecutive characters with any existing spot */
function hasSimilarSpot(query: string, existingSpots: string[], minOverlap = 3): { matched: boolean; match: string | null } {
  if (query.length < minOverlap) return { matched: false, match: null };
  const ql = query.toLowerCase();

  // Generate all substrings of query with length >= minOverlap
  const substrings = new Set<string>();
  for (let len = minOverlap; len <= ql.length; len++) {
    for (let i = 0; i <= ql.length - len; i++) {
      substrings.add(ql.substring(i, i + len));
    }
  }

  for (const spot of existingSpots) {
    const sl = spot.toLowerCase();
    for (const sub of substrings) {
      if (sl.includes(sub)) {
        return { matched: true, match: spot };
      }
    }
  }

  return { matched: false, match: null };
}

// ─── Main Page ────────────────────────────────────────────────────

export default function Copywriting() {
  const navigate = useNavigate();

  const [historyCities, setHistoryCities] = useState<CityEntry[]>([]);
  const [state, setState] = useState<DirClassification>({
    dirHandle: null,
    dirName: '',
    cities: [],
  });
  const [images, setImages] = useState<ImageThumb[]>([]);
  const imageHandlesRef = useRef<Map<string, FileSystemFileHandle>>(new Map());
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [step, setStep] = useState<'select' | 'classify'>('select');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30); // 初始渲染数量
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);

  // City dropdown state
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [cityDropdownMode, setCityDropdownMode] = useState<'select' | 'new'>('select');
  const [newCityName, setNewCityName] = useState('');
  const cityDropdownRef = useRef<HTMLDivElement>(null);

  // Spot input state per city
  const [spotInputs, setSpotInputs] = useState<Record<string, string>>({});
  const [activeSpotCity, setActiveSpotCity] = useState<string | null>(null);
  const spotDropdownRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    loadCities().then(setHistoryCities).catch(console.error);
  }, []);

  // Close city dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (cityDropdownRef.current && !cityDropdownRef.current.contains(e.target as Node)) {
        setCityDropdownOpen(false);
        setCityDropdownMode('select');
        setNewCityName('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Close spot dropdown on outside click
  useEffect(() => {
    if (!activeSpotCity) return;
    const handler = (e: MouseEvent) => {
      // Don't close if click is inside any spot dropdown area
      for (const ref of spotDropdownRefs.current.values()) {
        if (ref && ref.contains(e.target as Node)) {
          return;
        }
      }
      setActiveSpotCity(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [activeSpotCity]);

  // Auto-load more images when scrolling to the bottom
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMoreRef.current && visibleCount < images.length) {
          loadingMoreRef.current = true;
          setVisibleCount(prev => Math.min(prev + 60, images.length));
          // Reset flag after a short delay so React has re-rendered
          setTimeout(() => { loadingMoreRef.current = false; }, 200);
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, images.length]);

  // ─── Autocomplete helpers ────────────────────────────────────

  // City autocomplete: substring match against history
  const cityMatches = useMemo(() => {
    const q = newCityName.trim();
    if (!q) return [];
    return historyCities
      .filter(c => substringMatch(q, c.name))
      .map(c => c.name);
  }, [newCityName, historyCities]);

  // Spot autocomplete for each city: substring match + similar spot warning
  const spotAutocomplete = useMemo(() => {
    const result: Record<string, { suggestions: string[]; warning: string | null }> = {};
    for (const city of state.cities) {
      const input = spotInputs[city.name] || '';
      if (!input.trim()) continue;

      const hist = historyCities.find(c => c.name === city.name);
      const suggestions: string[] = [];
      if (hist) {
        suggestions.push(...hist.spots.filter(s => !city.spots.includes(s) && substringMatch(input, s)));
      }

      // Check if input has 3+ char overlap with any existing spot in this city
      const { matched, match } = hasSimilarSpot(input, city.spots);

      result[city.name] = { suggestions, warning: matched ? match : null };
    }
    return result;
  }, [state.cities, spotInputs, historyCities]);

  // ─── Directory selection ─────────────────────────────────────

  const handleSelectDirectory = useCallback(async () => {
    try {
      // @ts-ignore
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      const granted = await ensureDirectoryPermission(handle, true);
      if (!granted) {
        alert('需要读取权限，请授权后重试');
        return;
      }

      setLoading(true);

      // Single pass: collect image handles + find classification txt
      const handles: { relPath: string; handle: FileSystemFileHandle }[] = [];
      let classificationHandle: FileSystemFileHandle | null = null;

      async function scanDir(dirHandle: FileSystemDirectoryHandle, parentPath = '') {
        for await (const entry of (dirHandle as any).values()) {
          if (entry.kind === 'file') {
            const ext = '.' + entry.name.split('.').pop()?.toLowerCase();
            if (IMAGE_EXTENSIONS.has(ext)) {
              const relPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
              handles.push({ relPath, handle: entry });
            } else if (entry.name.startsWith('图片分类_') && entry.name.endsWith('.txt')) {
              if (!classificationHandle || entry.name > classificationHandle.name) {
                classificationHandle = entry as FileSystemFileHandle;
              }
            }
          } else if (entry.kind === 'directory') {
            const subPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
            await scanDir(entry, subPath);
          }
        }
      }

      await scanDir(handle);
      handles.sort((a, b) => a.relPath.localeCompare(b.relPath, 'zh'));

      const handleMap = new Map<string, FileSystemFileHandle>();
      const placeholders: ImageThumb[] = handles.map(h => {
        handleMap.set(h.relPath, h.handle);
        return { relPath: h.relPath, filename: h.handle.name, thumbUrl: null, _handle: h.handle };
      });
      imageHandlesRef.current = handleMap;

      // Load history cities
      const updatedCities = await loadCities();
      setHistoryCities(updatedCities);

      // Parse existing classification txt if found
      let existingCities: CityEntry[] = [];
      if (classificationHandle) {
        try {
          const file = await (classificationHandle as FileSystemFileHandle).getFile();
          const text = await file.text();

          let currentCity: CityEntry | null = null;
          let inImageList = false;

          for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed.startsWith('# 该目录下共')) {
              inImageList = true;
              continue;
            }
            if (inImageList) continue;

            const cityMatch = trimmed.match(/^## (.+)$/);
            if (cityMatch) {
              currentCity = { name: cityMatch[1], spots: [] };
              existingCities.push(currentCity);
              continue;
            }
            const spotMatch = trimmed.match(/^- (.+)$/);
            if (spotMatch && currentCity && spotMatch[1] !== '（未设置景点）') {
              currentCity.spots.push(spotMatch[1]);
            }
          }
        } catch (err) {
          console.error('读取已有分类文件失败:', err);
        }
      }

      // Clean up spot inputs
      setSpotInputs({});
      setActiveSpotCity(null);
      setVisibleCount(30);

      // Set all state at once
      setState({ dirHandle: handle, dirName: handle.name, cities: existingCities });
      setImages(placeholders as ImageThumb[]);
      setStep('classify');
      // Thumbnails are loaded lazily via IntersectionObserver (see ThumbCell component)
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        console.error('选择目录失败:', error);
        alert('选择目录失败，请重试');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── City management ─────────────────────────────────────────

  const handleAddExistingCity = (cityName: string) => {
    const existing = historyCities.find(c => c.name === cityName);
    if (!existing) return;
    setState(prev => {
      if (prev.cities.find(c => c.name === cityName)) return prev;
      return { ...prev, cities: [...prev.cities, { ...existing, spots: [] }] };
    });
    setCityDropdownOpen(false);
    setCityDropdownMode('select');
    setNewCityName('');
  };

  const handleAddNewCity = () => {
    const name = newCityName.trim();
    if (!name) return;
    setState(prev => {
      if (prev.cities.find(c => c.name === name)) return prev;
      return { ...prev, cities: [...prev.cities, { name, spots: [] }] };
    });
    setNewCityName('');
    setCityDropdownMode('select');
    setCityDropdownOpen(false);
  };

  const handleRemoveCity = (cityName: string) => {
    setState(prev => ({ ...prev, cities: prev.cities.filter(c => c.name !== cityName) }));
    setSpotInputs(prev => {
      const next = { ...prev };
      delete next[cityName];
      return next;
    });
  };

  // ─── Spot management ─────────────────────────────────────────

  const handleAddSpot = async (cityName: string, spotName: string) => {
    const trimmed = spotName.trim();
    if (!trimmed) return;

    setState(prev => ({
      ...prev,
      cities: prev.cities.map(c => {
        if (c.name !== cityName) return c;
        if (c.spots.includes(trimmed)) return c;
        return { ...c, spots: [...c.spots, trimmed] };
      }),
    }));
    setSpotInputs(prev => ({ ...prev, [cityName]: '' }));
    setActiveSpotCity(null);

    // Save to history
    const existing = historyCities.find(c => c.name === cityName);
    if (existing && !existing.spots.includes(trimmed)) {
      await saveCity({ ...existing, spots: [...existing.spots, trimmed] });
      setHistoryCities(prev => prev.map(c => c.name === cityName ? { ...c, spots: [...c.spots, trimmed] } : c));
    } else if (!existing) {
      await saveCity({ name: cityName, spots: [trimmed] });
      setHistoryCities(prev => [...prev, { name: cityName, spots: [trimmed] }]);
    }
  };

  const handleRemoveSpot = (cityName: string, spotName: string) => {
    setState(prev => ({
      ...prev,
      cities: prev.cities.map(c =>
        c.name === cityName ? { ...c, spots: c.spots.filter(s => s !== spotName) } : c
      ),
    }));
  };

  const handleSpotSubmit = (cityName: string) => {
    const val = spotInputs[cityName];
    if (!val?.trim()) return;

    // Check if there's exactly one suggestion
    const ac = spotAutocomplete[cityName];
    if (ac?.suggestions.length === 1) {
      handleAddSpot(cityName, ac.suggestions[0]);
    } else {
      handleAddSpot(cityName, val);
    }
  };

  // ─── Save classification ─────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (state.cities.length === 0) {
      alert('请至少添加一个城市');
      return;
    }

    const totalSpots = state.cities.reduce((sum, c) => sum + c.spots.length, 0);
    if (totalSpots === 0) {
      alert('请至少为一个城市添加一个景点');
      return;
    }

    setSaving(true);
    try {
      const lines: string[] = [];
      lines.push(`# 图片分类信息`);
      lines.push(`# 生成时间: ${new Date().toLocaleString('zh-CN')}`);
      lines.push(`# 目录: ${state.dirName}`);
      lines.push(`# 图片数: ${images.length} 张`);
      lines.push(`# 城市数: ${state.cities.length}`);
      lines.push(`# 景点数: ${totalSpots}`);
      lines.push('');

      for (const city of state.cities) {
        lines.push(`## ${city.name}`);
        if (city.spots.length > 0) {
          for (const spot of city.spots) lines.push(`- ${spot}`);
        } else {
          lines.push(`- （未设置景点）`);
        }
        lines.push('');
      }

      lines.push(`# 该目录下共 ${images.length} 张图片：`);
      lines.push('');
      for (const img of images) lines.push(`- ${img.relPath}`);
      lines.push('');

      const dirHandle = state.dirHandle!;
      const filename = `图片分类_${state.dirName}_${new Date().toISOString().slice(0, 10)}.txt`;
      const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(lines.join('\n'));
      await writable.close();

      // Save to history
      const loadedCities = await loadCities();
      for (const city of state.cities) {
        const existing = loadedCities.find(c => c.name === city.name);
        if (existing) {
          const mergedSpots = [...new Set([...existing.spots, ...city.spots])];
          await saveCity({ ...existing, spots: mergedSpots });
        } else {
          await saveCity({ name: city.name, spots: [...city.spots] });
        }
      }

      alert(`保存成功！\n已生成文件: ${filename}\n共 ${state.cities.length} 个城市，${totalSpots} 个景点`);
    } catch (error) {
      console.error('保存分类文件失败:', error);
      alert('保存分类文件失败，请重试');
    } finally {
      setSaving(false);
    }
  }, [state, images]);

  // ─── Image preview ───────────────────────────────────────────

  const openPreview = useCallback(async (index: number) => {
    const img = images[index];
    if (!img) return;
    setPreviewIndex(index);
    setPreviewLoading(true);
    setPreviewUrl(null);
    try {
      const handle = imageHandlesRef.current.get(img.relPath);
      if (handle) {
        const file = await handle.getFile();
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        alert('无法加载原图，文件句柄已失效');
      }
    } catch {
      alert('加载原图失败');
    } finally {
      setPreviewLoading(false);
    }
  }, [images]);

  const closePreview = useCallback(() => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewIndex(null);
    setPreviewUrl(null);
    setPreviewLoading(false);
  }, [previewUrl]);

  const navigatePreview = useCallback((delta: number) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const next = (previewIndex! + delta + images.length) % images.length;
    setPreviewIndex(next);
    setPreviewLoading(true);
    setPreviewUrl(null);

    const img = images[next];
    const handle = imageHandlesRef.current.get(img.relPath);
    if (handle) {
      handle.getFile().then(file => {
        setPreviewUrl(URL.createObjectURL(file));
        setPreviewLoading(false);
      }).catch(() => setPreviewLoading(false));
    } else {
      setPreviewLoading(false);
    }
  }, [previewIndex, previewUrl, images]);

  useEffect(() => {
    if (previewIndex === null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreview();
      if (e.key === 'ArrowLeft') navigatePreview(-1);
      if (e.key === 'ArrowRight') navigatePreview(1);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [previewIndex, closePreview, navigatePreview]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // ─── Render ──────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#000]">
      <header className="fixed top-0 left-0 right-0 z-30 bg-black/90 backdrop-blur-sm border-b border-white/5">
        <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-white">图片分类</h1>
              {step === 'classify' && state.dirName && (
                <p className="text-xs text-white/30">目录: {state.dirName}（共 {images.length} 张图片）</p>
              )}
            </div>
            <div className="flex items-center gap-4">
              {step === 'classify' && (
                <button
                  onClick={() => setStep('select')}
                  className="text-white/60 hover:text-white text-sm transition-colors"
                >
                  返回选择
                </button>
              )}
              {step === 'classify' && (
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-colors text-sm font-medium"
                >
                  <Save className="w-4 h-4" />
                  {saving ? '保存中...' : '保存分类'}
                </button>
              )}
              <button onClick={() => navigate('/')} className="text-white/60 hover:text-white text-sm transition-colors">
                返回主页
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 lg:px-8 py-8">
        {step === 'select' && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="text-center max-w-md">
              <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <FolderOpen className="w-10 h-10 text-white/30" />
              </div>
              <h2 className="text-2xl font-bold text-white mb-3">选择照片根目录</h2>
              <p className="text-white/40 mb-2">
                选择一个包含照片的文件夹（会自动扫描所有子目录），
                分类文件将保存在该目录下。
              </p>
              <p className="text-sm text-white/25 mb-8">
                提示：请选择包含所有照片的父目录
              </p>
              <button
                onClick={handleSelectDirectory}
                disabled={loading}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-colors font-medium"
              >
                <FolderOpen className="w-5 h-5" />
                {loading ? '扫描中...' : '选择目录'}
              </button>
            </div>
          </div>
        )}

        {step === 'classify' && (
          <div className="flex gap-6">
            {/* Left: Image grid */}
            <div className="flex-1 min-w-0">
              {images.length === 0 ? (
                <div className="text-center py-20">
                  <ImageIcon className="w-16 h-16 text-white/20 mx-auto mb-4" />
                  <p className="text-white/40">该目录及其子目录下没有找到图片文件</p>
                  <button onClick={handleSelectDirectory} className="mt-4 text-white/60 hover:text-white/80 text-sm">
                    重新选择目录
                  </button>
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    {images.slice(0, visibleCount).map((img, i) => (
                      <ThumbCell
                        key={img.relPath}
                        img={img}
                        index={i}
                        fileHandles={imageHandlesRef.current}
                        openPreview={openPreview}
                      />
                    ))}
                  </div>
                  {visibleCount < images.length && (
                    <div ref={sentinelRef} className="flex justify-center py-6 text-sm text-white/40">
                      <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin mr-2" />
                      正在加载更多...
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Classification panel */}
            <div className="w-80 flex-shrink-0">
              <div className="bg-white/5 border border-white/10 rounded-lg p-4 sticky top-20">
                <div className="flex items-center gap-2 mb-4">
                  <Building2 className="w-5 h-5 text-white/60" />
                  <h2 className="text-lg font-semibold text-white">城市分类</h2>
                  <span className="ml-auto text-xs text-white/30">{state.cities.length} 个城市</span>
                </div>

                {/* Add city */}
                <div ref={cityDropdownRef} className="relative mb-4">
                  <button
                    onClick={() => setCityDropdownOpen(!cityDropdownOpen)}
                    className="w-full flex items-center justify-center gap-1 px-3 py-2 bg-white/5 border border-white/10 text-white/70 rounded-lg hover:bg-white/10 transition-colors text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" /> 添加城市
                  </button>

                  {cityDropdownOpen && (
                    <div className="absolute z-30 mt-1 w-full bg-[#111] border border-white/10 rounded-lg overflow-hidden">
                      {cityDropdownMode === 'select' ? (
                        <>
                          <div className="max-h-48 overflow-y-auto">
                            {historyCities.length === 0 && (
                              <div className="px-3 py-3 text-xs text-white/30 text-center">暂无历史城市</div>
                            )}
                            {historyCities.map(city => (
                              <button
                                key={city.name}
                                onClick={() => handleAddExistingCity(city.name)}
                                disabled={state.cities.some(c => c.name === city.name)}
                                className="w-full text-left px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-between text-white/70"
                              >
                                <span>{city.name}</span>
                                {state.cities.some(c => c.name === city.name) && (
                                  <span className="text-xs text-emerald-400">已添加</span>
                                )}
                              </button>
                            ))}
                          </div>
                          <button
                            onClick={() => setCityDropdownMode('new')}
                            className="w-full text-left px-3 py-2 text-sm text-white/60 hover:bg-white/5 font-medium border-t border-white/10 flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> 新增城市
                          </button>
                        </>
                      ) : (
                        <div className="p-3">
                          <input
                            type="text"
                            value={newCityName}
                            onChange={e => setNewCityName(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                if (cityMatches.length === 1) handleAddExistingCity(cityMatches[0]);
                                else handleAddNewCity();
                              }
                            }}
                            placeholder="输入城市名"
                            className="w-full text-sm px-2 py-1.5 border border-white/10 bg-transparent rounded-lg text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/30"
                            autoFocus
                          />
                          {newCityName.trim() && cityMatches.length > 0 && (
                            <div className="w-full bg-[#111] border border-white/10 border-t-0 rounded-b-lg max-h-36 overflow-y-auto">
                              {cityMatches.map(name => (
                                <button
                                  key={name}
                                  onClick={() => handleAddExistingCity(name)}
                                  disabled={state.cities.some(c => c.name === name)}
                                  className="w-full text-left px-2 py-1.5 text-xs hover:bg-white/5 disabled:opacity-40 flex items-center justify-between text-white/70"
                                >
                                  <span>
                                    <span className="text-white font-medium">{name}</span>
                                    <span className="text-white/30 ml-1">（历史）</span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex gap-2 mt-2">
                            <button
                              onClick={handleAddNewCity}
                              disabled={!newCityName.trim()}
                              className="flex-1 px-3 py-1.5 bg-gray-900 text-white text-xs rounded hover:bg-gray-800 disabled:opacity-50"
                            >
                              确认
                            </button>
                            <button
                              onClick={() => { setCityDropdownMode('select'); setNewCityName(''); }}
                              className="px-3 py-1.5 text-white/40 text-xs hover:text-white/60"
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Cities list */}
                <div className="space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto">
                  {state.cities.length === 0 && (
                    <div className="text-center py-8 text-white/30 text-sm">
                      点击上方按钮添加城市
                    </div>
                  )}
                  {state.cities.map(city => (
                    <div key={city.name} className="border border-white/10 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-4 h-4 text-white/40" />
                          <span className="text-sm font-medium text-white">{city.name}</span>
                        </div>
                        <button onClick={() => handleRemoveCity(city.name)} className="p-0.5 hover:bg-white/5 rounded">
                          <X className="w-3.5 h-3.5 text-white/40" />
                        </button>
                      </div>

                      {city.spots.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {city.spots.map(spot => (
                            <span
                              key={spot}
                              className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-white/10 text-white/70 rounded-full text-xs"
                            >
                              <MapPin className="w-3 h-3" />
                              {spot}
                              <button onClick={() => handleRemoveSpot(city.name, spot)} className="ml-0.5 hover:text-white transition-colors">×</button>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Spot input */}
                      <div className="relative" ref={el => { if (el) spotDropdownRefs.current.set(city.name, el); }}>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={spotInputs[city.name] || ''}
                            onChange={e => {
                              setSpotInputs(prev => ({ ...prev, [city.name]: e.target.value }));
                              setActiveSpotCity(city.name);
                            }}
                            onFocus={() => setActiveSpotCity(city.name)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleSpotSubmit(city.name);
                            }}
                            placeholder="输入景点名"
                            className="flex-1 text-xs px-2 py-1.5 border border-white/10 bg-transparent rounded-l text-white placeholder:text-white/30 focus:outline-none focus:ring-1 focus:ring-white/30"
                          />
                          <button
                            onClick={() => handleSpotSubmit(city.name)}
                            disabled={!spotInputs[city.name]?.trim()}
                            className="px-2 py-1.5 bg-white/10 border border-l-0 border-white/10 text-white text-xs rounded-r hover:bg-white/15 disabled:opacity-50"
                          >
                            添加
                          </button>
                        </div>

                        {/* Similar spot warning */}
                        {activeSpotCity === city.name && spotAutocomplete[city.name]?.warning && (
                          <div className="absolute left-0 bottom-full mb-1 w-full bg-amber-900/30 border border-amber-500/30 rounded px-2 py-1.5 text-xs text-amber-300 flex items-center justify-between">
                            <span>
                              与已有景点「<b>{spotAutocomplete[city.name]!.warning}</b>」相似
                            </span>
                            <button
                              onClick={() => handleAddSpot(city.name, spotAutocomplete[city.name]!.warning!)}
                              className="text-amber-300 hover:text-amber-200 font-medium ml-1"
                            >
                              选择已有
                            </button>
                          </div>
                        )}

                        {/* Suggestions dropdown */}
                        {activeSpotCity === city.name && spotAutocomplete[city.name]?.suggestions.length > 0 && (
                          <div className="absolute z-20 left-0 bottom-full -mt-8 w-full bg-[#111] border border-white/10 rounded max-h-36 overflow-y-auto">
                            {spotAutocomplete[city.name]!.suggestions.map(spot => (
                              <button
                                key={spot}
                                onClick={() => handleAddSpot(city.name, spot)}
                                className="w-full text-left px-2 py-1.5 text-xs hover:bg-white/5 flex items-center justify-between text-white/70"
                              >
                                <span>
                                  <span className="text-white font-medium">{spot}</span>
                                  <span className="text-white/30 ml-1">（历史）</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fullscreen image preview */}
      {previewIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/85 backdrop-blur-sm" onClick={closePreview} />
          <div className="relative z-10 max-w-[80vw] max-h-[80vh] flex items-center justify-center" onClick={e => e.stopPropagation()}>
            <button onClick={closePreview} className="absolute -top-10 right-0 p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg">
              <X className="w-5 h-5" />
            </button>
            {images[previewIndex] && (
              <p className="absolute -bottom-7 left-0 text-white/60 text-xs truncate">{images[previewIndex].relPath}</p>
            )}
            {previewLoading ? (
              <div className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full animate-spin" />
            ) : previewUrl ? (
              <img src={previewUrl} alt={images[previewIndex]?.filename} className="max-w-full max-h-[80vh] object-contain rounded shadow-2xl" />
            ) : (
              <p className="text-white/50">加载失败</p>
            )}
          </div>
          {images.length > 1 && (
            <button onClick={e => { e.stopPropagation(); navigatePreview(-1); }} className="absolute left-6 z-20 p-3 text-white/50 hover:text-white hover:bg-white/10 rounded-full">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {images.length > 1 && (
            <button onClick={e => { e.stopPropagation(); navigatePreview(1); }} className="absolute right-6 z-20 p-3 text-white/50 hover:text-white hover:bg-white/10 rounded-full">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
          {images.length > 1 && (
            <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/50 text-sm">{previewIndex + 1} / {images.length}</p>
          )}
        </div>
      )}
    </div>
  );
}
