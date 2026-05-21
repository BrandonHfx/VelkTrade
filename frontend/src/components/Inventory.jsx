import { useEffect, useMemo, useState } from 'react';
import { API_URL, api } from '../api';
import InventoryToolsPanel from './InventoryToolsPanel.jsx';
import { velkToast } from '../velktrade-feature-foundation.js';

function vtText(value, fallback = '') {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(entry => vtText(entry)).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    if (typeof value.title === 'string') return value.title;
    if (typeof value.name === 'string') return value.name;
    if (typeof value.username === 'string') return value.username;
    if (typeof value.message === 'string') return value.message;
    try { const json = JSON.stringify(value); return json && json !== '{}' ? json : fallback; } catch { return fallback; }
  }
  return fallback;
}

function parseBulkUrls(value) {
  return Array.from(new Set(String(value || '').split(/[\s,]+/).map(part => part.trim()).filter(Boolean)));
}

function addThousandsCommas(numberText) {
  const [whole, decimal] = String(numberText).replace(/,/g, '').split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimal !== undefined ? `${withCommas}.${decimal}` : withCommas;
}

function formatPriceDisplay(price) {
  const clean = vtText(price).trim();
  if (!clean) return '';
  const withoutDollar = clean.replace(/^\$\s*/, '').trim();
  const withoutIc = withoutDollar.replace(/\bic\b/ig, '').trim();
  if (/^\d+(\.\d+)?$/.test(withoutIc.replace(/,/g, ''))) return `${addThousandsCommas(withoutIc)} IC`;
  if (/^\d+(\.\d+)?\s*[kmb]$/i.test(withoutIc)) return `${withoutIc} IC`;
  if (/\bic\b/i.test(withoutDollar)) return withoutDollar.replace(/\bic\b/i, 'IC');
  return withoutDollar;
}

function safeCssColor(value) {
  const color = vtText(value).trim();
  return /^#[0-9a-f]{3,8}$/i.test(color) || /^rgba?\([\d\s.,%]+\)$/i.test(color) ? color : '#00fa9a';
}

function stableItemKey(item, prefix = 'item') {
  return `${prefix}-${item.id || item.itemId || item.image || vtText(item.title, 'untitled')}`;
}

function stopSelectEvent(event) {
  event.preventDefault();
  event.stopPropagation();
  event.nativeEvent?.stopImmediatePropagation?.();
  event.stopImmediatePropagation?.();
}

function embedBaseUrl() {
  return (API_URL || window.location.origin || '').replace(/\/$/, '');
}

async function copyTextToClipboard(value, successMessage) {
  await navigator.clipboard.writeText(value);
  velkToast(successMessage || 'Copied.', 'success');
}

function sanitizeFilename(value, fallback = 'folder') {
  return vtText(value, fallback).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 80) || fallback;
}

function imageUrl(item) {
  return vtText(item.image || item.imageUrl || item.src || item.url);
}

