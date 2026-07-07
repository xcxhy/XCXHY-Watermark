# 字体文件夹说明

## 📂 文件夹结构（重要！）

**必须按以下结构组织：**每个字体一个文件夹，文件夹名称就是字体显示名称

```
fonts/
├── 思源黑体/
│   ├── SourceHanSansCN-Regular.otf
│   ├── SourceHanSansCN-Bold.otf
│   └── SourceHanSansCN-Light.otf
├── 思源宋体/
│   ├── SourceHanSerifCN-Regular.otf
│   └── SourceHanSerifCN-Bold.otf
├── Arial/
│   ├── Arial-Regular.ttf
│   └── Arial-Bold.ttf
└── 微软雅黑/
    ├── MSYH-Regular.ttc
    └── MSYH-Bold.ttc
```

## 🎯 字体选择逻辑

- 系统自动扫描每个文件夹
- **文件夹名称** = 字体显示名称（会在下拉框中显示）
- 优先选择包含 "Regular" 或 "Normal" 的文件
- 如果没有，则选择第一个字体文件
- 下拉框选项会用实际字体渲染预览

## 📥 推荐字体下载

### 中文字体
- **思源黑体** (Source Han Sans): 现代无衬线
  - https://github.com/adobe-fonts/source-han-sans/releases
- **思源宋体** (Source Han Serif): 传统衬线
  - https://github.com/adobe-fonts/source-han-serif/releases
- **霞鹜文楷**: 手写风格
  - https://github.com/lxgw/LxgwWenKai/releases

### 英文字体
- **Roboto**: Material Design
  - https://fonts.google.com/specimen/Roboto
- **Open Sans**: 适合正文
  - https://fonts.google.com/specimen/Open+Sans
- **Playfair Display**: 优雅标题
  - https://fonts.google.com/specimen/Playfair+Display

## ✅ 支持格式

- TrueType 字体 (.ttf)
- OpenType 字体 (.otf)
- TrueType Collection (.ttc)

## 📝 使用步骤

1. 创建以字体名称命名的文件夹（如：`思源黑体`）
2. 将该字体的所有文件放入文件夹
3. 重启后端服务
4. 在编辑器"字体选择"下拉框中查看

## 💡 快速测试

使用系统自带字体：
- **macOS**: `/System/Library/Fonts/`
- **Windows**: `C:\Windows\Fonts\`
- **Linux**: `/usr/share/fonts/`

复制一个字体文件，创建对应文件夹即可测试。
