// 2D vászon egérmozgás, találatvizsgálat és elemhúzás

// Egér mozgatása
canvas.addEventListener('mousemove', (e) => {
    if (isPanning) {
        const dx = e.clientX - lastPanPos.x;
        const dy = e.clientY - lastPanPos.y;
        cameraOffset.x += dx;
        cameraOffset.y += dy;
        lastPanPos = { x: e.clientX, y: e.clientY };
        draw();
        return;
    }

    mousePosition = getMousePos(e);

    // Saját egérpozíció valós idejű megosztása a lobbiban lévő munkatársakkal
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.broadcastCursor(mousePosition.x, mousePosition.y);
    }

    // Több elem keretes kijelölése folyamatban
    if (boxSelectStart) {
        boxSelectCurrent = { x: mousePosition.x, y: mousePosition.y };
        draw();
        return;
    }

    // Csoportosan kijelölt elemek együttes mozgatása
    if (groupDragState) {
        let dx = mousePosition.x - groupDragState.startMouseX;
        let dy = mousePosition.y - groupDragState.startMouseY;
        if (!groupDragState.didMove && Math.hypot(dx, dy) > 1) {
            saveStateToHistory();
            groupDragState.didMove = true;
        }
        if (!groupDragState.didMove) return;

        // Ha falak is vannak a csoportban, finom sarok-tapadás a nem mozgó csomópontokhoz
        if (groupDragState.nodeOrigins.length > 0 && groupDragState.movingNodeSet) {
            let bestDist = 8;
            let snapDx = null, snapDy = null;
            for (let i = 0; i < groupDragState.nodeOrigins.length; i++) {
                const o = groupDragState.nodeOrigins[i];
                const tx = o.x + dx;
                const ty = o.y + dy;
                for (let j = 0; j < nodes.length; j++) {
                    if (groupDragState.movingNodeSet.has(j)) continue;
                    const ref = nodes[j];
                    if (!ref) continue;
                    const d = Math.hypot(ref.x - tx, ref.y - ty);
                    if (d <= bestDist) {
                        bestDist = d;
                        snapDx = ref.x - tx;
                        snapDy = ref.y - ty;
                    }
                }
            }
            if (snapDx !== null) {
                dx += snapDx;
                dy += snapDy;
            }
        }

        groupDragState.nodeOrigins.forEach(o => {
            if (nodes[o.idx]) {
                nodes[o.idx].x = o.x + dx;
                nodes[o.idx].y = o.y + dy;
            }
        });
        groupDragState.furnOrigins.forEach(o => {
            if (furnitures[o.idx]) {
                furnitures[o.idx].x = o.x + dx;
                furnitures[o.idx].y = o.y + dy;
            }
        });

        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        draw();
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    // Padló- vagy kültéri talajzóna széthúzása folyamatban (élő fal-ellenőrzéssel)
    if (zoneDragStart && currentTool === 'furniture' && selectedFurnitureType) {
        const snapped = snapGroundZonePoint(mousePosition);
        zoneDragCurrent = { x: snapped.x, y: snapped.y };
        const w = Math.abs(zoneDragCurrent.x - zoneDragStart.x);
        const h = Math.abs(zoneDragCurrent.y - zoneDragStart.y);
        if (w >= 8 && h >= 8 && typeof validateGroundZonePlacement === 'function') {
            const rect = {
                x: (zoneDragStart.x + zoneDragCurrent.x) / 2,
                y: (zoneDragStart.y + zoneDragCurrent.y) / 2,
                w,
                h,
                angle: 0
            };
            const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
            const res = validateGroundZonePlacement(rect, scope, nodes, walls);
            zoneDragValid = res.valid;
            zoneDragReason = res.reason || '';
        } else {
            zoneDragValid = true;
            zoneDragReason = '';
        }
        draw();
        return;
    }

    // Kijelölt fal egyik végpontjának nyújtása/mozgatása egérrel
    if (draggedWallEndpoint && walls[draggedWallEndpoint.wallIndex]) {
        const w = walls[draggedWallEndpoint.wallIndex];
        const moving = nodes[draggedWallEndpoint.nodeIndex];
        const fixed = nodes[draggedWallEndpoint.fixedNodeIndex];
        if (!moving || !fixed) {
            draggedWallEndpoint = null;
            canvas.style.cursor = '';
            return;
        }

        let tx = mousePosition.x - draggedWallEndpoint.grabOffsetX;
        let ty = mousePosition.y - draggedWallEndpoint.grabOffsetY;

        if (isNinetyDegreeMode) {
            const p90 = applyNinetyDegrees(fixed.x, fixed.y, tx, ty);
            tx = p90.x;
            ty = p90.y;
        } else {
            // Ha az egér közel marad a fal eredeti tengelyéhez, tartsuk egyenesben (tiszta hossznyújtás)
            const ax = draggedWallEndpoint.origAxisX;
            const ay = draggedWallEndpoint.origAxisY;
            const rx = tx - fixed.x;
            const ry = ty - fixed.y;
            const perpDist = Math.abs(rx * (-ay) + ry * ax);
            if (perpDist <= 8) {
                const along = rx * ax + ry * ay;
                tx = fixed.x + along * ax;
                ty = fixed.y + along * ay;
            }
        }

        // Mágneses tapadás más csomópontokhoz (közvetlen pont, majd X/Y igazítási segédvonalak)
        let snappedDirect = false;
        let bestDirectDist = 10;
        let directX = tx, directY = ty;
        let bestAlignXDiff = 6, snapX = null;
        let bestAlignYDiff = 6, snapY = null;

        for (let i = 0; i < nodes.length; i++) {
            if (i === draggedWallEndpoint.nodeIndex || i === draggedWallEndpoint.fixedNodeIndex) continue;
            const n = nodes[i];
            if (!n) continue;
            const d = Math.hypot(n.x - tx, n.y - ty);
            if (d <= bestDirectDist) {
                bestDirectDist = d;
                directX = n.x;
                directY = n.y;
                snappedDirect = true;
            }
            const dxA = Math.abs(n.x - tx);
            if (dxA <= bestAlignXDiff && Math.abs(n.y - ty) > 10) {
                bestAlignXDiff = dxA;
                snapX = n.x;
            }
            const dyA = Math.abs(n.y - ty);
            if (dyA <= bestAlignYDiff && Math.abs(n.x - tx) > 10) {
                bestAlignYDiff = dyA;
                snapY = n.y;
            }
        }

        if (snappedDirect) {
            tx = directX;
            ty = directY;
        } else {
            if (snapX !== null) tx = snapX;
            if (snapY !== null) ty = snapY;
        }

        // Minimális falhossz védelme, hogy a két végpont ne csússzon egybe
        const minLen = 10;
        const curDx = tx - fixed.x;
        const curDy = ty - fixed.y;
        const curLen = Math.hypot(curDx, curDy);
        if (curLen < minLen) {
            const ux = curLen > 0.001 ? curDx / curLen : draggedWallEndpoint.origAxisX;
            const uy = curLen > 0.001 ? curDy / curLen : draggedWallEndpoint.origAxisY;
            tx = fixed.x + ux * minLen;
            ty = fixed.y + uy * minLen;
        }

        moving.x = tx;
        moving.y = ty;
        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        updatePropertyPanelUI();
        draw();
        if (window.RealtimeManager) RealtimeManager.syncWallDrag(draggedWallEndpoint.wallIndex, false);
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    const inFloorView = !!(typeof isFloorEditMode !== 'undefined' && isFloorEditMode);

    let foundHover = null;
    if (!inFloorView) {
        for (let i = 0; i < walls.length; i++) {
            const w = walls[i];
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            if (n1 && n2 && getDistanceToLine(mousePosition.x, mousePosition.y, n1.x, n1.y, n2.x, n2.y) < 12) {
                foundHover = i; break;
            }
        }
    }

    // OBB találatvizsgálat: Padló nézetben a padlóelemek választhatók, normál 2D-ben a (+)/(-) rejtve van
    let foundFurnitureHover = null;
    let foundFurnPriority = -2;
    for (let i = furnitures.length - 1; i >= 0; i--) {
        const f = furnitures[i];
        const meta = FURNITURE_CATALOG[f.type] || {};
        const isFloorMod = !!(meta.isFloorSlab || meta.isFloorCutout);
        const isFloorEditable = isFloorMod || f.type === 'floor_zone';
        if (inFloorView && !isFloorEditable) continue;
        if (!inFloorView && isFloorMod) continue;
        const priority = meta.countertopMount ? 3 : (meta.isFloorSlab ? -1 : (meta.isFloorCutout ? 0.5 : (meta.isGroundZone ? 0 : (meta.isFloorItem ? 1 : 2))));
        if (priority <= foundFurnPriority) continue;

        const dims = getFurnitureDimensions(f);
        const dx = mousePosition.x - f.x;
        const dy = mousePosition.y - f.y;
        const angle = -(f.angle || 0);
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const localX = dx * cosA - dy * sinA;
        const localY = dx * sinA + dy * cosA;
        let isHit = false;
        if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
            const geom = computeParametricStairGeometry(f);
            for (let fi = 0; fi < geom.flights.length; fi++) {
                const fl = geom.flights[fi];
                const relX = localX - fl.startX;
                const relY = localY - fl.startY;
                const along = relX * fl.ux + relY * fl.uy;
                const across = relX * fl.px + relY * fl.py;
                if (along >= -4 && along <= fl.length + 4 && Math.abs(across) <= fl.width / 2 + 4) {
                    isHit = true;
                    break;
                }
            }
            if (!isHit) {
                for (let li = 0; li < geom.landings.length; li++) {
                    const la = geom.landings[li];
                    if (localX >= la.minX - 4 && localX <= la.maxX + 4 &&
                        localY >= la.minY - 4 && localY <= la.maxY + 4 &&
                        (pointInPolygon2D(localX, localY, la.poly) || Math.hypot(localX - la.cx, localY - la.cy) <= 10)) {
                        isHit = true;
                        break;
                    }
                }
            }
        } else {
            isHit = (Math.abs(localX) <= dims.w / 2 + 3 && Math.abs(localY) <= dims.h / 2 + 3);
        }
        if (isHit) {
            foundFurnitureHover = i;
            foundFurnPriority = priority;
            if (priority === 3) break;
        }
    }

    let foundWindowHover = null;
    if (!inFloorView) {
        for (let i = 0; i < windows.length; i++) {
            const win = windows[i];
            const w = walls[win.wallIndex];
            if (!w) continue;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            const x = n1.x + (n2.x - n1.x) * win.position;
            const y = n1.y + (n2.y - n1.y) * win.position;
            const dist = Math.sqrt(Math.pow(mousePosition.x - x, 2) + Math.pow(mousePosition.y - y, 2));
            if (dist < 30) { foundWindowHover = i; break; }
        }
    }

    let foundDoorHover = null;
    if (!inFloorView) {
        for (let i = 0; i < doors.length; i++) {
            const door = doors[i];
            const w = walls[door.wallIndex];
            if (!w) continue;
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];
            const x = n1.x + (n2.x - n1.x) * door.position;
            const y = n1.y + (n2.y - n1.y) * door.position;
            const dist = Math.sqrt(Math.pow(mousePosition.x - x, 2) + Math.pow(mousePosition.y - y, 2));
            if (dist < 25) { foundDoorHover = i; break; }
        }
    }

    const foundHandleHover = (!inFloorView && typeof hitTestWallEndpointHandle === 'function')
        ? hitTestWallEndpointHandle(mousePosition.x, mousePosition.y)
        : null;
    const handleHoverChanged =
        ((hoveredWallHandle ? hoveredWallHandle.wallIndex : null) !== (foundHandleHover ? foundHandleHover.wallIndex : null)) ||
        ((hoveredWallHandle ? hoveredWallHandle.end : null) !== (foundHandleHover ? foundHandleHover.end : null));

    if (handleHoverChanged) {
        hoveredWallHandle = foundHandleHover;
        canvas.style.cursor = foundHandleHover ? 'grab' : '';
    }

    if (handleHoverChanged || hoveredWallIndex !== foundHover || hoveredFurnitureIndex !== foundFurnitureHover ||
        hoveredWindowIndex !== foundWindowHover || hoveredDoorIndex !== foundDoorHover) {
        hoveredWallIndex = foundHover;
        hoveredFurnitureIndex = foundFurnitureHover;
        hoveredWindowIndex = foundWindowHover;
        hoveredDoorIndex = foundDoorHover;
        draw();
    }

    if (hoveredWindowIndex !== null || hoveredDoorIndex !== null) {
        hoveredWallIndex = null;
    }

    if (maybeDraggingWallIndex !== null) {
        const dx = mousePosition.x - mouseDownPos.x;
        const dy = mousePosition.y - mouseDownPos.y;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', maybeDraggingWallIndex)) {
                maybeDraggingWallIndex = null;
                return;
            }
            saveStateToHistory();
            draggedWallIndex = maybeDraggingWallIndex;
            const dw = walls[draggedWallIndex];
            const dn1 = dw ? nodes[dw.startNode] : null;
            const dn2 = dw ? nodes[dw.endNode] : null;
            window._wallDragOrigin = (dn1 && dn2)
                ? { startX: dn1.x, startY: dn1.y, endX: dn2.x, endY: dn2.y, mouseX: mouseDownPos.x, mouseY: mouseDownPos.y }
                : null;
            lastMousePos = { x: mouseDownPos.x, y: mouseDownPos.y };
            maybeDraggingWallIndex = null;
        }
    }

    if (draggedFurnitureIndex !== null && furnitures[draggedFurnitureIndex]) {
        const dx = mousePosition.x - lastMousePos.x;
        const dy = mousePosition.y - lastMousePos.y;
        furnitures[draggedFurnitureIndex].x += dx;
        furnitures[draggedFurnitureIndex].y += dy;
        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(draggedFurnitureIndex, false);
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    if (draggedWindowIndex !== null || draggedDoorIndex !== null) {
        let parentWall;
        if (draggedWindowIndex !== null) {
            if (!windows[draggedWindowIndex]) { draggedWindowIndex = null; return; }
            if (foundHover !== null && (!window.RealtimeManager || RealtimeManager.canMutateElement('wall', foundHover, { silent: true }))) {
                parentWall = walls[foundHover];
                windows[draggedWindowIndex].wallIndex = foundHover;
                if (parentWall && parentWall.id) windows[draggedWindowIndex].wallId = parentWall.id;
            } else {
                parentWall = walls[windows[draggedWindowIndex].wallIndex];
            }
        } else if (draggedDoorIndex !== null) {
            if (!doors[draggedDoorIndex]) { draggedDoorIndex = null; return; }
            if (foundHover !== null && (!window.RealtimeManager || RealtimeManager.canMutateElement('wall', foundHover, { silent: true }))) {
                parentWall = walls[foundHover];
                doors[draggedDoorIndex].wallIndex = foundHover;
                if (parentWall && parentWall.id) doors[draggedDoorIndex].wallId = parentWall.id;
            } else {
                parentWall = walls[doors[draggedDoorIndex].wallIndex];
            }
        }

        if (!parentWall) return;
        const n1 = nodes[parentWall.startNode];
        const n2 = nodes[parentWall.endNode];
        if (!n1 || !n2) return;
        let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
        let t = ((mousePosition.x - n1.x) * (n2.x - n1.x) + (mousePosition.y - n1.y) * (n2.y - n1.y)) / len_sq;
        t = Math.max(0.05, Math.min(0.95, t));

        if (draggedWindowIndex !== null) {
            windows[draggedWindowIndex].position = t;
            if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', draggedWindowIndex, false);
        } else if (draggedDoorIndex !== null) {
            doors[draggedDoorIndex].position = t;
            if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', draggedDoorIndex, false);
        }

        lastMousePos = { x: mousePosition.x, y: mousePosition.y };
        updatePropertyPanelUI();
        draw();
        notify3DSceneChanged();
        updateDataBar();
        return;
    }

    if (currentTool === 'walls' || currentTool === 'select') {
        if (isNinetyDegreeMode && isDrawing && currentStartNode !== null && nodes[currentStartNode]) {
            const start = nodes[currentStartNode];
            mousePosition = applyNinetyDegrees(start.x, start.y, mousePosition.x, mousePosition.y);
        }

        if (draggedWallIndex !== null && walls[draggedWallIndex]) {
            const wall = walls[draggedWallIndex];
            const n1 = nodes[wall.startNode];
            const n2 = nodes[wall.endNode];
            if (n1 && n2) {
                let dx, dy, base1X, base1Y, base2X, base2Y;
                if (window._wallDragOrigin) {
                    dx = mousePosition.x - window._wallDragOrigin.mouseX;
                    dy = mousePosition.y - window._wallDragOrigin.mouseY;
                    base1X = window._wallDragOrigin.startX;
                    base1Y = window._wallDragOrigin.startY;
                    base2X = window._wallDragOrigin.endX;
                    base2Y = window._wallDragOrigin.endY;
                } else {
                    dx = mousePosition.x - lastMousePos.x;
                    dy = mousePosition.y - lastMousePos.y;
                    base1X = n1.x;
                    base1Y = n1.y;
                    base2X = n2.x;
                    base2Y = n2.y;
                }

                // Mágneses tapadás a fal mindkét végpontjára (közvetlen sarok-illesztés, majd X/Y segédvonalak)
                const raw1X = base1X + dx, raw1Y = base1Y + dy;
                const raw2X = base2X + dx, raw2Y = base2Y + dy;
                let directSnapDx = null, directSnapDy = null, bestDirectDist = 10;
                let bestSnapDx = null, bestAbsDx = 6;
                let bestSnapDy = null, bestAbsDy = 6;

                for (let i = 0; i < nodes.length; i++) {
                    if (i === wall.startNode || i === wall.endNode) continue;
                    const ref = nodes[i];
                    if (!ref) continue;

                    const dist1 = Math.hypot(ref.x - raw1X, ref.y - raw1Y);
                    if (dist1 <= bestDirectDist) {
                        bestDirectDist = dist1;
                        directSnapDx = ref.x - raw1X;
                        directSnapDy = ref.y - raw1Y;
                    }
                    const dist2 = Math.hypot(ref.x - raw2X, ref.y - raw2Y);
                    if (dist2 <= bestDirectDist) {
                        bestDirectDist = dist2;
                        directSnapDx = ref.x - raw2X;
                        directSnapDy = ref.y - raw2Y;
                    }

                    const d1x = ref.x - raw1X;
                    if (Math.abs(d1x) <= bestAbsDx && Math.abs(ref.y - raw1Y) > 10) {
                        bestAbsDx = Math.abs(d1x);
                        bestSnapDx = d1x;
                    }
                    const d2x = ref.x - raw2X;
                    if (Math.abs(d2x) <= bestAbsDx && Math.abs(ref.y - raw2Y) > 10) {
                        bestAbsDx = Math.abs(d2x);
                        bestSnapDx = d2x;
                    }
                    const d1y = ref.y - raw1Y;
                    if (Math.abs(d1y) <= bestAbsDy && Math.abs(ref.x - raw1X) > 10) {
                        bestAbsDy = Math.abs(d1y);
                        bestSnapDy = d1y;
                    }
                    const d2y = ref.y - raw2Y;
                    if (Math.abs(d2y) <= bestAbsDy && Math.abs(ref.x - raw2X) > 10) {
                        bestAbsDy = Math.abs(d2y);
                        bestSnapDy = d2y;
                    }
                }

                if (directSnapDx !== null) {
                    dx += directSnapDx;
                    dy += directSnapDy;
                } else {
                    if (bestSnapDx !== null) dx += bestSnapDx;
                    if (bestSnapDy !== null) dy += bestSnapDy;
                }

                n1.x = base1X + dx;
                n1.y = base1Y + dy;
                n2.x = base2X + dx;
                n2.y = base2Y + dy;
                lastMousePos = { x: mousePosition.x, y: mousePosition.y };
                draw();
                if (window.RealtimeManager) RealtimeManager.syncWallDrag(draggedWallIndex, false);
                notify3DSceneChanged();
            }
        } else if (isDrawing || currentTool === 'walls') {
            draw();
        }
    } else {
        draw();
    }
    updateDataBar();
});

// Ha a kurzor elhagyja a 2D rajzvásznat, elrejtjük másoknál
canvas.addEventListener('mouseleave', () => {
    if (hoveredWallHandle) {
        hoveredWallHandle = null;
        if (!draggedWallEndpoint) canvas.style.cursor = '';
        draw();
    }
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.clearMyCursor();
    }
});
