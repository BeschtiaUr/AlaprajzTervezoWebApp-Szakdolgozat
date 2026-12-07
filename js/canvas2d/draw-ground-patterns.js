// 2D padló- és talajminták (CanvasPattern csempe-cache-sel), valamint háttérkép rajzolása

const _groundTileCache2D = {};
const _groundPatternByCtx = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;

const _groundFallbackColors = {
    parquet: '#d9b991',
    herringbone: '#cca270',
    tile: '#e5eaef',
    checker: '#cbd5e1',
    marble: '#f3f4f6',
    concrete: '#c4cbd2',
    paving: '#b9afa5',
    grass: '#8cc06b',
    soil: '#8b6342',
    gravel: '#b4b0a8',
    sand: '#ead39c',
    water: '#5bb8e8',
    smooth: '#e2e8f0'
};

// Ismételhető kis mintacsempe egyszeri lerajzolása offscreen canvasra
function getGroundPatternTileCanvas(pattern) {
    const pat = pattern || 'parquet';
    if (_groundTileCache2D[pat]) return _groundTileCache2D[pat];
    if (typeof document === 'undefined') return null;

    const tileSizes = {
        parquet: [80, 48],
        herringbone: [64, 64],
        tile: [40, 40],
        checker: [40, 40],
        marble: [128, 128],
        concrete: [84, 84],
        paving: [44, 56],
        grass: [72, 72],
        soil: [84, 84],
        gravel: [66, 66],
        sand: [80, 80],
        water: [88, 64]
    };
    const [tw, th] = tileSizes[pat] || [64, 64];
    const tile = document.createElement('canvas');
    tile.width = tw;
    tile.height = th;
    const g = tile.getContext ? tile.getContext('2d') : null;
    if (!g) return null;

    if (pat === 'parquet') {
        g.fillStyle = '#d9b991';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(120, 78, 38, 0.34)';
        g.lineWidth = 1;
        const rowH = 12;
        g.beginPath();
        for (let ry = 0, rIdx = 0; ry < th; ry += rowH, rIdx++) {
            g.moveTo(0, ry + 0.5);
            g.lineTo(tw, ry + 0.5);
            const off = (rIdx % 2) * 20;
            for (let rx = off; rx < tw; rx += 40) {
                g.moveTo(rx + 0.5, ry);
                g.lineTo(rx + 0.5, ry + rowH);
            }
        }
        g.stroke();
    } else if (pat === 'herringbone') {
        g.fillStyle = '#cca270';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(105, 65, 30, 0.36)';
        g.lineWidth = 1;
        const step = 16;
        g.beginPath();
        for (let py = -step; py < th + step; py += step) {
            for (let px = -step; px < tw + step; px += step * 2) {
                g.moveTo(px, py);
                g.lineTo(px + step, py + step);
                g.lineTo(px + step * 2, py);
            }
        }
        g.stroke();
    } else if (pat === 'tile') {
        g.fillStyle = '#e5eaef';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        g.lineWidth = 1;
        const s = 20;
        g.beginPath();
        for (let rx = 0; rx < tw; rx += s) { g.moveTo(rx + 0.5, 0); g.lineTo(rx + 0.5, th); }
        for (let ry = 0; ry < th; ry += s) { g.moveTo(0, ry + 0.5); g.lineTo(tw, ry + 0.5); }
        g.stroke();
    } else if (pat === 'checker') {
        const s = 20;
        for (let ry = 0, r = 0; ry < th; ry += s, r++) {
            for (let rx = 0, c = 0; rx < tw; rx += s, c++) {
                g.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#475569';
                g.fillRect(rx, ry, s, s);
            }
        }
    } else if (pat === 'marble') {
        g.fillStyle = '#f3f4f6';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(148, 163, 184, 0.42)';
        g.lineWidth = 1.2;
        g.beginPath();
        for (let d = -th; d < tw + th; d += 32) {
            g.moveTo(d, 0);
            g.bezierCurveTo(d + 14, th * 0.33, d - 14, th * 0.66, d, th);
        }
        g.stroke();
    } else if (pat === 'concrete') {
        g.fillStyle = '#c4cbd2';
        g.fillRect(0, 0, tw, th);
        g.fillStyle = 'rgba(71, 85, 105, 0.16)';
        const step = 14;
        for (let ry = 4; ry < th; ry += step) {
            for (let rx = 4; rx < tw; rx += step) {
                const jx = ((rx * 13 + ry * 7) % 7) - 3;
                const jy = ((rx * 5 + ry * 11) % 7) - 3;
                g.fillRect(rx + jx, ry + jy, 2, 2);
            }
        }
    } else if (pat === 'paving') {
        g.fillStyle = '#b9afa5';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(78, 68, 59, 0.38)';
        g.lineWidth = 1;
        const rh = 14, cw = 22;
        for (let ry = 0, r = 0; ry < th; ry += rh, r++) {
            const off = (r % 2) * (cw / 2);
            for (let rx = -cw; rx < tw + cw; rx += cw) {
                g.strokeRect(rx + off + 1, ry + 1, cw - 2, rh - 2);
            }
        }
    } else if (pat === 'grass') {
        g.fillStyle = '#8cc06b';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(46, 102, 37, 0.45)';
        g.lineWidth = 1.1;
        const step = 18;
        g.beginPath();
        for (let ry = 8; ry < th; ry += step) {
            for (let rx = 8; rx < tw; rx += step) {
                const ox = ((rx * 7 + ry * 3) % 9) - 4;
                g.moveTo(rx + ox, ry + 3); g.lineTo(rx + ox - 3, ry - 3);
                g.moveTo(rx + ox, ry + 3); g.lineTo(rx + ox, ry - 4);
                g.moveTo(rx + ox, ry + 3); g.lineTo(rx + ox + 3, ry - 2);
            }
        }
        g.stroke();
    } else if (pat === 'soil') {
        g.fillStyle = '#8b6342';
        g.fillRect(0, 0, tw, th);
        g.fillStyle = 'rgba(62, 39, 20, 0.32)';
        const step = 14;
        g.beginPath();
        for (let ry = 5; ry < th; ry += step) {
            for (let rx = 5; rx < tw; rx += step) {
                const s = 1.5 + ((rx + ry) % 3);
                const cx = rx + ((ry * 3) % 7) - 3;
                g.moveTo(cx + s, ry);
                g.arc(cx, ry, s, 0, Math.PI * 2);
            }
        }
        g.fill();
    } else if (pat === 'gravel') {
        g.fillStyle = '#b4b0a8';
        g.fillRect(0, 0, tw, th);
        const step = 11;
        const shades = ['#8c8881', '#d2cec6', '#736f68'];
        shades.forEach((col, sIdx) => {
            g.fillStyle = col;
            g.beginPath();
            for (let ry = 4; ry < th; ry += step) {
                for (let rx = 4; rx < tw; rx += step) {
                    const hsh = Math.abs(rx * 17 + ry * 31);
                    if (hsh % 3 !== sIdx) continue;
                    const cx = rx + (hsh % 5) - 2;
                    const cy = ry + ((hsh >> 2) % 5) - 2;
                    const rad = 2.2 + (hsh % 2);
                    g.moveTo(cx + rad, cy);
                    g.arc(cx, cy, rad, 0, Math.PI * 2);
                }
            }
            g.fill();
        });
    } else if (pat === 'sand') {
        g.fillStyle = '#ead39c';
        g.fillRect(0, 0, tw, th);
        g.fillStyle = 'rgba(168, 128, 56, 0.34)';
        const step = 10;
        for (let ry = 3; ry < th; ry += step) {
            for (let rx = 3; rx < tw; rx += step) {
                const hsh = Math.abs(rx * 11 + ry * 23);
                g.fillRect(rx + (hsh % 5) - 2, ry + ((hsh >> 1) % 5) - 2, 1.8, 1.8);
            }
        }
    } else if (pat === 'water') {
        g.fillStyle = '#5bb8e8';
        g.fillRect(0, 0, tw, th);
        g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        g.lineWidth = 1.3;
        g.beginPath();
        for (let ry = 10; ry < th; ry += 16) {
            for (let rx = 0; rx < tw; rx += 22) {
                g.moveTo(rx, ry);
                g.quadraticCurveTo(rx + 5.5, ry - 3.5, rx + 11, ry);
                g.quadraticCurveTo(rx + 16.5, ry + 3.5, rx + 22, ry);
            }
        }
        g.stroke();
    } else {
        g.fillStyle = '#e2e8f0';
        g.fillRect(0, 0, tw, th);
    }

    _groundTileCache2D[pat] = tile;
    return tile;
}

