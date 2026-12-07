// Elemek kijelölése a vásznon és a tulajdonság-panel frissítése

// Kontextusfüggő numerikus tulajdonság-panel vezérlése
function getSelectedWallTargets() {
    if (Array.isArray(selectedWallIndices) && selectedWallIndices.length > 0) {
        return selectedWallIndices.filter(idx => Number.isInteger(idx) && walls[idx]);
    }
    if (selectedElement && selectedElement.type === 'wall' && walls[selectedElement.index]) {
        return [selectedElement.index];
    }
    return [];
}

function selectElementOnCanvas(type, index, options = {}) {
    let nextWallIndices = [];
    let nextElemType = type;
    let nextIndex = index;

    if (type === 'wall' && options.toggleMulti) {
        const current = getSelectedWallTargets();
        const pos = current.indexOf(index);
        if (pos !== -1) {
            current.splice(pos, 1);
        } else if (walls[index]) {
            current.push(index);
        }
        nextWallIndices = current;
        if (current.length > 0) {
            nextElemType = 'wall';
            nextIndex = current[current.length - 1];
        } else {
            nextElemType = null;
            nextIndex = null;
        }
    } else if (type === 'wall') {
        nextWallIndices = walls[index] ? [index] : [];
    }

    if (window.AppStore && typeof AppStore.dispatch === 'function') {
        AppStore.dispatch('SELECT_ELEMENT', {
            elemType: nextElemType,
            index: nextIndex,
            wallIndices: nextWallIndices,
            immediate3D: false
        });
    } else {
        selectedWallIndices = nextWallIndices;
        selectedElement = { type: nextElemType, index: nextIndex };
        updatePropertyPanelUI();
        draw();
        notify3DSceneChanged();
    }
}

function selectMultipleWalls(indices, append = false) {
    const base = append ? getSelectedWallTargets() : [];
    const set = new Set(base);
    (indices || []).forEach(i => {
        if (Number.isInteger(i) && walls[i]) set.add(i);
    });
    const list = Array.from(set).sort((a, b) => a - b);

    if (window.AppStore && typeof AppStore.dispatch === 'function') {
        AppStore.dispatch('SELECT_WALLS', { indices: list, immediate3D: false });
    } else {
        selectedWallIndices = list;
        selectedElement = list.length > 0 ? { type: 'wall', index: list[list.length - 1] } : { type: null, index: null };
        updatePropertyPanelUI();
        draw();
        notify3DSceneChanged();
    }
}

function clearElementSelection() {
    if (window.AppStore && typeof AppStore.dispatch === 'function') {
        AppStore.dispatch('CLEAR_SELECTION', { immediate3D: false });
    } else {
        selectedElement = { type: null, index: null };
        selectedWallIndices = [];
        boxSelectStart = null;
        boxSelectCurrent = null;
        updatePropertyPanelUI();
        draw();
        notify3DSceneChanged();
    }
}

function pointInRect(px, py, x0, y0, x1, y1) {
    return px >= x0 && px <= x1 && py >= y0 && py <= y1;
}

