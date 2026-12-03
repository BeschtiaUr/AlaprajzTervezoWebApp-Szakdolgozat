const selectBtn = document.getElementById('selectBtn');
const wallsBtn = document.getElementById('wallsBtn');
const windowsBtn = document.getElementById('windowsBtn');
const doorsBtn = document.getElementById('doorsBtn');
const backToMenuBtn = document.getElementById('backToMenuBtn');
const switchToUpperFloorBtn = document.getElementById('switchToUpperFloorBtn');
const switchToLowerFloorBtn = document.getElementById('switchToLowerFloorBtn');
const saveToCloudBtn = document.getElementById('saveToCloudBtn');

// --- 8–9. HÉT: 2D / OSZTOTT / 3D NÉZETVÁLTÁS, ÁTMÉRETEZÉS ÉS 3D FALMAGASSÁG ---
const view2DBtn = document.getElementById('view2DBtn');
const viewSplitBtn = document.getElementById('viewSplitBtn');
const view3DBtn = document.getElementById('view3DBtn');
const reset3DCameraBtn = document.getElementById('reset3DCameraBtn');
const canvasContainer = document.getElementById('canvasContainer');
const pane2D = document.getElementById('pane-2d');
const pane3D = document.getElementById('pane-3d');
const splitResizer = document.getElementById('splitResizer');
const threeContainer = document.getElementById('three-container');
const wallHeightInputCm = document.getElementById('wallHeightInputCm');
const wallHeightSliderCm = document.getElementById('wallHeightSliderCm');
const showAllFloors3DCheckbox = document.getElementById('showAllFloors3DCheckbox');

function resize2DCanvas(preserveCenter = true) {
    if (!canvas || !pane2D) return;
    const newW = pane2D.clientWidth;
    const newH = pane2D.clientHeight;
    if (newW < 40 || newH < 40) return;

    if (canvas.width === newW && canvas.height === newH) return;

    if (preserveCenter && canvas.width > 0 && canvas.height > 0) {
        const worldCenterX = (canvas.width / 2 - cameraOffset.x) / zoomFactor;
        const worldCenterY = (canvas.height / 2 - cameraOffset.y) / zoomFactor;
        canvas.width = newW;
        canvas.height = newH;
        cameraOffset.x = newW / 2 - worldCenterX * zoomFactor;
        cameraOffset.y = newH / 2 - worldCenterY * zoomFactor;
    } else {
        canvas.width = newW;
        canvas.height = newH;
    }
    draw();
}

function center2DViewOnPlan() {
    if (!canvas || !pane2D) return;
    const w = pane2D.clientWidth;
    const h = pane2D.clientHeight;
    if (w >= 40 && h >= 40) {
        canvas.width = w;
        canvas.height = h;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let hasAny = false;
    nodes.forEach(n => {
        hasAny = true;
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
    });
    furnitures.forEach(f => {
        hasAny = true;
        if (f.x < minX) minX = f.x;
        if (f.x > maxX) maxX = f.x;
        if (f.y < minY) minY = f.y;
        if (f.y > maxY) maxY = f.y;
    });

    const targetX = hasAny ? (minX + maxX) / 2 : 500;
    const targetY = hasAny ? (minY + maxY) / 2 : 350;

    cameraOffset.x = canvas.width / 2 - targetX * zoomFactor;
    cameraOffset.y = canvas.height / 2 - targetY * zoomFactor;
    draw();
}

function applySplitLayout() {
    if (!pane2D || !pane3D) return;
    if (viewMode === 'split') {
        const ratio = Math.max(25, Math.min(75, splitRatio || 50));
        pane2D.style.flex = `0 0 calc(${ratio}% - 6px)`;
        pane3D.style.flex = '1 1 0%';
    } else {
        pane2D.style.flex = '1 1 100%';
        pane3D.style.flex = '1 1 100%';
    }
}

function switchViewMode(mode) {
    if (mode !== '2d' && mode !== 'split' && mode !== '3d') mode = '2d';
    viewMode = mode;

    const left2DToolsGroup = document.getElementById('left2DToolsGroup');
    const left3DInfoGroup = document.getElementById('left3DInfoGroup');
    const left3DCameraModeGroup = document.getElementById('left3DCameraModeGroup');
    const clearCanvasBtn = document.getElementById('clearBtn');

    const wall3DSettingsWidget = document.getElementById('wall3DSettingsWidget');
    const rightFurnitureCatalogWidget = document.getElementById('rightFurnitureCatalogWidget');
    const wallSettingsWidget = document.getElementById('wallSettingsWidget');
    const furnitureSettingsWidget = document.getElementById('furnitureSettingsWidget');
    const emptySelectionBox = document.getElementById('emptySelectionBox');
    const dynamicPropertyEditor = document.getElementById('dynamicPropertyEditor');
    const propertiesWidgetTitle = document.getElementById('propertiesWidgetTitle');

    // Felső nézetváltó gombok állapota
    if (view2DBtn) view2DBtn.classList.toggle('active', mode === '2d');
    if (viewSplitBtn) viewSplitBtn.classList.toggle('active', mode === 'split');
    if (view3DBtn) view3DBtn.classList.toggle('active', mode === '3d');
    if (reset3DCameraBtn) reset3DCameraBtn.style.display = (mode === '3d' || mode === 'split') ? 'inline-block' : 'none';

    if (canvasContainer) {
        canvasContainer.classList.remove('mode-2d', 'mode-split', 'mode-3d');
        canvasContainer.classList.add(`mode-${mode}`);
    }

    if (mode === '3d') {
        // Kizárólag 3D nézet
        if (pane2D) pane2D.style.display = 'none';
        if (splitResizer) splitResizer.style.display = 'none';
        if (pane3D) pane3D.style.display = 'flex';
        applySplitLayout();

        // Bal oldali sáv: 3D segédlet és 3D kamera mód választó
        if (left2DToolsGroup) left2DToolsGroup.style.display = 'none';
        if (left3DInfoGroup) left3DInfoGroup.style.display = 'flex';
        if (left3DCameraModeGroup) left3DCameraModeGroup.style.display = 'flex';
        if (clearCanvasBtn) clearCanvasBtn.style.display = 'none';

        // Jobb oldali sáv: 3D Falbeállítások + Mentés & Export
        if (wall3DSettingsWidget) wall3DSettingsWidget.style.display = 'flex';
        if (rightFurnitureCatalogWidget) rightFurnitureCatalogWidget.style.display = 'none';
        if (wallSettingsWidget) wallSettingsWidget.style.display = 'none';
        if (furnitureSettingsWidget) furnitureSettingsWidget.style.display = 'none';
        if (emptySelectionBox) emptySelectionBox.style.display = 'none';
        if (dynamicPropertyEditor) dynamicPropertyEditor.style.display = 'none';
        if (propertiesWidgetTitle) propertiesWidgetTitle.innerText = 'Mentés & Export';

        if (window.Viewer3D) {
            Viewer3D.init();
            Viewer3D.onResize();
            Viewer3D.rebuild3DScene();
            Viewer3D.updateCameraModeUI();
            requestAnimationFrame(() => Viewer3D.onResize());
        }
    } else if (mode === 'split') {
        // Osztott 2D / 3D képernyő: bal oldalt 2D szerkesztő, jobb oldalt élő 3D nézet
        if (pane2D) pane2D.style.display = 'flex';
        if (splitResizer) splitResizer.style.display = 'flex';
        if (pane3D) pane3D.style.display = 'flex';
        applySplitLayout();

        // Bal oldali sáv: 2D szerkesztő eszköztár + 3D kamera mód választó
        if (left2DToolsGroup) left2DToolsGroup.style.display = 'flex';
        if (left3DInfoGroup) left3DInfoGroup.style.display = 'none';
        if (left3DCameraModeGroup) left3DCameraModeGroup.style.display = 'flex';
        if (clearCanvasBtn) clearCanvasBtn.style.display = 'block';

        // Jobb oldali sáv: 3D Falbeállítások + Bútorkatalógus + Dinamikus Tulajdonságok
        if (wall3DSettingsWidget) wall3DSettingsWidget.style.display = 'flex';
        if (rightFurnitureCatalogWidget) rightFurnitureCatalogWidget.style.display = 'flex';
        if (wallSettingsWidget) wallSettingsWidget.style.display = (currentTool === 'walls') ? 'flex' : 'none';
        if (furnitureSettingsWidget) furnitureSettingsWidget.style.display = (currentTool === 'furniture') ? 'flex' : 'none';
        if (propertiesWidgetTitle) propertiesWidgetTitle.innerText = 'Tulajdonságok';

        updatePropertyPanelUI();
        resize2DCanvas(true);
        draw();

        if (window.Viewer3D) {
            Viewer3D.init();
            Viewer3D.onResize();
            Viewer3D.rebuild3DScene();
            Viewer3D.updateCameraModeUI();
            requestAnimationFrame(() => {
                resize2DCanvas(true);
                Viewer3D.onResize();
            });
        }
    } else {
        // Kizárólag 2D tervrajz nézet
        if (pane2D) pane2D.style.display = 'flex';
        if (splitResizer) splitResizer.style.display = 'none';
        if (pane3D) pane3D.style.display = 'none';
        applySplitLayout();

        // Bal oldali sáv: 2D rajzeszközök
        if (left2DToolsGroup) left2DToolsGroup.style.display = 'flex';
        if (left3DInfoGroup) left3DInfoGroup.style.display = 'none';
        if (left3DCameraModeGroup) left3DCameraModeGroup.style.display = 'none';
        if (clearCanvasBtn) clearCanvasBtn.style.display = 'block';

        // Jobb oldali sáv: 2D panelek
        if (wall3DSettingsWidget) wall3DSettingsWidget.style.display = 'none';
        if (rightFurnitureCatalogWidget) rightFurnitureCatalogWidget.style.display = 'flex';
        if (wallSettingsWidget) wallSettingsWidget.style.display = (currentTool === 'walls') ? 'flex' : 'none';
        if (furnitureSettingsWidget) furnitureSettingsWidget.style.display = (currentTool === 'furniture') ? 'flex' : 'none';
        if (propertiesWidgetTitle) propertiesWidgetTitle.innerText = 'Tulajdonságok';

        if (window.Viewer3D) Viewer3D.onExit3DView();
        updatePropertyPanelUI();
        resize2DCanvas(true);
        draw();
        requestAnimationFrame(() => resize2DCanvas(true));
    }

    if (window.RealtimeManager) {
        RealtimeManager.onViewModeChanged(mode);
        RealtimeManager.renderLobbyUI();
    }
}

if (view2DBtn) view2DBtn.addEventListener('click', () => switchViewMode('2d'));
if (viewSplitBtn) viewSplitBtn.addEventListener('click', () => switchViewMode('split'));
if (view3DBtn) view3DBtn.addEventListener('click', () => switchViewMode('3d'));
if (reset3DCameraBtn) {
    reset3DCameraBtn.addEventListener('click', () => {
        if (window.Viewer3D) Viewer3D.resetCamera();
    });
}

// 10. HÉT: 3D Kamera Mód váltó gombok (Külső Nézet / Belső Séta)
const cameraOrbitBtn = document.getElementById('cameraOrbitBtn');
const cameraWalkBtn = document.getElementById('cameraWalkBtn');
if (cameraOrbitBtn) {
    cameraOrbitBtn.addEventListener('click', () => {
        if (window.Viewer3D) Viewer3D.setCameraMode('orbit');
    });
}
if (cameraWalkBtn) {
    cameraWalkBtn.addEventListener('click', () => {
        if (window.Viewer3D) Viewer3D.setCameraMode('walk');
    });
}

// Osztott nézet elválasztó sávjának húzása (25% .. 75%)
let isResizingSplit = false;
if (splitResizer) {
    splitResizer.addEventListener('mousedown', (e) => {
        if (viewMode !== 'split') return;
        e.preventDefault();
        isResizingSplit = true;
        splitResizer.classList.add('dragging');
        document.body.classList.add('is-resizing-split');
    });
}

window.addEventListener('mousemove', (e) => {
    if (!isResizingSplit || !canvasContainer) return;
    const rect = canvasContainer.getBoundingClientRect();
    const usableW = rect.width - 28; // 14px bal + 14px jobb padding
    if (usableW <= 100) return;
    const relX = e.clientX - (rect.left + 14);
    const pct = Math.max(25, Math.min(75, (relX / usableW) * 100));
    splitRatio = pct;
    applySplitLayout();
    resize2DCanvas(true);
    if (window.Viewer3D) Viewer3D.onResize();
});

window.addEventListener('mouseup', () => {
    if (!isResizingSplit) return;
    isResizingSplit = false;
    if (splitResizer) splitResizer.classList.remove('dragging');
    document.body.classList.remove('is-resizing-split');
    resize2DCanvas(true);
    if (window.Viewer3D) Viewer3D.onResize();
});

window.addEventListener('resize', () => {
    if (viewMode === '2d' || viewMode === 'split') {
        resize2DCanvas(true);
    }
});

function updateWallHeightFromCm(cmValue) {
    const clampedCm = Math.max(100, Math.min(500, parseFloat(cmValue) || 270));
    wallHeight = clampedCm / CM_PER_PX;
    if (wallHeightInputCm) wallHeightInputCm.value = Math.round(clampedCm);
    if (wallHeightSliderCm) wallHeightSliderCm.value = Math.round(clampedCm);
    if (window.AppStore) AppStore.saveToLocalCache();
    notify3DSceneChanged();
}

if (wallHeightSliderCm) {
    wallHeightSliderCm.addEventListener('input', (e) => updateWallHeightFromCm(e.target.value));
}
if (wallHeightInputCm) {
    wallHeightInputCm.addEventListener('change', (e) => updateWallHeightFromCm(e.target.value));
}
if (showAllFloors3DCheckbox) {
    showAllFloors3DCheckbox.addEventListener('change', (e) => {
        showAllFloors3D = e.target.checked;
        notify3DSceneChanged(true);
    });
}

// --- 1. BÚTORKATEGÓRIÁK RENDERELÉSE ÉS KEZELÉSE ---
const categoryTabs = document.querySelectorAll('.cat-tab');
const furnitureCategoryItems = document.getElementById('furnitureCategoryItems');

function getActiveUnitFactor() {
    return (window.AppStore && typeof AppStore.getUnitFactor === 'function') ? AppStore.getUnitFactor() : CM_PER_PX;
}

function getActiveUnitLabel() {
    return (window.AppStore && typeof AppStore.getUnitLabel === 'function') ? AppStore.getUnitLabel() : 'cm';
}

function syncUnitLabelsUI() {
    const label = getActiveUnitLabel();
    const factor = getActiveUnitFactor();
    document.querySelectorAll('.unit-label').forEach(el => {
        el.innerText = label;
    });
    const thickDisp = document.getElementById('thicknessDisplay');
    if (thickDisp) {
        thickDisp.innerText = Math.round((wallThickness || 20) * factor);
    }
    if (typeof renderFurnitureCategory === 'function' && activeFurnitureCategory) {
        renderFurnitureCategory(activeFurnitureCategory);
    }
    if (typeof updatePropertyPanelUI === 'function') updatePropertyPanelUI();
    if (typeof updateDataBar === 'function') updateDataBar();
}

function renderFurnitureCategory(categoryKey) {
    activeFurnitureCategory = categoryKey;
    if (!furnitureCategoryItems) return;
    furnitureCategoryItems.innerHTML = '';

    const factor = getActiveUnitFactor();
    const unit = getActiveUnitLabel();

    Object.entries(FURNITURE_CATALOG).forEach(([typeKey, item]) => {
        if (item.category === categoryKey) {
            const btn = document.createElement('button');
            btn.className = 'tool-btn furniture-btn';
            if (currentTool === 'furniture' && selectedFurnitureType === typeKey) {
                btn.classList.add('active');
            }
            const wVal = Math.round(item.w * factor);
            const hVal = Math.round(item.h * factor);
            btn.innerHTML = `<span>${item.label}</span> <small class="furn-dim-tag">${wVal}×${hVal} ${unit}</small>`;
            btn.onclick = () => {
                setActiveTool('furniture', btn, typeKey);
            };
            furnitureCategoryItems.appendChild(btn);
        }
    });
}

categoryTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        categoryTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderFurnitureCategory(tab.dataset.cat);
    });
});

