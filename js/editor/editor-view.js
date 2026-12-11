const selectBtn = document.getElementById('selectBtn');
const wallsBtn = document.getElementById('wallsBtn');
const windowsBtn = document.getElementById('windowsBtn');
const doorsBtn = document.getElementById('doorsBtn');
const backToMenuBtn = document.getElementById('backToMenuBtn');
const switchToUpperFloorBtn = document.getElementById('switchToUpperFloorBtn');
const switchToLowerFloorBtn = document.getElementById('switchToLowerFloorBtn');
const saveToCloudBtn = document.getElementById('saveToCloudBtn');

// 2D / osztott / 3D nézetváltás, átméretezés és 3D falmagasság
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
        // Teljes 3D nézet
        if (pane2D) pane2D.style.display = 'none';
        if (splitResizer) splitResizer.style.display = 'none';
        if (pane3D) pane3D.style.display = 'flex';
        applySplitLayout();

        // Bal oldali sáv: 3D segédlet és 3D kamera mód választó
        if (left2DToolsGroup) left2DToolsGroup.style.display = 'none';
        if (left3DInfoGroup) left3DInfoGroup.style.display = 'flex';
        if (left3DCameraModeGroup) left3DCameraModeGroup.style.display = 'flex';
        if (clearCanvasBtn) clearCanvasBtn.style.display = 'none';

        // Jobb oldali sáv: 3D beállítások + Mentés & Export
        if (wall3DSettingsWidget) wall3DSettingsWidget.style.display = 'flex';
        const wallHeightControlGroup = document.getElementById('wallHeightControlGroup');
        if (wallHeightControlGroup) {
            wallHeightControlGroup.style.display = (currentTool === 'walls' && !isFloorEditMode) ? 'flex' : 'none';
        }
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

        // Jobb oldali sáv: 3D beállítások + Bútorkatalógus + Dinamikus Tulajdonságok
        if (wall3DSettingsWidget) wall3DSettingsWidget.style.display = 'flex';
        const wallHeightControlGroup = document.getElementById('wallHeightControlGroup');
        if (wallHeightControlGroup) {
            wallHeightControlGroup.style.display = (currentTool === 'walls' && !isFloorEditMode) ? 'flex' : 'none';
        }
        if (rightFurnitureCatalogWidget) rightFurnitureCatalogWidget.style.display = 'flex';
        if (wallSettingsWidget) wallSettingsWidget.style.display = (currentTool === 'walls' && !isFloorEditMode) ? 'flex' : 'none';
        if (furnitureSettingsWidget) {
            const meta = selectedFurnitureType && FURNITURE_CATALOG[selectedFurnitureType];
            const hideSizeSlider = !!(meta && (meta.isGroundZone || meta.isLinearDraw));
            furnitureSettingsWidget.style.display = (currentTool === 'furniture' && !hideSizeSlider && !isFloorEditMode) ? 'flex' : 'none';
        }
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
        // Teljes 2D tervrajz nézet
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

// 3D Kamera Mód váltó gombok (Külső Nézet / Belső Séta)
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
    const nextHeightPx = clampedCm / CM_PER_PX;
    if (window.AppStore && typeof AppStore.dispatch === 'function') {
        AppStore.dispatch('SET_WALL_HEIGHT', { heightPx: nextHeightPx, immediate3D: false });
    } else {
        wallHeight = nextHeightPx;
        if (wallHeightInputCm) wallHeightInputCm.value = Math.round(clampedCm);
        if (wallHeightSliderCm) wallHeightSliderCm.value = Math.round(clampedCm);
        if (window.AppStore) AppStore.saveToLocalCache();
        notify3DSceneChanged();
    }
}

if (wallHeightSliderCm) {
    wallHeightSliderCm.addEventListener('input', (e) => updateWallHeightFromCm(e.target.value));
}
if (wallHeightInputCm) {
    wallHeightInputCm.addEventListener('change', (e) => updateWallHeightFromCm(e.target.value));
}
if (showAllFloors3DCheckbox) {
    showAllFloors3DCheckbox.addEventListener('change', (e) => {
        if (window.AppStore && typeof AppStore.dispatch === 'function') {
            AppStore.dispatch('SET_SHOW_ALL_FLOORS_3D', { enabled: e.target.checked, immediate3D: true });
        } else {
            showAllFloors3D = e.target.checked;
            notify3DSceneChanged(true);
        }
    });
}

// Bútorkategóriák renderelése és kezelése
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

    const entries = Object.entries(FURNITURE_CATALOG).filter(([, item]) => item.category === categoryKey);
    const groups = new Set(entries.map(([, item]) => item.group || ''));
    const showGroupHeadings = groups.size > 1;
    let lastGroup = null;

    entries.forEach(([typeKey, item]) => {
        if (showGroupHeadings && item.group && item.group !== lastGroup) {
            lastGroup = item.group;
            const heading = document.createElement('div');
            heading.className = 'furn-group-heading';
            heading.textContent = item.group;
            furnitureCategoryItems.appendChild(heading);
        }

        const btn = document.createElement('button');
        btn.className = 'tool-btn furniture-btn';
        if (currentTool === 'furniture' && selectedFurnitureType === typeKey) {
            btn.classList.add('active');
        }

        let tagText;
        if (item.isLinearDraw) {
            tagText = 'vonalhúzás';
        } else if (item.isGroundZone) {
            tagText = 'területhúzás';
        } else {
            const wVal = Math.round(item.w * factor);
            const hVal = Math.round(item.h * factor);
            tagText = `${wVal}×${hVal} ${unit}`;
        }

        btn.innerHTML = `<span>${item.label}</span> <small class="furn-dim-tag">${tagText}</small>`;
        btn.onclick = () => {
            setActiveTool('furniture', btn, typeKey);
        };
        furnitureCategoryItems.appendChild(btn);
    });
}

categoryTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        categoryTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        renderFurnitureCategory(tab.dataset.cat);
    });
});

// Eszközválasztás
function setActiveTool(toolId, btnElement, extraType = null, options = {}) {
    if (viewMode === '3d') switchViewMode('2d');

    if (!options.keepFloorEditMode && isFloorEditMode && typeof setFloorEditMode === 'function') {
        setFloorEditMode(false, { skipRestoreTool: true });
    }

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
        wallSettingsWidget.style.display = (toolId === 'walls' && !isFloorEditMode) ? 'flex' : 'none';
    }
    const wallHeightControlGroup = document.getElementById('wallHeightControlGroup');
    if (wallHeightControlGroup) {
        wallHeightControlGroup.style.display = (toolId === 'walls' && !isFloorEditMode) ? 'flex' : 'none';
    }

    const furnitureSettingsWidget = document.getElementById('furnitureSettingsWidget');
    if (furnitureSettingsWidget) {
        const meta = extraType && FURNITURE_CATALOG[extraType];
        const hideSizeSlider = !!(meta && (meta.isGroundZone || meta.isLinearDraw));
        furnitureSettingsWidget.style.display = (toolId === 'furniture' && !hideSizeSlider && !isFloorEditMode) ? 'flex' : 'none';
    }

    isDrawing = false;
    currentStartNode = null;
    fenceDrawStart = null;
    draggedWallIndex = null;
    draggedFurnitureIndex = null;
    draggedWindowIndex = null;
    draggedDoorIndex = null;
    cleanUpNodes();
    draw();
}

function setFloorEditSubTool(subTool) {
    const next = (subTool === 'add' || subTool === 'cut' || subTool === 'select') ? subTool : 'cut';
    floorEditSubTool = next;

    const addBtn = document.getElementById('floorModeAddBtn');
    const cutBtn = document.getElementById('floorModeCutBtn');
    const selBtn = document.getElementById('floorModeSelectBtn');
    if (addBtn) addBtn.classList.toggle('active', next === 'add');
    if (cutBtn) cutBtn.classList.toggle('active', next === 'cut');
    if (selBtn) selBtn.classList.toggle('active', next === 'select');

    if (!isFloorEditMode) return;
    if (next === 'add') {
        setActiveTool('furniture', null, 'floor_slab', { keepFloorEditMode: true });
    } else if (next === 'cut') {
        setActiveTool('furniture', null, 'floor_cutout', { keepFloorEditMode: true });
    } else {
        setActiveTool('select', null, null, { keepFloorEditMode: true });
    }
}

function setFloorEditMode(active, options = {}) {
    const nextActive = !!active;
    isFloorEditMode = nextActive;

    const toggleBtn = document.getElementById('toggleFloorViewBtn');
    const bar = document.getElementById('floorEditFloatingBar');
    if (toggleBtn) {
        toggleBtn.classList.toggle('active', nextActive);
        toggleBtn.innerText = nextActive ? 'Padló nézet: Be' : 'Padló nézet: Ki';
    }
    if (bar) {
        bar.style.display = nextActive ? 'flex' : 'none';
    }

    if (nextActive) {
        if (viewMode === '3d') switchViewMode('2d');
        clearElementSelection();
        setFloorEditSubTool(options.subTool || floorEditSubTool || 'cut');
    } else {
        zoneDragStart = null;
        zoneDragCurrent = null;
        if (!options.skipRestoreTool) {
            clearElementSelection();
            setActiveTool('select', selectBtn, null, { keepFloorEditMode: true });
        } else {
            draw();
        }
    }
}

if (selectBtn) selectBtn.addEventListener('click', () => setActiveTool('select', selectBtn));
wallsBtn.addEventListener('click', () => setActiveTool('walls', wallsBtn));
windowsBtn.addEventListener('click', () => setActiveTool('windows', windowsBtn));
doorsBtn.addEventListener('click', () => setActiveTool('doors', doorsBtn));

const toggleFloorViewBtn = document.getElementById('toggleFloorViewBtn');
if (toggleFloorViewBtn) {
    toggleFloorViewBtn.addEventListener('click', () => setFloorEditMode(!isFloorEditMode));
}
const floorModeAddBtn = document.getElementById('floorModeAddBtn');
if (floorModeAddBtn) floorModeAddBtn.addEventListener('click', () => setFloorEditSubTool('add'));
const floorModeCutBtn = document.getElementById('floorModeCutBtn');
if (floorModeCutBtn) floorModeCutBtn.addEventListener('click', () => setFloorEditSubTool('cut'));
const floorModeSelectBtn = document.getElementById('floorModeSelectBtn');
if (floorModeSelectBtn) floorModeSelectBtn.addEventListener('click', () => setFloorEditSubTool('select'));
const floorModeCloseBtn = document.getElementById('floorModeCloseBtn');
if (floorModeCloseBtn) floorModeCloseBtn.addEventListener('click', () => setFloorEditMode(false));
