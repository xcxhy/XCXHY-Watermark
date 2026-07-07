import { Info } from 'lucide-react';
import type { ExifField } from '@/types';

interface ExifSelectorProps {
  availableFields: Record<ExifField, string | null>;
  fieldLabels: Record<ExifField, string>;
  selectedFields: ExifField[];
  separator: string;
  onFieldsChange: (fields: ExifField[]) => void;
  onSeparatorChange: (separator: string) => void;
}

const SEPARATOR_OPTIONS = [
  { label: '竖线 |', value: ' | ' },
  { label: '空格', value: ' ' },
  { label: '逗号', value: ', ' },
  { label: '短横线', value: ' - ' },
  { label: '换行', value: '\n' },
];

export default function ExifSelector({
  availableFields,
  fieldLabels,
  selectedFields,
  separator,
  onFieldsChange,
  onSeparatorChange,
}: ExifSelectorProps) {
  const toggleField = (field: ExifField) => {
    if (selectedFields.includes(field)) {
      onFieldsChange(selectedFields.filter(f => f !== field));
    } else {
      onFieldsChange([...selectedFields, field]);
    }
  };

  // 计算预览文本
  const previewText = selectedFields
    .map(field => availableFields[field] || fieldLabels[field])
    .filter(v => v)
    .join(separator);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-blue-600 bg-blue-50 p-2 rounded">
        <Info className="w-4 h-4" />
        <span>选择要显示的照片信息字段</span>
      </div>

      {/* EXIF字段选择器 */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-gray-700 block">可用字段</label>
        <div className="max-h-64 overflow-y-auto space-y-1 border rounded p-2 bg-gray-50">
          {(Object.keys(availableFields) as ExifField[]).map((field) => {
            const value = availableFields[field];
            const isSelected = selectedFields.includes(field);
            return (
              <label
                key={field}
                className={`flex items-center gap-2 p-2 rounded cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-indigo-100 border border-indigo-300'
                    : 'hover:bg-white border border-transparent'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleField(field)}
                  className="rounded text-indigo-600"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-900">
                    {fieldLabels[field]}
                  </div>
                  {value && (
                    <div className="text-xs truncate text-gray-500">
                      {value}
                    </div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* 连接字符选择器 */}
      <div>
        <label className="text-xs font-medium text-gray-700 block mb-1">
          连接字符
        </label>
        <select
          value={separator}
          onChange={(e) => onSeparatorChange(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
        >
          {SEPARATOR_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {/* 预览 */}
      {selectedFields.length > 0 && (
        <div>
          <label className="text-xs font-medium text-gray-700 block mb-1">
            预览效果
          </label>
          <div className="p-3 bg-gray-800 text-white rounded text-sm whitespace-pre-wrap break-words">
            {previewText || '(无数据)'}
          </div>
        </div>
      )}
    </div>
  );
}