// --- 2. ESZKÖZVÁLASZTÁS ---
function setActiveTool(toolId, btnElement, extraType = null) {
    if (viewMode === '3d') switchViewMode('2d');

    currentTool = toolId;
    selectedFurnitureType = extraType;

    if (selectBtn) selectBtn.classList.remove('active');
    wallsBtn.classList.remove('active');
    windowsBtn.classList.remove('active');
    doorsBtn.classList.remove('active');
    document.querySelectorAll('.furniture-btn').forEach(btn => btn.classList.remove('active'));

    if (btnElement) btnElement.classList.add('active');

    const wallSettingsWidget = document.getElementById('wallSettingsWidget');
    if (wallSettingsWidget) {
        wallSettingsWidget.style.display = (toolId === 'walls') ? 'flex' : 'none';
    }

    const furnitureSettingsWidget = document.getElementById('furnitureSettingsWidget');
    if (furnitureSettingsWidget) {
        furnitureSettingsWidget.style.display = (toolId === 'furniture') ? 'flex' : 'none';
    }

    isDrawing = false;
    currentStartNode = null;
    draggedWallIndex = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    cleanUpNodes();
    draw();
}

if (selectBtn) selectBtn.addEventListener('click', () => setActiveTool('select', selectBtn));
wallsBtn.addEventListener('click', () => setActiveTool('walls', wallsBtn));
windowsBtn.addEventListener('click', () => setActiveTool('windows', windowsBtn));
doorsBtn.addEventListener('click', () => setActiveTool('doors', doorsBtn));

// --- 3. KONTEXTUSFÜGGŐ NUMERIKUS TULAJDONSÁG-PANEL VEZÉRLÉSE ---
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
    if (type === 'wall' && options.toggleMulti) {
        const current = getSelectedWallTargets();
        const pos = current.indexOf(index);
        if (pos !== -1) {
            current.splice(pos, 1);
        } else if (walls[index]) {
            current.push(index);
        }
        selectedWallIndices = current;
        if (current.length > 0) {
            selectedElement = { type: 'wall', index: current[current.length - 1] };
        } else {
            selectedElement = { type: null, index: null };
        }
    } else if (type === 'wall') {
        selectedWallIndices = walls[index] ? [index] : [];
        selectedElement = { type, index };
    } else {
        selectedWallIndices = [];
        selectedElement = { type, index };
    }
    updatePropertyPanelUI();
    draw();
    notify3DSceneChanged();
}

function selectMultipleWalls(indices, append = false) {
    const base = append ? getSelectedWallTargets() : [];
    const set = new Set(base);
    (indices || []).forEach(i => {
        if (Number.isInteger(i) && walls[i]) set.add(i);
    });
    const list = Array.from(set).sort((a, b) => a - b);
    selectedWallIndices = list;
    if (list.length > 0) {
        selectedElement = { type: 'wall', index: list[list.length - 1] };
    } else {
        selectedElement = { type: null, index: null };
    }
    updatePropertyPanelUI();
    draw();
    notify3DSceneChanged();
}

