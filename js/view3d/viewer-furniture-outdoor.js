// 3D padlózónák és kültéri kerti elemek (fák, hinta, homokozó, kerítés, grill)
Object.assign(Viewer3D, {
    buildOutdoorOrZone3D(f, group, w, d, hw, hd, M, floorStep) {
        let approxHeight = null;
        switch (f.type) {
            // Padlózónák és kültéri elemek
            case 'floor_zone':
            case 'zone_grass':
            case 'zone_soil':
            case 'zone_gravel':
            case 'zone_sand':
            case 'zone_paving':
            case 'zone_water': {
                const pat = (typeof getGroundZonePattern === 'function')
                    ? getGroundZonePattern(f)
                    : 'parquet';
                const topMat = this.createTiledFloorMaterial(pat, w, d);
                const sideMat = (pat === 'water') ? M.pondRim : this.materials.basePlate;
                // Finom rétegzés Z-fighting ellen, ha pl. kavicsos utat vagy tavat húzunk fűre
                const layerOffsets = {
                    grass: 0.08,
                    soil: 0.16,
                    sand: 0.22,
                    gravel: 0.28,
                    paving: 0.34,
                    water: 0.40
                };
                const baseY = layerOffsets[pat] !== undefined ? layerOffsets[pat] : 0.14;
                const zoneH = 0.55;
                this.addBoxBottom(group, w, zoneH, d, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat], 0, baseY, 0, false, true);

                // Kerti tó / medence esetén vékony kőszegély a kerület mentén
                if (pat === 'water') {
                    const rimT = 3.2;
                    const rimH = 2.4;
                    this.addBoxBottom(group, w + rimT, rimH, rimT, M.pondRim, 0, baseY, -hd - rimT / 2 + 0.5);
                    this.addBoxBottom(group, w + rimT, rimH, rimT, M.pondRim, 0, baseY, hd + rimT / 2 - 0.5);
                    this.addBoxBottom(group, rimT, rimH, d, M.pondRim, -hw - rimT / 2 + 0.5, baseY, 0);
                    this.addBoxBottom(group, rimT, rimH, d, M.pondRim, hw + rimT / 2 - 0.5, baseY, 0);
                    approxHeight = 3.2;
                } else {
                    approxHeight = 1.6;
                }
                break;
            }

            case 'tree_deciduous': {
                const r = Math.min(hw, hd);
                const trunkH = Math.max(48, r * 2.1);
                const trunkR = Math.max(3.5, r * 0.18);
                // Törzs
                this.addCylBottom(group, trunkR * 0.72, trunkR * 1.15, trunkH, 10, M.treeTrunk, 0, 0, 0);
                // Dús, többrétegű lombkorona
                const crownY = trunkH + r * 0.25;
                const spheres = [
                    { x: 0,         y: crownY + r * 0.42, z: 0,         rad: r * 0.76, mat: M.leafMid },
                    { x: r * 0.45,  y: crownY,            z: r * 0.22,  rad: r * 0.62, mat: M.leafDark },
                    { x: -r * 0.44, y: crownY + r * 0.06, z: -r * 0.2,  rad: r * 0.64, mat: M.leafDark },
                    { x: -r * 0.16, y: crownY + r * 0.08, z: r * 0.46,  rad: r * 0.58, mat: M.leafLight },
                    { x: r * 0.22,  y: crownY + r * 0.14, z: -r * 0.42, rad: r * 0.56, mat: M.leafLight }
                ];
                spheres.forEach(s => {
                    const geo = new THREE.SphereGeometry(s.rad, 14, 12);
                    const mesh = new THREE.Mesh(geo, s.mat);
                    mesh.position.set(s.x, s.y, s.z);
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    group.add(mesh);
                });
                approxHeight = crownY + r * 1.25;
                break;
            }

            case 'tree_pine': {
                const r = Math.min(hw, hd);
                const trunkH = Math.max(24, r * 1.0);
                const trunkR = Math.max(3, r * 0.17);
                this.addCylBottom(group, trunkR * 0.75, trunkR * 1.1, trunkH, 10, M.treeTrunk, 0, 0, 0);
                // 3 egymásra rétegzett fenyőkorona kúp
                const tiers = [
                    { y: trunkH * 0.85, rad: r * 0.96, h: r * 1.65, mat: M.pineDark },
                    { y: trunkH * 0.85 + r * 0.95, rad: r * 0.76, h: r * 1.45, mat: M.pineMid },
                    { y: trunkH * 0.85 + r * 1.85, rad: r * 0.52, h: r * 1.25, mat: M.pineDark }
                ];
                tiers.forEach(t => {
                    this.addCylBottom(group, 0.3, t.rad, t.h, 10, t.mat, 0, t.y, 0);
                });
                approxHeight = trunkH * 0.85 + r * 3.1;
                break;
            }

            case 'bush': {
                const r = Math.min(hw, hd);
                const blobs = [
                    { x: 0,         y: r * 0.55, z: 0,         rad: r * 0.62, mat: M.leafMid },
                    { x: r * 0.42,  y: r * 0.42, z: r * 0.16,  rad: r * 0.5,  mat: M.leafDark },
                    { x: -r * 0.42, y: r * 0.44, z: -r * 0.12, rad: r * 0.52, mat: M.leafLight },
                    { x: 0.08,      y: r * 0.42, z: r * 0.42,  rad: r * 0.46, mat: M.leafLight },
                    { x: -0.1,      y: r * 0.42, z: -r * 0.4,  rad: r * 0.48, mat: M.leafDark }
                ];
                blobs.forEach(b => {
                    const geo = new THREE.SphereGeometry(b.rad, 12, 10);
                    const mesh = new THREE.Mesh(geo, b.mat);
                    mesh.position.set(b.x, b.y, b.z);
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    group.add(mesh);
                });
                approxHeight = r * 1.25;
                break;
            }

            case 'swing': {
                const frameH = Math.max(72, Math.min(115, w * 1.05));
                const spreadZ = Math.max(14, hd - 3);
                const legLen = Math.hypot(frameH, spreadZ);
                const legTilt = Math.atan2(spreadZ, frameH);
                const sideX = hw - 4;

                // A-keret két oldala (4 döntött fa oszlop)
                [-sideX, sideX].forEach(sx => {
                    [-1, 1].forEach(zSign => {
                        const legGeo = new THREE.BoxGeometry(3.4, legLen, 3.4);
                        const legMesh = new THREE.Mesh(legGeo, M.swingWood);
                        legMesh.position.set(sx, frameH / 2, zSign * (spreadZ / 2));
                        legMesh.rotation.x = -zSign * legTilt;
                        legMesh.castShadow = true;
                        legMesh.receiveShadow = true;
                        group.add(legMesh);
                    });
                    // Keresztmerevítő az A-kereten
                    this.addBoxBottom(group, 2.4, 2.4, spreadZ * 1.1, M.swingWood, sx, frameH * 0.45, 0);
                });

                // Felső főgerenda
                this.addBoxBottom(group, w + 4, 4.2, 4.2, M.swingWood, 0, frameH - 1.5, 0);

                // 2 hintaülőke láncokkal
                const seatY = frameH * 0.26;
                const seatW = Math.min(22, w * 0.22);
                const seatD = Math.min(12, d * 0.24);
                const chainH = frameH - seatY - 1.5;
                [-w * 0.21, w * 0.21].forEach(sx => {
                    [-seatW * 0.42, seatW * 0.42].forEach(cx => {
                        this.addCylBottom(group, 0.55, 0.55, chainH, 6, M.chrome, sx + cx, seatY + 1.5, 0, false, false);
                    });
                    this.addBoxBottom(group, seatW, 2.2, seatD, M.swingSeat, sx, seatY, 0);
                });
                approxHeight = frameH + 4;
                break;
            }

            case 'sandbox': {
                const rimH = 9.5;
                const rimT = Math.max(4.5, Math.min(w, d) * 0.1);
                // 4 fa oldalfal + ülőperem
                this.addBoxBottom(group, w, rimH, rimT, M.sandboxWood, 0, 0.08, -hd + rimT / 2);
                this.addBoxBottom(group, w, rimH, rimT, M.sandboxWood, 0, 0.08, hd - rimT / 2);
                this.addBoxBottom(group, rimT, rimH, Math.max(2, d - rimT * 2), M.sandboxWood, -hw + rimT / 2, 0.08, 0);
                this.addBoxBottom(group, rimT, rimH, Math.max(2, d - rimT * 2), M.sandboxWood, hw - rimT / 2, 0.08, 0);
                // Homok ágyás belül
                const innerW = Math.max(4, w - rimT * 2 - 0.2);
                const innerD = Math.max(4, d - rimT * 2 - 0.2);
                const sandMat = this.createTiledFloorMaterial('sand', innerW, innerD);
                this.addBoxBottom(group, innerW, rimH * 0.65, innerD, sandMat, 0, 0.15, 0, false, true);
                approxHeight = rimH + 2;
                break;
            }

            case 'bench': {
                const seatH = 19;
                const backH = 38;
                // Fém lábkeretek
                const lx = hw - 5;
                [-lx, lx].forEach(x => {
                    this.addBoxBottom(group, 2.4, seatH, 2.4, M.darkMetal, x, 0, hd - 3);
                    this.addBoxBottom(group, 2.4, backH, 2.4, M.darkMetal, x, 0, -hd + 3);
                    this.addBoxBottom(group, 2.4, 2.4, d - 4, M.darkMetal, x, seatH - 2.4, 0);
                });
                // 3 ülőléc
                [-0.25, 0.08, 0.4].forEach(zf => {
                    this.addBoxBottom(group, w, 2.2, d * 0.24, M.swingWood, 0, seatH, zf * d);
                });
                // 2 háttámla léc
                [seatH + 7, seatH + 15].forEach(by => {
                    this.addBoxBottom(group, w, 5.2, 2.2, M.swingWood, 0, by, -hd + 3.2);
                });
                approxHeight = backH + 2;
                break;
            }

            case 'fence': {
                const fenceH = 56;
                const posts = Math.max(2, Math.round(w / 32) + 1);
                const postBoxes = [];
                for (let i = 0; i < posts; i++) {
                    const px = -hw + (i / (posts - 1)) * w;
                    postBoxes.push({ w: 4.2, h: fenceH, d: 4.2, x: px, bottomY: 0, z: 0 });
                }

                const slatBoxes = [
                    { w, h: 2.8, d: 2.2, x: 0, bottomY: fenceH * 0.28, z: 0 },
                    { w, h: 2.8, d: 2.2, x: 0, bottomY: fenceH * 0.76, z: 0 }
                ];
                const picketStep = 7.5;
                const picketCount = Math.max(1, Math.floor(w / picketStep));
                for (let i = 0; i < picketCount; i++) {
                    const px = -hw + ((i + 0.5) / picketCount) * w;
                    slatBoxes.push({ w: 4.6, h: fenceH - 4, d: 1.6, x: px, bottomY: 2, z: 1.4 });
                }

                if (typeof this.addMergedBoxesBottom === 'function') {
                    this.addMergedBoxesBottom(group, postBoxes, M.woodDark, true, true);
                    this.addMergedBoxesBottom(group, slatBoxes, M.fenceWood, true, true);
                } else {
                    postBoxes.forEach(b => this.addBoxBottom(group, b.w, b.h, b.d, M.woodDark, b.x, b.bottomY, b.z));
                    slatBoxes.forEach(b => this.addBoxBottom(group, b.w, b.h, b.d, M.fenceWood, b.x, b.bottomY, b.z));
                }
                approxHeight = fenceH;
                break;
            }

            case 'grill': {
                const r = Math.min(hw, hd) * 0.72;
                const bowlY = 28;
                const gx = hw * 0.16;
                // 3 láb + kerék
                [[-r * 0.6, -r * 0.5], [r * 0.6, -r * 0.5], [0, r * 0.7]].forEach(([lx, lz]) => {
                    this.addCylBottom(group, 1.1, 1.1, bowlY, 8, M.chrome, gx + lx, 0, lz);
                });
                // Oldalsó fa előkészítő polc
                this.addBoxBottom(group, w * 0.34, 2, d * 0.76, M.swingWood, -hw + w * 0.17, bowlY + 4, 0);
                this.addBoxBottom(group, 2, bowlY + 4, 2, M.darkMetal, -hw + 3, 0, -hd * 0.5);
                this.addBoxBottom(group, 2, bowlY + 4, 2, M.darkMetal, -hw + 3, 0, hd * 0.5);
                // Grill üst + izzó parázs + króm rács
                this.addCylBottom(group, r, r * 0.62, 10, 16, M.darkMetal, gx, bowlY, 0);
                this.addCylBottom(group, r * 0.78, r * 0.78, 1.4, 14, M.emberGlow, gx, bowlY + 7.2, 0, false, false);
                this.addCylBottom(group, r * 0.94, r * 0.94, 0.8, 16, M.chrome, gx, bowlY + 9.8, 0, false, false);
                // Félig felnyitott fedél hátul
                const lid = this.addCylBottom(group, r * 0.55, r * 0.96, 7, 16, M.darkMetal, gx, bowlY + 12, -r * 0.55);
                if (lid) lid.rotation.x = -0.75;
                approxHeight = bowlY + 24;
                break;
            }
            default:
                return null;
        }
        return approxHeight;
    }
});
