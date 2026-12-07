// 2D segédrétegek: zárolások, távoli kurzorok, tapadás és alsó szint áttűnés

function drawLockTag(x, y, label, color) {
    ctx.save();
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    const text = `${label}`;
    const metrics = ctx.measureText(text);
    const padX = 7;
    const boxW = metrics.width + padX * 2;
    const boxH = 20;
    const rx = x - boxW / 2;
    const ry = y - boxH - 8;

    ctx.fillStyle = color || '#e74c3c';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(rx, ry, boxW, boxH, 6);
    } else {
        ctx.rect(rx, ry, boxW, boxH);
    }
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ry + boxH / 2);
    ctx.restore();
}

// Távoli kurzorok és nevek kirajzolása képernyőtérben
function drawRemoteCursors() {
    if (!window.RealtimeManager || !RealtimeManager.isInLobby()) return;
    if (typeof RealtimeManager.getVisibleRemoteCursors !== 'function') return;

    const cursors = RealtimeManager.getVisibleRemoteCursors(currentFloor || 0);
    if (!cursors || cursors.length === 0) return;

    cursors.forEach(c => {
        const sx = c.x * zoomFactor + cameraOffset.x;
        const sy = c.y * zoomFactor + cameraOffset.y;

        if (sx < -140 || sx > canvas.width + 140 || sy < -60 || sy > canvas.height + 60) {
            return;
        }

        const color = c.color || '#e74c3c';
        const label = String(c.name || 'Munkatárs').slice(0, 28);

        ctx.save();
        ctx.translate(sx, sy);

        // Színes kurzor-nyíl fehér szegéllyel és finom árnyékkal
        ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 17);
        ctx.lineTo(4.8, 13.2);
        ctx.lineTo(8.2, 20);
        ctx.lineTo(10.8, 18.8);
        ctx.lineTo(7.4, 12.1);
        ctx.lineTo(13, 12.1);
        ctx.closePath();

        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#ffffff';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Névcímke a kurzor mellett (vászon szélénél automatikus átfordítással)
        ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
        const metrics = ctx.measureText(label);
        const padX = 7;
        const boxW = Math.ceil(metrics.width + padX * 2);
        const boxH = 20;

        let tagX = 12;
        let tagY = 16;
        if (sx + tagX + boxW > canvas.width - 8) {
            tagX = -boxW - 6;
        }
        if (sy + tagY + boxH > canvas.height - 8) {
            tagY = -boxH - 4;
        }

        ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = color;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(tagX, tagY, boxW, boxH, 5);
        } else {
            ctx.rect(tagX, tagY, boxW, boxH);
        }
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tagX + padX, tagY + boxH / 2 + 0.5);

        ctx.restore();
    });
}