function clearElementSelection() {
    selectedElement = { type: null, index: null };
    selectedWallIndices = [];
    boxSelectStart = null;
    boxSelectCurrent = null;
    updatePropertyPanelUI();
    draw();
    notify3DSceneChanged();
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

        titleBadge.innerText = isStair ? 'Lépcső (törhető)' : meta.label;
        furnFields.style.display = 'flex';

        const furnSizeFields = document.getElementById('propFurnSizeFields');
        const stairEditorBox = document.getElementById('propStairEditor');
        const floorPatField = document.getElementById('propFloorPatternField');
        if (furnSizeFields) furnSizeFields.style.display = isStair ? 'none' : 'flex';
        if (stairEditorBox) stairEditorBox.style.display = isStair ? 'flex' : 'none';
        if (floorPatField) floorPatField.style.display = isGround ? 'flex' : 'none';

        document.getElementById('inputFurnWidthCm').value = Math.round(dims.w * unitFactor);
        document.getElementById('inputFurnHeightCm').value = Math.round(dims.h * unitFactor);
        document.getElementById('inputFurnAngleDeg').value = deg;

        if (isGround) {
            const patSel = document.getElementById('inputFurnPattern');
            if (patSel && typeof getGroundZonePattern === 'function') {
                const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(f) : 'indoor';
                const patterns = (typeof FLOOR_PATTERNS !== 'undefined') ? FLOOR_PATTERNS : {};
                patSel.innerHTML = '';
                Object.keys(patterns).forEach(key => {
                    if (patterns[key].scope && patterns[key].scope !== scope) return;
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

    // 11. HÉT: Zárolás / 2D-csak közös szerkesztés védelem a tulajdonság-panelen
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

const inputWallLengthCm = document.getElementById('inputWallLengthCm');
if (inputWallLengthCm) {
    inputWallLengthCm.addEventListener('change', (e) => {
        if (selectedElement.type !== 'wall') return;
        const w = walls[selectedElement.index];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const newLenVal = Math.max(5 * factor, parseFloat(e.target.value) || (50 * factor));
        const newLenPx = newLenVal / factor;

        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const currentLen = Math.sqrt(dx * dx + dy * dy) || 1;

        saveStateToHistory();
        n2.x = n1.x + (dx / currentLen) * newLenPx;
        n2.y = n1.y + (dy / currentLen) * newLenPx;
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(selectedElement.index, true);
        notify3DSceneChanged();
        updateDataBar();
    });
}

const inputWallThicknessCm = document.getElementById('inputWallThicknessCm');
if (inputWallThicknessCm) {
    inputWallThicknessCm.addEventListener('input', (e) => {
        const targets = getSelectedWallTargets();
        if (targets.length === 0) return;
        const factor = getActiveUnitFactor();
        const newThickVal = Math.max(3 * factor, parseFloat(e.target.value) || (10 * factor));
        const newThickPx = newThickVal / factor;

        let anyChanged = false;
        targets.forEach(idx => {
            if (!walls[idx]) return;
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
            walls[idx].thickness = newThickPx;
            anyChanged = true;
            if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, targets.length > 1);
        });
        if (!anyChanged) {
            updatePropertyPanelUI();
            return;
        }
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged();
    });
}

const inputWallAngleDeg = document.getElementById('inputWallAngleDeg');
if (inputWallAngleDeg) {
    inputWallAngleDeg.addEventListener('change', (e) => {
        if (selectedElement.type !== 'wall') return;
        const w = walls[selectedElement.index];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const deg = parseFloat(e.target.value) || 0;
        const rad = (deg * Math.PI) / 180;

        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        const len = Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) || 50;

        saveStateToHistory();
        n2.x = n1.x + Math.cos(rad) * len;
        n2.y = n1.y + Math.sin(rad) * len;
        draw();
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(selectedElement.index, true);
        notify3DSceneChanged();
    });
}

document.querySelectorAll('.wall-side-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const side = btn.dataset.side || 'both';
        activeWallEditSide = side;
        updatePropertyPanelUI();
        draw();
    });
});

function applySelectedWallColor(hexColor, immediateSync = false) {
    const targets = getSelectedWallTargets();
    if (targets.length === 0) return;
    const color = hexColor || '#f8f9fa';
    const side = activeWallEditSide || 'both';
    let anyChanged = false;

    targets.forEach(idx => {
        const w = walls[idx];
        if (!w) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
        if (side === 'A') {
            w.colorA = color;
        } else if (side === 'B') {
            w.colorB = color;
        } else {
            w.color = color;
            w.colorA = color;
            w.colorB = color;
        }
        anyChanged = true;
        if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, immediateSync || targets.length > 1);
    });

    if (!anyChanged) {
        updatePropertyPanelUI();
        return;
    }

    const colorInput = document.getElementById('inputWallColor');
    if (colorInput && colorInput.value.toLowerCase() !== color.toLowerCase()) {
        colorInput.value = color;
    }
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    notify3DSceneChanged();
}

const inputWallColor = document.getElementById('inputWallColor');
if (inputWallColor) {
    inputWallColor.addEventListener('input', (e) => applySelectedWallColor(e.target.value, false));
    inputWallColor.addEventListener('change', (e) => applySelectedWallColor(e.target.value, true));
}

document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
        const c = btn.dataset.color;
        if (!c) return;
        saveStateToHistory();
        applySelectedWallColor(c, true);
    });
});

const inputWallTexture = document.getElementById('inputWallTexture');
if (inputWallTexture) {
    inputWallTexture.addEventListener('change', (e) => {
        const targets = getSelectedWallTargets();
        if (targets.length === 0) return;
        const tex = e.target.value || 'smooth';
        const side = activeWallEditSide || 'both';

        saveStateToHistory();
        let anyChanged = false;
        targets.forEach(idx => {
            const w = walls[idx];
            if (!w) return;
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', idx)) return;
            if (side === 'A') {
                w.textureA = tex;
            } else if (side === 'B') {
                w.textureB = tex;
            } else {
                w.texture = tex;
                w.textureA = tex;
                w.textureB = tex;
            }
            anyChanged = true;
            if (window.RealtimeManager) RealtimeManager.syncUpdateWall(idx, true);
        });

        if (!anyChanged) {
            updatePropertyPanelUI();
            return;
        }
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
    });
}

const inputWindowLengthCm = document.getElementById('inputWindowLengthCm');
if (inputWindowLengthCm) {
    inputWindowLengthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'window') return;
        const win = windows[selectedElement.index];
        if (!win) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const val = Math.max(10 * factor, parseFloat(e.target.value) || (60 * factor));
        win.length = val / factor;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputWindowPosPct = document.getElementById('inputWindowPosPct');
if (inputWindowPosPct) {
    inputWindowPosPct.addEventListener('input', (e) => {
        if (selectedElement.type !== 'window') return;
        const win = windows[selectedElement.index];
        if (!win) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const pct = Math.max(5, Math.min(95, parseFloat(e.target.value) || 50));
        win.position = pct / 100;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('window', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorLengthCm = document.getElementById('inputDoorLengthCm');
if (inputDoorLengthCm) {
    inputDoorLengthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const val = Math.max(15 * factor, parseFloat(e.target.value) || (50 * factor));
        door.length = val / factor;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorPosPct = document.getElementById('inputDoorPosPct');
if (inputDoorPosPct) {
    inputDoorPosPct.addEventListener('input', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const pct = Math.max(5, Math.min(95, parseFloat(e.target.value) || 50));
        door.position = pct / 100;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputDoorRotation = document.getElementById('inputDoorRotation');
if (inputDoorRotation) {
    inputDoorRotation.addEventListener('change', (e) => {
        if (selectedElement.type !== 'door') return;
        const door = doors[selectedElement.index];
        if (!door) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        door.doorRotation = parseInt(e.target.value, 10) || 0;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, true);
        notify3DSceneChanged();
    });
}

let _editorToastTimer = null;
function showEditorToast(msg) {
    if (!msg) return;
    if (window.RealtimeManager && typeof RealtimeManager.showToast === 'function') {
        RealtimeManager.showToast(msg);
        return;
    }
    const toast = document.getElementById('lobbyToast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('visible');
    if (_editorToastTimer) clearTimeout(_editorToastTimer);
    _editorToastTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

// Fal-csomópontra vagy falszakaszra finom tapadás padló-/talajzóna széthúzásakor
function snapGroundZonePoint(pos) {
    if (!pos) return { x: 0, y: 0 };
    const snapR = 12;
    let bestX = pos.x;
    let bestY = pos.y;
    let bestDist = snapR;

    // 1. Fal-csomópontok (sarkok) előnyben részesítése
    for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n) continue;
        const d = Math.hypot(pos.x - n.x, pos.y - n.y);
        if (d < bestDist) {
            bestDist = d;
            bestX = n.x;
            bestY = n.y;
        }
    }
    if (bestDist < snapR) return { x: bestX, y: bestY };

    // 2. Ha nincs sarok közelben, tapadjon a legközelebbi fal tengelyére (9 px-en belül)
    let bestWallDist = 9;
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const a = nodes[w.startNode], b = nodes[w.endNode];
        if (!a || !b) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1) continue;
        const t = Math.max(0, Math.min(1, ((pos.x - a.x) * dx + (pos.y - a.y) * dy) / lenSq));
        const px = a.x + t * dx, py = a.y + t * dy;
        const d = Math.hypot(pos.x - px, pos.y - py);
        if (d < bestWallDist) {
            bestWallDist = d;
            bestX = px;
            bestY = py;
        }
    }
    return { x: bestX, y: bestY };
}

const inputFurnWidthCm = document.getElementById('inputFurnWidthCm');
if (inputFurnWidthCm) {
    inputFurnWidthCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const dims = getFurnitureDimensions(f);
        const newWVal = Math.max(10 * factor, parseFloat(e.target.value) || (50 * factor));
        const nextW = newWVal / factor;
        const nextH = f.h !== undefined ? f.h : dims.h;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: nextW, h: nextH, angle: f.angle || 0 }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(dims.w * factor);
                return;
            }
        }

        f.w = nextW;
        if (f.h === undefined) f.h = dims.h;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputFurnHeightCm = document.getElementById('inputFurnHeightCm');
if (inputFurnHeightCm) {
    inputFurnHeightCm.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const factor = getActiveUnitFactor();
        const dims = getFurnitureDimensions(f);
        const newHVal = Math.max(10 * factor, parseFloat(e.target.value) || (50 * factor));
        const nextH = newHVal / factor;
        const nextW = f.w !== undefined ? f.w : dims.w;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: nextW, h: nextH, angle: f.angle || 0 }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(dims.h * factor);
                return;
            }
        }

        f.h = nextH;
        if (f.w === undefined) f.w = dims.w;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