function segmentIntersectsRect(ax, ay, bx, by, x0, y0, x1, y1) {
    if (pointInRect(ax, ay, x0, y0, x1, y1) || pointInRect(bx, by, x0, y0, x1, y1)) return true;
    const midX = (ax + bx) / 2;
    const midY = (ay + by) / 2;
    if (pointInRect(midX, midY, x0, y0, x1, y1)) return true;
    // Liang-Barsky szakasz-téglalap metszésvizsgálat
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0, t1 = 1;
    const checks = [
        [-dx, ax - x0],
        [dx, x1 - ax],
        [-dy, ay - y0],
        [dy, y1 - ay]
    ];
    for (let i = 0; i < checks.length; i++) {
        const [p, q] = checks[i];
        if (p === 0) {
            if (q < 0) return false;
        } else {
            const r = q / p;
            if (p < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
        }
    }
    return t0 <= t1;
}

function updatePropertyPanelUI() {
    const emptyBox = document.getElementById('emptySelectionBox');
    const editorBox = document.getElementById('dynamicPropertyEditor');
    const titleBadge = document.getElementById('propElementTitle');

    const wallFields = document.getElementById('propWallFields');
    const winFields = document.getElementById('propWindowFields');
    const doorFields = document.getElementById('propDoorFields');
    const furnFields = document.getElementById('propFurnitureFields');

    if (!emptyBox || !editorBox) return;

    if (viewMode === '3d') {
        emptyBox.style.display = 'none';
        editorBox.style.display = 'none';
        return;
    }

    wallFields.style.display = 'none';
    winFields.style.display = 'none';
    doorFields.style.display = 'none';
    furnFields.style.display = 'none';

    if (!selectedElement || selectedElement.type === null || selectedElement.index === null) {
        emptyBox.style.display = 'flex';
        editorBox.style.display = 'none';
        return;
    }

    const { type, index } = selectedElement;

    if (type === 'wall' && !walls[index]) return clearElementSelection();
    if (type === 'window' && !windows[index]) return clearElementSelection();
    if (type === 'door' && !doors[index]) return clearElementSelection();
    if (type === 'furniture' && !furnitures[index]) return clearElementSelection();

    emptyBox.style.display = 'none';
    editorBox.style.display = 'flex';

    const unitFactor = getActiveUnitFactor();
    const delBtn = document.getElementById('deleteSelectedElementBtn');
    if (delBtn) delBtn.innerText = 'Kijelölt elem törlése';

    if (type === 'wall') {
        const wallTargets = getSelectedWallTargets();
        if (wallTargets.length === 0) return clearElementSelection();
        const isMulti = wallTargets.length > 1;
        const primaryIdx = wallTargets[wallTargets.length - 1];
        const w = walls[primaryIdx];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const lengthPx = Math.sqrt(dx * dx + dy * dy);
        const angleDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

        titleBadge.innerText = isMulti ? `Kijelölve: ${wallTargets.length} fal` : `Fal #${primaryIdx + 1}`;
        wallFields.style.display = 'flex';

        const geomFields = document.getElementById('propWallGeomFields');
        if (geomFields) geomFields.style.display = isMulti ? 'none' : 'flex';

        document.getElementById('inputWallLengthCm').value = Math.round(lengthPx * unitFactor);
        document.getElementById('inputWallThicknessCm').value = Math.round((w.thickness || 20) * unitFactor);
        document.getElementById('inputWallAngleDeg').value = angleDeg;

        const side = activeWallEditSide || 'both';
        document.querySelectorAll('.wall-side-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.side === side);
        });

        const sideStyle = (typeof getWallSideStyle === 'function')
            ? getWallSideStyle(w, side === 'B' ? 'B' : 'A')
            : { color: w.color || '#f8f9fa', texture: w.texture || 'smooth' };

        const colorInput = document.getElementById('inputWallColor');
        const texSelect = document.getElementById('inputWallTexture');
        if (colorInput) colorInput.value = sideStyle.color;
        if (texSelect) texSelect.value = sideStyle.texture;
        if (delBtn && isMulti) delBtn.innerText = `Kijelölt falak törlése (${wallTargets.length})`;
    } else if (type === 'window') {
        const win = windows[index];
        titleBadge.innerText = `Ablak #${index + 1}`;
        winFields.style.display = 'flex';

        document.getElementById('inputWindowLengthCm').value = Math.round((win.length || 60) * unitFactor);
        document.getElementById('inputWindowPosPct').value = Math.round((win.position || 0.5) * 100);
    } else if (type === 'door') {
        const door = doors[index];
        titleBadge.innerText = `Ajtó #${index + 1}`;
        doorFields.style.display = 'flex';

        document.getElementById('inputDoorLengthCm').value = Math.round((door.length || 50) * unitFactor);
        document.getElementById('inputDoorPosPct').value = Math.round((door.position || 0.5) * 100);
        document.getElementById('inputDoorRotation').value = door.doorRotation || 0;
    } else if (type === 'furniture') {
        const f = furnitures[index];
        const meta = FURNITURE_CATALOG[f.type] || { label: 'Bútor', w: 50, h: 50 };
        const dims = getFurnitureDimensions(f);
        const deg = Math.round(((f.angle || 0) * 180) / Math.PI) % 360;
        const isStair = (typeof isStairType === 'function') && isStairType(f.type);
        const isGround = (typeof isGroundZoneType === 'function') && isGroundZoneType(f.type);
        const isCutout = (typeof isFloorCutoutType === 'function') && isFloorCutoutType(f.type);

        titleBadge.innerText = isStair ? 'Lépcső (törhető)' : meta.label;
        furnFields.style.display = 'flex';

        const furnSizeFields = document.getElementById('propFurnSizeFields');
        const stairEditorBox = document.getElementById('propStairEditor');
        const floorPatField = document.getElementById('propFloorPatternField');
        const appearanceFields = document.getElementById('propFurnAppearanceFields');
        if (furnSizeFields) furnSizeFields.style.display = isStair ? 'none' : 'flex';
        if (stairEditorBox) stairEditorBox.style.display = isStair ? 'flex' : 'none';
        if (floorPatField) floorPatField.style.display = (isGround && !isCutout) ? 'flex' : 'none';
        if (appearanceFields) appearanceFields.style.display = isGround ? 'none' : 'flex';

        document.getElementById('inputFurnWidthCm').value = Math.round(dims.w * unitFactor);
        document.getElementById('inputFurnHeightCm').value = Math.round(dims.h * unitFactor);
        document.getElementById('inputFurnAngleDeg').value = deg;

        if (!isGround) {
            const colIn = document.getElementById('inputFurnColor');
            const texSel = document.getElementById('inputFurnTexture');
            const defCol = (typeof getFurnitureDefaultColor === 'function') ? getFurnitureDefaultColor(f.type) : '#c89d7c';
            if (colIn) colIn.value = (typeof f.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(f.color)) ? f.color : defCol;
            if (texSel) texSel.value = (typeof f.texture === 'string' && f.texture) ? f.texture : 'default';
        }

        if (isGround && !isCutout) {
            const patSel = document.getElementById('inputFurnPattern');
            if (patSel && typeof getGroundZonePattern === 'function') {
                const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(f) : 'indoor';
                const patterns = (typeof FLOOR_PATTERNS !== 'undefined') ? FLOOR_PATTERNS : {};
                patSel.innerHTML = '';
                Object.keys(patterns).forEach(key => {
                    if (scope !== 'free' && patterns[key].scope && patterns[key].scope !== scope) return;
                    const opt = document.createElement('option');
                    opt.value = key;
                    opt.textContent = patterns[key].label || key;
                    patSel.appendChild(opt);
                });
                patSel.value = getGroundZonePattern(f);
            }
        }

        if (isStair && typeof renderStairSegmentsEditor === 'function') {
            renderStairSegmentsEditor(f, index);
        }
    }

    // Zárolás / 2D-csak közös szerkesztés védelem a tulajdonság-panelen
    const lockBanner = document.getElementById('propLockBanner');
    let lockReason = null;
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        if (!RealtimeManager.isCollabEditingAllowed()) {
            lockReason = 'Közös szerkesztés csak 2D vagy Osztott nézetben aktív';
        } else if (type === 'wall') {
            const wallTargets = getSelectedWallTargets();
            for (let i = 0; i < wallTargets.length; i++) {
                const remoteLock = RealtimeManager.getRemoteLockForElement(currentFloor, 'wall', wallTargets[i]);
                if (remoteLock) {
                    lockReason = `Szerkesztés alatt: ${remoteLock.name}`;
                    break;
                }
            }
        } else {
            const remoteLock = RealtimeManager.getRemoteLockForElement(currentFloor, type, index);
            if (remoteLock) {
                lockReason = `Szerkesztés alatt: ${remoteLock.name}`;
            }
        }
    }
    if (lockBanner) {
        if (lockReason) {
            lockBanner.innerText = lockReason;
            lockBanner.style.display = 'block';
        } else {
            lockBanner.style.display = 'none';
        }
    }
    editorBox.querySelectorAll('input, select').forEach(el => {
        el.disabled = !!lockReason;
    });
    editorBox.querySelectorAll('.color-swatch, .stair-add-btn, .stair-mini-btn, .stair-angle-chip').forEach(el => {
        el.disabled = !!lockReason;
    });
    if (delBtn) delBtn.disabled = !!lockReason;
}

const closePropEditorBtn = document.getElementById('closePropEditorBtn');
if (closePropEditorBtn) {
    closePropEditorBtn.addEventListener('click', clearElementSelection);
}

const dynamicPropEditorEl = document.getElementById('dynamicPropertyEditor');
if (dynamicPropEditorEl) {
    dynamicPropEditorEl.addEventListener('mousedown', () => {
        if (isDrawing) {
            isDrawing = false;
            currentStartNode = null;
            cleanUpNodes();
            draw();
        }
    });
}
