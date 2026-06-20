import * as THREE from 'three';

/**
 * Shared texture cache.
 *
 * Multiple entities frequently reference the same spritesheet URL. Loading the
 * texture once and reusing the GPU resource is a cheap but important
 * performance win (fewer uploads, better batching potential).
 */
export class TextureCache {
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly loader = new THREE.TextureLoader();

  /**
   * Get (or lazily load) a texture for a URL. The returned texture is shared,
   * so callers must clone it before mutating per-instance UV transforms.
   */
  get(url: string, pixelated = true): THREE.Texture {
    const existing = this.textures.get(url);
    if (existing) return existing;

    const texture = this.loader.load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = !pixelated;
    texture.magFilter = pixelated ? THREE.NearestFilter : THREE.LinearFilter;
    texture.minFilter = pixelated ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    this.textures.set(url, texture);
    return texture;
  }

  dispose(): void {
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
}