const inputFurnAngleDeg = document.getElementById('inputFurnAngleDeg');
if (inputFurnAngleDeg) {
    inputFurnAngleDeg.addEventListener('input', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        const deg = parseFloat(e.target.value) || 0;
        const nextAngle = (deg * Math.PI) / 180;

        if (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type) && typeof validateGroundZonePlacement === 'function') {
            const dims = getFurnitureDimensions(f);
            const scope = getGroundZoneScope(f);
            const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: dims.w, h: dims.h, angle: nextAngle }, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason);
                e.target.value = Math.round(((f.angle || 0) * 180) / Math.PI) % 360;
                return;
            }
        }

        f.angle = nextAngle;
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, false);
        notify3DSceneChanged();
    });
}

// Padló- / talaj-zóna mintázatának módosítása
const inputFurnPattern = document.getElementById('inputFurnPattern');
if (inputFurnPattern) {
    inputFurnPattern.addEventListener('change', (e) => {
        if (selectedElement.type !== 'furniture') return;
        const f = furnitures[selectedElement.index];
        if (!f) return;
        if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
            updatePropertyPanelUI();
            return;
        }
        saveStateToHistory();
        f.pattern = e.target.value || 'parquet';
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, true);
        notify3DSceneChanged(true);
    });
}

// Aktuális szint alap padlómintájának beállítása (bal oldali Szintek panel)
function updateFloorPatternUI() {
    const sel = document.getElementById('floorPatternSelect');
    if (!sel) return;
    const pat = (floorPlans[currentFloor] && floorPlans[currentFloor].floorPattern) || 'smooth';
    sel.value = pat;
}

const floorPatternSelect = document.getElementById('floorPatternSelect');
if (floorPatternSelect) {
    floorPatternSelect.addEventListener('change', (e) => {
        if (window.RealtimeManager && RealtimeManager.isInLobby() && !RealtimeManager.guardCollabEdit()) {
            updateFloorPatternUI();
            return;
        }
        if (!floorPlans[currentFloor]) {
            floorPlans[currentFloor] = { nodes: [], walls: [], windows: [], doors: [], furnitures: [], floorPattern: 'smooth', historyStack: [] };
        }
        floorPlans[currentFloor].floorPattern = e.target.value || 'smooth';
        draw();
        if (window.AppStore) AppStore.saveToLocalCache();
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            RealtimeManager.syncReplaceCurrentFloor();
        }
        notify3DSceneChanged(true);
    });
}

// ============================================================================
// PARAMETRIKUS LÉPCSŐ SZAKASZ- ÉS TÖRÉSSZERKESZTŐ (tetszőleges szög, hossz, szélesség)
// ============================================================================
function commitStairSegmentsChange(f, furnIndex, nextSegs, { saveHistory = false, immediateSync = false, rerender = false } = {}) {
    if (!f || !Array.isArray(nextSegs) || nextSegs.length === 0) return;
    if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', furnIndex)) {
        updatePropertyPanelUI();
        return;
    }
    if (saveHistory) saveStateToHistory();
    const cleaned = nextSegs.slice(0, 10).map((s, idx) => ({
        length: Math.max(20, Math.min(800, Number(s.length) || 90)),
        width: Math.max(20, Math.min(400, Number(s.width) || 50)),
        turnAngleDeg: idx === 0 ? 0 : Math.max(-180, Math.min(180, Number(s.turnAngleDeg) || 0))
    }));
    f.type = 'stairs';
    f.stairSegments = cleaned;
    f.w = cleaned[0].width;
    f.h = cleaned[0].length;
    draw();
    if (window.AppStore) AppStore.saveToLocalCache();
    if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, immediateSync);
    notify3DSceneChanged(true);
    updateDataBar();
    if (rerender) updatePropertyPanelUI();
}

function renderStairSegmentsEditor(f, furnIndex) {
    const listEl = document.getElementById('stairSegmentsList');
    const addBtn = document.getElementById('addStairBreakBtn');
    if (!listEl || !f) return;

    const segs = (typeof getNormalizedStairSegments === 'function')
        ? getNormalizedStairSegments(f)
        : [{ length: f.h || 130, width: f.w || 50, turnAngleDeg: 0 }];

    if (!Array.isArray(f.stairSegments) || f.stairSegments.length === 0) {
        f.stairSegments = segs.map(s => ({ ...s }));
    }

    if (addBtn) {
        addBtn.disabled = segs.length >= 10;
        addBtn.title = segs.length >= 10 ? 'Maximum 10 szakasz adható hozzá' : 'Új tört szakasz hozzáadása a végére';
    }

    const factor = getActiveUnitFactor();
    const unitLabel = getActiveUnitLabel();
    const presets = [-90, -45, 0, 45, 90, 180];

    listEl.innerHTML = '';

    segs.forEach((seg, idx) => {
        const card = document.createElement('div');
        card.className = 'stair-seg-card';

        // Fejléc: sorszám + "Törés ide" (szakasz kettévágása) + törlés
        const head = document.createElement('div');
        head.className = 'stair-seg-head';

        const title = document.createElement('span');
        title.className = 'stair-seg-title';
        title.textContent = idx === 0 ? '1. szakasz (induló)' : `${idx + 1}. szakasz (${idx}. törés)`;
        head.appendChild(title);

        const actions = document.createElement('div');
        actions.className = 'stair-seg-actions';

        if (segs.length < 10) {
            const splitBtn = document.createElement('button');
            splitBtn.type = 'button';
            splitBtn.className = 'stair-mini-btn';
            splitBtn.textContent = 'Törés ide';
            splitBtn.title = 'Töréspont beszúrása ennek a szakasznak a közepére';
            splitBtn.addEventListener('click', () => {
                const cur = getNormalizedStairSegments(f);
                const targetSeg = cur[idx];
                if (!targetSeg || cur.length >= 10) return;
                const halfLen = Math.max(25, Math.round(targetSeg.length / 2));
                const next = cur.map(s => ({ ...s }));
                next[idx].length = halfLen;
                next.splice(idx + 1, 0, {
                    length: halfLen,
                    width: targetSeg.width,
                    turnAngleDeg: 90
                });
                commitStairSegmentsChange(f, furnIndex, next, { saveHistory: true, immediateSync: true, rerender: true });
            });
            actions.appendChild(splitBtn);
        }

        if (segs.length > 1) {
            const delSegBtn = document.createElement('button');
            delSegBtn.type = 'button';
            delSegBtn.className = 'stair-mini-btn danger';
            delSegBtn.textContent = '×';
            delSegBtn.title = 'Szakasz törlése';
            delSegBtn.addEventListener('click', () => {
                const cur = getNormalizedStairSegments(f);
                if (cur.length <= 1) return;
                const next = cur.filter((_, i) => i !== idx).map((s, i) => ({
                    ...s,
                    turnAngleDeg: i === 0 ? 0 : s.turnAngleDeg
                }));
                commitStairSegmentsChange(f, furnIndex, next, { saveHistory: true, immediateSync: true, rerender: true });
            });
            actions.appendChild(delSegBtn);
        }

        head.appendChild(actions);
        card.appendChild(head);

        // Törésszög (csak a 2. szakasztól kezdve)
        if (idx > 0) {
            const angleField = document.createElement('div');
            angleField.className = 'stair-seg-field';
            const angleLbl = document.createElement('label');
            angleLbl.textContent = 'Törésszög (°)  [-180° balra … +180° jobbra]';
            const angleInput = document.createElement('input');
            angleInput.type = 'number';
            angleInput.min = '-180';
            angleInput.max = '180';
            angleInput.step = '5';
            angleInput.value = String(Math.round(seg.turnAngleDeg || 0));

            const chipsWrap = document.createElement('div');
            chipsWrap.className = 'stair-angle-presets';

            const updateChipHighlight = (val) => {
                chipsWrap.querySelectorAll('.stair-angle-chip').forEach(ch => {
                    ch.classList.toggle('active', Number(ch.dataset.deg) === Math.round(val));
                });
            };

            angleInput.addEventListener('input', (ev) => {
                const raw = parseFloat(ev.target.value);
                if (!Number.isFinite(raw)) return;
                const clamped = Math.max(-180, Math.min(180, raw));
                const cur = getNormalizedStairSegments(f);
                if (!cur[idx]) return;
                cur[idx].turnAngleDeg = clamped;
                updateChipHighlight(clamped);
                commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
            });
            angleInput.addEventListener('change', () => {
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
            });

            presets.forEach(deg => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'stair-angle-chip' + (Math.round(seg.turnAngleDeg || 0) === deg ? ' active' : '');
                chip.dataset.deg = String(deg);
                chip.textContent = (deg > 0 ? `+${deg}°` : `${deg}°`);
                chip.addEventListener('click', () => {
                    const cur = getNormalizedStairSegments(f);
                    if (!cur[idx]) return;
                    cur[idx].turnAngleDeg = deg;
                    angleInput.value = String(deg);
                    updateChipHighlight(deg);
                    commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: true, immediateSync: true, rerender: false });
                });
                chipsWrap.appendChild(chip);
            });

            angleField.appendChild(angleLbl);
            angleField.appendChild(angleInput);
            angleField.appendChild(chipsWrap);
            card.appendChild(angleField);
        }

        // Hossz és Szélesség külön szerkesztése az adott szakaszon
        const grid = document.createElement('div');
        grid.className = 'stair-seg-grid';

        const lenField = document.createElement('div');
        lenField.className = 'stair-seg-field';
        const lenLbl = document.createElement('label');
        lenLbl.textContent = `Hossz (${unitLabel})`;
        const lenInput = document.createElement('input');
        lenInput.type = 'number';
        lenInput.min = String(Math.round(20 * factor));
        lenInput.max = String(Math.round(800 * factor));
        lenInput.step = String(Math.max(1, Math.round(5 * factor)));
        lenInput.value = String(Math.round(seg.length * factor));
        lenInput.addEventListener('input', (ev) => {
            const val = parseFloat(ev.target.value);
            if (!Number.isFinite(val)) return;
            const pxVal = Math.max(20, Math.min(800, val / factor));
            const cur = getNormalizedStairSegments(f);
            if (!cur[idx]) return;
            cur[idx].length = pxVal;
            commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
        });
        lenInput.addEventListener('change', () => {
            if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
        });
        lenField.appendChild(lenLbl);
        lenField.appendChild(lenInput);

        const widField = document.createElement('div');
        widField.className = 'stair-seg-field';
        const widLbl = document.createElement('label');
        widLbl.textContent = `Szélesség (${unitLabel})`;
        const widInput = document.createElement('input');
        widInput.type = 'number';
        widInput.min = String(Math.round(20 * factor));
        widInput.max = String(Math.round(400 * factor));
        widInput.step = String(Math.max(1, Math.round(5 * factor)));
        widInput.value = String(Math.round(seg.width * factor));
        widInput.addEventListener('input', (ev) => {
            const val = parseFloat(ev.target.value);
            if (!Number.isFinite(val)) return;
            const pxVal = Math.max(20, Math.min(400, val / factor));
            const cur = getNormalizedStairSegments(f);
            if (!cur[idx]) return;
            cur[idx].width = pxVal;
            commitStairSegmentsChange(f, furnIndex, cur, { saveHistory: false, immediateSync: false, rerender: false });
        });
        widInput.addEventListener('change', () => {
            if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(furnIndex, true);
        });
        widField.appendChild(widLbl);
        widField.appendChild(widInput);

        grid.appendChild(lenField);
        grid.appendChild(widField);
        card.appendChild(grid);

        listEl.appendChild(card);
    });
}

