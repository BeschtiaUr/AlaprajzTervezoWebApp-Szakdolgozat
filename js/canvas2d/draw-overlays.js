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

// Csatlakozott munkatársak egerének és nevének valós idejű megjelenítése a vásznon (képernyőtérben, konstans méretben)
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

// Tapadáskor felvillanó segédvonalak, csomópont-kijelölők és élő falhossz
function drawSnapGuidesAndMeasurements(canEditLocally) {
    if (!canEditLocally || !isShowingPlans || currentTool !== 'walls') return;
    if (typeof findClosestNode !== 'function') return;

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

    const invZ = 1 / Math.max(0.2, zoomFactor);

    // Segédvonalak és élő hosszmérés fal rajzolása közben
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

        // Meglévő csomópontokhoz illesztési segédvonalak (X és Y tengely mentén)
        const alignTolerance = 6;
        let alignedXNode = null;
        let alignedYNode = null;
        for (let i = 0; i < nodes.length; i++) {
            if (i === currentStartNode || i === snappedIdx) continue;
            const n = nodes[i];
            if (!n) continue;
            if (!alignedXNode && Math.abs(n.x - targetX) <= alignTolerance && Math.abs(n.y - targetY) > 10) {
                alignedXNode = n;
            }
            if (!alignedYNode && Math.abs(n.y - targetY) <= alignTolerance && Math.abs(n.x - targetX) > 10) {
                alignedYNode = n;
            }
        }

        if (alignedXNode || alignedYNode) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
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

        // Élő méret- és szögcímke a húzott fal mellett
        if (distPx > 6) {
            const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
            const unitLabel = (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';
            const lenVal = Math.round(distPx * unitFactor);
            const deg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
            const label = `${lenVal} ${unitLabel} · ${deg}°`;

            const midX = (start.x + targetX) / 2;
            const midY = (start.y + targetY) / 2;
            const nx = -dy / distPx;
            const ny = dx / distPx;
            const off = (wallThickness / 2 + 18 * invZ);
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

// ALATTA LÉVŐ SZINT HALVÁNY ÁTTŰNÉSE (felsőbb szint rajzolásához)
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

// Fő 2D rajzoló függvény
