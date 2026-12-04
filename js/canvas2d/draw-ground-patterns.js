// 2D padló- és talajminták, valamint háttérkép rajzolása

// 2D procedurális padló- és talajminta rajzoló (padló zónákhoz, fűhöz, kavicshoz, homokhoz, stb.)
function drawGroundPattern2D(ctx, pattern, x, y, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    const pat = pattern || 'parquet';
    if (pat === 'parquet') {
        ctx.fillStyle = '#d9b991';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(120, 78, 38, 0.34)';
        ctx.lineWidth = 1;
        const rowH = 12;
        for (let ry = y, rIdx = 0; ry < y + h; ry += rowH, rIdx++) {
            ctx.beginPath();
            ctx.moveTo(x, ry);
            ctx.lineTo(x + w, ry);
            ctx.stroke();
            const off = (rIdx % 2) * 20;
            for (let rx = x + off; rx < x + w; rx += 40) {
                ctx.beginPath();
                ctx.moveTo(rx, ry);
                ctx.lineTo(rx, ry + rowH);
                ctx.stroke();
            }
        }
    } else if (pat === 'herringbone') {
        ctx.fillStyle = '#cca270';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(105, 65, 30, 0.36)';
        ctx.lineWidth = 1;
        const step = 16;
        for (let py = y - step; py < y + h + step; py += step) {
            for (let px = x - step; px < x + w + step; px += step * 2) {
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(px + step, py + step);
                ctx.lineTo(px + step * 2, py);
                ctx.stroke();
            }
        }
    } else if (pat === 'tile') {
        ctx.fillStyle = '#e5eaef';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.lineWidth = 1;
        const s = 20;
        for (let rx = x; rx <= x + w; rx += s) {
            ctx.beginPath(); ctx.moveTo(rx, y); ctx.lineTo(rx, y + h); ctx.stroke();
        }
        for (let ry = y; ry <= y + h; ry += s) {
            ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x + w, ry); ctx.stroke();
        }
    } else if (pat === 'checker') {
        const s = 20;
        for (let ry = y, r = 0; ry < y + h; ry += s, r++) {
            for (let rx = x, c = 0; rx < x + w; rx += s, c++) {
                ctx.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#475569';
                ctx.fillRect(rx, ry, s, s);
            }
        }
    } else if (pat === 'marble') {
        ctx.fillStyle = '#f3f4f6';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.2;
        for (let d = -h; d < w + h; d += 34) {
            ctx.beginPath();
            ctx.moveTo(x + d, y);
            ctx.bezierCurveTo(x + d + 12, y + h * 0.33, x + d - 14, y + h * 0.66, x + d + 10, y + h);
            ctx.stroke();
        }
    } else if (pat === 'concrete') {
        ctx.fillStyle = '#c4cbd2';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(71, 85, 105, 0.16)';
        const step = 14;
        for (let ry = y + 4; ry < y + h; ry += step) {
            for (let rx = x + 4; rx < x + w; rx += step) {
                const jx = ((Math.round(rx * 13 + ry * 7) % 7) - 3);
                const jy = ((Math.round(rx * 5 + ry * 11) % 7) - 3);
                ctx.fillRect(rx + jx, ry + jy, 2, 2);
            }
        }
    } else if (pat === 'paving') {
        ctx.fillStyle = '#b9afa5';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(78, 68, 59, 0.38)';
        ctx.lineWidth = 1;
        const rh = 14, cw = 22;
        for (let ry = y, r = 0; ry < y + h; ry += rh, r++) {
            const off = (r % 2) * (cw / 2);
            for (let rx = x - off; rx < x + w; rx += cw) {
                ctx.strokeRect(rx + 1, ry + 1, cw - 2, rh - 2);
            }
        }
    } else if (pat === 'grass') {
        ctx.fillStyle = '#8cc06b';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(46, 102, 37, 0.45)';
        ctx.lineWidth = 1.1;
        const step = 18;
        for (let ry = y + 8; ry < y + h - 4; ry += step) {
            for (let rx = x + 8; rx < x + w - 4; rx += step) {
                const ox = ((Math.round(rx * 7 + ry * 3) % 9) - 4);
                ctx.beginPath();
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox - 3, ry - 3);
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox, ry - 4);
                ctx.moveTo(rx + ox, ry + 3);
                ctx.lineTo(rx + ox + 3, ry - 2);
                ctx.stroke();
            }
        }
    } else if (pat === 'soil') {
        ctx.fillStyle = '#8b6342';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(62, 39, 20, 0.32)';
        const step = 14;
        for (let ry = y + 5; ry < y + h; ry += step) {
            for (let rx = x + 5; rx < x + w; rx += step) {
                const s = 1.5 + (Math.abs(Math.round(rx + ry)) % 3);
                ctx.beginPath();
                ctx.arc(rx + ((ry * 3) % 7) - 3, ry, s, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (pat === 'gravel') {
        ctx.fillStyle = '#b4b0a8';
        ctx.fillRect(x, y, w, h);
        const step = 11;
        for (let ry = y + 4; ry < y + h; ry += step) {
            for (let rx = x + 4; rx < x + w; rx += step) {
                const hsh = Math.abs(Math.round(rx * 17 + ry * 31));
                ctx.fillStyle = hsh % 3 === 0 ? '#8c8881' : (hsh % 3 === 1 ? '#d2cec6' : '#736f68');
                ctx.beginPath();
                ctx.arc(rx + (hsh % 5) - 2, ry + ((hsh >> 2) % 5) - 2, 2.2 + (hsh % 2), 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (pat === 'sand') {
        ctx.fillStyle = '#ead39c';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(168, 128, 56, 0.34)';
        const step = 10;
        for (let ry = y + 3; ry < y + h; ry += step) {
            for (let rx = x + 3; rx < x + w; rx += step) {
                const hsh = Math.abs(Math.round(rx * 11 + ry * 23));
                ctx.fillRect(rx + (hsh % 5) - 2, ry + ((hsh >> 1) % 5) - 2, 1.8, 1.8);
            }
        }
    } else if (pat === 'water') {
        ctx.fillStyle = '#5bb8e8';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1.3;
        for (let ry = y + 12; ry < y + h - 6; ry += 16) {
            ctx.beginPath();
            for (let rx = x + 6; rx < x + w - 12; rx += 22) {
                ctx.moveTo(rx, ry);
                ctx.quadraticCurveTo(rx + 6, ry - 4, rx + 12, ry);
                ctx.quadraticCurveTo(rx + 18, ry + 4, rx + 22, ry);
            }
            ctx.stroke();
        }
    } else {
        ctx.fillStyle = '#e2e8f0';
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