const addStairBreakBtn = document.getElementById('addStairBreakBtn');
if (addStairBreakBtn) {
    addStairBreakBtn.addEventListener('click', () => {
        if (!selectedElement || selectedElement.type !== 'furniture') return;
        const idx = selectedElement.index;
        const f = furnitures[idx];
        if (!f || typeof isStairType !== 'function' || !isStairType(f.type)) return;
        const cur = getNormalizedStairSegments(f);
        if (cur.length >= 10) return;
        const last = cur[cur.length - 1];
        const next = cur.map(s => ({ ...s }));
        next.push({
            length: Math.max(40, Math.round(last.length * 0.75)),
            width: last.width,
            turnAngleDeg: 90
        });
        commitStairSegmentsChange(f, idx, next, { saveHistory: true, immediateSync: true, rerender: true });
    });
}

const deleteSelectedElementBtn = document.getElementById('deleteSelectedElementBtn');
if (deleteSelectedElementBtn) {
    deleteSelectedElementBtn.addEventListener('click', () => {
        if (!selectedElement || selectedElement.type === null) return;
        const { type, index } = selectedElement;
        if (isDrawing) {
            isDrawing = false;
            currentStartNode = null;
            cleanUpNodes();
        }

        if (type === 'wall') {
            const wallTargets = getSelectedWallTargets();
            if (wallTargets.length === 0) return;
            for (let i = 0; i < wallTargets.length; i++) {
                if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', wallTargets[i])) return;
            }
            const delMetas = wallTargets.map(idx => (window.RealtimeManager ? RealtimeManager.getElementLockMeta('wall', idx) : null));
            saveStateToHistory();
            // Csökkenő sorrendben töröljük, hogy az indexek ne csússzanak el
            wallTargets.sort((a, b) => b - a).forEach(wIdx => {
                walls.splice(wIdx, 1);
                windows = windows.filter(w => w.wallIndex !== wIdx);
                doors = doors.filter(d => d.wallIndex !== wIdx);
                windows.forEach(w => { if (w.wallIndex > wIdx) w.wallIndex--; });
                doors.forEach(d => { if (d.wallIndex > wIdx) d.wallIndex--; });
            });
            cleanUpNodes();
            clearElementSelection();
            if (window.RealtimeManager) {
                delMetas.forEach(m => { if (m) RealtimeManager.syncDeleteElement('wall', m); });
            }
            notify3DSceneChanged(true);
            updateDataBar();
            return;
        }

        if (window.RealtimeManager && !RealtimeManager.canMutateElement(type, index)) return;
        const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta(type, index) : null;

        saveStateToHistory();

        if (type === 'window') {
            windows.splice(index, 1);
        } else if (type === 'door') {
            doors.splice(index, 1);
        } else if (type === 'furniture') {
            furnitures.splice(index, 1);
        }

        clearElementSelection();
        if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement(type, delMeta);
        notify3DSceneChanged(true);
        updateDataBar();
    });
}

// --- 4. EGÉR LENYOMÁSA A VÁSZNON ---
canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1) {
        e.preventDefault();
        isPanning = true;
        lastPanPos = { x: e.clientX, y: e.clientY };
        return;
    }

    if (e.button !== 0) return;

    // 11. HÉT: Közös szerkesztés jelenleg kizárólag 2D módban engedélyezett
    if (window.RealtimeManager && !RealtimeManager.guardCollabEdit()) return;

    let clickPos = getMousePos(e);

    // Ha pult-rátétet (mosogató/főzőlap) teszünk le konyhapultra, bármilyen elemet szőnyegre/talajzónára,
    // vagy falat/nyílászárót rajzolunk padló-/talajzóna fölé, engedjük a lerakást/széthúzást az alatta lévő zóna megfogása helyett!
    let allowPlaceOverHovered = false;
    if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex]) {
        const hoveredFurn = furnitures[hoveredFurnitureIndex];
        const hoveredMeta = FURNITURE_CATALOG[hoveredFurn.type] || {};
        if (hoveredMeta.isGroundZone && (currentTool === 'walls' || currentTool === 'windows' || currentTool === 'doors')) {
            allowPlaceOverHovered = true;
        } else if (currentTool === 'furniture' && selectedFurnitureType) {
            const placingMeta = FURNITURE_CATALOG[selectedFurnitureType] || {};
            if (placingMeta.countertopMount && hoveredFurn.type === 'kitchen_counter') {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isFloorItem && !placingMeta.isFloorItem && !placingMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            } else if (hoveredMeta.isGroundZone) {
                allowPlaceOverHovered = true;
            }
        }
    }

    if (hoveredFurnitureIndex !== null && !allowPlaceOverHovered) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('furniture', hoveredFurnitureIndex)) {
            selectElementOnCanvas('furniture', hoveredFurnitureIndex);
            return;
        }
        saveStateToHistory();
        draggedFurnitureIndex = hoveredFurnitureIndex;
        const df = furnitures[draggedFurnitureIndex];
        window._draggedFurnOrigin = df ? { x: df.x, y: df.y } : null;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('furniture', hoveredFurnitureIndex);
        return;
    }
    if (hoveredWindowIndex !== null) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('window', hoveredWindowIndex)) {
            selectElementOnCanvas('window', hoveredWindowIndex);
            return;
        }
        saveStateToHistory();
        draggedWindowIndex = hoveredWindowIndex;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('window', hoveredWindowIndex);
        return;
    }
    if (hoveredDoorIndex !== null) {
        if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('door', hoveredDoorIndex)) {
            selectElementOnCanvas('door', hoveredDoorIndex);
            return;
        }
        saveStateToHistory();
        draggedDoorIndex = hoveredDoorIndex;
        lastMousePos = { x: clickPos.x, y: clickPos.y };
        selectElementOnCanvas('door', hoveredDoorIndex);
        return;
    }

    if (currentTool === 'select') {
        if (hoveredWallIndex !== null) {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                selectElementOnCanvas('wall', hoveredWallIndex, { toggleMulti: true });
                return;
            }
            if (window.RealtimeManager && !RealtimeManager.tryBeginDragLock('wall', hoveredWallIndex)) {
                selectElementOnCanvas('wall', hoveredWallIndex);
                return;
            }
            saveStateToHistory();
            draggedWallIndex = hoveredWallIndex;
            lastMousePos = { x: clickPos.x, y: clickPos.y };
            selectElementOnCanvas('wall', hoveredWallIndex);
        } else {
            // Keretes kijelölés indítása (üres helyről húzva több falat jelöl ki egyszerre)
            if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
                clearElementSelection();
            }
            boxSelectStart = { x: clickPos.x, y: clickPos.y };
            boxSelectCurrent = { x: clickPos.x, y: clickPos.y };
        }
        return;
    }

    if (currentTool === 'furniture' && selectedFurnitureType) {
        const placingMeta = FURNITURE_CATALOG[selectedFurnitureType] || {};
        // Padló- és kültéri talajzónák: széthúzással (drag-to-draw) jelölhető ki a pontos terület!
        if (placingMeta.isGroundZone) {
            const startPt = snapGroundZonePoint(clickPos);
            zoneDragStart = { x: startPt.x, y: startPt.y };
            zoneDragCurrent = { x: startPt.x, y: startPt.y };
            const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(selectedFurnitureType) : 'indoor';
            const rooms = (typeof getEnclosedWallPolygons === 'function') ? getEnclosedWallPolygons(nodes, walls) : [];
            if (scope === 'indoor' && rooms.length === 0) {
                zoneDragValid = false;
                zoneDragReason = 'Belső padló csak zárt falakon belülre helyezhető el!';
            } else {
                zoneDragValid = true;
                zoneDragReason = '';
            }
            draw();
            return;
        }

        saveStateToHistory();
        const dims = getFurnitureDimensions(selectedFurnitureType, furnitureSize);
        const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
        let placeAngle = currentFurnitureAngle;
        // Ha pult-rátétet (csap / főzőlap) teszünk egy konyhapultra és nincs manuális forgatás, illeszkedjen a pult szögéhez
        if (placingMeta.countertopMount && placeAngle === 0 && hoveredFurnitureIndex !== null &&
            furnitures[hoveredFurnitureIndex] && furnitures[hoveredFurnitureIndex].type === 'kitchen_counter') {
            placeAngle = furnitures[hoveredFurnitureIndex].angle || 0;
        }
        const newFurn = {
            ...(furnId ? { id: furnId } : {}),
            type: selectedFurnitureType,
            x: clickPos.x,
            y: clickPos.y,
            w: dims.w,
            h: dims.h,
            angle: placeAngle,
            size: furnitureSize
        };
        if (typeof isStairType === 'function' && isStairType(selectedFurnitureType)) {
            newFurn.stairSegments = [{ length: dims.h, width: dims.w, turnAngleDeg: 0 }];
        }
        furnitures.push(newFurn);
        selectElementOnCanvas('furniture', furnitures.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddFurniture(furnitures.length - 1);
        updateDataBar();
        return;
    }

    if (currentTool === 'windows' || currentTool === 'doors') {
        if (hoveredWallIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', hoveredWallIndex)) return;
            const w = walls[hoveredWallIndex];
            const n1 = nodes[w.startNode];
            const n2 = nodes[w.endNode];

            let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
            let t = ((clickPos.x - n1.x) * (n2.x - n1.x) + (clickPos.y - n1.y) * (n2.y - n1.y)) / len_sq;
            t = Math.max(0.05, Math.min(0.95, t));

            saveStateToHistory();
            if (window.RealtimeManager) RealtimeManager.ensureLiveFloorIds();
            if (currentTool === 'windows') {
                const winId = window.RealtimeManager ? RealtimeManager.generateElementId('win') : undefined;
                windows.push({
                    ...(winId ? { id: winId } : {}),
                    wallIndex: hoveredWallIndex,
                    ...(w.id ? { wallId: w.id } : {}),
                    position: t,
                    length: 60
                });
                selectElementOnCanvas('window', windows.length - 1);
                if (window.RealtimeManager) RealtimeManager.syncAddOpening('window', windows.length - 1);
            } else {
                const doorId = window.RealtimeManager ? RealtimeManager.generateElementId('d') : undefined;
                doors.push({
                    ...(doorId ? { id: doorId } : {}),
                    wallIndex: hoveredWallIndex,
                    ...(w.id ? { wallId: w.id } : {}),
                    position: t,
                    length: 50,
                    doorRotation: 0
                });
                selectElementOnCanvas('door', doors.length - 1);
                if (window.RealtimeManager) RealtimeManager.syncAddOpening('door', doors.length - 1);
            }
        }
        return;
    }

    if (isNinetyDegreeMode && isDrawing && currentStartNode !== null) {
        const start = nodes[currentStartNode];
        clickPos = applyNinetyDegrees(start.x, start.y, clickPos.x, clickPos.y);
    }

    const snappedNodeIndex = findClosestNode(clickPos.x, clickPos.y);

    if (!isDrawing) {
        if (snappedNodeIndex !== null) {
            isDrawing = true;
            currentStartNode = snappedNodeIndex;
            return;
        }

        if (hoveredWallIndex !== null) {
            if (e.shiftKey || e.ctrlKey || e.metaKey) {
                selectElementOnCanvas('wall', hoveredWallIndex, { toggleMulti: true });
                return;
            }
            selectElementOnCanvas('wall', hoveredWallIndex);
            maybeDraggingWallIndex = hoveredWallIndex;
            mouseDownPos = { x: clickPos.x, y: clickPos.y };
            return;
        }

        clearElementSelection();
        isDrawing = true;
        const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
        nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: clickPos.x, y: clickPos.y });
        currentStartNode = nodes.length - 1;
    } else {
        let endNodeIndex;
        if (snappedNodeIndex !== null) {
            endNodeIndex = snappedNodeIndex;
        } else {
            let finalX = clickPos.x;
            let finalY = clickPos.y;
            if (hoveredWallIndex !== null) {
                const w = walls[hoveredWallIndex];
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                let len_sq = Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2);
                let t = ((clickPos.x - n1.x) * (n2.x - n1.x) + (clickPos.y - n1.y) * (n2.y - n1.y)) / len_sq;
                t = Math.max(0, Math.min(1, t));
                finalX = n1.x + t * (n2.x - n1.x);
                finalY = n1.y + t * (n2.y - n1.y);
            }
            const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
            nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: finalX, y: finalY });
            endNodeIndex = nodes.length - 1;
        }
        if (currentStartNode === endNodeIndex) return;
        saveStateToHistory();
        if (window.RealtimeManager) RealtimeManager.ensureLiveFloorIds();
        const wallId = window.RealtimeManager ? RealtimeManager.generateElementId('w') : undefined;
        walls.push({
            ...(wallId ? { id: wallId } : {}),
            startNode: currentStartNode,
            endNode: endNodeIndex,
            ...(nodes[currentStartNode] && nodes[currentStartNode].id ? { startNodeId: nodes[currentStartNode].id } : {}),
            ...(nodes[endNodeIndex] && nodes[endNodeIndex].id ? { endNodeId: nodes[endNodeIndex].id } : {}),
            thickness: wallThickness
        });
        selectElementOnCanvas('wall', walls.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddWall(walls.length - 1);
        currentStartNode = endNodeIndex;
    }
    draw();
});

