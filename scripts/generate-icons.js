const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crc32(buffer) {
  let crc = -1;

  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ];
}

function setPixel(pixels, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) {
    return;
  }

  const offset = (y * size + x) * 4;
  pixels[offset] = color[0];
  pixels[offset + 1] = color[1];
  pixels[offset + 2] = color[2];
  pixels[offset + 3] = color[3] ?? 255;
}

function fillCircle(pixels, size, cx, cy, radius, color) {
  const startX = Math.floor(cx - radius);
  const endX = Math.ceil(cx + radius);
  const startY = Math.floor(cy - radius);
  const endY = Math.ceil(cy + radius);

  for (let y = startY; y <= endY; y += 1) {
    for (let x = startX; x <= endX; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) {
        setPixel(pixels, size, x, y, color);
      }
    }
  }
}

function fillRoundedRect(pixels, size, x, y, width, height, radius, color) {
  for (let py = Math.floor(y); py < y + height; py += 1) {
    for (let px = Math.floor(x); px < x + width; px += 1) {
      const dx = Math.max(x - px, 0, px - (x + width - 1));
      const dy = Math.max(y - py, 0, py - (y + height - 1));
      const cornerX = px < x + radius ? x + radius : px > x + width - radius ? x + width - radius : px;
      const cornerY = py < y + radius ? y + radius : py > y + height - radius ? y + height - radius : py;
      const inCorner = (px - cornerX) ** 2 + (py - cornerY) ** 2 <= radius ** 2;

      if ((dx === 0 && dy === 0) || inCorner) {
        setPixel(pixels, size, px, py, color);
      }
    }
  }
}

function fillLine(pixels, size, x1, y1, x2, y2, thickness, color) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));

  for (let step = 0; step <= steps; step += 1) {
    const t = steps === 0 ? 0 : step / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    fillCircle(pixels, size, x, y, thickness / 2, color);
  }
}

function makeIcon(size) {
  const blue = hexToRgb("#14213D");
  const amber = hexToRgb("#F5D6A7");
  const green = hexToRgb("#DFE8DA");
  const pixels = Buffer.alloc(size * size * 4);

  fillRoundedRect(pixels, size, 0, 0, size, size, size * 0.22, [...blue, 255]);
  fillCircle(pixels, size, size * 0.32, size * 0.33, size * 0.125, [...amber, 255]);

  for (let y = Math.floor(size * 0.46); y < size * 0.79; y += 1) {
    const progress = (y - size * 0.46) / (size * 0.33);
    const left = size * (0.18 + progress * 0.02);
    const right = size * (0.84 - progress * 0.01);
    for (let x = Math.floor(left); x < right; x += 1) {
      const wave = Math.sin((x / size) * Math.PI) * size * 0.16;
      if (y > size * 0.66 - wave) {
        setPixel(pixels, size, x, y, [...green, 255]);
      }
    }
  }

  fillLine(pixels, size, size * 0.28, size * 0.66, size * 0.74, size * 0.66, size * 0.055, [...blue, 255]);
  fillLine(pixels, size, size * 0.32, size * 0.76, size * 0.62, size * 0.76, size * 0.055, [...blue, 255]);

  const rawRows = [];
  for (let y = 0; y < size; y += 1) {
    rawRows.push(Buffer.from([0]));
    rawRows.push(pixels.subarray(y * size * 4, (y + 1) * size * 4));
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rawRows))),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const iconsDir = path.join(__dirname, "..", "web", "icons");
fs.writeFileSync(path.join(iconsDir, "icon-192.png"), makeIcon(192));
fs.writeFileSync(path.join(iconsDir, "icon-512.png"), makeIcon(512));
console.log("Generated PWA PNG icons.");
