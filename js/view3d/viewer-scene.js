// Teljes 3D színtér újraépítése, födém-kivágások és animációs ciklus
Object.assign(Viewer3D, {
    // Teljes 3D színtér újraépítése (falak + nyílászárók + bútorok + szintek)
    rebuild3DScene() {
        if (!this.isInitialized) this.init();
        if (!this.buildingGroup) return;

        // Teljes törlés
        this.disposeObject3D(this.buildingGroup);

        // Aktuális szint szinkronizálása a floorPlans tömbbe
        floorPlans[currentFloor] = {
            nodes: JSON.parse(JSON.stringify(nodes)),
            walls: JSON.parse(JSON.stringify(walls)),
            windows: JSON.parse(JSON.stringify(windows)),
            doors: JSON.parse(JSON.stringify(doors)),
            furnitures: JSON.parse(JSON.stringify(furnitures)),
            historyStack: [...historyStack]
        };

        const hPx = wallHeight || 135;
        const slabThickness = this.SLAB_THICKNESS;
        const floorStep = hPx + slabThickness;

        // Belső séta (walk) módban az ÖSSZES tartalommal rendelkező szintet rendereljük,
        // hogy látszódjon a plafon (ha van fentebbi szint) és fel lehessen menni a lépcsőn
        // Külső (orbit) nézetben a kiválasztott szint feletti emeletek rejtve maradnak.
        const floorHasContent = (fp) => !!(fp && ((fp.walls && fp.walls.length > 0) || (fp.furnitures && fp.furnitures.length > 0)));
        let floorsToRender;
        if (this.cameraMode === 'walk') {
            let maxPopulated = currentFloor || 0;
            floorPlans.forEach((fp, i) => {
                if (floorHasContent(fp)) maxPopulated = Math.max(maxPopulated, i);
            });
            floorsToRender = floorPlans
                .slice(0, maxPopulated + 1)
                .map((fp, idx) => ({ fp, idx }));
        } else {
            floorsToRender = showAllFloors3D
                ? floorPlans
                    .slice(0, currentFloor + 1)
                    .map((fp, idx) => ({ fp, idx }))
                : [{ fp: floorPlans[currentFloor], idx: 0 }];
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

        // Alaplemez a teljes terv alatt (stabil világkoordinátákon, így szerkesztéskor nem ugrik a modell)
        const plateCenterX = hasContent ? ((minAllX + maxAllX) / 2 - this.WORLD_ORIGIN_X) : 0;
        const plateCenterZ = hasContent ? ((minAllY + maxAllY) / 2 - this.WORLD_ORIGIN_Y) : 0;
        const plateW = hasContent ? Math.max(600, (maxAllX - minAllX) + 180) : 1000;
        const plateD = hasContent ? Math.max(500, (maxAllY - minAllY) + 180) : 700;

        const baseFloorPattern = (floorPlans[0] && floorPlans[0].floorPattern) || 'smooth';
        let basePlateMat = this.materials.basePlate;
        if (baseFloorPattern && baseFloorPattern !== 'smooth') {
            const topMat = this.createTiledFloorMaterial(baseFloorPattern, plateW, plateD);
            basePlateMat = [
                this.materials.basePlate, this.materials.basePlate,
                topMat, this.materials.basePlate,
                this.materials.basePlate, this.materials.basePlate
            ];
        }

        this.addBoxBottom(
            this.buildingGroup,
            plateW,
            slabThickness,
            plateD,
            basePlateMat,
            plateCenterX,
            0,
            plateCenterZ,
            false,
            true
        );

        // Szintek feldolgozása
        floorsToRender.forEach(({ fp, idx }) => {
            if (!fp) return;

            const floorElevation = idx * floorStep + slabThickness;
            const isCurrentActiveFloor = (this.cameraMode === 'walk')
                ? true
                : (showAllFloors3D ? idx === currentFloor : true);

            // Emeleti födémlemez / plafon (ha van fentebbi szint tartalommal, lépcsőház-nyílások kivágásával)
            if (idx > 0 && floorHasContent(fp)) {
                let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                let maxWallT = 24;
                const prevFp = floorPlans[idx - 1];
                const collectBoundsFromFloor = (fObj) => {
                    if (!fObj) return;
                    if (fObj.nodes) {
                        fObj.nodes.forEach(n => {
                            if (n.x < minX) minX = n.x;
                            if (n.x > maxX) maxX = n.x;
                            if (n.y < minY) minY = n.y;
                            if (n.y > maxY) maxY = n.y;
                        });
                    }
                    if (fObj.walls) {
                        fObj.walls.forEach(w => {
                            const t = w.thickness || 20;
                            if (t > maxWallT) maxWallT = t;
                        });
                    }
                };
                collectBoundsFromFloor(fp);
                // Belső nézetben az alsó szint teljes alapterülete fölé húzzuk a plafont, ha van felsőbb szint
                if (this.cameraMode === 'walk') {
                    collectBoundsFromFloor(prevFp);
                }

                if (minX < maxX && minY < maxY) {
                    const pad = maxWallT / 2 + 1;
                    let slabRects = [{
                        x0: minX - pad,
                        x1: maxX + pad,
                        y0: minY - pad,
                        y1: maxY + pad
                    }];

                    // Lépcsőház-nyílások pontos, szegmensenkénti kivágása az alsó szint lépcsői felett
                    if (prevFp && Array.isArray(prevFp.furnitures)) {
                        prevFp.furnitures.forEach(f => {
                            const isStair = (typeof isStairType === 'function') ? isStairType(f && f.type) : (f && f.type === 'stairs');
                            if (!f || !isStair) return;
                            const geom = (typeof computeParametricStairGeometry === 'function')
                                ? computeParametricStairGeometry(f)
                                : null;
                            if (!geom) return;
                            const ang = f.angle || 0;
                            const cosA = Math.cos(ang);
                            const sinA = Math.sin(ang);
                            const toWorld = (lx, ly) => ({
                                x: f.x + lx * cosA - ly * sinA,
                                y: f.y + lx * sinA + ly * cosA
                            });
                            const cutPolyBox = (pts) => {
                                if (!pts || pts.length === 0) return;
                                const wPts = pts.map(p => toWorld(p.x, p.y));
                                const hole = {
                                    x0: Math.min(...wPts.map(c => c.x)) - 2,
                                    x1: Math.max(...wPts.map(c => c.x)) + 2,
                                    y0: Math.min(...wPts.map(c => c.y)) - 2,
                                    y1: Math.max(...wPts.map(c => c.y)) + 2
                                };
                                slabRects = this.subtractRects2D(slabRects, hole);
                            };

                            // Pihenők kivágása
                            geom.landings.forEach(la => cutPolyBox(la.poly));

                            // Emelkedő karok kivágása (ferde karoknál több részdobozra bontva a pontos illeszkedésért)
                            geom.flights.forEach(fl => {
                                const worldDir = ang + fl.dirAngle;
                                const isDiagonal = Math.abs(Math.sin(2 * worldDir)) > 0.12;
                                const subCount = isDiagonal ? Math.max(2, Math.min(6, Math.round(fl.length / 35))) : 1;
                                const hw = fl.width / 2;
                                for (let si = 0; si < subCount; si++) {
                                    const d0 = (si / subCount) * fl.length;
                                    const d1 = ((si + 1) / subCount) * fl.length;
                                    const ax = fl.startX + fl.ux * d0, ay = fl.startY + fl.uy * d0;
                                    const bx = fl.startX + fl.ux * d1, by = fl.startY + fl.uy * d1;
                                    cutPolyBox([
                                        { x: ax - fl.px * hw, y: ay - fl.py * hw },
                                        { x: bx - fl.px * hw, y: by - fl.py * hw },
                                        { x: bx + fl.px * hw, y: by + fl.py * hw },
                                        { x: ax + fl.px * hw, y: ay + fl.py * hw }
                                    ]);
                                }
                            });
                        });
                    }

                    const bottomMat = (this.cameraMode === 'walk') ? this.materials.ceilingSlab : this.materials.floorSlab;
                    const upperFloorPattern = (fp && fp.floorPattern) || 'smooth';
                    slabRects.forEach(r => {
                        const rw = r.x1 - r.x0;
                        const rd = r.y1 - r.y0;
                        if (rw < 1 || rd < 1) return;
                        let slabMat = bottomMat;
                        if (upperFloorPattern && upperFloorPattern !== 'smooth') {
                            const topMat = this.createTiledFloorMaterial(upperFloorPattern, rw, rd);
                            slabMat = [
                                this.materials.floorSlab, this.materials.floorSlab,
                                topMat, bottomMat,
                                this.materials.floorSlab, this.materials.floorSlab
                            ];
                        }
                        this.addBoxBottom(
                            this.buildingGroup,
                            rw,
                            slabThickness,
                            rd,
                            slabMat,
                            (r.x0 + r.x1) / 2 - this.WORLD_ORIGIN_X,
                            floorElevation - slabThickness,
                            (r.y0 + r.y1) / 2 - this.WORLD_ORIGIN_Y,
                            false,
                            true
                        );
                    });
                }
            }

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
                        const radius = maxT / 2;
                        const st = nodeStyle[nIdx] || {};
                        const nMat = this.getWallMaterial(st.color, st.texture, isCurrentActiveFloor, false);
                        this.addCylBottom(
                            this.buildingGroup,
                            radius,
                            radius,
                            hPx,
                            20,
                            nMat,
                            node.x - this.WORLD_ORIGIN_X,
                            floorElevation,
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

            // Térbeli 3D bútormodellek beillesztése a 2D szimbólumok helyére
            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach((f, fIdx) => {
                    const isFurnSelected = (idx === currentFloor) &&
                        selectedElement &&
                        selectedElement.type === 'furniture' &&
                        selectedElement.index === fIdx;
                    this.createFurniture3D(f, floorElevation, isFurnSelected, fp, floorStep);
                });
            }
        });

        // Többszintes séta mód ütközéshálójának és lépcsőzónáinak frissítése
        this.buildAllWalkNavigationData(floorsToRender, floorStep);
        if (this.cameraMode === 'walk' && this.camera) {
            const floorChanged = (this._lastFloorRendered !== currentFloor);
            if (floorChanged) {
                this.resetWalkPosition();
            } else {
                const footY = this.walkState.currentFootY || (this.walkState.currentWalkFloor * floorStep + this.SLAB_THICKNESS);
                this.camera.position.y = footY + this.getWalkEyeHeight();
            }
        }
        this._lastFloorRendered = currentFloor;

        // Első megnyitáskor automatikusan az épületre fókuszálunk
        if (this.needsInitialFocus) {
            if (this.cameraMode === 'walk') {
                this.resetWalkPosition();
            } else {
                this.focusOnBuilding(true);
            }
            this.needsInitialFocus = false;
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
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