// --- 5. EGÉR MOZGATÁSA ---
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

    // 12. HÉT: Saját egérpozíció valós idejű megosztása a lobbiban lévő munkatársakkal
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.broadcastCursor(mousePosition.x, mousePosition.y);
    }

    // Több fal keretes kijelölése folyamatban
    if (boxSelectStart) {
        boxSelectCurrent = { x: mousePosition.x, y: mousePosition.y };
        draw();
        return;
    }

    // Padló- vagy kültéri talajzóna széthúzása folyamatban (élő fal-ellenőrzéssel!)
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

    let foundHover = null;
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const n1 = nodes[w.startNode];
        const n2 = nodes[w.endNode];
        if (n1 && n2 && getDistanceToLine(mousePosition.x, mousePosition.y, n1.x, n1.y, n2.x, n2.y) < 12) {
            foundHover = i; break;
        }
    }

    // Rétegprioritásos OBB (forgatott téglalap) találatvizsgálat:
    // 3: pultra helyezhető (csap, főzőlap) > 2: normál bútor/kültéri elem > 1: szőnyeg > 0: padló/talaj zóna
    let foundFurnitureHover = null;
    let foundFurnPriority = -1;
    for (let i = furnitures.length - 1; i >= 0; i--) {
        const f = furnitures[i];
        const meta = FURNITURE_CATALOG[f.type] || {};
        const priority = meta.countertopMount ? 3 : (meta.isGroundZone ? 0 : (meta.isFloorItem ? 1 : 2));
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

    let foundDoorHover = null;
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

    if (hoveredWallIndex !== foundHover || hoveredFurnitureIndex !== foundFurnitureHover ||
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
            const dx = mousePosition.x - lastMousePos.x;
            const dy = mousePosition.y - lastMousePos.y;
            const wall = walls[draggedWallIndex];
            if (nodes[wall.startNode] && nodes[wall.endNode]) {
                nodes[wall.startNode].x += dx;
                nodes[wall.startNode].y += dy;
                nodes[wall.endNode].x += dx;
                nodes[wall.endNode].y += dy;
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

// 12. HÉT: Ha a kurzor elhagyja a 2D rajzvásznat, elrejtjük másoknál
canvas.addEventListener('mouseleave', () => {
    if (window.RealtimeManager && RealtimeManager.isInLobby()) {
        RealtimeManager.clearMyCursor();
    }
});

// --- 6. EGÉR ELENGEDÉSE ---
window.addEventListener('mouseup', (e) => {
    if (isPanning) {
        isPanning = false;
        return;
    }

    if (boxSelectStart && boxSelectCurrent) {
        const x0 = Math.min(boxSelectStart.x, boxSelectCurrent.x);
        const y0 = Math.min(boxSelectStart.y, boxSelectCurrent.y);
        const x1 = Math.max(boxSelectStart.x, boxSelectCurrent.x);
        const y1 = Math.max(boxSelectStart.y, boxSelectCurrent.y);
        boxSelectStart = null;
        boxSelectCurrent = null;

        if ((x1 - x0) > 6 || (y1 - y0) > 6) {
            const matched = [];
            walls.forEach((w, idx) => {
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                if (n1 && n2 && segmentIntersectsRect(n1.x, n1.y, n2.x, n2.y, x0, y0, x1, y1)) {
                    matched.push(idx);
                }
            });
            selectMultipleWalls(matched, !!(e && (e.shiftKey || e.ctrlKey || e.metaKey)));
        } else {
            draw();
        }
        return;
    }

    // Padló- / kültéri talajzóna széthúzásának lezárása és elhelyezése
    if (zoneDragStart && zoneDragCurrent) {
        const x0 = Math.min(zoneDragStart.x, zoneDragCurrent.x);
        const y0 = Math.min(zoneDragStart.y, zoneDragCurrent.y);
        const x1 = Math.max(zoneDragStart.x, zoneDragCurrent.x);
        const y1 = Math.max(zoneDragStart.y, zoneDragCurrent.y);
        const w = x1 - x0;
        const h = y1 - y0;
        const placingType = selectedFurnitureType;
        zoneDragStart = null;
        zoneDragCurrent = null;
        zoneDragValid = true;
        zoneDragReason = '';

        if (!placingType || w < 12 || h < 12) {
            showEditorToast('Tartsd lenyomva és húzd szét az egeret a lefedni kívánt terület kijelöléséhez!');
            draw();
            return;
        }

        const rect = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h, angle: 0 };
        const scope = (typeof getGroundZoneScope === 'function') ? getGroundZoneScope(placingType) : 'indoor';
        if (typeof validateGroundZonePlacement === 'function') {
            const res = validateGroundZonePlacement(rect, scope, nodes, walls);
            if (!res.valid) {
                showEditorToast(res.reason || 'A terület itt nem helyezhető el!');
                draw();
                return;
            }
        }

        saveStateToHistory();
        const placingMeta = FURNITURE_CATALOG[placingType] || {};
        const furnId = window.RealtimeManager ? RealtimeManager.generateElementId('f') : undefined;
        furnitures.push({
            ...(furnId ? { id: furnId } : {}),
            type: placingType,
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
            angle: 0,
            size: 100,
            pattern: placingMeta.defaultPattern || (scope === 'indoor' ? 'parquet' : 'grass')
        });
        selectElementOnCanvas('furniture', furnitures.length - 1);
        if (window.RealtimeManager) RealtimeManager.syncAddFurniture(furnitures.length - 1);
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
        draw();
        updateDataBar();
        return;
    }

    if (maybeDraggingWallIndex !== null) {
        const clickedWallIdx = maybeDraggingWallIndex;
        maybeDraggingWallIndex = null;

        // Ha Fal rajzolása eszközben csak rákattintottunk (nem húztuk el) egy meglévő falra,
        // akkor pontosan a fal tengelyvonaláról indítunk új elágazó falat!
        if (currentTool === 'walls' && walls[clickedWallIdx]) {
            const canBranch = !window.RealtimeManager || RealtimeManager.canMutateElement('wall', clickedWallIdx);
            if (canBranch) {
                const w = walls[clickedWallIdx];
                const n1 = nodes[w.startNode];
                const n2 = nodes[w.endNode];
                if (n1 && n2) {
                    const dx = n2.x - n1.x;
                    const dy = n2.y - n1.y;
                    const len_sq = dx * dx + dy * dy;
                    let t = len_sq > 0
                        ? ((mouseDownPos.x - n1.x) * dx + (mouseDownPos.y - n1.y) * dy) / len_sq
                        : 0.5;
                    t = Math.max(0, Math.min(1, t));
                    const startX = n1.x + t * dx;
                    const startY = n1.y + t * dy;

                    const snapped = findClosestNode(startX, startY);
                    if (snapped !== null) {
                        currentStartNode = snapped;
                    } else {
                        const nodeId = window.RealtimeManager ? RealtimeManager.generateElementId('n') : undefined;
                        nodes.push({ ...(nodeId ? { id: nodeId } : {}), x: startX, y: startY });
                        currentStartNode = nodes.length - 1;
                    }
                    isDrawing = true;
                }
            }
        } else {
            selectElementOnCanvas('wall', clickedWallIdx);
        }
    }

    const finishedWallIdx = draggedWallIndex;
    const finishedFurnIdx = draggedFurnitureIndex;
    const finishedWinIdx = draggedWindowIndex;
    const finishedDoorIdx = draggedDoorIndex;

    // Áthelyezett padló-/talajzóna utólagos fal-ellenőrzése (érvénytelen pozíciónál visszaállítás)
    if (finishedFurnIdx !== null && furnitures[finishedFurnIdx] &&
        typeof isGroundZoneType === 'function' && isGroundZoneType(furnitures[finishedFurnIdx].type) &&
        typeof validateGroundZonePlacement === 'function') {
        const f = furnitures[finishedFurnIdx];
        const dims = getFurnitureDimensions(f);
        const scope = getGroundZoneScope(f);
        const res = validateGroundZonePlacement({ x: f.x, y: f.y, w: dims.w, h: dims.h, angle: f.angle || 0 }, scope, nodes, walls);
        if (!res.valid && window._draggedFurnOrigin) {
            f.x = window._draggedFurnOrigin.x;
            f.y = window._draggedFurnOrigin.y;
            showEditorToast(res.reason);
            draw();
            notify3DSceneChanged(true);
        }
    }
    window._draggedFurnOrigin = null;

    const hadActiveDrag = (
        finishedWallIdx !== null ||
        finishedFurnIdx !== null ||
        finishedWinIdx !== null ||
        finishedDoorIdx !== null
    );

    if (hadActiveDrag && window.RealtimeManager && RealtimeManager.isInLobby()) {
        if (finishedWallIdx !== null && walls[finishedWallIdx]) {
            RealtimeManager.syncWallDrag(finishedWallIdx, true);
        } else if (finishedFurnIdx !== null && furnitures[finishedFurnIdx]) {
            RealtimeManager.syncUpdateFurniture(finishedFurnIdx, true);
        } else if (finishedWinIdx !== null && windows[finishedWinIdx]) {
            RealtimeManager.syncUpdateOpening('window', finishedWinIdx, true);
        } else if (finishedDoorIdx !== null && doors[finishedDoorIdx]) {
            RealtimeManager.syncUpdateOpening('door', finishedDoorIdx, true);
        }
        RealtimeManager.releaseMyLocks();
    }

    draggedWallIndex = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;

    if (hadActiveDrag) {
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged(true);
    }
    draw();
});

// --- 7. JOBB KLIKK MEGSZAKÍTÁS ---
canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    isDrawing = false;
    currentStartNode = null;
    maybeDraggingWallIndex = null;
    cleanUpNodes();
    draw();
});

