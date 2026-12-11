function draw() {
    if (!ctx) return;

    const isDark = typeof document !== 'undefined' && document.body && document.body.classList.contains('dark-theme');

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = isDark ? '#1b2530' : '#f8f6f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(cameraOffset.x, cameraOffset.y);
    ctx.scale(zoomFactor, zoomFactor);

    drawBackgroundImage();
    drawGrid(isDark);
    drawLowerFloorGhost(isDark);

    const canEditLocally = !window.RealtimeManager || RealtimeManager.isCollabEditingAllowed();
    const pendingLockTags = [];

    ctx.lineCap = 'round';
    if (isShowingPlans) {
        const inFloorView = !!(typeof isFloorEditMode !== 'undefined' && isFloorEditMode);

        // Padló nézetben legelőször kirajzoljuk a jelenleg létező teljes födém/talaj térképet
        if (inFloorView && typeof drawFloorViewOverlay === 'function') {
            drawFloorViewOverlay(isDark);
        }

        // Padló- és talajréteg (Padló nézetben a födém-módosítók látszanak)
        const getGroundPass = (type) => {
            if ((typeof isFloorSlabType === 'function') ? isFloorSlabType(type) : (type === 'floor_slab')) return 0;
            if ((typeof isFloorCutoutType === 'function') ? isFloorCutoutType(type) : (type === 'floor_cutout')) return 2;
            return 1;
        };
        [0, 1, 2].forEach(targetPass => {
            furnitures.forEach((f, index) => {
                if (!f || typeof isGroundZoneType !== 'function' || !isGroundZoneType(f.type)) return;
                const pass = getGroundPass(f.type);
                if (pass !== targetPass) return;
                const isFloorModifier = (pass === 0 || pass === 2);
                const isIndoorFloorZone = (f.type === 'floor_zone');
                const slabPat = (pass === 0 && typeof getGroundZonePattern === 'function')
                    ? getGroundZonePattern(f)
                    : 'smooth';
                const multiFurnSelected = Array.isArray(selectedFurnitureIndices) && selectedFurnitureIndices.includes(index);
                // Padló nézetben az összes padlóelem szerkeszthető; normál 2D-ben a mintás lapok háttérként látszanak
                if (inFloorView && !isFloorModifier && !isIndoorFloorZone) return;
                if (!inFloorView && pass === 2 && !multiFurnSelected) return;
                if (!inFloorView && pass === 0 && slabPat === 'smooth' && !multiFurnSelected) return;
                const isInteractive = inFloorView ? (isFloorModifier || isIndoorFloorZone) : (!isFloorModifier || multiFurnSelected);
                const isSelected = isInteractive && (multiFurnSelected || (selectedElement && selectedElement.type === 'furniture' && selectedElement.index === index));
                const remoteLock = (isInteractive && window.RealtimeManager && RealtimeManager.isInLobby())
                    ? RealtimeManager.getRemoteLockForElement(currentFloor, 'furniture', index)
                    : null;
                const dims = getFurnitureDimensions(f);
                if (remoteLock) {
                    ctx.shadowColor = remoteLock.color || '#e74c3c';
                    ctx.shadowBlur = 16;
                    pendingLockTags.push({
                        x: f.x,
                        y: f.y - dims.h / 2,
                        label: remoteLock.name || 'Zárolva',
                        color: remoteLock.color
                    });
                } else if (isSelected) {
                    ctx.shadowColor = '#f39c12';
                    ctx.shadowBlur = 14;
                } else if (isInteractive && (index === hoveredFurnitureIndex || index === draggedFurnitureIndex)) {
                    ctx.shadowColor = '#ff4444';
                    ctx.shadowBlur = 12;
                } else {
                    ctx.shadowBlur = 0;
                }
                drawFurnitureItem(f.x, f.y, f.type, f.angle, f.size || 100, false, dims.w, dims.h, f, isSelected);
                ctx.shadowBlur = 0;
            });
        });

        // Kész falak (kétoldali szín és A/B oldaljelölő)
        const pendingSideBadges = [];
        walls.forEach((wall, index) => {
            const start = nodes[wall.startNode];
            const end = nodes[wall.endNode];
            if (!start || !end) return;
            const currentT = wall.thickness || 20;

            const multiSelected = Array.isArray(selectedWallIndices) && selectedWallIndices.includes(index);
            const isSelected = multiSelected || (selectedElement && selectedElement.type === 'wall' && selectedElement.index === index);
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'wall', index)
                : null;

            ctx.beginPath();
            if (remoteLock) {
                ctx.strokeStyle = remoteLock.color || '#e74c3c';
                ctx.lineWidth = currentT + 3;
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 12;
                pendingLockTags.push({
                    x: (start.x + end.x) / 2,
                    y: (start.y + end.y) / 2 - currentT / 2,
                    label: remoteLock.name || 'Zárolva',
                    color: remoteLock.color || '#e74c3c'
                });
            } else if (isSelected) {
                ctx.strokeStyle = '#f39c12';
                ctx.lineWidth = currentT + 3;
            } else if (index === draggedWallIndex) {
                ctx.strokeStyle = '#05a9af';
                ctx.lineWidth = currentT;
            } else if (index === hoveredWallIndex) {
                ctx.strokeStyle = '#ff4444';
                ctx.lineWidth = currentT;
            } else {
                ctx.strokeStyle = isDark ? '#cbd5e1' : '#333';
                ctx.lineWidth = currentT;
            }
            ctx.moveTo(start.x, start.y);
            ctx.lineTo(end.x, end.y);
            ctx.stroke();
            ctx.shadowBlur = 0;

            // Kétoldalú falszín megjelenítése a fal belsejében (A oldal = +normal, B oldal = -normal)
            const styleA = (typeof getWallSideStyle === 'function') ? getWallSideStyle(wall, 'A') : { color: wall.color || '#f8f9fa' };
            const styleB = (typeof getWallSideStyle === 'function') ? getWallSideStyle(wall, 'B') : { color: wall.color || '#f8f9fa' };
            const hasCustomColor = (styleA.color.toLowerCase() !== '#f8f9fa' || styleB.color.toLowerCase() !== '#f8f9fa');

            const wdx = end.x - start.x;
            const wdy = end.y - start.y;
            const wLen = Math.hypot(wdx, wdy);

            if (!remoteLock && index !== draggedWallIndex && index !== hoveredWallIndex && hasCustomColor && currentT >= 6 && wLen > 1) {
                const innerT = Math.max(3, currentT - 5);
                if (styleA.color.toLowerCase() === styleB.color.toLowerCase()) {
                    ctx.beginPath();
                    ctx.strokeStyle = styleA.color;
                    ctx.lineWidth = innerT;
                    ctx.moveTo(start.x, start.y);
                    ctx.lineTo(end.x, end.y);
                    ctx.stroke();
                } else {
                    // Két párhuzamos félsáv a fal A és B oldalán
                    const nx = -wdy / wLen;
                    const ny = wdx / wLen;
                    const halfStrip = innerT / 2;
                    const off = innerT / 4;
                    ctx.save();
                    ctx.lineCap = 'butt';
                    ctx.lineWidth = Math.max(2, halfStrip);
                    // A oldal (+normal)
                    ctx.beginPath();
                    ctx.strokeStyle = styleA.color;
                    ctx.moveTo(start.x + nx * off, start.y + ny * off);
                    ctx.lineTo(end.x + nx * off, end.y + ny * off);
                    ctx.stroke();
                    // B oldal (-normal)
                    ctx.beginPath();
                    ctx.strokeStyle = styleB.color;
                    ctx.moveTo(start.x - nx * off, start.y - ny * off);
                    ctx.lineTo(end.x - nx * off, end.y - ny * off);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            // Kijelölt fal(ak)nál A és B oldal jelzők kiírása a fal két oldalán
            if (isSelected && wLen > 18) {
                const nx = -wdy / wLen;
                const ny = wdx / wLen;
                const midX = (start.x + end.x) / 2;
                const midY = (start.y + end.y) / 2;
                const badgeOff = currentT / 2 + 12 / Math.max(0.4, zoomFactor);
                pendingSideBadges.push({
                    ax: midX + nx * badgeOff, ay: midY + ny * badgeOff,
                    bx: midX - nx * badgeOff, by: midY - ny * badgeOff
                });
            }
        });

        // Kész ablakok
        windows.forEach((win, index) => {
            const w = walls[win.wallIndex];
            if (!w) return;
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (!n1 || !n2) return;
            const x = n1.x + (n2.x - n1.x) * win.position;
            const y = n1.y + (n2.y - n1.y) * win.position;
            const angle = Math.atan2(n2.y - n1.y, n2.x - n1.x);

            const isSelected = selectedElement && selectedElement.type === 'window' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'window', index)
                : null;

            if (remoteLock && remoteLock.type === 'window') {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({ x, y: y - currentT / 2, label: remoteLock.name || 'Zárolva', color: remoteLock.color });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredWindowIndex || index === draggedWindowIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            drawWindow(x, y, angle, win.length, currentT);
            ctx.shadowBlur = 0;
        });

        // Kész ajtók
        doors.forEach((door, index) => {
            const w = walls[door.wallIndex];
            if (!w) return;
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (!n1 || !n2) return;

            const x = n1.x + (n2.x - n1.x) * door.position;
            const y = n1.y + (n2.y - n1.y) * door.position;
            const rotation = door.doorRotation || 0;
            const isFlipped = (rotation === 1 || rotation === 3);
            const isMirrored = (rotation === 2 || rotation === 3);

            const baseAngle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
            const angle = isFlipped ? baseAngle + Math.PI : baseAngle;

            const isSelected = selectedElement && selectedElement.type === 'door' && selectedElement.index === index;
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'door', index)
                : null;

            if (remoteLock && remoteLock.type === 'door') {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({ x, y: y - currentT / 2, label: remoteLock.name || 'Zárolva', color: remoteLock.color });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredDoorIndex || index === draggedDoorIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            drawDoor(x, y, angle, door.length, currentT, isMirrored);
            ctx.shadowBlur = 0;
        });

        // Nyílászáró előnézet
        if (canEditLocally && (currentTool === 'windows' || currentTool === 'doors') && hoveredWallIndex !== null && walls[hoveredWallIndex]) {
            const w = walls[hoveredWallIndex];
            const currentT = w.thickness || 20;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (n1 && n2) {
                const angle = Math.atan2(n2.y - n1.y, n2.x - n1.x);
                ctx.globalAlpha = 0.5;
                if (currentTool === 'windows') drawWindow(mousePosition.x, mousePosition.y, angle, 60, currentT);
                if (currentTool === 'doors') drawDoor(mousePosition.x, mousePosition.y, angle, 50, currentT);
                ctx.globalAlpha = 1.0;
            }
        }

        // Éppen húzott fal
        if (canEditLocally && currentTool === 'walls' && isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
            const start = nodes[currentStartNode];
            ctx.lineWidth = wallThickness;
            ctx.strokeStyle = isDark ? 'rgba(203, 213, 225, 0.45)' : 'rgba(51, 51, 51, 0.4)';
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);

            const snappedNodeIndex = findClosestNode(mousePosition.x, mousePosition.y);
            if (snappedNodeIndex !== null) {
                ctx.lineTo(nodes[snappedNodeIndex].x, nodes[snappedNodeIndex].y);
            } else {
                const ghostEnd = (typeof findClosestLowerFloorNode === 'function')
                    ? findClosestLowerFloorNode(mousePosition.x, mousePosition.y)
                    : null;
                ctx.lineTo(ghostEnd ? ghostEnd.x : mousePosition.x, ghostEnd ? ghostEnd.y : mousePosition.y);
            }
            ctx.stroke();
        }

        // Bútorok rétegsorrendben (szőnyeg < bútor < pult-rátét)
        const getFurnLayer = (f) => {
            const meta = (typeof FURNITURE_CATALOG !== 'undefined' && f) ? FURNITURE_CATALOG[f.type] : null;
            if (meta && meta.isFloorItem) return 0;
            if (meta && meta.countertopMount) return 2;
            return 1;
        };
        const orderedFurnIndices = furnitures
            .map((f, index) => ({ f, index, layer: getFurnLayer(f) }))
            .filter(({ f }) => !f || typeof isGroundZoneType !== 'function' || !isGroundZoneType(f.type))
            .sort((a, b) => a.layer - b.layer);

        orderedFurnIndices.forEach(({ f, index }) => {
            const multiFurnSelected = Array.isArray(selectedFurnitureIndices) && selectedFurnitureIndices.includes(index);
            const isSelected = multiFurnSelected || (selectedElement && selectedElement.type === 'furniture' && selectedElement.index === index);
            const remoteLock = (window.RealtimeManager && RealtimeManager.isInLobby())
                ? RealtimeManager.getRemoteLockForElement(currentFloor, 'furniture', index)
                : null;
            const dims = getFurnitureDimensions(f);

            if (remoteLock) {
                ctx.shadowColor = remoteLock.color || '#e74c3c';
                ctx.shadowBlur = 18;
                pendingLockTags.push({
                    x: f.x,
                    y: f.y - dims.h / 2,
                    label: remoteLock.name || 'Zárolva',
                    color: remoteLock.color
                });
            } else if (isSelected) {
                ctx.shadowColor = '#f39c12';
                ctx.shadowBlur = 18;
            } else if (index === hoveredFurnitureIndex || index === draggedFurnitureIndex) {
                ctx.shadowColor = '#ff4444';
                ctx.shadowBlur = 15;
            } else {
                ctx.shadowBlur = 0;
            }
            ctx.save();
            if (inFloorView) {
                const isStairItem = (typeof isStairType === 'function') && isStairType(f.type);
                ctx.globalAlpha = isStairItem ? 0.68 : 0.18;
            }
            drawFurnitureItem(f.x, f.y, f.type, f.angle, f.size || 100, false, dims.w, dims.h, f, isSelected);
            ctx.restore();
            ctx.shadowBlur = 0;
        });

        // Bútor / padló- és talajzóna előnézet
        if (canEditLocally && currentTool === 'furniture' && selectedFurnitureType) {
            const isGround = (typeof isGroundZoneType === 'function') && isGroundZoneType(selectedFurnitureType);
            if (isGround) {
                const invZ = 1 / Math.max(0.25, zoomFactor);
                const pat = (typeof getGroundZonePattern === 'function') ? getGroundZonePattern(selectedFurnitureType) : 'parquet';
                const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
                const unitFactor = (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
                const unitLabel = (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';

                const isCutoutTool = (typeof isFloorCutoutType === 'function')
                    ? isFloorCutoutType(selectedFurnitureType)
                    : (selectedFurnitureType === 'floor_cutout');

                if (zoneDragStart && zoneDragCurrent) {
                    const rx = Math.min(zoneDragStart.x, zoneDragCurrent.x);
                    const ry = Math.min(zoneDragStart.y, zoneDragCurrent.y);
                    const rw = Math.abs(zoneDragCurrent.x - zoneDragStart.x);
                    const rh = Math.abs(zoneDragCurrent.y - zoneDragStart.y);

                    ctx.save();
                    if (rw >= 4 && rh >= 4) {
                        if (isCutoutTool) {
                            ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
                            ctx.fillRect(rx, ry, rw, rh);
                            ctx.strokeStyle = '#ef4444';
                            ctx.lineWidth = 2.2 * invZ;
                            ctx.setLineDash([7 * invZ, 4 * invZ]);
                            ctx.strokeRect(rx, ry, rw, rh);
                            ctx.setLineDash([]);
                            ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
                            ctx.lineWidth = 1.4 * invZ;
                            ctx.beginPath();
                            ctx.moveTo(rx, ry); ctx.lineTo(rx + rw, ry + rh);
                            ctx.moveTo(rx + rw, ry); ctx.lineTo(rx, ry + rh);
                            ctx.stroke();
                        } else {
                            ctx.globalAlpha = zoneDragValid ? 0.68 : 0.42;
                            drawGroundPattern2D(ctx, pat, rx, ry, rw, rh);
                            ctx.globalAlpha = 1.0;

                            if (!zoneDragValid) {
                                ctx.fillStyle = 'rgba(231, 76, 60, 0.25)';
                                ctx.fillRect(rx, ry, rw, rh);
                            }
                            ctx.strokeStyle = zoneDragValid ? '#3d9b8e' : '#e74c3c';
                            ctx.lineWidth = 2.2 * invZ;
                            ctx.setLineDash([7 * invZ, 4 * invZ]);
                            ctx.strokeRect(rx, ry, rw, rh);
                            ctx.setLineDash([]);
                        }

                        // Élő méret- és érvényességi címke a kihúzott zóna közepén
                        const dimText = `${Math.round(rw * unitFactor)} × ${Math.round(rh * unitFactor)} ${unitLabel}`;
                        const badgeText = isCutoutTool
                            ? `Kivágás (-): ${dimText}`
                            : (zoneDragValid ? dimText : `${dimText} · ${zoneDragReason || 'Tiltott terület!'}`);
                        ctx.translate(rx + rw / 2, ry + rh / 2);
                        ctx.scale(invZ, invZ);
                        ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
                        const m = ctx.measureText(badgeText);
                        const bw = m.width + 16, bh = 23;
                        ctx.fillStyle = (isCutoutTool || !zoneDragValid) ? 'rgba(185, 28, 28, 0.92)' : 'rgba(24, 34, 44, 0.9)';
                        ctx.beginPath();
                        if (typeof ctx.roundRect === 'function') ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 5);
                        else ctx.rect(-bw / 2, -bh / 2, bw, bh);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(badgeText, 0, 0.5);
                    }
                    ctx.restore();
                } else {
                    // Széthúzás előtti kurzor-célkereszt és azonnali belső/külső státusz-jelzés
                    const snappedHover = (typeof snapGroundZonePoint === 'function') ? snapGroundZonePoint(mousePosition) : mousePosition;
                    const rooms = (typeof getEnclosedWallPolygons === 'function') ? getEnclosedWallPolygons(nodes, walls) : [];
                    const insideNow = (typeof isPointInAnyRoomPoly === 'function') ? isPointInAnyRoomPoly(snappedHover.x, snappedHover.y, rooms) : false;
                    const cursorValid = (scope === 'free') ? true : ((scope === 'indoor') ? insideNow : !insideNow);
                    const accentCol = isCutoutTool ? '#ef4444' : (cursorValid ? '#3d9b8e' : '#e74c3c');
                    const hint = isCutoutTool
                        ? 'Húzd szét a kivágandó padlónyílást (-)'
                        : ((scope === 'free')
                            ? 'Húzd szét a hozzáadandó padlót (+)'
                            : (cursorValid
                                ? (scope === 'indoor' ? 'Húzd szét a belső padlót' : 'Húzd szét a kültéri talajt')
                                : (scope === 'indoor' ? 'Csak zárt falakon belül!' : 'Nem lehet falakon belül!')));

                    ctx.save();
                    ctx.strokeStyle = accentCol;
                    ctx.lineWidth = 1.8 * invZ;
                    const arm = 9 * invZ;
                    ctx.beginPath();
                    ctx.moveTo(snappedHover.x - arm, snappedHover.y);
                    ctx.lineTo(snappedHover.x + arm, snappedHover.y);
                    ctx.moveTo(snappedHover.x, snappedHover.y - arm);
                    ctx.lineTo(snappedHover.x, snappedHover.y + arm);
                    ctx.stroke();

                    ctx.translate(snappedHover.x + 12 * invZ, snappedHover.y - 16 * invZ);
                    ctx.scale(invZ, invZ);
                    ctx.font = '600 11px Inter, Segoe UI, sans-serif';
                    const m = ctx.measureText(hint);
                    const bw = m.width + 14, bh = 21;
                    ctx.fillStyle = cursorValid ? 'rgba(24, 34, 44, 0.88)' : 'rgba(185, 28, 28, 0.92)';
                    ctx.beginPath();
                    if (typeof ctx.roundRect === 'function') ctx.roundRect(0, -bh / 2, bw, bh, 5);
                    else ctx.rect(0, -bh / 2, bw, bh);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(hint, 7, 0.5);
                    ctx.restore();
                }
            } else if (FURNITURE_CATALOG[selectedFurnitureType] && FURNITURE_CATALOG[selectedFurnitureType].isLinearDraw) {
                const invZ = 1 / Math.max(0.25, zoomFactor);
                const existingEnds = (typeof getFenceEndpoints === 'function') ? getFenceEndpoints() : [];
                if (existingEnds.length > 0) {
                    ctx.save();
                    ctx.fillStyle = 'rgba(61, 155, 142, 0.78)';
                    existingEnds.forEach(ep => {
                        ctx.beginPath();
                        ctx.arc(ep.x, ep.y, 3.5 * invZ, 0, Math.PI * 2);
                        ctx.fill();
                    });
                    ctx.restore();
                }

                const pt = (typeof snapFencePoint === 'function')
                    ? snapFencePoint(mousePosition, fenceDrawStart)
                    : { x: mousePosition.x, y: mousePosition.y, snapped: false, alignX: null, alignY: null };

                if (fenceDrawStart) {
                    const dx = pt.x - fenceDrawStart.x;
                    const dy = pt.y - fenceDrawStart.y;
                    const len = Math.hypot(dx, dy);

                    // Tengely-segédvonal 90°-os módban vagy közel vízszintes/függőleges iránynál
                    if (len > 4 && (isNinetyDegreeMode || Math.abs(dx) < 3 || Math.abs(dy) < 3)) {
                        const ux = dx / len;
                        const uy = dy / len;
                        const ext = 50 * invZ;
                        ctx.save();
                        ctx.strokeStyle = 'rgba(61, 155, 142, 0.85)';
                        ctx.lineWidth = 1.4 * invZ;
                        ctx.setLineDash([7 * invZ, 5 * invZ]);
                        ctx.beginPath();
                        ctx.moveTo(fenceDrawStart.x - ux * ext, fenceDrawStart.y - uy * ext);
                        ctx.lineTo(pt.x + ux * ext, pt.y + uy * ext);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        ctx.restore();
                    }

                    // Kék X/Y igazítási segédvonalak más kerítésekhez és falcsomópontokhoz
                    if (pt.alignX || pt.alignY) {
                        ctx.save();
                        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
                        ctx.lineWidth = 1.25 * invZ;
                        ctx.setLineDash([5 * invZ, 4 * invZ]);
                        [pt.alignX, pt.alignY].forEach(refPt => {
                            if (!refPt) return;
                            ctx.beginPath();
                            ctx.moveTo(refPt.x, refPt.y);
                            ctx.lineTo(pt.x, pt.y);
                            ctx.stroke();
                            ctx.setLineDash([]);
                            ctx.beginPath();
                            ctx.arc(refPt.x, refPt.y, 7 * invZ, 0, Math.PI * 2);
                            ctx.stroke();
                            ctx.setLineDash([5 * invZ, 4 * invZ]);
                        });
                        ctx.setLineDash([]);
                        ctx.restore();
                    }

                    // Kerítésszakasz előnézete és élő méretcímke
                    if (len >= 6) {
                        const midX = (fenceDrawStart.x + pt.x) / 2;
                        const midY = (fenceDrawStart.y + pt.y) / 2;
                        const ang = Math.atan2(dy, dx);
                        const metaH = FURNITURE_CATALOG[selectedFurnitureType].h || 10;
                        drawFurnitureItem(midX, midY, selectedFurnitureType, ang, 100, true, len, metaH);
                        if (typeof drawLiveWallMeasurementPill === 'function') {
                            drawLiveWallMeasurementPill(fenceDrawStart.x, fenceDrawStart.y, pt.x, pt.y, metaH, invZ);
                        }
                    }

                    // Kezdőpont jelölése
                    ctx.save();
                    ctx.fillStyle = '#3d9b8e';
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 1.6 * invZ;
                    ctx.beginPath();
                    ctx.arc(fenceDrawStart.x, fenceDrawStart.y, 5 * invZ, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                } else {
                    // Célkereszt és rövid súgócímke a kezdőpont kijelölése előtt
                    ctx.save();
                    ctx.strokeStyle = '#3d9b8e';
                    ctx.lineWidth = 1.8 * invZ;
                    const arm = 9 * invZ;
                    ctx.beginPath();
                    ctx.moveTo(pt.x - arm, pt.y);
                    ctx.lineTo(pt.x + arm, pt.y);
                    ctx.moveTo(pt.x, pt.y - arm);
                    ctx.lineTo(pt.x, pt.y + arm);
                    ctx.stroke();

                    const hint = 'Kattints a kerítés kezdőpontjához';
                    ctx.translate(pt.x + 12 * invZ, pt.y - 16 * invZ);
                    ctx.scale(invZ, invZ);
                    ctx.font = '600 11px Inter, Segoe UI, sans-serif';
                    const m = ctx.measureText(hint);
                    const bw = m.width + 14;
                    const bh = 21;
                    ctx.fillStyle = 'rgba(24, 34, 44, 0.88)';
                    ctx.beginPath();
                    if (typeof ctx.roundRect === 'function') ctx.roundRect(0, -bh / 2, bw, bh, 5);
                    else ctx.rect(0, -bh / 2, bw, bh);
                    ctx.fill();
                    ctx.fillStyle = '#ffffff';
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(hint, 7, 0.5);
                    ctx.restore();
                }

                // Végpont tapadási gyűrű
                if (pt.snapped) {
                    ctx.save();
                    ctx.strokeStyle = '#3d9b8e';
                    ctx.fillStyle = 'rgba(61, 155, 142, 0.22)';
                    ctx.lineWidth = 2 * invZ;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 11 * invZ, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                }
            } else {
                drawFurnitureItem(mousePosition.x, mousePosition.y, selectedFurnitureType, currentFurnitureAngle, furnitureSize, true);
            }
        }

        // Piros csomópontok (Padló nézetben elrejtve, hogy a talaj és falak maradjanak fókuszban)
        if (!inFloorView && (currentTool === 'walls' || currentTool === 'select')) {
            ctx.fillStyle = '#ff0000';
            nodes.forEach(node => {
                ctx.beginPath();
                ctx.arc(node.x, node.y, 4, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        // Tapadási segédvonalak és aktuális falhossz kijelzése
        if (!inFloorView) {
            drawSnapGuidesAndMeasurements(canEditLocally);
        }

        // Kijelölt fal végponti nyújtó nyilai
        if (!inFloorView && typeof drawSelectedWallHandles === 'function') {
            drawSelectedWallHandles(canEditLocally);
        }

        // Építészeti méretvonalak, nyílászáró-méretek és helyiség-alapterületek
        if (!inFloorView && typeof drawArchitecturalDimensions === 'function') {
            drawArchitecturalDimensions(isDark);
        }

        // Kijelölt falak A / B oldaljelző címkéi
        if (pendingSideBadges.length > 0) {
            const invZ = 1 / Math.max(0.25, zoomFactor);
            const activeSide = (typeof activeWallEditSide !== 'undefined') ? activeWallEditSide : 'both';
            const drawSidePill = (px, py, letter, isHighlighted) => {
                ctx.save();
                ctx.translate(px, py);
                ctx.scale(invZ, invZ);
                ctx.fillStyle = isHighlighted ? '#3d9b8e' : 'rgba(24, 34, 44, 0.84)';
                ctx.beginPath();
                ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = isHighlighted ? '#ffffff' : 'rgba(255,255,255,0.45)';
                ctx.lineWidth = 1.2;
                ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px Inter, Segoe UI, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(letter, 0, 0.5);
                ctx.restore();
            };
            pendingSideBadges.forEach(b => {
                drawSidePill(b.ax, b.ay, 'A', activeSide === 'A' || activeSide === 'both');
                drawSidePill(b.bx, b.by, 'B', activeSide === 'B' || activeSide === 'both');
            });
        }

        // Csoportosan kijelölt elemek befoglaló kerete
        if (!boxSelectStart && typeof getGroupSelectionBounds === 'function') {
            const gb = getGroupSelectionBounds();
            if (gb) {
                const invZ = 1 / Math.max(0.25, zoomFactor);
                const pad = 8 * invZ;
                ctx.save();
                ctx.strokeStyle = 'rgba(243, 156, 18, 0.85)';
                ctx.fillStyle = 'rgba(243, 156, 18, 0.05)';
                ctx.lineWidth = 1.5 * invZ;
                ctx.setLineDash([7 * invZ, 4 * invZ]);
                ctx.fillRect(gb.minX - pad, gb.minY - pad, (gb.maxX - gb.minX) + pad * 2, (gb.maxY - gb.minY) + pad * 2);
                ctx.strokeRect(gb.minX - pad, gb.minY - pad, (gb.maxX - gb.minX) + pad * 2, (gb.maxY - gb.minY) + pad * 2);
                ctx.setLineDash([]);
                ctx.restore();
            }
        }

        // Több elem keretes kijelölése (Box Select)
        if (boxSelectStart && boxSelectCurrent) {
            const invZ = 1 / Math.max(0.25, zoomFactor);
            const rx = Math.min(boxSelectStart.x, boxSelectCurrent.x);
            const ry = Math.min(boxSelectStart.y, boxSelectCurrent.y);
            const rw = Math.abs(boxSelectCurrent.x - boxSelectStart.x);
            const rh = Math.abs(boxSelectCurrent.y - boxSelectStart.y);
            ctx.save();
            ctx.fillStyle = 'rgba(61, 155, 142, 0.14)';
            ctx.strokeStyle = '#3d9b8e';
            ctx.lineWidth = 1.5 * invZ;
            ctx.setLineDash([6 * invZ, 4 * invZ]);
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeRect(rx, ry, rw, rh);
            ctx.setLineDash([]);
            ctx.restore();
        }

        // Távoli zárolás címkék legfelül
        pendingLockTags.forEach(tag => {
            drawLockTag(tag.x, tag.y, tag.label, tag.color);
        });
    }

    ctx.restore();

    // Csatlakozott munkatársak valós idejű kurzorai képernyőtérben
    drawRemoteCursors();
}
