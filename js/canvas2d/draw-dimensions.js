// Építészeti méretvonalak (falhosszak és külső összméretek) rajzolása

function drawArchitecturalDimensionLine(x1, y1, x2, y2, offsetDist, label, isDark, options = {}) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;

    const invZ = 1 / Math.max(0.35, zoomFactor);
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const sx = x1 + nx * offsetDist;
    const sy = y1 + ny * offsetDist;
    const ex = x2 + nx * offsetDist;
    const ey = y2 + ny * offsetDist;

    const sign = offsetDist >= 0 ? 1 : -1;
    const extStart = options.extStart !== undefined ? options.extStart : (sign * 6);
    const extOver = sign * (6 * invZ);

    const lineColor = options.lineColor || (isDark ? 'rgba(186, 204, 224, 0.82)' : 'rgba(30, 41, 59, 0.78)');
    const extColor = options.extColor || (isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(71, 85, 105, 0.42)');
    const textColor = options.textColor || (isDark ? '#e2e8f0' : '#0f172a');
    const haloColor = isDark ? 'rgba(27, 37, 48, 0.88)' : 'rgba(248, 246, 240, 0.9)';

    ctx.save();
    ctx.setLineDash([]);

    // Segédvonalak (méretvonal-határoló merőlegesek)
    ctx.strokeStyle = extColor;
    ctx.lineWidth = 0.9 * invZ;
    ctx.beginPath();
    ctx.moveTo(x1 + nx * extStart, y1 + ny * extStart);
    ctx.lineTo(sx + nx * extOver, sy + ny * extOver);
    ctx.moveTo(x2 + nx * extStart, y2 + ny * extStart);
    ctx.lineTo(ex + nx * extOver, ey + ny * extOver);
    ctx.stroke();

    // Fő méretvonal
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.15 * invZ;
    ctx.beginPath();
    ctx.moveTo(sx - ux * (4 * invZ), sy - uy * (4 * invZ));
    ctx.lineTo(ex + ux * (4 * invZ), ey + uy * (4 * invZ));
    ctx.stroke();

    // 45 fokos építészeti mérethatároló vonások a két végpontnál
    const tick = 5.2 * invZ;
    const tx = (ux + nx) * 0.7071 * tick;
    const ty = (uy + ny) * 0.7071 * tick;
    ctx.lineWidth = 1.8 * invZ;
    ctx.beginPath();
    ctx.moveTo(sx - tx, sy - ty);
    ctx.lineTo(sx + tx, sy + ty);
    ctx.moveTo(ex - tx, ey - ty);
    ctx.lineTo(ex + tx, ey + ty);
    ctx.stroke();

    // Méretszám a méretvonal felett, mindig olvasható irányba fordítva
    let angle = Math.atan2(dy, dx);
    if (angle > Math.PI / 2 || angle <= -Math.PI / 2) {
        angle += Math.PI;
    }
    const midX = (sx + ex) * 0.5;
    const midY = (sy + ey) * 0.5;

    ctx.translate(midX, midY);
    ctx.rotate(angle);
    ctx.scale(invZ, invZ);
    ctx.font = options.bold ? '700 11px Inter, Segoe UI, sans-serif' : '600 10.5px Inter, Segoe UI, sans-serif';
    const metrics = ctx.measureText(label);
    const padX = 4;
    const bw = metrics.width + padX * 2;
    const bh = 15;
    const labelY = -9;

    ctx.fillStyle = haloColor;
    ctx.fillRect(-bw / 2, labelY - bh / 2, bw, bh);

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, labelY);
    ctx.restore();
}

function drawArchitecturalDimensions(isDark = false) {
    if (typeof showDimensions === 'undefined' || !showDimensions) return;
    if (!Array.isArray(walls) || walls.length === 0) return;

    const unit = (window.AppStore && AppStore.state.settings.unitSystem) || 'cm';
    const factor = unit === 'cm' ? CM_PER_PX : 1;
    const invZ = 1 / Math.max(0.35, zoomFactor);
    const rooms = (typeof getEnclosedWallPolygons === 'function') ? getEnclosedWallPolygons(nodes, walls) : [];

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    // Falak egyedi méretvonalai (zárt helyiségnél automatikusan a külső oldalra téve)
    walls.forEach((wall) => {
        const a = nodes[wall.startNode];
        const b = nodes[wall.endNode];
        if (!a || !b) return;

        const thick = wall.thickness || 20;
        const halfT = thick / 2;
        if (a.x - halfT < minX) minX = a.x - halfT;
        if (a.x + halfT > maxX) maxX = a.x + halfT;
        if (b.x - halfT < minX) minX = b.x - halfT;
        if (b.x + halfT > maxX) maxX = b.x + halfT;
        if (a.y - halfT < minY) minY = a.y - halfT;
        if (a.y + halfT > maxY) maxY = a.y + halfT;
        if (b.y - halfT < minY) minY = b.y - halfT;
        if (b.y + halfT > maxY) maxY = b.y + halfT;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lenPx = Math.hypot(dx, dy);
        if (lenPx < 10) return;

        const nx = -dy / lenPx;
        const ny = dx / lenPx;
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;

        // Külső oldal megkeresése a helyiség-poligonok alapján
        let sideSign = -1;
        if (rooms.length > 0 && typeof isPointInAnyRoomPoly === 'function') {
            const probeDist = halfT + 14;
            const posInside = isPointInAnyRoomPoly(midX + nx * probeDist, midY + ny * probeDist, rooms);
            const negInside = isPointInAnyRoomPoly(midX - nx * probeDist, midY - ny * probeDist, rooms);
            if (posInside && !negInside) sideSign = -1;
            else if (!posInside && negInside) sideSign = 1;
        }

        const offset = sideSign * (halfT + 20 * invZ);
        const val = Math.round(lenPx * factor);
        const label = unit === 'cm' ? `${val} cm` : `${val} px`;
        drawArchitecturalDimensionLine(a.x, a.y, b.x, b.y, offset, label, isDark, {
            extStart: sideSign * (halfT + 2)
        });
    });

    // Külső összméret-kottalánc az épület befoglaló szélességére és mélységére
    if (walls.length >= 2 && Number.isFinite(minX) && (maxX - minX) > 25 && (maxY - minY) > 25) {
        const totalW = Math.round((maxX - minX) * factor);
        const totalH = Math.round((maxY - minY) * factor);
        const wLabel = unit === 'cm' ? `${totalW} cm` : `${totalW} px`;
        const hLabel = unit === 'cm' ? `${totalH} cm` : `${totalH} px`;
        const outerOff = 48 * invZ;
        const outerCol = isDark ? 'rgba(94, 211, 194, 0.85)' : 'rgba(30, 64, 90, 0.85)';

        // Felső vízszintes összméret
        drawArchitecturalDimensionLine(minX, minY, maxX, minY, -outerOff, wLabel, isDark, {
            extStart: -4,
            lineColor: outerCol,
            bold: true
        });
        // Bal oldali függőleges összméret
        drawArchitecturalDimensionLine(minX, maxY, minX, minY, -outerOff, hLabel, isDark, {
            extStart: -4,
            lineColor: outerCol,
            bold: true
        });
    }
}