function imageTitle(item, index = 0) {
  return sanitizeFilename(item.title || item.name || `item-${index + 1}`, `item-${index + 1}`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function loadImageForCanvas(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load image: ${src}`));
    image.src = src;
  });
}

async function downloadFolderCollage(folder, items) {
  const urls = items.map(imageUrl).filter(Boolean);
  if (!urls.length) throw new Error('This folder has no images to export.');

  const loaded = [];
  for (const src of urls) {
    try { loaded.push(await loadImageForCanvas(src)); } catch {}
  }
  if (!loaded.length) throw new Error('Could not load any folder images for the collage.');

  const tile = 300;
  const gap = 0;
  const columns = Math.ceil(Math.sqrt(loaded.length));
  const rows = Math.ceil(loaded.length / columns);
  const canvas = document.createElement('canvas');
  canvas.width = columns * tile + Math.max(0, columns - 1) * gap;
  canvas.height = rows * tile + Math.max(0, rows - 1) * gap;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  loaded.forEach((img, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = col * (tile + gap);
    const y = row * (tile + gap);
    const scale = Math.min(tile / img.naturalWidth, tile / img.naturalHeight);
    const width = img.naturalWidth * scale;
    const height = img.naturalHeight * scale;
    ctx.drawImage(img, x + (tile - width) / 2, y + (tile - height) / 2, width, height);
  });

  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create collage image.');
  triggerDownload(blob, `${sanitizeFilename(folder.name, 'folder')}-collage.png`);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function writeUint16(out, value) { out.push(value & 0xff, (value >>> 8) & 0xff); }
function writeUint32(out, value) { out.push(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff); }
function bytesFromString(value) { return new TextEncoder().encode(value); }

function makeZip(files) {
  const local = [];
  const central = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = bytesFromString(file.name);
    const data = file.data;
    const crc = crc32(data);
    const localHeader = [];
    writeUint32(localHeader, 0x04034b50);
    writeUint16(localHeader, 20);
    writeUint16(localHeader, 0);
    writeUint16(localHeader, 0);
    writeUint16(localHeader, 0);
    writeUint16(localHeader, 0);
    writeUint32(localHeader, crc);
    writeUint32(localHeader, data.length);
    writeUint32(localHeader, data.length);
    writeUint16(localHeader, nameBytes.length);
    writeUint16(localHeader, 0);
    local.push(new Uint8Array(localHeader), nameBytes, data);

    const centralHeader = [];
    writeUint32(centralHeader, 0x02014b50);
    writeUint16(centralHeader, 20);
    writeUint16(centralHeader, 20);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint32(centralHeader, crc);
    writeUint32(centralHeader, data.length);
    writeUint32(centralHeader, data.length);
    writeUint16(centralHeader, nameBytes.length);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint16(centralHeader, 0);
    writeUint32(centralHeader, 0);
    writeUint32(centralHeader, offset);
    central.push(new Uint8Array(centralHeader), nameBytes);
    offset += localHeader.length + nameBytes.length + data.length;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = [];
  writeUint32(end, 0x06054b50);
  writeUint16(end, 0);
  writeUint16(end, 0);
  writeUint16(end, files.length);
  writeUint16(end, files.length);
  writeUint32(end, centralSize);
  writeUint32(end, offset);
  writeUint16(end, 0);
  return new Blob([...local, ...central, new Uint8Array(end)], { type: 'application/zip' });
}

function extensionFromUrl(url, contentType = '') {
  if (/png/i.test(contentType)) return 'png';
  if (/webp/i.test(contentType)) return 'webp';
  if (/gif/i.test(contentType)) return 'gif';
  const match = String(url).split('?')[0].match(/\.([a-z0-9]{2,5})$/i);
  if (match) return match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  return 'jpg';
}

async function downloadFolderZip(folder, items) {
  const imageItems = items.map((item, index) => ({ item, index, url: imageUrl(item) })).filter(entry => entry.url);
  if (!imageItems.length) throw new Error('This folder has no images to export.');
  const files = [];
  for (const entry of imageItems) {
    try {
      const response = await fetch(entry.url, { mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      const ext = extensionFromUrl(entry.url, response.headers.get('content-type') || '');
      files.push({ name: `${String(entry.index + 1).padStart(2, '0')}-${imageTitle(entry.item, entry.index)}.${ext}`, data: new Uint8Array(buffer) });
    } catch {}
  }
  if (!files.length) throw new Error('Could not fetch any images for the zip.');
  triggerDownload(makeZip(files), `${sanitizeFilename(folder.name, 'folder')}-images.zip`);
}

function ItemTile({ item, readOnly = false, selectable = false, selected = false, onToggleSelected, onClickItem, onDoubleClickItem, revealTick = 0, fromOpenFolder = false, folderColor = '#00fa9a' }) {
  const title = vtText(item.title || item.name, 'Item');
  const image = vtText(item.image || item.imageUrl || item.src);
  const price = formatPriceDisplay(item.price || item.itemPrice || item.icPrice);

  function openItem(event) {
    if (event.target?.closest?.('.bulk-select-pill')) return stopSelectEvent(event);
    if (selectable) return;
    if (!onClickItem) return;
    event.preventDefault();
    event.stopPropagation();
    onClickItem(item.id, item);
  }

  function doubleClick(event) {
    if (event.target?.closest?.('.bulk-select-pill')) return stopSelectEvent(event);
    if (selectable) return;
    if (!onDoubleClickItem) return;
    event.preventDefault();
    event.stopPropagation();
    onDoubleClickItem(item.id, item);
  }

  function selectItem(event) {
    stopSelectEvent(event);
    onToggleSelected?.(item.id);
  }

  function suppressSelectPopup(event) {
    stopSelectEvent(event);
  }

  return (
    <div className="item-card-hover-shell">
      <article
        className={`inventory-mosaic-item item-card vt-unified-item-card ${readOnly ? 'readonly' : ''} ${selected ? 'bulk-selected' : ''} ${fromOpenFolder ? 'folder-revealed-item' : ''}`}
        data-item-id={item.id || ''}
        data-id={item.id || ''}
        data-title={title}
        data-vt-original-title={title}
        data-price={price}
        data-vt-price={price}
        data-from-open-folder={fromOpenFolder ? 'true' : 'false'}
        data-owner-id={item.userId || item.userid || item.ownerId || item.owner_id || ''}
        data-owner-username={item.ownerUsername || item.owner_username || item.username || ''}
        style={{ '--mosaic-delay': `${Math.min(revealTick * 44, 720)}ms`, '--source-folder-color': safeCssColor(folderColor) }}
        onClick={openItem}
        onDoubleClick={doubleClick}
      >
        {selectable && <button type="button" className="bulk-select-pill" onPointerDown={selectItem} onPointerUp={suppressSelectPopup} onMouseDown={selectItem} onMouseUp={suppressSelectPopup} onClick={selectItem}>{selected ? '✓ Selected' : 'Select'}</button>}
        <div className="inventory-mosaic-image-frame">
          {image ? <img src={image} alt={title} draggable="false" /> : <div className="inventory-mosaic-placeholder">?</div>}
        </div>
        <span className="item-title inventory-mosaic-title">{title}</span>
      </article>
      {price && <div className="item-hover-price-badge" aria-hidden="true">{price}</div>}
    </div>
  );
}

function FolderTile({ folder, items = [], count, open, selectable = false, selected = false, onToggle, onSelectFolder }) {
  const [exportBusy, setExportBusy] = useState('');
  const [actionsOpen, setActionsOpen] = useState(false);
  const icon = vtText(folder.icon, '📁');
  const color = safeCssColor(folder.color);
  const name = vtText(folder.name, 'Folder');

  function selectFolder(event) {
    stopSelectEvent(event);
    onSelectFolder?.(folder.id);
  }

  function suppressSelectPopup(event) {
    stopSelectEvent(event);
  }

  function toggleActions(event) {
    stopSelectEvent(event);
    setActionsOpen(open => !open);
  }

  async function copyFolderEmbedLink(event) {
    stopSelectEvent(event);
    if (!folder.id) return velkToast('Folder id missing.', 'error');
    const url = `${embedBaseUrl()}/discord/folder/${encodeURIComponent(folder.id)}`;
    try {
      await copyTextToClipboard(url, 'Folder embed link copied.');
      setActionsOpen(false);
    } catch {
      velkToast('Could not copy folder embed link.', 'error');
    }
  }

  async function exportFolder(event, mode) {
    stopSelectEvent(event);
    if (exportBusy) return;
    setExportBusy(mode);
    try {
      if (mode === 'zip') await downloadFolderZip(folder, items);
      else await downloadFolderCollage(folder, items);
      velkToast(`${name} exported.`, 'success');
      setActionsOpen(false);
    } catch (error) {
      velkToast(error.message || `Could not export ${name}.`, 'error', 6500);
    } finally {
      setExportBusy('');
    }
  }

  return (
    <article className={`inventory-folder-card vt-folder-card inventory-mosaic-folder ${open ? 'open folder-is-open' : 'folder-is-closed'} ${selected ? 'bulk-selected' : ''}`} data-folder-id={folder.id} data-title={name} data-no-item-popup="true" data-folder-open={open ? 'true' : 'false'} style={{ '--folder-color': color }}>
      {selectable && <button type="button" className="bulk-select-pill folder-select-pill" onPointerDown={selectFolder} onPointerUp={suppressSelectPopup} onMouseDown={selectFolder} onMouseUp={suppressSelectPopup} onClick={selectFolder}>{selected ? '✓ Selected' : 'Select'}</button>}
