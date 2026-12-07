// 2D rács, ablak, ajtó rajzolás és bútorméret lekérdezés

// Építészeti milliméterpapír-jellegű rácsháló rajzolása
function drawGrid(isDark = false) {
    const left = -cameraOffset.x / zoomFactor;
    const top = -cameraOffset.y / zoomFactor;
    const right = left + (canvas.width / zoomFactor);
    const bottom = top + (canvas.height / zoomFactor);

    const startX = Math.floor(left / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor(top / GRID_SIZE) * GRID_SIZE;
    const majorStep = GRID_SIZE * 5;

    ctx.lineWidth = 1 / zoomFactor;
    // Nagyon távoli zoomnál elég a fő rasztervonalakat rajzolni
    if (GRID_SIZE * zoomFactor >= 6) {
        ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.11)' : 'rgba(71, 98, 122, 0.14)';
        ctx.beginPath();
        for (let x = startX; x <= right; x += GRID_SIZE) {
            if (x % majorStep === 0) continue;
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
        }
        for (let y = startY; y <= bottom; y += GRID_SIZE) {
            if (y % majorStep === 0) continue;
            ctx.moveTo(left, y);
            ctx.lineTo(right, y);
        }
        ctx.stroke();
    }

    // Fő rasztervonalak (minden 5. rácsnál)
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(71, 98, 122, 0.28)';
    ctx.beginPath();
    for (let x = startX; x <= right; x += GRID_SIZE) {
        if (x % majorStep !== 0) continue;
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
    }
    for (let y = startY; y <= bottom; y += GRID_SIZE) {
        if (y % majorStep !== 0) continue;
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
    }
    ctx.stroke();
}

// Ablak rajzolása
function drawWindow(x, y, angle, length, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const halfT = t / 2;

    ctx.fillStyle = 'white';
    ctx.fillRect(-length / 2, -(halfT + 1), length, t + 2);

    ctx.strokeStyle = '#87CEEB';
    ctx.lineWidth = 4;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    const glassOffSet = Math.max(1, t / 5);
    ctx.moveTo(-length / 2, -glassOffSet); ctx.lineTo(length / 2, -glassOffSet);
    ctx.moveTo(-length / 2, glassOffSet);  ctx.lineTo(length / 2, glassOffSet);
    ctx.stroke();

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT); ctx.lineTo(-length / 2, halfT);
    ctx.moveTo(length / 2, -halfT);  ctx.lineTo(length / 2, halfT);
    ctx.stroke();

    ctx.restore();
}

// Ajtó rajzolása
function drawDoor(x, y, angle, length, t, isMirrored = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (isMirrored) {
        ctx.scale(-1, 1);
    }

    const halfT = t / 2;

    ctx.fillStyle = 'white';
    ctx.fillRect(-length / 2, -(halfT + 1), length, t + 2);

    ctx.strokeStyle = '#e67e22';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT);
    ctx.lineTo(-length / 2, -halfT - length);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(51, 51, 51, 0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(-length / 2, -halfT, length, 0, -Math.PI / 2, true);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-length / 2, -halfT); ctx.lineTo(-length / 2, halfT);
    ctx.moveTo(length / 2, -halfT);  ctx.lineTo(length / 2, halfT);
    ctx.stroke();

    ctx.restore();
}

// Segédfüggvény egy bútor tényleges pixelbeli szélességének és magasságának lekérésére
function getFurnitureDimensions(fOrType, customSize = 100) {
    if (typeof fOrType === 'object' && fOrType !== null) {
        const meta = FURNITURE_CATALOG[fOrType.type] || { w: 50, h: 50 };
        const scale = (fOrType.size || 100) / 100;
        return {
            w: fOrType.w !== undefined ? fOrType.w : meta.w * scale,
            h: fOrType.h !== undefined ? fOrType.h : meta.h * scale
        };
    } else {
        const meta = FURNITURE_CATALOG[fOrType] || { w: 50, h: 50 };
        const scale = (customSize || 100) / 100;
        return { w: meta.w * scale, h: meta.h * scale };
    }
}
