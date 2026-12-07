// Belső séta ütközésvizsgálat, lépcsőzónák és kezdőpozíció számítás
Object.assign(Viewer3D, {
    // Séta mód és külső nézet segédfüggvényei
    getActiveFloorElevation() {
        const hPx = wallHeight || 135;
        const floorStep = hPx + this.SLAB_THICKNESS;
        const activeIdx = showAllFloors3D ? (currentFloor || 0) : 0;
        return activeIdx * floorStep + this.SLAB_THICKNESS;
    },

    getWalkEyeHeight() {
        const hPx = wallHeight || 135;
        // 84 px = 168 cm emberi szemmagasság (alacsonyabb falaknál arányosan lejjebb)
        return Math.min(84, Math.max(36, hPx * 0.62));
    },

    buildWalkColliders(fp) {
        const colliders = [];
        if (!fp || !fp.walls || !fp.nodes) {
            return colliders;
        }

        fp.walls.forEach((wall, wallIndex) => {
            const n1 = fp.nodes[wall.startNode];
            const n2 = fp.nodes[wall.endNode];
            if (!n1 || !n2) return;

            const dx = n2.x - n1.x;
            const dy = n2.y - n1.y;
            const length = Math.sqrt(dx * dx + dy * dy);
            if (length < 1) return;

            const thickness = wall.thickness || 20;
            const endMargin = Math.min(thickness * 0.5, length * 0.08);

            // Ajtónyílások kivonása: ajtókon szabadon át lehet sétálni, ablakokon és falakon nem
            let solidRuns = [[0, length]];
            if (fp.doors) {
                fp.doors.forEach(door => {
                    if (door.wallIndex !== wallIndex) return;
                    const rawW = door.length || 50;
                    const centerS = (door.position !== undefined ? door.position : 0.5) * length;
                    const xStart = Math.max(endMargin, centerS - rawW / 2);
                    const xEnd = Math.min(length - endMargin, centerS + rawW / 2);
                    if (xEnd - xStart < 4) return;
                    solidRuns = this.subtractVerticalInterval(solidRuns, xStart, xEnd);
                });
            }

            const ux = dx / length;
            const uz = dy / length;
            const nx = -uz;
            const nz = ux;
            const ht = thickness / 2;

            solidRuns.forEach(([s0, s1]) => {
                const segLen = s1 - s0;
                if (segLen < 1) return;
                const sMid = (s0 + s1) / 2;
                const cx = n1.x + ux * sMid - this.WORLD_ORIGIN_X;
                const cz = n1.y + uz * sMid - this.WORLD_ORIGIN_Y;
                colliders.push({
                    cx,
                    cz,
                    ux,
                    uz,
                    nx,
                    nz,
                    hl: segLen / 2,
                    ht
                });
            });
        });

        return colliders;
    },

    buildAllWalkNavigationData(renderedFloors, floorStep) {
        const collidersByFloor = {};
        const stairsZones = [];
        let maxFloor = 0;

        renderedFloors.forEach(({ fp, idx }) => {
            if (!fp) return;
            maxFloor = Math.max(maxFloor, idx);
            collidersByFloor[idx] = this.buildWalkColliders(fp);

            if (fp.furnitures && fp.furnitures.length > 0) {
                fp.furnitures.forEach(f => {
                    const isStair = (typeof isStairType === 'function') ? isStairType(f && f.type) : (f && f.type === 'stairs');
                    if (!f || !isStair) return;
                    const geom = (typeof computeParametricStairGeometry === 'function')
                        ? computeParametricStairGeometry(f)
                        : null;
                    if (!geom) return;
                    const angle = f.angle || 0;
                    const ux = Math.cos(angle);
                    const uz = Math.sin(angle);
                    const fx = -Math.sin(angle);
                    const fz = Math.cos(angle);
                    const baseY = idx * floorStep + this.SLAB_THICKNESS;
                    const topY = (idx + 1) * floorStep + this.SLAB_THICKNESS;
                    stairsZones.push({
                        floorIdx: idx,
                        type: f.type,
                        cx: f.x - this.WORLD_ORIGIN_X,
                        cz: f.y - this.WORLD_ORIGIN_Y,
                        ux,
                        uz,
                        fx,
                        fz,
                        bounds: geom.bounds,
                        flights: geom.flights || [],
                        landings: geom.landings || [],
                        baseY,
                        topY
                    });
                });
            }
        });

        this.walkState.collidersByFloor = collidersByFloor;
        this.walkState.colliders = collidersByFloor[this.walkState.currentWalkFloor] || collidersByFloor[currentFloor] || [];
        this.walkState.stairsZones = stairsZones;
        this.walkState.floorStep = floorStep;
        this.walkState.maxWalkFloor = maxFloor;
    },

    findActiveStairAt(px, pz, footY) {
        const zones = this.walkState.stairsZones || [];
        let bestMatch = null;
        let bestDiff = Infinity;

        const pointNearPoly = (lx, lz, poly, margin) => {
            if (!poly || poly.length < 3) return false;
            if (typeof pointInPolygon2D === 'function' && pointInPolygon2D(lx, lz, poly)) return true;
            const mSq = margin * margin;
            for (let k = 0; k < poly.length; k++) {
                const a = poly[k];
                const b = poly[(k + 1) % poly.length];
                const abx = b.x - a.x, abz = b.y - a.y;
                const lenSq = abx * abx + abz * abz || 1;
                const t = Math.max(0, Math.min(1, ((lx - a.x) * abx + (lz - a.y) * abz) / lenSq));
                const dx = lx - (a.x + t * abx);
                const dz = lz - (a.y + t * abz);
                if (dx * dx + dz * dz <= mSq) return true;
            }
            return false;
        };

        for (let i = 0; i < zones.length; i++) {
            const s = zones[i];
            if (footY < s.baseY - 28 || footY > s.topY + 28) continue;
            const rx = px - s.cx;
            const rz = pz - s.cz;
            const localX = rx * s.ux + rz * s.uz;
            const localZ = rx * s.fx + rz * s.fz;

            // Gyors durva AABB szűrés a lépcső teljes befoglalójára
            const b = s.bounds;
            if (b && (localX < b.minX - 18 || localX > b.maxX + 18 || localZ < b.minY - 18 || localZ > b.maxY + 18)) {
                continue;
            }

            // Tetszőleges szögű emelkedő karok vizsgálata
            const flights = s.flights || [];
            for (let j = 0; j < flights.length; j++) {
                const fl = flights[j];
                const relX = localX - fl.startX;
                const relZ = localZ - fl.startY;
                const along = relX * fl.ux + relZ * fl.uy;
                const across = relX * fl.px + relZ * fl.py;
                if (along < -10 || along > fl.length + 10 || Math.abs(across) > fl.width / 2 + 6) {
                    continue;
                }
                const t = Math.max(0, Math.min(1, along / Math.max(1, fl.length)));
                const progress = fl.fStart + t * (fl.fEnd - fl.fStart);
                const stairY = s.baseY + progress * (s.topY - s.baseY);
                const diff = Math.abs(footY - stairY);

                // Csak az aktuális magasságunkhoz közeli lépcsőszakaszra léphetünk rá
                if (diff <= 48 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = { stair: s, flight: fl, progress, stairY, localX, localZ };
                }
            }

            // Törésponti konvex pihenők vizsgálata
            const landings = s.landings || [];
            for (let j = 0; j < landings.length; j++) {
                const la = landings[j];
                if (localX < la.minX - 8 || localX > la.maxX + 8 ||
                    localZ < la.minY - 8 || localZ > la.maxY + 8) {
                    continue;
                }
                if (!pointNearPoly(localX, localZ, la.poly, 7)) continue;

                const progress = la.fHeight;
                const stairY = s.baseY + progress * (s.topY - s.baseY);
                const diff = Math.abs(footY - stairY);
                if (diff <= 48 && diff < bestDiff) {
                    bestDiff = diff;
                    bestMatch = { stair: s, landing: la, progress, stairY, localX, localZ };
                }
            }
        }
        return bestMatch;
    },

    isPointCollidingWithWalls(px, pz, radius, collidersOverride = null) {
        const colliders = collidersOverride || this.walkState.colliders || [];
        const rSq = radius * radius;
        for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            const rx = px - c.cx;
            const rz = pz - c.cz;
            const localU = rx * c.ux + rz * c.uz;
            const localN = rx * c.nx + rz * c.nz;
            const clampedU = Math.max(-c.hl, Math.min(c.hl, localU));
            const clampedN = Math.max(-c.ht, Math.min(c.ht, localN));
            const du = localU - clampedU;
            const dn = localN - clampedN;
            if (du * du + dn * dn < rSq) {
                return true;
            }
        }
        return false;
    },

    isPointInsideFurniture(px, pz, fp, margin = 8) {
        if (!fp || !fp.furnitures) return false;
        for (let i = 0; i < fp.furnitures.length; i++) {
            const f = fp.furnitures[i];
            if (f.type === 'rug' || (typeof isGroundZoneType === 'function' && isGroundZoneType(f.type))) continue; // Szőnyegen és padlózónákon szabadon lehet állni/sétálni
            const dims = (typeof getFurnitureDimensions === 'function')
                ? getFurnitureDimensions(f)
                : { w: f.w || 50, h: f.h || 50 };
            const fx = f.x - this.WORLD_ORIGIN_X;
            const fz = f.y - this.WORLD_ORIGIN_Y;
            const rad = Math.max(dims.w, dims.h) / 2 + margin;
            const dx = px - fx;
            const dz = pz - fz;
            if (dx * dx + dz * dz < rad * rad) return true;
        }
        return false;
    },

    resolveWalkCollision(px, pz, collidersOverride = null) {
        const colliders = collidersOverride || this.walkState.colliders || [];
        const radius = this.walkState.playerRadius;
        const rSq = radius * radius;
        let x = px;
        let z = pz;

        // 3 iterációs OBB-vs-kör csúszó ütközéskezelés (falak mentén simán elcsúszik)
        for (let pass = 0; pass < 3; pass++) {
            let moved = false;
            for (let i = 0; i < colliders.length; i++) {
                const c = colliders[i];
                const rx = x - c.cx;
                const rz = z - c.cz;
                const localU = rx * c.ux + rz * c.uz;
                const localN = rx * c.nx + rz * c.nz;

                const clampedU = Math.max(-c.hl, Math.min(c.hl, localU));
                const clampedN = Math.max(-c.ht, Math.min(c.ht, localN));
                const du = localU - clampedU;
                const dn = localN - clampedN;
                const distSq = du * du + dn * dn;

                if (distSq < rSq) {
                    moved = true;
                    if (distSq > 1e-6) {
                        const dist = Math.sqrt(distSq);
                        const push = radius - dist;
                        const pushU = (du / dist) * push;
                        const pushN = (dn / dist) * push;
                        x += pushU * c.ux + pushN * c.nx;
                        z += pushU * c.uz + pushN * c.nz;
                    } else {
                        // A játékos középpontja a falon belülre került -> a legsekélyebb irányba kinyomjuk
                        const penU = c.hl - Math.abs(localU) + radius;
                        const penN = c.ht - Math.abs(localN) + radius;
                        if (penN <= penU) {
                            const sign = localN >= 0 ? 1 : -1;
                            x += sign * penN * c.nx;
                            z += sign * penN * c.nz;
                        } else {
                            const sign = localU >= 0 ? 1 : -1;
                            x += sign * penU * c.ux;
                            z += sign * penU * c.uz;
                        }
                    }
                }
            }
            if (!moved) break;
        }

        return { x, z };
    },

    findWalkSpawnPoint(fp) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let hasNodes = false;

        if (fp && fp.nodes && fp.nodes.length > 0) {
            fp.nodes.forEach(n => {
                hasNodes = true;
                if (n.x < minX) minX = n.x;
                if (n.x > maxX) maxX = n.x;
                if (n.y < minY) minY = n.y;
                if (n.y > maxY) maxY = n.y;
            });
        }

        if (!hasNodes || maxX - minX < 20 || maxY - minY < 20) {
            return { x: 0, z: 120, yaw: 0 };
        }

        const wMinX = minX - this.WORLD_ORIGIN_X;
        const wMaxX = maxX - this.WORLD_ORIGIN_X;
        const wMinZ = minY - this.WORLD_ORIGIN_Y;
        const wMaxZ = maxY - this.WORLD_ORIGIN_Y;
        const cx = (wMinX + wMaxX) / 2;
        const cz = (wMinZ + wMaxZ) / 2;

        // Jelölt pontok az épület belsejében (elkerülve pl. a középen futó válaszfalat és bútorokat)
        const candidates = [
            [cx, cz],
            [wMinX + (wMaxX - wMinX) * 0.28, cz],
            [wMinX + (wMaxX - wMinX) * 0.72, cz],
            [cx, wMinZ + (wMaxZ - wMinZ) * 0.28],
            [cx, wMinZ + (wMaxZ - wMinZ) * 0.72]
        ];
        for (let gy = 1; gy <= 5; gy++) {
            for (let gx = 1; gx <= 5; gx++) {
                candidates.push([
                    wMinX + (wMaxX - wMinX) * (gx / 6),
                    wMinZ + (wMaxZ - wMinZ) * (gy / 6)
                ]);
            }
        }

        const safeWallRadius = this.walkState.playerRadius + 8;
        let chosen = null;

        // kör: se falba, se bútorba ne ütközzön
        for (let i = 0; i < candidates.length; i++) {
            const [tx, tz] = candidates[i];
            if (!this.isPointCollidingWithWalls(tx, tz, safeWallRadius) &&
                !this.isPointInsideFurniture(tx, tz, fp, 6)) {
                chosen = { x: tx, z: tz };
                break;
            }
        }
        // kör: legalább falba ne ütközzön
        if (!chosen) {
            for (let i = 0; i < candidates.length; i++) {
                const [tx, tz] = candidates[i];
                if (!this.isPointCollidingWithWalls(tx, tz, this.walkState.playerRadius + 2)) {
                    chosen = { x: tx, z: tz };
                    break;
                }
            }
        }
        if (!chosen) {
            chosen = { x: cx, z: wMaxZ + 90 };
        }

        // Nézzünk a tér közepe felé (vagy előre -Z irányba, ha pont a középpontban vagyunk)
        const lookDx = cx - chosen.x;
        const lookDz = cz - chosen.z;
        const yaw = (Math.hypot(lookDx, lookDz) > 15) ? Math.atan2(-lookDx, -lookDz) : 0;

        return { x: chosen.x, z: chosen.z, yaw };
    }
});
