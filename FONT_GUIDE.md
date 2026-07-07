# 字体功能使用指南

## ✨ 新功能：自定义字体选择

现在可以使用自定义字体作为文字水印了！字体选择下拉框会用实际字体渲染预览。

## 📂 字体文件夹结构

**重要：** 必须按以下方式组织字体文件：

```
backend/public/fonts/
├── 字体名称1/          ← 文件夹名称就是显示的字体名
│   ├── Font-Regular.ttf   ← 常规字重
│   ├── Font-Bold.ttf      ← 加粗
│   └── Font-Light.ttf     ← 细体
├── 字体名称2/
│   └── Font.otf
└── Arial示例/          ← 已创建的示例文件夹
    ├── Arial-Regular.ttf
    └── Arial-Bold.ttf
```

## 🎯 工作原理

1. **后端扫描**: `/api/fonts` 接口扫描 `fonts/` 下的所有文件夹
2. **字体识别**: 每个文件夹代表一个字体家族
3. **自动选择**: 优先选择包含 "Regular" 或 "Normal" 的文件
4. **动态加载**: 前端使用 FontFace API 动态加载选中的字体
5. **实时预览**: 下拉框选项用对应字体渲染显示

## 🚀 使用步骤

### 1. 添加字体文件

```bash
# 在 fonts 目录下创建字体文件夹
mkdir backend/public/fonts/思源黑体

# 复制字体文件到该文件夹
cp ~/Downloads/SourceHanSansCN-Regular.otf backend/public/fonts/思源黑体/
```

### 2. 重启后端服务

字体列表在服务启动时扫描，添加新字体后需要重启。

### 3. 使用字体

1. 打开编辑器页面：http://localhost:3000/editor
2. 在"文字水印"区域找到"字体选择"下拉框
3. 选择字体（选项会用实际字体渲染）
4. 输入文字、调整大小、颜色等参数
5. 点击"添加文字水印"

## 📥 推荐字体下载

### 中文字体

#### 思源黑体 (Source Han Sans)
- **风格**: 现代、清晰、易读
- **适用**: Logo水印、正文说明
- **下载**: https://github.com/adobe-fonts/source-han-sans/releases
- **文件**: `SourceHanSansCN-Regular.otf`

#### 思源宋体 (Source Han Serif)
- **风格**: 传统、优雅、书卷气
- **适用**: 艺术照片、复古风格
- **下载**: https://github.com/adobe-fonts/source-han-serif/releases
- **文件**: `SourceHanSerifCN-Regular.otf`

#### 霞鹜文楷
- **风格**: 手写、温暖、个性
- **适用**: 生活照、个人水印
- **下载**: https://github.com/lxgw/LxgwWenKai/releases
- **文件**: `LXGWWenKai-Regular.ttf`

### 英文字体

#### Roboto
- **风格**: 现代、专业
- **适用**: 品牌水印、版权声明
- **下载**: https://fonts.google.com/specimen/Roboto

#### Playfair Display
- **风格**: 优雅、高端
- **适用**: 高端品牌、艺术照
- **下载**: https://fonts.google.com/specimen/Playfair+Display

#### Pacifico
- **风格**: 手写、休闲
- **适用**: 生活方式、旅行照片
- **下载**: https://fonts.google.com/specimen/Pacifico

## 🔧 快速测试

### macOS 用户

系统自带很多字体，可以直接使用：

```bash
# 查看系统字体
ls /System/Library/Fonts/
ls /System/Library/Fonts/Supplemental/

# 创建测试文件夹
mkdir backend/public/fonts/Helvetica测试
cp "/System/Library/Fonts/Helvetica.ttc" backend/public/fonts/Helvetica测试/Helvetica-Regular.ttc
```

### 已创建的示例

项目已包含 `Arial示例` 文件夹，可以直接测试字体功能。

## 💡 使用技巧

### 字体选择建议

1. **Logo水印**: 使用粗体、无衬线字体（如思源黑体 Bold）
2. **版权声明**: 使用小字号、细体字（如思源黑体 Light）
3. **签名水印**: 使用手写风格字体（如霞鹜文楷）
4. **品牌水印**: 使用专属品牌字体

### 文件命名建议

- `FontName-Regular.ttf` - 常规字重
- `FontName-Bold.ttf` - 加粗
- `FontName-Light.ttf` - 细体
- `FontName-Italic.ttf` - 斜体

包含 "Regular" 或 "Normal" 的文件会被优先选为默认字体。

### 性能优化

- 字体文件会在选择时动态加载
- 已加载的字体会缓存，不会重复加载
- 建议字体文件大小控制在 5MB 以内

## ⚠️ 注意事项

1. **文件夹结构**: 必须是"字体文件夹/字体文件"，不能直接放在 fonts 根目录
2. **文件名**: 建议使用英文或数字，避免特殊字符
3. **重启服务**: 添加新字体后需要重启后端
4. **字体格式**: 支持 .ttf、.otf，部分支持 .ttc
5. **版权**: 请确保使用的字体有合法授权

## 🐛 故障排除

### 字体不显示？

1. 检查文件夹结构是否正确
2. 确认字体文件格式（.ttf 或 .otf）
3. 重启后端服务
4. 清除浏览器缓存

### 下拉框显示"暂无字体"？

- fonts 目录下没有正确的文件夹结构
- 文件夹内没有 .ttf 或 .otf 文件
- 查看后端控制台是否有错误

### 水印字体不对？

- 确认选择了正确的字体
- 检查 fontPath 是否正确传递
- 查看后端日志确认字体加载情况

## 📊 API 接口

### GET /api/fonts

返回所有可用字体列表。

**响应示例：**

```json
{
  "fonts": [
    {
      "name": "Arial示例",
      "path": "/public/fonts/Arial示例/Arial-Regular.ttf",
      "files": [
        {
          "name": "Arial-Regular",
          "path": "/public/fonts/Arial示例/Arial-Regular.ttf",
          "extension": "ttf"
        },
        {
          "name": "Arial-Bold",
          "path": "/public/fonts/Arial示例/Arial-Bold.ttf",
          "extension": "ttf"
        }
      ]
    }
  ]
}
```

## 🎨 实际应用示例

### 1. 摄影工作室Logo

```
字体: 思源黑体 Bold
大小: 36px
颜色: 白色
透明度: 90%
位置: 右下角
```

### 2. 版权声明

```
字体: Arial Regular
大小: 14px
颜色: 灰色
透明度: 70%
位置: 底部居中
内容: © 2026 Your Name
```

### 3. 个人签名

```
字体: 霞鹜文楷
大小: 28px
颜色: 黑色
透明度: 80%
位置: 右下角
```

---

**更新日期**: 2026-01-04
**版本**: v1.1.0 - 添加自定义字体支持