// Segédfüggvény: X/Y illesztési segédvonalak rajzolása egy adott ponthoz a többi csomópont alapján
function drawNodeAlignmentGuides(targetX, targetY, excludeNodeIndices, invZ) {
    const alignTolerance = 6;
    const excludeSet = new Set(excludeNodeIndices || []);
    let alignedXNode = null;
    let alignedYNode = null;
    let directSnapNode = null;

    for (let i = 0; i < nodes.length; i++) {
        if (excludeSet.has(i)) continue;
        const n = nodes[i];
        if (!n) continue;
        if (!directSnapNode && Math.hypot(n.x - targetX, n.y - targetY) <= 2.5) {
            directSnapNode = n;
        }
        if (!alignedXNode && Math.abs(n.x - targetX) <= alignTolerance && Math.abs(n.y - targetY) > 10) {
            alignedXNode = n;
        }
        if (!alignedYNode && Math.abs(n.y - targetY) <= alignTolerance && Math.abs(n.x - targetX) > 10) {
            alignedYNode = n;
        }
    }

    if (directSnapNode) {
        ctx.save();
        ctx.strokeStyle = '#3d9b8e';
        ctx.fillStyle = 'rgba(61, 155, 142, 0.22)';
        ctx.lineWidth = 2 * invZ;
        ctx.beginPath();
        ctx.arc(directSnapNode.x, directSnapNode.y, 11 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    if (!alignedXNode && !alignedYNode) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
    ctx.lineWidth = 1.25 * invZ;
    ctx.setLineDash([5 * invZ, 4 * invZ]);
    [alignedXNode, alignedYNode].forEach(refNode => {
        if (!refNode) return;
        ctx.beginPath();
        ctx.moveTo(refNode.x, refNode.y);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(refNode.x, refNode.y, 7 * invZ, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([5 * invZ, 4 * invZ]);
    });
    ctx.setLineDash([]);
    ctx.restore();
}

// Segédfüggvény: élő méret- és szögcímke egy fal mellett
function drawLiveWallMeasurementPill(ax, ay, bx, by, wallThick, invZ, extraText = '') {
    const dx = bx - ax;
    const dy = by - ay;
    const distPx = Math.hypot(dx, dy);
    if (distPx <= 6) return;

    const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
    const unitLabel = (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';
    const lenVal = Math.round(distPx * unitFactor);
    const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
    const label = extraText ? `${lenVal} ${unitLabel} · ${extraText}` : `${lenVal} ${unitLabel} · ${deg}°`;

    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    const nx = -dy / distPx;
    const ny = dx / distPx;
    const off = ((wallThick || 20) / 2 + 18 * invZ);
    const lx = midX + nx * off;
    const ly = midY + ny * off;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(invZ, invZ);
    ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
    const metrics = ctx.measureText(label);
    const bw = metrics.width + 14;
    const bh = 21;
    ctx.fillStyle = 'rgba(24, 34, 44, 0.9)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 5);
    } else {
        ctx.rect(-bw / 2, -bh / 2, bw, bh);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(77, 184, 168, 0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#edf2f7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0.5);
    ctx.restore();
}

// Kijelölt fal végpontjain megjelenő nyújtó nyíl-fogantyúk rajzolása
function drawSelectedWallHandles(canEditLocally) {
    if (!canEditLocally || !isShowingPlans) return;
    if (typeof getSelectedWallHandles !== 'function') return;
    const handles = getSelectedWallHandles();
    if (handles.length === 0) return;

    const invZ = 1 / Math.max(0.25, zoomFactor);

    handles.forEach(h => {
        const isActive = !!(draggedWallEndpoint && draggedWallEndpoint.wallIndex === h.wallIndex && draggedWallEndpoint.end === h.end);
        const isHovered = !!(hoveredWallHandle && hoveredWallHandle.wallIndex === h.wallIndex && hoveredWallHandle.end === h.end);

        ctx.save();
        // Összekötő szaggatott vonal a falvégpont és a nyíl-fogantyú között
        ctx.strokeStyle = isActive || isHovered ? '#4db8a8' : 'rgba(61, 155, 142, 0.7)';
        ctx.lineWidth = 1.4 * invZ;
        ctx.setLineDash([3 * invZ, 3 * invZ]);
        ctx.beginPath();
        ctx.moveTo(h.nodeX, h.nodeY);
        ctx.lineTo(h.x, h.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Kör alakú nyíl-gomb a fal tengelye irányába forgatva
        const ang = Math.atan2(h.axisY, h.axisX);
        ctx.translate(h.x, h.y);
        ctx.rotate(ang);
        ctx.scale(invZ, invZ);

        const r = isActive || isHovered ? 10.5 : 9.5;
        ctx.fillStyle = isActive ? '#2d7a6f' : (isHovered ? '#4db8a8' : '#3d9b8e');
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = isActive || isHovered ? 2 : 1.4;
        ctx.stroke();

        // Kétirányú nyújtás-nyíl (↔) a gomb belsejében
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-5.2, 0);
        ctx.lineTo(5.2, 0);
        ctx.moveTo(-2.7, -2.6);
        ctx.lineTo(-5.4, 0);
        ctx.lineTo(-2.7, 2.6);
        ctx.moveTo(2.7, -2.6);
        ctx.lineTo(5.4, 0);
        ctx.lineTo(2.7, 2.6);
        ctx.stroke();

        ctx.restore();
    });
}

// Tapadási segédvonalak és élő falhossz kijelzése
function drawSnapGuidesAndMeasurements(canEditLocally) {
    if (!canEditLocally || !isShowingPlans) return;
    if (typeof findClosestNode !== 'function') return;

    const invZ = 1 / Math.max(0.2, zoomFactor);

    // Fal mozgatása közben: végpont segédvonalak és méret
    if (draggedWallIndex !== null && walls[draggedWallIndex]) {
        const w = walls[draggedWallIndex];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        if (n1 && n2) {
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const len = Math.hypot(dx, dy);

            // Fal saját tengelyének halvány meghosszabbítása
            if (len > 4) {
                const ux = dx / len, uy = dy / len;
                const ext = 55 * invZ;
                ctx.save();
                ctx.strokeStyle = 'rgba(61, 155, 142, 0.78)';
                ctx.lineWidth = 1.3 * invZ;
                ctx.setLineDash([7 * invZ, 5 * invZ]);
                ctx.beginPath();
                ctx.moveTo(n1.x - ux * ext, n1.y - uy * ext);
                ctx.lineTo(n2.x + ux * ext, n2.y + uy * ext);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }

            // Mindkét végpont illesztési segédvonalai a többi csomóponthoz
            const excl = [w.startNode, w.endNode];
            drawNodeAlignmentGuides(n1.x, n1.y, excl, invZ);
            drawNodeAlignmentGuides(n2.x, n2.y, excl, invZ);
            drawLiveWallMeasurementPill(n1.x, n1.y, n2.x, n2.y, w.thickness || 20, invZ);
        }
        return;
    }

    // Fal végpontjának nyújtása közben: tengelyvonal és X/Y igazítás
    if (draggedWallEndpoint && walls[draggedWallEndpoint.wallIndex]) {
        const w = walls[draggedWallEndpoint.wallIndex];
        const fixed = nodes[draggedWallEndpoint.fixedNodeIndex];
        const moving = nodes[draggedWallEndpoint.nodeIndex];
        if (fixed && moving) {
            const dx = moving.x - fixed.x;
            const dy = moving.y - fixed.y;
            const distPx = Math.hypot(dx, dy);

            if (distPx > 4) {
                const ux = dx / distPx, uy = dy / distPx;
                const ext = 60 * invZ;
                ctx.save();
                ctx.strokeStyle = 'rgba(61, 155, 142, 0.88)';
                ctx.lineWidth = 1.4 * invZ;
                ctx.setLineDash([7 * invZ, 5 * invZ]);
                ctx.beginPath();
                ctx.moveTo(fixed.x - ux * ext, fixed.y - uy * ext);
                ctx.lineTo(moving.x + ux * ext, moving.y + uy * ext);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }

            drawNodeAlignmentGuides(moving.x, moving.y, [draggedWallEndpoint.nodeIndex, draggedWallEndpoint.fixedNodeIndex], invZ);
            drawLiveWallMeasurementPill(fixed.x, fixed.y, moving.x, moving.y, w.thickness || 20, invZ);
        }
        return;
    }

    if (currentTool !== 'walls') return;

    const snappedIdx = findClosestNode(mousePosition.x, mousePosition.y);
    let targetX = mousePosition.x;
    let targetY = mousePosition.y;

    if (snappedIdx !== null && nodes[snappedIdx]) {
        targetX = nodes[snappedIdx].x;
        targetY = nodes[snappedIdx].y;
    } else if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        const w = walls[hoveredWallIndex];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        if (n1 && n2) {
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const lenSq = dx * dx + dy * dy;
            if (lenSq > 0) {
                const t = Math.max(0, Math.min(1, ((mousePosition.x - n1.x) * dx + (mousePosition.y - n1.y) * dy) / lenSq));
                targetX = n1.x + t * dx;
                targetY = n1.y + t * dy;
            }
        }
    }

    // Segédvonalak és élő hosszmérés új fal rajzolása közben
    if (isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
        const start = nodes[currentStartNode];
        const dx = targetX - start.x;
        const dy = targetY - start.y;
        const distPx = Math.hypot(dx, dy);

        // 90°-os ortogonális segédvonal (mágnes aktív vagy közel vízszintes/függőleges)
        const isAxisAligned = isNinetyDegreeMode || Math.abs(dx) < 3 || Math.abs(dy) < 3;
        if (isAxisAligned && distPx > 4) {
            ctx.save();
            ctx.strokeStyle = 'rgba(61, 155, 142, 0.85)';
            ctx.lineWidth = 1.4 * invZ;
            ctx.setLineDash([7 * invZ, 5 * invZ]);
            const ux = dx / distPx;
            const uy = dy / distPx;
            const ext = 55 * invZ;
            ctx.beginPath();
            ctx.moveTo(start.x - ux * ext, start.y - uy * ext);
            ctx.lineTo(targetX + ux * ext, targetY + uy * ext);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        drawNodeAlignmentGuides(targetX, targetY, [currentStartNode, snappedIdx], invZ);
        drawLiveWallMeasurementPill(start.x, start.y, targetX, targetY, wallThickness, invZ);
    }

    // Felvillanó csomópont-kijelölő gyűrű (Snap Indicator)
    if (snappedIdx !== null && nodes[snappedIdx]) {
        const sn = nodes[snappedIdx];
        ctx.save();
        ctx.fillStyle = 'rgba(61, 155, 142, 0.24)';
        ctx.strokeStyle = '#3d9b8e';
        ctx.lineWidth = 2.2 * invZ;
        ctx.beginPath();
        ctx.arc(sn.x, sn.y, 11 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#4db8a8';
        ctx.beginPath();
        ctx.arc(sn.x, sn.y, 4.5 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    } else if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        // Fal tengelyére tapadás kijelölő (elágazási pont)
        ctx.save();
        ctx.strokeStyle = '#3d9b8e';
        ctx.fillStyle = 'rgba(61, 155, 142, 0.22)';
        ctx.lineWidth = 1.8 * invZ;
        ctx.beginPath();
        ctx.arc(targetX, targetY, 7.5 * invZ, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const cs = 5 * invZ;
        ctx.beginPath();
        ctx.moveTo(targetX - cs, targetY);
        ctx.lineTo(targetX + cs, targetY);
        ctx.moveTo(targetX, targetY - cs);
        ctx.lineTo(targetX, targetY + cs);
        ctx.stroke();
        ctx.restore();
    }
}

// Alatta lévő szint halvány áttűnése felsőbb emeleteken
function drawLowerFloorGhost(isDark) {
    if (typeof showLowerFloorGhost === 'undefined' || !showLowerFloorGhost) return;
    if (typeof currentFloor === 'undefined' || currentFloor <= 0) return;
    const prevFloor = floorPlans[currentFloor - 1];
    if (!prevFloor) return;

    const pNodes = Array.isArray(prevFloor.nodes) ? prevFloor.nodes : [];
    const pWalls = Array.isArray(prevFloor.walls) ? prevFloor.walls : [];
    const pFurns = Array.isArray(prevFloor.furnitures) ? prevFloor.furnitures : [];
    if (pWalls.length === 0 && pFurns.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';

    // Alsó szint falai (halvány, áttetsző szellemvonal + szaggatott tengely)
    const wallGhostColor = isDark ? 'rgba(126, 178, 214, 0.28)' : 'rgba(71, 108, 138, 0.24)';
    const centerLineColor = isDark ? 'rgba(148, 210, 200, 0.42)' : 'rgba(61, 155, 142, 0.38)';

    pWalls.forEach(wall => {
        const a = pNodes[wall.startNode];
        const b = pNodes[wall.endNode];
        if (!a || !b) return;
        const thick = wall.thickness || 20;

        ctx.strokeStyle = wallGhostColor;
        ctx.lineWidth = thick;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.strokeStyle = centerLineColor;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
    });
    ctx.setLineDash([]);

    // Alsó szint lépcsői halványan (hogy látszódjon, hol jön fel a lépcsőház)
    pFurns.forEach(f => {
        if (!f || typeof isStairType !== 'function' || !isStairType(f.type)) return;
        const dims = getFurnitureDimensions(f);
        ctx.save();
        ctx.globalAlpha = 0.26;
        drawFurnitureItem(f.x, f.y, f.type, f.angle || 0, f.size || 100, false, dims.w, dims.h, f, false);
        ctx.restore();
    });

    // Alsó szint fal-sarkai (halvány jelölők a könnyű igazításhoz)
    ctx.fillStyle = isDark ? 'rgba(110, 231, 215, 0.42)' : 'rgba(61, 155, 142, 0.45)';
    pNodes.forEach(n => {
        if (!n) return;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 3, 0, Math.PI * 2);
        ctx.fill();
    });

    // Ha falrajzolás közben egy alsó szint csomópontra tapad a kurzor, jelezzük gyűrűvel
    if (currentTool === 'walls' && typeof findClosestLowerFloorNode === 'function' && findClosestNode(mousePosition.x, mousePosition.y) === null) {
        const ghostSnap = findClosestLowerFloorNode(mousePosition.x, mousePosition.y);
        if (ghostSnap) {
            const invZ = 1 / Math.max(0.25, zoomFactor);
            ctx.strokeStyle = '#3d9b8e';
            ctx.fillStyle = 'rgba(61, 155, 142, 0.18)';
            ctx.lineWidth = 1.8 * invZ;
            ctx.setLineDash([4 * invZ, 3 * invZ]);
            ctx.beginPath();
            ctx.arc(ghostSnap.x, ghostSnap.y, 9 * invZ, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }

    ctx.restore();
}

// Padló nézet réteg: aktuális födémterület és alsó lépcsők
function drawFloorViewOverlay(isDark) {
    if (typeof isFloorEditMode === 'undefined' || !isFloorEditMode) return;
    if (typeof computeEffectiveFloorPolygons2D !== 'function') return;

    const prevFp = (currentFloor > 0 && Array.isArray(floorPlans)) ? floorPlans[currentFloor - 1] : null;
    const hPx = (typeof wallHeight !== 'undefined' && wallHeight) ? wallHeight : 135;
    const slabT = (window.Viewer3D && Viewer3D.SLAB_THICKNESS) ? Viewer3D.SLAB_THICKNESS : 10;

    // Emeleten az alsó szint lépcsői halványan látszódjanak
    if (prevFp && Array.isArray(prevFp.furnitures) && (!showLowerFloorGhost)) {
        prevFp.furnitures.forEach(f => {
            if (!f || typeof isStairType !== 'function' || !isStairType(f.type)) return;
            const dims = getFurnitureDimensions(f);
            ctx.save();
            ctx.globalAlpha = 0.55;
            drawFurnitureItem(f.x, f.y, f.type, f.angle || 0, f.size || 100, false, dims.w, dims.h, f, false);
            ctx.restore();
        });
    }

    // Aktuális födémterület (auto poligonok - kivágások + hozzáadások)
    const { autoPolys, addedPolys } = computeEffectiveFloorPolygons2D(nodes, walls, furnitures, prevFp, hPx, slabT);

    const drawPolySet = (polys, fillColor) => {
        if (!polys || polys.length === 0) return;
        ctx.save();
        ctx.fillStyle = fillColor;
        ctx.strokeStyle = fillColor;
        ctx.lineWidth = 0.8;
        ctx.lineJoin = 'round';
        polys.forEach(poly => {
            if (!poly || poly.length < 3) return;
            ctx.beginPath();
            ctx.moveTo(poly[0].x, poly[0].y);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });
        ctx.restore();
    };

    // Egységes, tiszta zöldes-teal színezés ott, ahol ténylegesen van födém/talaj
    drawPolySet(autoPolys, isDark ? 'rgba(61, 155, 142, 0.36)' : 'rgba(61, 155, 142, 0.30)');
    drawPolySet(addedPolys, isDark ? 'rgba(52, 211, 153, 0.36)' : 'rgba(16, 185, 129, 0.32)');
}

// Fő 2D rajzoló függvény