// --- 8. GÖRGŐVEL ZOOM ÉS FORGATÁS ---
window.addEventListener('wheel', (e) => {
    if (e.target === canvas) {
        e.preventDefault();
    } else {
        return;
    }

    if (e.ctrlKey || e.metaKey) {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const worldX = (mouseX - cameraOffset.x) / zoomFactor;
        const worldY = (mouseY - cameraOffset.y) / zoomFactor;

        const zoomAmount = 1.1;
        if (e.deltaY < 0) zoomFactor *= zoomAmount;
        else zoomFactor /= zoomAmount;
        zoomFactor = Math.max(0.2, Math.min(zoomFactor, 5.0));

        cameraOffset.x = mouseX - (worldX * zoomFactor);
        cameraOffset.y = mouseY - (worldY * zoomFactor);

        draw();
        return;
    } else {
        const angleChange = (Math.PI / 12) * Math.sign(e.deltaY);
        let mutated3D = false;
        let syncedFurnIdx = null;
        if (draggedFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', draggedFurnitureIndex)) {
                furnitures[draggedFurnitureIndex].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = draggedFurnitureIndex;
            }
        } else if (hoveredFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) {
                furnitures[hoveredFurnitureIndex].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = hoveredFurnitureIndex;
            }
        } else if (selectedElement && selectedElement.type === 'furniture' && furnitures[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
                furnitures[selectedElement.index].angle += angleChange;
                updatePropertyPanelUI();
                if (window.AppStore) AppStore.saveToLocalCache();
                mutated3D = true;
                syncedFurnIdx = selectedElement.index;
            }
        } else if (currentTool === 'furniture') {
            currentFurnitureAngle += angleChange;
        }
        draw();
        if (syncedFurnIdx !== null && window.RealtimeManager) {
            RealtimeManager.syncUpdateFurniture(syncedFurnIdx, false);
        }
        if (mutated3D) notify3DSceneChanged();
    }
}, { passive: false });

// --- 9. BILLENTYŰZET: TÖRLÉS, FORGATÁS ÉS UNDO ---
window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
    }

    if (e.key === 'Escape') {
        isDrawing = false;
        currentStartNode = null;
        cleanUpNodes();
        clearElementSelection();
        return;
    }

    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        undo();
        updatePropertyPanelUI();
        return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (hoveredWallIndex !== null && (currentTool === 'walls' || currentTool === 'select')) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('wall', hoveredWallIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('wall', hoveredWallIndex) : null;
            saveStateToHistory();
            const deletedIndex = hoveredWallIndex;
            walls.splice(deletedIndex, 1);
            hoveredWallIndex = null;
            cleanUpNodes();

            windows = windows.filter(w => w.wallIndex !== deletedIndex);
            doors = doors.filter(d => d.wallIndex !== deletedIndex);
            windows.forEach(w => { if (w.wallIndex > deletedIndex) w.wallIndex--; });
            doors.forEach(d => { if (d.wallIndex > deletedIndex) d.wallIndex--; });
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('wall', delMeta);
        } else if (hoveredFurnitureIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('furniture', hoveredFurnitureIndex) : null;
            saveStateToHistory();
            furnitures.splice(hoveredFurnitureIndex, 1);
            hoveredFurnitureIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('furniture', delMeta);
        } else if (hoveredWindowIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('window', hoveredWindowIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('window', hoveredWindowIndex) : null;
            saveStateToHistory();
            windows.splice(hoveredWindowIndex, 1);
            hoveredWindowIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('window', delMeta);
        } else if (hoveredDoorIndex !== null) {
            if (window.RealtimeManager && !RealtimeManager.canMutateElement('door', hoveredDoorIndex)) return;
            const delMeta = window.RealtimeManager ? RealtimeManager.getElementLockMeta('door', hoveredDoorIndex) : null;
            saveStateToHistory();
            doors.splice(hoveredDoorIndex, 1);
            hoveredDoorIndex = null;
            clearElementSelection();
            if (window.RealtimeManager && delMeta) RealtimeManager.syncDeleteElement('door', delMeta);
        } else if (selectedElement && selectedElement.type !== null) {
            deleteSelectedElementBtn.click();
        }
        notify3DSceneChanged(true);
    }

    if (e.key === 'r' || e.key === 'R') {
        const angleChange = Math.PI / 4;
        let mutated3D = false;
        if (draggedFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', draggedFurnitureIndex)) {
                furnitures[draggedFurnitureIndex].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(draggedFurnitureIndex, true);
                mutated3D = true;
            }
        } else if (hoveredFurnitureIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', hoveredFurnitureIndex)) {
                furnitures[hoveredFurnitureIndex].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(hoveredFurnitureIndex, true);
                mutated3D = true;
            }
        } else if (hoveredDoorIndex !== null) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('door', hoveredDoorIndex)) {
                doors[hoveredDoorIndex].doorRotation = ((doors[hoveredDoorIndex].doorRotation || 0) + 1) % 4;
                if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', hoveredDoorIndex, true);
                mutated3D = true;
            }
        } else if (selectedElement && selectedElement.type === 'furniture' && furnitures[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('furniture', selectedElement.index)) {
                furnitures[selectedElement.index].angle += angleChange;
                if (window.RealtimeManager) RealtimeManager.syncUpdateFurniture(selectedElement.index, true);
                mutated3D = true;
            }
        } else if (selectedElement && selectedElement.type === 'door' && doors[selectedElement.index]) {
            if (!window.RealtimeManager || RealtimeManager.canMutateElement('door', selectedElement.index)) {
                doors[selectedElement.index].doorRotation = ((doors[selectedElement.index].doorRotation || 0) + 1) % 4;
                if (window.RealtimeManager) RealtimeManager.syncUpdateOpening('door', selectedElement.index, true);
                mutated3D = true;
            }
        } else if (currentTool === 'furniture') {
            currentFurnitureAngle += angleChange;
        }
        if (window.AppStore) AppStore.saveToLocalCache();
        updatePropertyPanelUI();
        draw();
        if (mutated3D) notify3DSceneChanged();
    }
});

