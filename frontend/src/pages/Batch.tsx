import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Upload, Shield } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { batchApi } from '@/api/batch';
import { templateApi } from '@/api/template';
import { useAuthStore } from '@/store/authStore';
import type { Template } from '@/types';

export default function Batch() {
  const user = useAuthStore(s => s.user);
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [processedFiles, setProcessedFiles] = useState<Array<{url: string, filename: string}>>([]);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState({ current: 0, total: 0 });
  const [directoryHandle, setDirectoryHandle] = useState<any>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>('');

  // 加载模板列表
  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const data = await templateApi.getAllTemplates();
        setTemplates(data);
      } catch (error) {
        console.error('加载模板失败:', error);
      }
    };
    loadTemplates();
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.webp'],
    },
    maxFiles: 100,
    onDrop: (acceptedFiles) => {
      setFiles((prev) => [...prev, ...acceptedFiles]);
    },
  });

  // 选择保存文件夹
  const handleSelectFolder = async () => {
    try {
      // @ts-ignore - File System Access API
      const handle = await window.showDirectoryPicker({
        mode: 'readwrite',
        startIn: 'downloads'
      });
      setDirectoryHandle(handle);
      setSelectedFolder(handle.name);
      alert(`已选择文件夹：${handle.name}`);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        console.log('用户取消了文件夹选择');
      } else {
        console.error('选择文件夹失败:', error);
        alert('您的浏览器不支持文件夹选择功能，请使用Chrome或Edge浏览器。');
      }
    }
  };

  const handleProcess = async () => {
    if (files.length === 0) {
      alert('请先选择图片');
      return;
    }
    
    if (!selectedTemplate) {
      alert('请选择一个模板');
      return;
    }

    if (!directoryHandle) {
      alert('请先选择保存文件夹');
      return;
    }

    setProcessing(true);
    setProgress(0);
    
    try {
      const result = await batchApi.processBatch(files, selectedTemplate, (progress) => {
        setProgress(progress);
      });
      
      setProcessedFiles(result.files);
      
      // 自动保存到选择的文件夹
      await saveToFolder(result.files);
    } catch (error) {
      console.error('批量处理失败:', error);
      alert('批量处理失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  // 保存文件到选择的文件夹
  const saveToFolder = async (filesToSave: Array<{url: string, filename: string}>) => {
    if (!directoryHandle || filesToSave.length === 0) return;
    
    setSaving(true);
    setSaveProgress({ current: 0, total: filesToSave.length });
    
    let successCount = 0;
    let failedFiles: string[] = [];
    
    try {
      for (let i = 0; i < filesToSave.length; i++) {
        const file = filesToSave[i];
        try {
          const url = file.url.startsWith('http') ? file.url : 
            `${window.location.protocol}//${window.location.hostname}:5001${file.url}`;
          
          console.log(`正在下载: ${file.filename}`);
          console.log(`URL: ${url}`);
          
          // 获取文件数据
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
          }
          const blob = await response.blob();
          
          console.log(`正在保存: ${file.filename}, 大小: ${blob.size} bytes`);
          
          // 创建文件句柄（支持中文文件名）
          const fileHandle = await directoryHandle.getFileHandle(file.filename, { create: true });
          const writable = await fileHandle.createWritable();
          
          // 写入文件
          await writable.write(blob);
          await writable.close();
          
          successCount++;
          setSaveProgress({ current: i + 1, total: filesToSave.length });
          console.log(`✓ 已保存: ${file.filename}`);
        } catch (error) {
          console.error(`保存失败 ${file.filename}:`, error);
          failedFiles.push(file.filename);
        }
      }
      
      if (failedFiles.length > 0) {
        alert(`部分文件保存失败：\n成功: ${successCount}\n失败: ${failedFiles.length}\n\n失败文件：\n${failedFiles.join('\n')}`);
      } else {
        alert(`成功保存 ${filesToSave.length} 张图片到文件夹：${selectedFolder}`);
      }
    } catch (error) {
      console.error('保存文件失败:', error);
      alert(`保存文件时出错：${error}\n\n已成功保存: ${successCount}/${filesToSave.length}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900">批量处理</h1>
            <div className="flex items-center gap-3">
              <Link to="/" className="flex items-center text-gray-700 hover:text-indigo-600">
                <ArrowLeft className="w-5 h-5 mr-2" />
                返回首页
              </Link>
              <span className="text-sm text-gray-600">{user?.username}</span>
              {user?.role === 'admin' && (
                <Link to="/admin" className="flex items-center gap-1 text-sm text-purple-600 hover:text-purple-800">
                  <Shield className="w-4 h-4" />
                  管理
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upload Area */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold mb-4">上传图片（最多100张）</h2>
              
              {/* Dropzone */}
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
                  isDragActive
                    ? 'border-indigo-500 bg-indigo-50'
                    : 'border-gray-300 hover:border-indigo-400'
                }`}
              >
                <input {...getInputProps()} />
                <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                {isDragActive ? (
                  <p className="text-indigo-600">放开以上传文件...</p>
                ) : (
                  <div>
                    <p className="text-gray-700 mb-2">
                      拖放图片到这里，或点击选择文件
                    </p>
                    <p className="text-sm text-gray-500">
                      支持 JPG, PNG, WebP 格式
                    </p>
                  </div>
                )}
              </div>

              {/* File List */}
              {files.length > 0 && (
                <div className="mt-6">
                  <h3 className="font-semibold mb-2">
                    已选择 {files.length} 张图片
                  </h3>
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {files.map((file, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2 bg-gray-50 rounded"
                      >
                        <span className="text-sm text-gray-700 truncate">
                          {file.name}
                        </span>
                        <button
                          onClick={() => setFiles(files.filter((_, i) => i !== index))}
                          className="text-sm text-red-600 hover:text-red-800"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Settings */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="font-semibold mb-4">选择模板</h3>
              <select
                value={selectedTemplate}
                onChange={(e) => setSelectedTemplate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">请选择模板...</option>
                {(() => {
                  const ownerId = user?.id || '';
                  const sorted = [...templates].sort((a, b) => {
                    const aMine = a.owner === ownerId ? 0 : 1;
                    const bMine = b.owner === ownerId ? 0 : 1;
                    return aMine - bMine;
                  });
                  let hasShownPersonal = false;
                  return sorted.map((template) => {
                    const isMine = template.owner === ownerId;
                    const label = isMine ? `[我] ${template.name}` : template.isPublic ? `[公] ${template.name}` : template.name;
                    // Show separator before first non-personal template
                    if (!isMine && !hasShownPersonal) {
                      hasShownPersonal = true;
                    }
                    return (
                      <option key={template.id} value={template.id}>
                        {label}
                      </option>
                    );
                  });
                })()}
              </select>
              {selectedTemplate && (
                <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-700">
                  ✓ 已选择模板
                </div>
              )}
              <Link
                to="/templates"
                className="block mt-2 text-sm text-indigo-600 hover:text-indigo-800"
              >
                浏览更多模板 →
              </Link>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="font-semibold mb-4">选择保存位置</h3>
              <button
                onClick={handleSelectFolder}
                className="w-full px-4 py-2 text-sm font-medium text-indigo-600 bg-white border border-indigo-600 rounded hover:bg-indigo-50"
              >
                📁 选择文件夹
              </button>
              {selectedFolder && (
                <div className="mt-3 p-2 bg-green-50 border border-green-200 rounded text-xs text-green-700">
                  ✓ 已选择：{selectedFolder}
                </div>
              )}
              <p className="mt-2 text-xs text-gray-500">
                处理完成后图片会自动保存到此文件夹
              </p>
            </div>

            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="font-semibold mb-4">处理选项</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    输出格式
                  </label>
                  <select className="w-full px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="jpg">JPG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WebP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    图片质量
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="100"
                    defaultValue="90"
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>低</span>
                    <span>高</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Process Button */}
            <button
              onClick={handleProcess}
              disabled={files.length === 0 || processing || !directoryHandle}
              className="w-full px-4 py-3 text-sm font-medium text-white bg-indigo-600 rounded hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {processing ? '处理中...' : '开始批量处理'}
            </button>
            {!directoryHandle && files.length > 0 && (
              <p className="text-xs text-orange-600 text-center mt-2">
                ⚠️ 请先选择保存文件夹
              </p>
            )}

            {/* Progress */}
            {(processing || saving) && (
              <div className="bg-white rounded-lg shadow p-6">
                {processing && (
                  <>
                    <h3 className="font-semibold mb-2">处理进度</h3>
                    <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                      <div
                        className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>
                    <p className="text-sm text-gray-600 text-center">{progress}%</p>
                  </>
                )}
                {saving && (
                  <>
                    <h3 className="font-semibold mb-2 mt-4">保存进度</h3>
                    <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                      <div
                        className="bg-green-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${(saveProgress.current / saveProgress.total) * 100}%` }}
                      ></div>
                    </div>
                    <p className="text-sm text-gray-600 text-center">
                      {saveProgress.current} / {saveProgress.total}
                    </p>
                  </>
                )}
              </div>
            )}

            {/* 完成提示 */}
            {!processing && !saving && processedFiles.length > 0 && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 className="font-semibold text-green-800 mb-2">✓ 处理完成</h3>
                <p className="text-sm text-green-700 mb-3">
                  已成功处理并保存 {processedFiles.length} 张图片到：<br/>
                  <strong>{selectedFolder}</strong>
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1 bg-white rounded p-2">
                  {processedFiles.map((file, index) => (
                    <div key={index} className="text-xs text-gray-600 flex items-center">
                      <span className="text-green-600 mr-2">✓</span>
                      <span className="flex-1 truncate">{file.filename}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
