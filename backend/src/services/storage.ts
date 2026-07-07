import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { Template } from '../types/index.js';

const DATA_DIR = process.env.DATA_DIR || './data';
const TEMPLATES_FILE = path.join(DATA_DIR, 'templates.json');

// 确保数据目录存在
async function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
  if (!existsSync(TEMPLATES_FILE)) {
    await fs.writeFile(TEMPLATES_FILE, JSON.stringify([], null, 2));
  }
}

// 读取所有模板
export async function getAllTemplates(): Promise<Template[]> {
  await ensureDataDir();
  try {
    const data = await fs.readFile(TEMPLATES_FILE, 'utf-8');
    const templates: Template[] = JSON.parse(data);
    // 向后兼容：旧模板没有 previewImage，回退到 thumbnail
    return templates.map(t => ({
      ...t,
      previewImage: t.previewImage || t.thumbnail,
    }));
  } catch (error) {
    console.error('Error reading templates:', error);
    return [];
  }
}

// 获取公开模板
export async function getPublicTemplates(): Promise<Template[]> {
  const allTemplates = await getAllTemplates();
  return allTemplates.filter(t => t.isPublic);
}

// 根据ID获取模板
export async function getTemplateById(id: string): Promise<Template | null> {
  const templates = await getAllTemplates();
  return templates.find(t => t.id === id) || null;
}

// 克隆模板（创建副本，防重复下载）
export async function cloneTemplate(
  sourceId: string,
  owner: string
): Promise<{ template: Template; alreadyExisted: boolean } | null> {
  const source = await getTemplateById(sourceId);
  if (!source) return null;

  await ensureDataDir();
  const templates = await getAllTemplates();

  // 检查是否已下载过（通过 sourceId 匹配）
  const existingClone = templates.find(t => t.owner === owner && t.sourceId === sourceId);
  if (existingClone) {
    return { template: existingClone, alreadyExisted: true };
  }

  // 创建克隆模板
  const clonedTemplate: Template = {
    ...source,
    id: uuidv4(),
    name: source.name,
    description: source.description,
    thumbnail: source.thumbnail,
    previewImage: source.previewImage || source.thumbnail,
    isPublic: false,
    owner,
    sourceId,
    downloadCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    usageCount: 0,
    likeCount: 0,
  };

  // 增加源模板的下载次数
  const sourceIndex = templates.findIndex(t => t.id === sourceId);
  if (sourceIndex !== -1) {
    templates[sourceIndex].downloadCount = (templates[sourceIndex].downloadCount || 0) + 1;
  }

  templates.push(clonedTemplate);
  await fs.writeFile(TEMPLATES_FILE, JSON.stringify(templates, null, 2));

  return { template: clonedTemplate, alreadyExisted: false };
}

// 创建模板
export async function createTemplate(
  templateData: Omit<Template, 'id' | 'createdAt' | 'updatedAt' | 'usageCount' | 'likeCount' | 'downloadCount'>
): Promise<Template> {
  await ensureDataDir();
  const templates = await getAllTemplates();

  const newTemplate: Template = {
    ...templateData,
    id: uuidv4(),
    previewImage: templateData.previewImage || templateData.thumbnail,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    usageCount: 0,
    likeCount: 0,
    downloadCount: 0,
  };

  templates.push(newTemplate);
  await fs.writeFile(TEMPLATES_FILE, JSON.stringify(templates, null, 2));

  return newTemplate;
}

// 更新模板
export async function updateTemplate(
  id: string,
  updates: Partial<Template>
): Promise<Template | null> {
  await ensureDataDir();
  const templates = await getAllTemplates();
  const index = templates.findIndex(t => t.id === id);
  
  if (index === -1) return null;

  templates[index] = {
    ...templates[index],
    ...updates,
    id, // 确保ID不被修改
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(TEMPLATES_FILE, JSON.stringify(templates, null, 2));
  return templates[index];
}

// 删除模板
export async function deleteTemplate(id: string): Promise<boolean> {
  await ensureDataDir();
  const templates = await getAllTemplates();
  const filtered = templates.filter(t => t.id !== id);
  
  if (filtered.length === templates.length) return false;

  await fs.writeFile(TEMPLATES_FILE, JSON.stringify(filtered, null, 2));
  return true;
}

// 增加使用次数
export async function incrementUsageCount(id: string): Promise<void> {
  const template = await getTemplateById(id);
  if (template) {
    await updateTemplate(id, {
      usageCount: template.usageCount + 1,
    });
  }
}

// 点赞
export async function incrementLikeCount(id: string): Promise<void> {
  const template = await getTemplateById(id);
  if (template) {
    await updateTemplate(id, {
      likeCount: template.likeCount + 1,
    });
  }
}

// 获取个人模板
export async function getPersonalTemplates(owner: string): Promise<Template[]> {
  const allTemplates = await getAllTemplates();
  return allTemplates.filter(t => t.owner === owner);
}

// 搜索所有模板（不限于公开）
export async function searchAllTemplates(query: string): Promise<Template[]> {
  const templates = await getAllTemplates();
  const lowerQuery = query.toLowerCase();
  return templates.filter(
    t =>
      t.name.toLowerCase().includes(lowerQuery) ||
      t.description?.toLowerCase().includes(lowerQuery)
  );
}

// 搜索模板
export async function searchTemplates(query: string): Promise<Template[]> {
  const templates = await getAllTemplates();
  const lowerQuery = query.toLowerCase();
  return templates.filter(
    t =>
      t.isPublic &&
      (t.name.toLowerCase().includes(lowerQuery) ||
        t.description?.toLowerCase().includes(lowerQuery))
  );
}