function getCachedGroundPattern2D(ctx, pattern) {
    if (!ctx || typeof ctx.createPattern !== 'function') return null;
    const pat = pattern || 'parquet';
    let map = _groundPatternByCtx ? _groundPatternByCtx.get(ctx) : null;
    if (!map && _groundPatternByCtx) {
        map = {};
        _groundPatternByCtx.set(ctx, map);
    }
    if (map && map[pat]) return map[pat];
    const tile = getGroundPatternTileCanvas(pat);
    if (!tile) return null;
    const created = ctx.createPattern(tile, 'repeat');
    if (map && created) map[pat] = created;
    return created;
}

// 2D padló- és talajminta kirajzolása cache-elt mintával
function drawGroundPattern2D(ctx, pattern, x, y, w, h) {
    const pat = pattern || 'parquet';
    const patFill = getCachedGroundPattern2D(ctx, pat);

    ctx.save();
    if (patFill) {
        ctx.translate(x, y);
        ctx.fillStyle = patFill;
        ctx.fillRect(0, 0, w, h);
    } else {
        ctx.fillStyle = _groundFallbackColors[pat] || '#e2e8f0';
        ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
}

function drawBackgroundImage() {
    if (bgImage) {
        const refW = 1000;
        const refH = 700;
        const scale = Math.min(refW / bgImage.width, refH / bgImage.height);
        const drawWidth = bgImage.width * scale;
        const drawHeight = bgImage.height * scale;
        const x = (refW / 2) - (drawWidth / 2);
        const y = (refH / 2) - (drawHeight / 2);

        ctx.globalAlpha = bgOpacity;
        ctx.drawImage(bgImage, x, y, drawWidth, drawHeight);
        ctx.globalAlpha = 1.0;
    }
}
