import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type { Album, AlbumImage } from '../types/index.js';

const DATA_DIR = process.env.DATA_DIR || './data';
const ALBUMS_FILE = path.join(DATA_DIR, 'albums.json');
const IMAGES_FILE = path.join(DATA_DIR, 'portfolio-images.json');

async function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
  if (!existsSync(ALBUMS_FILE)) {
    await fs.writeFile(ALBUMS_FILE, JSON.stringify([], null, 2));
  }
  if (!existsSync(IMAGES_FILE)) {
    await fs.writeFile(IMAGES_FILE, JSON.stringify([], null, 2));
  }
}

// ==================== Album CRUD ====================

export async function getAllAlbums(): Promise<Album[]> {
  await ensureDataDir();
  try {
    const data = await fs.readFile(ALBUMS_FILE, 'utf-8');
    return JSON.parse(data) as Album[];
  } catch {
    return [];
  }
}

export async function getAlbumsByOwner(owner: string): Promise<Album[]> {
  const albums = await getAllAlbums();
  return albums
    .filter(a => a.owner === owner)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getAlbumById(id: string): Promise<Album | null> {
  const albums = await getAllAlbums();
  return albums.find(a => a.id === id) || null;
}

export async function createAlbum(
  albumData: Omit<Album, 'id' | 'imageCount' | 'createdAt' | 'updatedAt'>
): Promise<Album> {
  await ensureDataDir();
  const albums = await getAllAlbums();

  const newAlbum: Album = {
    ...albumData,
    id: uuidv4(),
    imageCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  albums.push(newAlbum);
  await fs.writeFile(ALBUMS_FILE, JSON.stringify(albums, null, 2));
  return newAlbum;
}

export async function updateAlbum(
  id: string,
  updates: Partial<Pick<Album, 'name' | 'description' | 'coverImage' | 'imageCount'>>
): Promise<Album | null> {
  await ensureDataDir();
  const albums = await getAllAlbums();
  const index = albums.findIndex(a => a.id === id);
  if (index === -1) return null;

  albums[index] = {
    ...albums[index],
    ...updates,
    id,
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(ALBUMS_FILE, JSON.stringify(albums, null, 2));
  return albums[index];
}

export async function deleteAlbum(id: string): Promise<boolean> {
  await ensureDataDir();
  const albums = await getAllAlbums();
  const filtered = albums.filter(a => a.id !== id);
  if (filtered.length === albums.length) return false;

  await fs.writeFile(ALBUMS_FILE, JSON.stringify(filtered, null, 2));

  // 同时删除该画册下的所有图片
  await deleteImagesByAlbum(id);
  return true;
}

// ==================== Image CRUD ====================

async function getAllImages(): Promise<AlbumImage[]> {
  await ensureDataDir();
  try {
    const data = await fs.readFile(IMAGES_FILE, 'utf-8');
    return JSON.parse(data) as AlbumImage[];
  } catch {
    return [];
  }
}

export async function getImagesByAlbum(albumId: string): Promise<AlbumImage[]> {
  const images = await getAllImages();
  return images
    .filter(img => img.albumId === albumId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export async function addImage(imageData: Omit<AlbumImage, 'id' | 'createdAt'>): Promise<AlbumImage> {
  await ensureDataDir();
  const images = await getAllImages();

  const newImage: AlbumImage = {
    ...imageData,
    id: uuidv4(),
    createdAt: new Date().toISOString(),
  };

  images.push(newImage);
  await fs.writeFile(IMAGES_FILE, JSON.stringify(images, null, 2));

  // 更新画册的图片计数和封面
  const albumImages = images.filter(img => img.albumId === imageData.albumId);
  const album = await getAlbumById(imageData.albumId);
  if (album) {
    await updateAlbum(album.id, {
      imageCount: albumImages.length,
      // 如果是第一张图片，自动设为封面
      coverImage: album.coverImage || imageData.url,
    });
  }

  return newImage;
}

export async function deleteImage(id: string): Promise<{ albumId: string } | null> {
  await ensureDataDir();
  const images = await getAllImages();
  const target = images.find(img => img.id === id);
  if (!target) return null;

  const filtered = images.filter(img => img.id !== id);
  await fs.writeFile(IMAGES_FILE, JSON.stringify(filtered, null, 2));

  // 更新画册图片计数
  const remainingImages = filtered.filter(img => img.albumId === target.albumId);
  const album = await getAlbumById(target.albumId);
  if (album) {
    await updateAlbum(album.id, {
      imageCount: remainingImages.length,
      // 如果删除的是封面，换为第一张
      coverImage: album.coverImage === target.url
        ? (remainingImages[0]?.url || '')
        : album.coverImage,
    });
  }

  return { albumId: target.albumId };
}

export async function deleteImagesByAlbum(albumId: string): Promise<void> {
  await ensureDataDir();
  const images = await getAllImages();
  const filtered = images.filter(img => img.albumId !== albumId);
  await fs.writeFile(IMAGES_FILE, JSON.stringify(filtered, null, 2));
}