// --- 10. OLDALSÁV GOMBOK ÉS CSÚSZKÁK ---
if (saveToCloudBtn) {
    saveToCloudBtn.addEventListener('click', () => {
        if (typeof saveFloorplan === "function") saveFloorplan();
    });
}

if (backToMenuBtn) {
    backToMenuBtn.addEventListener('click', async () => {
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            await RealtimeManager.leaveLobby({ closeForAll: false, silent: false });
        }
        if (typeof switchScreen === 'function') {
            switchScreen('dashboard');
        } else {
            document.getElementById('main-app').style.display = 'none';
            document.getElementById('dashboard-screen').style.display = 'flex';
        }
        if (auth.currentUser) fetchUserPlans(auth.currentUser.uid);
    });
}

if (switchToUpperFloorBtn) {
    switchToUpperFloorBtn.addEventListener('click', () => {
        clearElementSelection();
        switchFloor(currentFloor + 1);
    });
}

if (switchToLowerFloorBtn) {
    switchToLowerFloorBtn.addEventListener('click', () => {
        clearElementSelection();
        switchFloor(currentFloor - 1);
    });
}

const clearBtn = document.getElementById('clearBtn');
if (clearBtn) {
    clearBtn.addEventListener('click', () => {
        if (window.RealtimeManager && RealtimeManager.isInLobby()) {
            if (!RealtimeManager.guardCollabEdit()) return;
            const activeRemote = RealtimeManager.hasAnyRemoteLockOnFloor(currentFloor);
            if (activeRemote) {
                RealtimeManager.showToast(`A vászon nem törölhető, amíg ${activeRemote.name} egy elemet szerkeszt ezen a szinten!`);
                return;
            }
        }
        saveStateToHistory();
        nodes.length = 0;
        walls.length = 0;
        windows.length = 0;
        doors.length = 0;
        furnitures.length = 0;
        clearElementSelection();
        draw();
        if (window.RealtimeManager) RealtimeManager.syncReplaceCurrentFloor();
        notify3DSceneChanged(true);
        updateDataBar();
    });
}

const ninetyDegreeBtn = document.getElementById('ninetyDegreeBtn');
if (ninetyDegreeBtn) {
    ninetyDegreeBtn.addEventListener('click', () => {
        isNinetyDegreeMode = !isNinetyDegreeMode;
        if (isNinetyDegreeMode) {
            ninetyDegreeBtn.classList.add('active');
            ninetyDegreeBtn.innerText = "90° mágnes: Be";
        } else {
            ninetyDegreeBtn.classList.remove('active');
            ninetyDegreeBtn.innerText = "90° mágnes: Ki";
        }
    });
}

const isDrawingBtn = document.getElementById('isDrawingBtn');
if (isDrawingBtn) {
    isDrawingBtn.addEventListener('click', () => {
        isShowingPlans = !isShowingPlans;
        if (isShowingPlans) {
            isDrawingBtn.classList.add('active');
            isDrawingBtn.innerText = "Tervrajz látható: Be";
        } else {
            isDrawingBtn.classList.remove('active');
            isDrawingBtn.innerText = "Tervrajz látható: Ki";
        }
        draw();
    });
}

function updateFloorIndicator() {
    const floorIndicator = document.getElementById('currentFloorDisplay');
    if (floorIndicator) floorIndicator.innerText = currentFloor + 1;
    if (typeof updateFloorPatternUI === 'function') updateFloorPatternUI();
}

function updateDataBar() {
    const infoType = document.getElementById('infoType');
    const infoSize = document.getElementById('infoSize');
    if (!infoType || !infoSize) return;

    const unit = (window.AppStore && AppStore.state.settings.unitSystem) || 'cm';
    const factor = unit === 'cm' ? CM_PER_PX : 1;

    if (hoveredWallIndex !== null && walls[hoveredWallIndex]) {
        const wall = walls[hoveredWallIndex];
        const n1 = nodes[wall.startNode];
        const n2 = nodes[wall.endNode];
        const length = (Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) * factor).toFixed(0);
        infoType.innerText = "Fal";
        infoSize.innerText = `${length} ${unit}`;
    } else if (hoveredFurnitureIndex !== null && furnitures[hoveredFurnitureIndex]) {
        const f = furnitures[hoveredFurnitureIndex];
        const meta = FURNITURE_CATALOG[f.type] || { label: f.type };
        if (typeof isStairType === 'function' && isStairType(f.type) && typeof getNormalizedStairSegments === 'function') {
            const segs = getNormalizedStairSegments(f);
            const totalLen = segs.reduce((acc, s) => acc + s.length, 0);
            infoType.innerText = meta.label;
            infoSize.innerText = `${segs.length} szakasz · ${Math.round(totalLen * factor)} ${unit}`;
        } else {
            const dims = getFurnitureDimensions(f);
            infoType.innerText = meta.label;
            infoSize.innerText = `${Math.round(dims.w * factor)} × ${Math.round(dims.h * factor)} ${unit}`;
        }
    } else if (hoveredDoorIndex !== null && doors[hoveredDoorIndex]) {
        const d = doors[hoveredDoorIndex];
        infoType.innerText = "Ajtó";
        infoSize.innerText = `${Math.round(d.length * factor)} ${unit}`;
    } else if (hoveredWindowIndex !== null && windows[hoveredWindowIndex]) {
        const w = windows[hoveredWindowIndex];
        infoType.innerText = "Ablak";
        infoSize.innerText = `${Math.round(w.length * factor)} ${unit}`;
    } else {
        infoType.innerText = "-";
        infoSize.innerText = "-";
    }
}

const userNameInputEl = document.getElementById('userNameInput');
if (userNameInputEl) {
    userNameInputEl.addEventListener('input', (e) => { userName = e.target.value; });
    userNameInputEl.addEventListener('change', () => {
        if (auth.currentUser) {
            const cleanName = (userName || '').trim() || 'Felhasználó';
            auth.currentUser.updateProfile({ displayName: cleanName }).then(() => {
                if (window.SocialManager) SocialManager.onProfileNameUpdated(cleanName);
            });
        }
    });
}

const bgUpload = document.getElementById('bgUpload');
if (bgUpload) {
    bgUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => { bgImage = img; draw(); };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}

const opacitySlider = document.getElementById('opacitySlider');
const opacityDisplay = document.getElementById('opacityDisplay');
if (opacitySlider) {
    opacitySlider.addEventListener('input', (e) => {
        bgOpacity = parseFloat(e.target.value);
        if (opacityDisplay) opacityDisplay.innerText = bgOpacity.toFixed(2);
        draw();
    });
}

const thicknessSlider = document.getElementById('thicknessSlider');
const thicknessDisplay = document.getElementById('thicknessDisplay');
if (thicknessSlider) {
    thicknessSlider.addEventListener('input', (e) => {
        wallThickness = parseInt(e.target.value, 10);
        if (thicknessDisplay) thicknessDisplay.innerText = Math.round(wallThickness * getActiveUnitFactor());
        draw();
    });
}

const sizeSlider = document.getElementById('sizeSlider');
const sizeDisplay = document.getElementById('sizeDisplay');
if (sizeSlider) {
    sizeSlider.addEventListener('input', (e) => {
        furnitureSize = parseInt(e.target.value, 10);
        if (sizeDisplay) sizeDisplay.innerText = furnitureSize;
        draw();
    });
}

// PNG és PDF Export (2D, Osztott 2D/3D és 3D nézetből egyaránt működik!)
function getActiveExportCanvas() {
    if (viewMode === '3d' && window.Viewer3D && Viewer3D.renderer) {
        Viewer3D.renderer.render(Viewer3D.scene, Viewer3D.camera);
        return Viewer3D.renderer.domElement;
    }
    if (viewMode === 'split' && window.Viewer3D && Viewer3D.renderer) {
        Viewer3D.renderer.render(Viewer3D.scene, Viewer3D.camera);
        const canvas3D = Viewer3D.renderer.domElement;
        const gap = 12;
        const outH = Math.max(canvas.height, canvas3D.height);
        const outW = canvas.width + gap + canvas3D.width;
        const composite = document.createElement('canvas');
        composite.width = outW;
        composite.height = outH;
        const cctx = composite.getContext('2d');
        cctx.fillStyle = '#cfd8e3';
        cctx.fillRect(0, 0, outW, outH);
        cctx.drawImage(canvas, 0, 0, canvas.width, outH);
        cctx.drawImage(canvas3D, canvas.width + gap, 0, canvas3D.width, outH);
        return composite;
    }
    return canvas;
}

const saveAsPngBtn = document.getElementById('saveAsPNGBtn');
if (saveAsPngBtn) {
    saveAsPngBtn.addEventListener('click', () => {
        const activeCanvas = getActiveExportCanvas();
        const imageData = activeCanvas.toDataURL("image/png");
        const link = document.createElement('a');
        link.download = `floorplan_${viewMode}.png`;
        link.href = imageData;
        link.click();
    });
}

const saveAsPDFBtn = document.getElementById('saveAsPDFBtn');
if (saveAsPDFBtn) {
    saveAsPDFBtn.addEventListener('click', () => {
        if (!window.jspdf) {
            alert("Hiba a PDF modul betöltésekor!");
            return;
        }
        const activeCanvas = getActiveExportCanvas();
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('l', 'px', [activeCanvas.width, activeCanvas.height]);
        const imageData = activeCanvas.toDataURL("image/jpeg", 1.0);
        pdf.addImage(imageData, 'JPEG', 0, 0, activeCanvas.width, activeCanvas.height);
        pdf.save(`floorplan_${viewMode}.pdf`);
    });
}

// 13. HÉT: Szabványos mérnöki DXF (CAD) export
const saveAsDXFBtn = document.getElementById('saveAsDXFBtn');
if (saveAsDXFBtn) {
    saveAsDXFBtn.addEventListener('click', () => {
        if (window.DXFExporter && typeof DXFExporter.downloadCurrentFloorDXF === 'function') {
            DXFExporter.downloadCurrentFloorDXF();
        }
    });
}

syncUnitLabelsUI();
draw();