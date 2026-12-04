// 3D falak, nyílászárók, kivágások és geometriai segédfüggvények
Object.assign(Viewer3D, {
    // Memóriabiztos takarítás és throttle-ölt újraépítés
    disposeObject3D(obj) {
        if (!obj) return;
        if (obj.children) {
            while (obj.children.length > 0) {
                const child = obj.children[0];
                this.disposeObject3D(child);
                obj.remove(child);
            }
        }
        if (obj.geometry) {
            obj.geometry.dispose();
        }
        if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
                if (m && !(m.userData && m.userData.shared)) {
                    if (m.map && m.userData && m.userData.disposeMap && typeof m.map.dispose === 'function') {
                        m.map.dispose();
                    }
                    m.dispose();
                }
            });
        }
    },

    scheduleRebuild() {
        if (this._rebuildPending) return;
        this._rebuildPending = true;
        requestAnimationFrame(() => {
            this._rebuildPending = false;
            if (viewMode === '3d' || viewMode === 'split') {
                this.rebuild3DScene();
            }
        });
    },

    // Geometriai segédfüggvények
    addBoxBottom(parent, w, h, d, material, x = 0, bottomY = 0, z = 0, castShadow = true, receiveShadow = true) {
        if (w <= 0.05 || h <= 0.05 || d <= 0.05) return null;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x, bottomY + h / 2, z);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        parent.add(mesh);
        return mesh;
    },

    addCylBottom(parent, rTop, rBot, h, segs, material, x = 0, bottomY = 0, z = 0, castShadow = true, receiveShadow = true) {
        if (h <= 0.05) return null;
        const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x, bottomY + h / 2, z);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        parent.add(mesh);
        return mesh;
    },

    // 1D függőleges intervallum kivonása (Boolean különbség fal-kivágásokhoz)
    subtractVerticalInterval(intervals, cutBot, cutTop) {
        const result = [];
        for (let i = 0; i < intervals.length; i++) {
            const [a, b] = intervals[i];
            if (cutTop <= a || cutBot >= b) {
                result.push([a, b]);
            } else {
                if (cutBot > a + 0.4) result.push([a, cutBot]);
                if (cutTop < b - 0.4) result.push([cutTop, b]);
            }
        }
        return result;
    },

    // 2D téglalap-kivonás (födémlemezből lépcsőház-nyílások pontos kivágásához)
    subtractRects2D(rects, hole) {
        const result = [];
        for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            if (hole.x1 <= r.x0 + 0.5 || hole.x0 >= r.x1 - 0.5 ||
                hole.y1 <= r.y0 + 0.5 || hole.y0 >= r.y1 - 0.5) {
                result.push(r);
                continue;
            }
            const ix0 = Math.max(r.x0, hole.x0);
            const ix1 = Math.min(r.x1, hole.x1);
            const iy0 = Math.max(r.y0, hole.y0);
            const iy1 = Math.min(r.y1, hole.y1);

            if (ix0 - r.x0 > 1) result.push({ x0: r.x0, x1: ix0, y0: r.y0, y1: r.y1 });
            if (r.x1 - ix1 > 1) result.push({ x0: ix1, x1: r.x1, y0: r.y0, y1: r.y1 });
            if (iy0 - r.y0 > 1) result.push({ x0: ix0, x1: ix1, y0: r.y0, y1: iy0 });
            if (r.y1 - iy1 > 1) result.push({ x0: ix0, x1: ix1, y0: iy1, y1: r.y1 });
        }
        return result;
    },

    // Ellenőrzi, hogy egy pultra helyezhető elem (csap / főzőlap) egy konyhapult felett van-e
    findSupportingCountertop(item, fp) {
        if (!item || !fp || !Array.isArray(fp.furnitures)) return null;
        for (let i = 0; i < fp.furnitures.length; i++) {
            const c = fp.furnitures[i];
            if (!c || c.type !== 'kitchen_counter') continue;
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(c)
                : { w: c.w || 100, h: c.h || 30 };
            const dx = item.x - c.x;
            const dy = item.y - c.y;
            const ang = -(c.angle || 0);
            const lx = dx * Math.cos(ang) - dy * Math.sin(ang);
            const ly = dx * Math.sin(ang) + dy * Math.cos(ang);
            if (Math.abs(lx) <= dims.w / 2 + 6 && Math.abs(ly) <= dims.h / 2 + 6) {
                return c;
            }
        }
        return null;
    },

    // 3D ablak és ajtó parametrikus modellek
    createWindow3D(w, winH, wallT, isSelected) {
        const group = new THREE.Group();
        const frameMat = isSelected ? this.materials.windowFrameSelected : this.materials.windowFrame;
        const frameThick = Math.min(4.2, w * 0.14, winH * 0.14);
        const frameDepth = wallT + 2.6;

        // Külső ablaktok (alsó, felső, bal, jobb keretlécek)
        this.addBoxBottom(group, w, frameThick, frameDepth, frameMat, 0, 0, 0, true, true);
        this.addBoxBottom(group, w, frameThick, frameDepth, frameMat, 0, winH - frameThick, 0, true, true);
        const innerH = Math.max(2, winH - 2 * frameThick);
        this.addBoxBottom(group, frameThick, innerH, frameDepth, frameMat, -w / 2 + frameThick / 2, frameThick, 0, true, true);
        this.addBoxBottom(group, frameThick, innerH, frameDepth, frameMat, w / 2 - frameThick / 2, frameThick, 0, true, true);

        // Belső-külső ablakpárkány
        const sillH = 3.2;
        this.addBoxBottom(group, w + 6, sillH, wallT + 8, this.materials.windowSill, 0, -sillH * 0.55, 0, true, true);

        // Osztóbordák (mullions) az ablak szélességétől függően
        const innerW = Math.max(2, w - 2 * frameThick);
        const mullionW = 2.6;
        const mullionD = Math.max(4, wallT * 0.45);
        if (w >= 105) {
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, -innerW / 6, frameThick, 0, true, false);
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, innerW / 6, frameThick, 0, true, false);
        } else if (w >= 46) {
            this.addBoxBottom(group, mullionW, innerH, mullionD, frameMat, 0, frameThick, 0, true, false);
        }

        // Átlátszó üvegtábla (nem vet sötét árnyékot, hogy bejöjjön a fény)
        const glassGeo = new THREE.PlaneGeometry(innerW, innerH);
        const glassMesh = new THREE.Mesh(glassGeo, this.materials.windowGlass);
        glassMesh.position.set(0, frameThick + innerH / 2, 0);
        glassMesh.castShadow = false;
        glassMesh.receiveShadow = false;
        group.add(glassMesh);

        // Kijelölés kontúr
        if (isSelected) {
            const tmpBox = new THREE.BoxGeometry(w + 2, winH + 2, frameDepth + 2);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
            selLines.position.set(0, winH / 2, 0);
            group.add(selLines);
        }

        return group;
    },

    createDoor3D(w, doorH, wallT, doorRotation, isSelected) {
        const group = new THREE.Group();
        const frameThick = Math.min(3.8, w * 0.12);
        const frameDepth = wallT + 3.2;
        const innerW = Math.max(8, w - 2 * frameThick);
        const innerH = Math.max(15, doorH - frameThick);

        // Ajtótok (bal, jobb, felső) és küszöb
        this.addBoxBottom(group, frameThick, doorH, frameDepth, this.materials.doorFrame, -w / 2 + frameThick / 2, 0, 0, true, true);
        this.addBoxBottom(group, frameThick, doorH, frameDepth, this.materials.doorFrame, w / 2 - frameThick / 2, 0, 0, true, true);
        this.addBoxBottom(group, w + 2, frameThick, frameDepth, this.materials.doorFrame, 0, doorH - frameThick, 0, true, true);
        this.addBoxBottom(group, innerW, 1.2, wallT + 2, this.materials.doorThreshold, 0, 0, 0, false, true);

        // Nyitásirány 100%-ban megegyezik a 2D drawDoor logikával (doorRotation: 0..3)
        const rot = doorRotation || 0;
        const isFlipped = (rot === 1 || rot === 3);
        const isMirrored = (rot === 2 || rot === 3);

        const swingContainer = new THREE.Group();
        if (isFlipped) {
            swingContainer.rotation.y = Math.PI;
        }
        group.add(swingContainer);

        const leafThickness = 3.2;
        const hingeZ = -wallT / 2 + leafThickness / 2;
        const hingeX = isMirrored ? (innerW / 2) : (-innerW / 2);
        const dirSign = isMirrored ? -1 : 1; // Ajtólap iránya a zsanértól zárt állapotban

        const hingePivot = new THREE.Group();
        hingePivot.position.set(hingeX, 0, hingeZ);
        // Nyitott szög (~48°), hogy látszódjon a nyitásirány és be is lehessen látni a helyiségbe
        hingePivot.rotation.y = dirSign * (Math.PI * 0.27);
        swingContainer.add(hingePivot);

        // Ajtólap fő test
        const leafMat = isSelected ? this.materials.windowFrameSelected : this.materials.doorLeaf;
        const leafCenterX = dirSign * (innerW / 2);
        this.addBoxBottom(hingePivot, innerW, innerH - 0.8, leafThickness, leafMat, leafCenterX, 0.8, 0, true, true);

        // Dekoratív kazettás betétek az ajtólap két oldalán
        const insetW = innerW * 0.64;
        const lowerPanelH = innerH * 0.32;
        const upperPanelH = innerH * 0.36;
        if (insetW > 6) {
            this.addBoxBottom(hingePivot, insetW, lowerPanelH, leafThickness + 0.8, this.materials.doorPanel, leafCenterX, innerH * 0.1, 0, false, true);
            this.addBoxBottom(hingePivot, insetW, upperPanelH, leafThickness + 0.8, this.materials.doorPanel, leafCenterX, innerH * 0.5, 0, false, true);
        }

        // Kilincs mindkét oldalon (szabvány ~105 cm = 52 px magasságban)
        const handleX = dirSign * (innerW - 6.5);
        const handleY = Math.min(52, innerH * 0.48);
        [-1, 1].forEach(side => {
            const zPlate = side * (leafThickness / 2 + 0.4);
            // Kilincs rozetta
            this.addBoxBottom(hingePivot, 2.4, 7, 0.8, this.materials.doorHandle, handleX, handleY - 3.5, zPlate, false, false);
            // Kilincs nyak
            this.addBoxBottom(hingePivot, 1.4, 1.4, 3.2, this.materials.doorHandle, handleX, handleY - 0.7, side * (leafThickness / 2 + 2.0), false, false);
            // Kilincs fogantyú (befelé mutat)
            this.addBoxBottom(hingePivot, 6.5, 1.3, 1.3, this.materials.doorHandle, handleX - dirSign * 2.5, handleY - 0.65, side * (leafThickness / 2 + 3.4), false, false);
        });

        // Kijelölés kontúr
        if (isSelected) {
            const tmpBox = new THREE.BoxGeometry(w + 3, doorH + 2, frameDepth + 3);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, this.materials.selectionHighlight);
            selLines.position.set(0, doorH / 2, 0);
            group.add(selLines);
        }

        return group;
    },

    // Fal felhúzása valós idejű nyílászáró-kivágásokkal
    buildWallWithOpenings(fp, wall, wallIndex, floorElevation, hPx, isCurrentActiveFloor) {
        const n1 = fp.nodes[wall.startNode];
        const n2 = fp.nodes[wall.endNode];
        if (!n1 || !n2) return;

        const dx = n2.x - n1.x;
        const dy = n2.y - n1.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        if (length < 1) return;

        const thickness = wall.thickness || 20;
        const midX = (n1.x + n2.x) / 2 - this.WORLD_ORIGIN_X;
        const midZ = (n1.y + n2.y) / 2 - this.WORLD_ORIGIN_Y;
        const angle = Math.atan2(dy, dx);

        const multiWallSelected = Array.isArray(selectedWallIndices) && selectedWallIndices.includes(wallIndex);
        const isWallSelected = isCurrentActiveFloor && (
            multiWallSelected ||
            (selectedElement && selectedElement.type === 'wall' && selectedElement.index === wallIndex)
        );

        // Fal két oldalának független színe és textúrája (BoxGeometry face 4 = +Z = A oldal, face 5 = -Z = B oldal)
        const styleA = (typeof getWallSideStyle === 'function')
            ? getWallSideStyle(wall, 'A')
            : { color: wall.color || '#f8f9fa', texture: wall.texture || 'smooth' };
        const styleB = (typeof getWallSideStyle === 'function')
            ? getWallSideStyle(wall, 'B')
            : { color: wall.color || '#f8f9fa', texture: wall.texture || 'smooth' };

        const matA = this.getWallMaterial(styleA.color, styleA.texture, isCurrentActiveFloor, false);
        const matB = this.getWallMaterial(styleB.color, styleB.texture, isCurrentActiveFloor, false);
        const matCap = isCurrentActiveFloor ? this.materials.wallActive : this.materials.wallInactive;
        const wallMat = (matA === matB) ? matA : [matCap, matCap, matCap, matCap, matA, matB];

        const wallGroup = new THREE.Group();
        wallGroup.position.set(midX, floorElevation, midZ);
        wallGroup.rotation.y = -angle;

        // Szabványos nyílásmagasságok (1 px = 2 cm; ajtó: 210 cm, ablak: 90..210 cm)
        const doorTopY = Math.max(18, Math.min(105, hPx * 0.84));
        const winSillY = Math.min(45, hPx * 0.30);
        const winHeadY = Math.max(winSillY + 12, Math.min(105, hPx * 0.84));
        const endMargin = Math.min(thickness * 0.5, length * 0.08);

        const openings = [];

        // Ablakok összegyűjtése ehhez a falhoz
        if (fp.windows) {
            fp.windows.forEach((win, winIdx) => {
                if (win.wallIndex !== wallIndex) return;
                const rawW = win.length || 60;
                const centerS = (win.position !== undefined ? win.position : 0.5) * length;
                const xStart = Math.max(endMargin, centerS - rawW / 2);
                const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                if (xEnd - xStart < 4) return;
                openings.push({
                    kind: 'window',
                    index: winIdx,
                    data: win,
                    xStart,
                    xEnd,
                    centerS: (xStart + xEnd) / 2,
                    width: xEnd - xStart,
                    yBot: winSillY,
                    yTop: winHeadY
                });
            });
        }

        // Ajtók összegyűjtése ehhez a falhoz
        if (fp.doors) {
            fp.doors.forEach((door, doorIdx) => {
                if (door.wallIndex !== wallIndex) return;
                const rawW = door.length || 50;
                const centerS = (door.position !== undefined ? door.position : 0.5) * length;
                const xStart = Math.max(endMargin, centerS - rawW / 2);
                const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                if (xEnd - xStart < 4) return;
                openings.push({
                    kind: 'door',
                    index: doorIdx,
                    data: door,
                    xStart,
                    xEnd,
                    centerS: (xStart + xEnd) / 2,
                    width: xEnd - xStart,
                    yBot: 0,
                    yTop: doorTopY
                });
            });
        }

        // Vízszintes felosztási pontok gyűjtése és rendezése (1D Sweep CSG)
        const rawSplits = [0, length];
        openings.forEach(op => {
            rawSplits.push(op.xStart, op.xEnd);
        });
        rawSplits.sort((a, b) => a - b);

        const splits = [];
        rawSplits.forEach(x => {
            if (splits.length === 0 || x - splits[splits.length - 1] > 0.5) {
                splits.push(x);
            }
        });

        const bottomEdgeRuns = [];

        // Tömör falszakaszok, parapetek és szemöldökgerendák generálása
        for (let i = 0; i < splits.length - 1; i++) {
            const x0 = splits[i];
            const x1 = splits[i + 1];
            const stripW = x1 - x0;
            if (stripW < 0.5) continue;

            const stripMid = (x0 + x1) / 2;
            let solidYIntervals = [[0, hPx]];

            openings.forEach(op => {
                if (op.xStart <= stripMid && op.xEnd >= stripMid) {
                    solidYIntervals = this.subtractVerticalInterval(solidYIntervals, op.yBot, op.yTop);
                }
            });

            let touchesFloor = false;
            solidYIntervals.forEach(([y0, y1]) => {
                const segH = y1 - y0;
                if (segH < 0.5) return;
                if (y0 <= 0.5) touchesFloor = true;

                this.addBoxBottom(
                    wallGroup,
                    stripW,
                    segH,
                    thickness,
                    wallMat,
                    stripMid - length / 2,
                    y0,
                    0,
                    true,
                    true
                );
            });

            if (touchesFloor) {
                if (bottomEdgeRuns.length > 0 && Math.abs(bottomEdgeRuns[bottomEdgeRuns.length - 1][1] - x0) < 0.6) {
                    bottomEdgeRuns[bottomEdgeRuns.length - 1][1] = x1;
                } else {
                    bottomEdgeRuns.push([x0, x1]);
                }
            }
        }

        // Tiszta külső CAD kontúrvonalak (belső szegmens-varratok nélkül)
        const halfL = length / 2;
        const halfT = thickness / 2;
        const edgeCoords = [];
        const pushSeg = (ax, ay, az, bx, by, bz) => {
            edgeCoords.push(ax, ay, az, bx, by, bz);
        };

        // Felső élek és végzárók
        pushSeg(-halfL, hPx, -halfT, halfL, hPx, -halfT);
        pushSeg(-halfL, hPx, halfT, halfL, hPx, halfT);
        pushSeg(-halfL, hPx, -halfT, -halfL, hPx, halfT);
        pushSeg(halfL, hPx, -halfT, halfL, hPx, halfT);

        // Függőleges végélek
        pushSeg(-halfL, 0, -halfT, -halfL, hPx, -halfT);
        pushSeg(-halfL, 0, halfT, -halfL, hPx, halfT);
        pushSeg(halfL, 0, -halfT, halfL, hPx, -halfT);
        pushSeg(halfL, 0, halfT, halfL, hPx, halfT);

        // Alsó élek (csak ott, ahol nincs ajtónyílás)
        bottomEdgeRuns.forEach(([rx0, rx1]) => {
            pushSeg(rx0 - halfL, 0, -halfT, rx1 - halfL, 0, -halfT);
            pushSeg(rx0 - halfL, 0, halfT, rx1 - halfL, 0, halfT);
        });

        const outlineGeo = new THREE.BufferGeometry();
        outlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeCoords, 3));
        const outlineMat = isWallSelected ? this.materials.wallEdgeSelected : this.materials.wallEdge;
        wallGroup.add(new THREE.LineSegments(outlineGeo, outlineMat));

        // 3D Ablak és Ajtó modellek beillesztése a kivágott nyílásokba
        openings.forEach(op => {
            const isOpSelected = isCurrentActiveFloor &&
                selectedElement &&
                selectedElement.type === op.kind &&
                selectedElement.index === op.index;

            if (op.kind === 'window') {
                const winMesh = this.createWindow3D(op.width, op.yTop - op.yBot, thickness, isOpSelected);
                winMesh.position.set(op.centerS - halfL, op.yBot, 0);
                wallGroup.add(winMesh);
            } else if (op.kind === 'door') {
                const doorMesh = this.createDoor3D(
                    op.width,
                    op.yTop,
                    thickness,
                    op.data.doorRotation || 0,
                    isOpSelected
                );
                doorMesh.position.set(op.centerS - halfL, 0, 0);
                wallGroup.add(doorMesh);
            }
        });

        this.buildingGroup.add(wallGroup);
    }
});
