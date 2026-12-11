// Teljes 3D színtér újraépítése, födém-kivágások és animációs ciklus
Object.assign(Viewer3D, {
    // Belső sétában már felépített szintek között azonnali kameraváltás újraépítés nélkül
    switchWalkFloorFast(targetFloor) {
        if (!this.isInitialized || this.cameraMode !== 'walk') return false;
        if (!this._builtInWalkMode || this._rebuildPending) return false;
        if (targetFloor < 0 || targetFloor > this._maxRenderedWalkFloor) return false;
        if (selectedElement && selectedElement.type !== null) return false;

        this._lastFloorRendered = targetFloor;
        this.resetWalkPosition();
        return true;
    },

    // 3D színtér és séta-adatok felszabadítása tervváltáskor vagy kilépéskor
    clearSceneMemory() {
        if (this._rebuildRafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._rebuildRafId);
            this._rebuildRafId = null;
        }
        this._rebuildPending = false;
        this._builtInWalkMode = false;
        this._maxRenderedWalkFloor = -1;
        this._lastBounds = null;
        if (this.walkState) {
            this.walkState.colliders = [];
            this.walkState.collidersByFloor = {};
            this.walkState.stairsZones = [];
            this.walkState.keys = {};
            this.walkState.isDraggingLook = false;
        }
        if (this.buildingGroup && typeof this.disposeObject3D === 'function') {
            this.disposeObject3D(this.buildingGroup);
        }
    },

    // Teljes 3D színtér újraépítése (falak, nyílászárók, bútorok, szintek)
    rebuild3DScene() {
        if (!this.isInitialized) this.init();
        if (!this.buildingGroup) return;

        if (this._rebuildRafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._rebuildRafId);
            this._rebuildRafId = null;
        }
        this._rebuildPending = false;

        this.disposeObject3D(this.buildingGroup);

        const activeFloorView = {
            nodes,
            walls,
            windows,
            doors,
            furnitures
        };
        const getFloorData = (idx) => (idx === currentFloor ? activeFloorView : floorPlans[idx]);

        const hPx = wallHeight || 135;
        const slabThickness = this.SLAB_THICKNESS;
        const floorStep = hPx + slabThickness;

        // Belső séta módban az összes tartalommal rendelkező szintet rendereljük,
        // külső nézetben a kiválasztott szint feletti emeletek rejtve maradnak
        const floorHasContent = (fp) => !!(fp && ((fp.walls && fp.walls.length > 0) || (fp.furnitures && fp.furnitures.length > 0)));
        const floorCount = Math.max(floorPlans.length, (currentFloor || 0) + 1);
        let floorsToRender = [];
        if (this.cameraMode === 'walk') {
            let maxPopulated = currentFloor || 0;
            for (let i = 0; i < floorCount; i++) {
                if (floorHasContent(getFloorData(i))) maxPopulated = Math.max(maxPopulated, i);
            }
            for (let i = 0; i <= maxPopulated; i++) {
                floorsToRender.push({ fp: getFloorData(i), idx: i });
            }
            this._builtInWalkMode = true;
            this._maxRenderedWalkFloor = maxPopulated;
        } else {
            this._builtInWalkMode = false;
            this._maxRenderedWalkFloor = -1;
            if (showAllFloors3D) {
                for (let i = 0; i <= (currentFloor || 0); i++) {
                    floorsToRender.push({ fp: getFloorData(i), idx: i });
                }
            } else {
                floorsToRender = [{ fp: getFloorData(currentFloor), idx: 0 }];
            }
        }

        // Épület befoglaló téglalapjának meghatározása (falak + bútorok)
        let minAllX = Infinity, maxAllX = -Infinity, minAllY = Infinity, maxAllY = -Infinity;
        let hasContent = false;
        let highestActiveFloor = 0;

        floorsToRender.forEach(({ fp, idx }) => {
            if (!fp) return;
            let floorHasAny = false;
            if (fp.nodes && fp.nodes.length > 0) {
                fp.nodes.forEach(n => {
                    hasContent = true;
                    floorHasAny = true;
                    if (n.x < minAllX) minAllX = n.x;
                    if (n.x > maxAllX) maxAllX = n.x;
                    if (n.y < minAllY) minAllY = n.y;
                    if (n.y > maxAllY) maxAllY = n.y;
                });
            }
            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach(f => {
                    hasContent = true;
                    floorHasAny = true;
                    if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
                        const geom = computeParametricStairGeometry(f);
                        const ang = f.angle || 0;
                        const cosA = Math.cos(ang), sinA = Math.sin(ang);
                        const expandPt = (lx, ly) => {
                            const wx = f.x + lx * cosA - ly * sinA;
                            const wy = f.y + lx * sinA + ly * cosA;
                            if (wx < minAllX) minAllX = wx;
                            if (wx > maxAllX) maxAllX = wx;
                            if (wy < minAllY) minAllY = wy;
                            if (wy > maxAllY) maxAllY = wy;
                        };
                        geom.flights.forEach(fl => fl.corners.forEach(c => expandPt(c.x, c.y)));
                        geom.landings.forEach(la => la.poly.forEach(c => expandPt(c.x, c.y)));
                        return;
                    }
                    const dims = (typeof getFurnitureDimensions === 'function')
                        ? getFurnitureDimensions(f)
                        : { w: 50, h: 50 };
                    const pad = Math.max(dims.w, dims.h) / 2;
                    if (f.x - pad < minAllX) minAllX = f.x - pad;
                    if (f.x + pad > maxAllX) maxAllX = f.x + pad;
                    if (f.y - pad < minAllY) minAllY = f.y - pad;
                    if (f.y + pad > maxAllY) maxAllY = f.y + pad;
                });
            }
            if (floorHasAny) {
                highestActiveFloor = Math.max(highestActiveFloor, idx + 1);
            }
        });

        this._lastBounds = {
            hasContent,
            minX: minAllX,
            maxX: maxAllX,
            minY: minAllY,
            maxY: maxAllY,
            totalHeight: Math.max(1, highestActiveFloor) * floorStep
        };

        // Szintek feldolgozása (valódi zárt poligon-födém vagy kézzel rajzolt Talaj / Födém lapok)
        floorsToRender.forEach(({ fp, idx }) => {
            if (!fp) return;

            const floorElevation = idx * floorStep + slabThickness;
            const isCurrentActiveFloor = (this.cameraMode === 'walk')
                ? true
                : (showAllFloors3D ? idx === currentFloor : true);

            // Kézi padló-hozzáadások (+) és kivágások (-) gyűjtése
            const addedSlabs = [];
            const manualCutouts = [];
            if (Array.isArray(fp.furnitures)) {
                fp.furnitures.forEach((f, fIdx) => {
                    if (!f) return;
                    if (f.type === 'floor_slab') addedSlabs.push({ item: f, index: fIdx });
                    else if (f.type === 'floor_cutout') manualCutouts.push({ item: f, index: fIdx });
                });
            }

            const bottomSlabMat = (idx > 0 && this.cameraMode === 'walk')
                ? this.materials.ceilingSlab
                : (idx === 0 ? this.materials.basePlate : this.materials.floorSlab);
            const sideSlabMat = idx === 0 ? this.materials.basePlate : this.materials.floorSlab;

            const tileSizes = {
                parquet: 90, herringbone: 85, tile: 80, checker: 80,
                marble: 110, concrete: 110, paving: 75, grass: 95,
                soil: 85, gravel: 75, sand: 90, water: 100
            };

            const applyManualCutouts = (polys) => {
                let res = polys;
                for (let ci = 0; ci < manualCutouts.length; ci++) {
                    res = this.subtractOBBFromConvexPolys(res, manualCutouts[ci].item);
                }
                return res;
            };

            // Automatikus alap-födém a zárt falpoligonokból
            if (floorHasContent(fp)) {
                const prevFp = idx > 0 ? getFloorData(idx - 1) : null;
                let { roomPolys, wallFootPolys } = this.collectFloorPolygonsFromWalls(fp);

                // Belső séta módban az alsó szint zárt szobái fölé is kerül plafon
                if (idx > 0 && this.cameraMode === 'walk' && prevFp && floorHasContent(prevFp)) {
                    const prevData = this.collectFloorPolygonsFromWalls(prevFp);
                    if (prevData.roomPolys.length > 0) {
                        let prevCeilingPolys = this.applyStairCutoutsToPolys(prevData.roomPolys, prevFp, hPx, slabThickness);
                        prevCeilingPolys = applyManualCutouts(prevCeilingPolys);
                        this.buildConvexPolysSlabMesh(
                            this.buildingGroup,
                            prevCeilingPolys,
                            floorElevation - slabThickness - 0.25,
                            Math.max(1, slabThickness - 0.5),
                            this.materials.floorSlab,
                            this.materials.ceilingSlab,
                            this.materials.floorSlab,
                            90,
                            true
                        );
                    }
                }

                // Lépcsőház-nyílások fejtér-tudatos kivágása + manuális födémkivágások (-) levonása
                if (idx > 0 && prevFp) {
                    roomPolys = this.applyStairCutoutsToPolys(roomPolys, prevFp, hPx, slabThickness);
                    wallFootPolys = this.applyStairCutoutsToPolys(wallFootPolys, prevFp, hPx, slabThickness);
                }
                if (manualCutouts.length > 0) {
                    roomPolys = applyManualCutouts(roomPolys);
                    wallFootPolys = applyManualCutouts(wallFootPolys);
                }
                // Kézi padlólapok kivágása az alap födémből az átfedés elkerülésére
                if (addedSlabs.length > 0 && roomPolys.length > 0) {
                    for (let si = 0; si < addedSlabs.length; si++) {
                        roomPolys = this.subtractOBBFromConvexPolys(roomPolys, addedSlabs[si].item);
                    }
                }

                const topSlabMat = (idx === 0) ? this.materials.basePlate : this.materials.floorSlab;
                const slabCastsShadow = (idx > 0);
                if (roomPolys.length > 0) {
                    this.buildConvexPolysSlabMesh(
                        this.buildingGroup,
                        roomPolys,
                        floorElevation - slabThickness,
                        slabThickness,
                        topSlabMat,
                        bottomSlabMat,
                        sideSlabMat,
                        90,
                        slabCastsShadow
                    );
                }

                // Falak alatti perem-támasz (enyhén behúzva a padlólapok alá)
                if (wallFootPolys.length > 0) {
                    const wallTrim = (roomPolys.length > 0 || addedSlabs.length > 0) ? 0.5 : 0;
                    this.buildConvexPolysSlabMesh(
                        this.buildingGroup,
                        wallFootPolys,
                        floorElevation - slabThickness + wallTrim * 0.5,
                        Math.max(0.5, slabThickness - wallTrim),
                        sideSlabMat,
                        bottomSlabMat,
                        sideSlabMat,
                        90,
                        slabCastsShadow
                    );
                }
            }

            // Hozzáadott manuális padlólapok (+) építése (egymást is kivágják átfedésnél)
            addedSlabs.forEach(({ item: f, index: fIdx }, mIdx) => {
                let slabPolys = [this.getOBBWorldPoly(f)];
                if (manualCutouts.length > 0) {
                    slabPolys = applyManualCutouts(slabPolys);
                }
                for (let k = mIdx + 1; k < addedSlabs.length; k++) {
                    if (slabPolys.length === 0) break;
                    slabPolys = this.subtractOBBFromConvexPolys(slabPolys, addedSlabs[k].item);
                }
                const pat = (typeof getGroundZonePattern === 'function')
                    ? getGroundZonePattern(f)
                    : 'smooth';
                const tileSz = tileSizes[pat] || 90;
                const topMat = (pat && pat !== 'smooth')
                    ? this.createTiledFloorMaterial(pat, tileSz, tileSz)
                    : (idx === 0 ? this.materials.basePlate : this.materials.floorSlab);

                if (slabPolys.length > 0) {
                    this.buildConvexPolysSlabMesh(
                        this.buildingGroup,
                        slabPolys,
                        floorElevation - slabThickness,
                        slabThickness,
                        topMat,
                        bottomSlabMat,
                        sideSlabMat,
                        tileSz,
                        idx > 0
                    );
                }

                const isSlabSelected = (idx === currentFloor) && (
                    (Array.isArray(selectedFurnitureIndices) && selectedFurnitureIndices.includes(fIdx)) ||
                    (selectedElement && selectedElement.type === 'furniture' && selectedElement.index === fIdx)
                );
                if (isSlabSelected) {
                    const dims = (typeof getFurnitureDimensions === 'function')
                        ? getFurnitureDimensions(f)
                        : { w: f.w || 200, h: f.h || 160 };
                    const selGroup = new THREE.Group();
                    selGroup.position.set(f.x - this.WORLD_ORIGIN_X, floorElevation - slabThickness, f.y - this.WORLD_ORIGIN_Y);
                    selGroup.rotation.y = -(f.angle || 0);
                    const tmpBox = new THREE.BoxGeometry(Math.max(4, dims.w) + 2, slabThickness + 1.5, Math.max(4, dims.h) + 2);
                    const selGeo = new THREE.EdgesGeometry(tmpBox);
                    tmpBox.dispose();
                    const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
                    selLines.position.set(0, slabThickness / 2, 0);
                    selGroup.add(selLines);
                    this.buildingGroup.add(selGroup);
                }
            });

            // Kijelölt kivágás (-) 3D keretjelzése
            manualCutouts.forEach(({ item: f, index: fIdx }) => {
                const isCutSelected = (idx === currentFloor) && (
                    (Array.isArray(selectedFurnitureIndices) && selectedFurnitureIndices.includes(fIdx)) ||
                    (selectedElement && selectedElement.type === 'furniture' && selectedElement.index === fIdx)
                );
                if (!isCutSelected) return;
                const dims = (typeof getFurnitureDimensions === 'function')
                    ? getFurnitureDimensions(f)
                    : { w: f.w || 100, h: f.h || 140 };
                const selGroup = new THREE.Group();
                selGroup.position.set(f.x - this.WORLD_ORIGIN_X, floorElevation - slabThickness, f.y - this.WORLD_ORIGIN_Y);
                selGroup.rotation.y = -(f.angle || 0);
                const tmpBox = new THREE.BoxGeometry(Math.max(4, dims.w), slabThickness + 2, Math.max(4, dims.h));
                const selGeo = new THREE.EdgesGeometry(tmpBox);
                tmpBox.dispose();
                const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
                selLines.position.set(0, slabThickness / 2, 0);
                selGroup.add(selLines);
                this.buildingGroup.add(selGroup);
            });

            // Csomóponti illesztőhengerek (résmentes sarkok, a fal színével/textúrájával)
            if (fp.walls && fp.nodes) {
                const nodeMaxThickness = new Array(fp.nodes.length).fill(0);
                const nodeStyle = new Array(fp.nodes.length).fill(null);
                fp.walls.forEach(w => {
                    const t = w.thickness || 20;
                    const sA = (typeof getWallSideStyle === 'function') ? getWallSideStyle(w, 'A') : { color: w.color, texture: w.texture };
                    const sB = (typeof getWallSideStyle === 'function') ? getWallSideStyle(w, 'B') : { color: w.color, texture: w.texture };
                    const sameSides = (sA.color === sB.color && sA.texture === sB.texture);
                    const cornerStyle = sameSides ? sA : { color: '#f8f9fa', texture: 'smooth' };
                    if (w.startNode < nodeMaxThickness.length && t >= nodeMaxThickness[w.startNode]) {
                        nodeMaxThickness[w.startNode] = t;
                        nodeStyle[w.startNode] = cornerStyle;
                    }
                    if (w.endNode < nodeMaxThickness.length && t >= nodeMaxThickness[w.endNode]) {
                        nodeMaxThickness[w.endNode] = t;
                        nodeStyle[w.endNode] = cornerStyle;
                    }
                });

                fp.nodes.forEach((node, nIdx) => {
                    const maxT = nodeMaxThickness[nIdx];
                    if (maxT > 0) {
                        // Finoman behúzva sugárban és magasságban, hogy a falélekkel ne villogjon
                        const radius = Math.max(1, maxT / 2 - 0.08);
                        const st = nodeStyle[nIdx] || {};
                        const nMat = this.getWallMaterial(st.color, st.texture, isCurrentActiveFloor, false);
                        this.addCylBottom(
                            this.buildingGroup,
                            radius,
                            radius,
                            Math.max(1, hPx - 0.2),
                            20,
                            nMat,
                            node.x - this.WORLD_ORIGIN_X,
                            floorElevation + 0.1,
                            node.y - this.WORLD_ORIGIN_Y,
                            true,
                            true
                        );
                    }
                });

                // Falak felhúzása ajtó- és ablakkivágásokkal + 3D nyílászárókkal
                fp.walls.forEach((wall, wIdx) => {
                    this.buildWallWithOpenings(fp, wall, wIdx, floorElevation, hPx, isCurrentActiveFloor);
                });
            }

            // 3D bútorok elhelyezése (födém-módosítók nélkül)
            if (fp.furnitures && fp.furnitures.length > 0) {
                let zoneOrder = 0;
                fp.furnitures.forEach((f, fIdx) => {
                    if (!f || f.type === 'floor_slab' || f.type === 'floor_cutout') return;
                    const isFurnSelected = (idx === currentFloor) && (
                        (Array.isArray(selectedFurnitureIndices) && selectedFurnitureIndices.includes(fIdx)) ||
                        (selectedElement && selectedElement.type === 'furniture' && selectedElement.index === fIdx)
                    );
                    const meta = (typeof FURNITURE_CATALOG !== 'undefined' && FURNITURE_CATALOG[f.type]) || {};
                    const itemElev = (idx === 0 && meta.category === 'outdoor')
                        ? 0
                        : floorElevation;
                    const zIdx = meta.isGroundZone ? zoneOrder++ : 0;
                    this.createFurniture3D(f, itemElev, isFurnSelected, fp, floorStep, zIdx);
                });
            }
        });

        // Napfény árnyék-kamerájának igazítása az épület méretéhez
        if (this.dirLight && this._lastBounds && this._lastBounds.hasContent) {
            const b = this._lastBounds;
            const cx = (b.minX + b.maxX) / 2 - this.WORLD_ORIGIN_X;
            const cz = (b.minY + b.maxY) / 2 - this.WORLD_ORIGIN_Y;
            const span = Math.max(b.maxX - b.minX, b.maxY - b.minY, b.totalHeight || 300);
            const halfExt = Math.max(700, span * 0.78);
            const cam = this.dirLight.shadow && this.dirLight.shadow.camera;
            if (cam) {
                cam.left = -halfExt;
                cam.right = halfExt;
                cam.top = halfExt;
                cam.bottom = -halfExt;
                cam.near = 50;
                cam.far = Math.max(3200, halfExt * 4);
                cam.updateProjectionMatrix();
            }
            const sunDist = Math.max(950, halfExt * 1.15);
            this.dirLight.position.set(cx + sunDist * 0.55, sunDist, cz + sunDist * 0.65);
            if (this.dirLight.target) {
                this.dirLight.target.position.set(cx, 0, cz);
                this.dirLight.target.updateMatrixWorld();
            }
        }

        // Többszintes séta mód ütközéshálójának és lépcsőzónáinak frissítése
        this.buildAllWalkNavigationData(floorsToRender, floorStep);
        if (this.cameraMode === 'walk' && this.camera) {
            const floorChanged = (this._lastFloorRendered !== currentFloor);
            if (floorChanged) {
                this.resetWalkPosition(true);
            } else {
                const footY = this.walkState.currentFootY || (this.walkState.currentWalkFloor * floorStep + this.SLAB_THICKNESS);
                this.camera.position.y = footY + this.getWalkEyeHeight();
            }
        }
        this._lastFloorRendered = currentFloor;

        // Első megnyitáskor automatikusan az épületre fókuszálunk
        if (this.needsInitialFocus) {
            if (this.cameraMode === 'walk') {
                this.resetWalkPosition(true);
            } else {
                this.focusOnBuilding(true);
            }
            this.needsInitialFocus = false;
        }

        if (this.renderer && this.scene && this.camera) {
            if (this.renderer.shadowMap) this.renderer.shadowMap.needsUpdate = true;
            this.renderer.render(this.scene, this.camera);
        }
    },

    // Zárt helyiség- és faltámasz-poligonok összegyűjtése a 3D födémhez
    collectFloorPolygonsFromWalls(fp) {
        const roomPolys = [];
        const wallFootPolys = [];
        if (!fp || !Array.isArray(fp.nodes) || !Array.isArray(fp.walls) || fp.walls.length === 0) {
            return { roomPolys, wallFootPolys };
        }

        if (typeof getEnclosedWallPolygons === 'function') {
            const rooms = getEnclosedWallPolygons(fp.nodes, fp.walls);
            rooms.forEach(r => {
                const tris = this.triangulateSimplePoly2D(r.poly);
                for (let i = 0; i < tris.length; i++) roomPolys.push(tris[i]);
            });
        }

        // Minden fal alá fél-falvastagságnyi támasz (így a külső falak nem lógnak le a födém széléről)
        fp.walls.forEach(w => {
            if (!w) return;
            const n1 = fp.nodes[w.startNode];
            const n2 = fp.nodes[w.endNode];
            if (!n1 || !n2) return;
            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const len = Math.hypot(dx, dy);
            if (len < 1) return;
            const ux = dx / len, uy = dy / len;
            const nx = -uy, ny = ux;
            const ht = (w.thickness || 20) * 0.5 + 0.5;
            const ax = n1.x - ux * ht, ay = n1.y - uy * ht;
            const bx = n2.x + ux * ht, by = n2.y + uy * ht;
            wallFootPolys.push([
                { x: ax - nx * ht, y: ay - ny * ht },
                { x: bx - nx * ht, y: by - ny * ht },
                { x: bx + nx * ht, y: by + ny * ht },
                { x: ax + nx * ht, y: ay + ny * ht }
            ]);
        });

        return { roomPolys, wallFootPolys };
    },

    // Lépcsőház-nyílás kivágása a közös 2D/3D számítással
    applyStairCutoutsToPolys(polys, prevFp, hPx, slabThickness) {
        if (typeof applyStairCutouts2D === 'function') {
            return applyStairCutouts2D(polys, prevFp, hPx, slabThickness);
        }
        return polys || [];
    },

    // Animációs ciklus (3D és osztott nézetben aktív)
    animate() {
        this.animationFrameId = requestAnimationFrame(() => this.animate());
        const now = performance.now();
        const dt = Math.min(0.1, Math.max(0.001, (now - (this.walkState.lastFrameTime || now)) / 1000));
        this.walkState.lastFrameTime = now;

        if (viewMode !== '3d' && viewMode !== 'split') return;

        if (this.cameraMode === 'walk') {
            this.updateWalkCamera(dt);
        } else if (this.controls) {
            this.controls.update();
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
});
