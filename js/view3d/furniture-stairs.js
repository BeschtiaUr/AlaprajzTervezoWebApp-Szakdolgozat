// 3D parametrikus, többszakaszos lépcső geometria építése
Object.assign(Viewer3D, {
    buildStairs3D(f, group, M, floorStep) {
        let approxHeight = 140;
                // Parametrikus 3D lépcső tetszőleges számú és tetszőleges szögű töréssel
                const totalRise = Math.max(40, floorStep || 139);
                const geom = (typeof computeParametricStairGeometry === 'function')
                    ? computeParametricStairGeometry(f)
                    : null;
                const railH = 42;

                if (geom) {
                    const treadThick = 2.2;

                    // Törésponti pihenők (Z-fighting nélküli rétegezés: alsó tartólap + felső járófelület)
                    geom.landings.forEach(la => {
                        if (!la.poly || la.poly.length < 3) return;
                        const landY = la.fHeight * totalRise;
                        const deckThick = 6;
                        const baseThick = Math.max(1, deckThick - treadThick - 0.05);

                        const shape = new THREE.Shape();
                        shape.moveTo(la.poly[0].x, -la.poly[0].y);
                        for (let pi = 1; pi < la.poly.length; pi++) {
                            shape.lineTo(la.poly[pi].x, -la.poly[pi].y);
                        }
                        shape.closePath();

                        // Alsó tartólap: [landY - 6.0, landY - 2.25] – nem fedi át a felső járófelületet
                        const deckGeo = new THREE.ExtrudeGeometry(shape, { depth: baseThick, bevelEnabled: false });
                        const deckMesh = new THREE.Mesh(deckGeo, M.stairStringer);
                        deckMesh.rotation.x = -Math.PI / 2;
                        deckMesh.position.y = Math.max(0.05, landY - deckThick);
                        deckMesh.castShadow = true;
                        deckMesh.receiveShadow = true;
                        group.add(deckMesh);

                        // Felső járófelület: [landY - 2.2, landY] – külön réteg, nincs közös oldalfal vagy fedlap
                        const treadGeo = new THREE.ExtrudeGeometry(shape, { depth: treadThick, bevelEnabled: false });
                        const treadMesh = new THREE.Mesh(treadGeo, M.stairTread);
                        treadMesh.rotation.x = -Math.PI / 2;
                        treadMesh.position.y = Math.max(0.1, landY - treadThick);
                        treadMesh.castShadow = true;
                        treadMesh.receiveShadow = true;
                        group.add(treadMesh);

                        // Tartóoszlopok a pihenő sarkai alatt (tisztán a tartólap aljáig)
                        const postH = Math.max(2, landY - deckThick - 0.08);
                        la.poly.forEach(pt => {
                            const ix = pt.x + (la.cx - pt.x) * 0.14;
                            const iz = pt.y + (la.cy - pt.y) * 0.14;
                            this.addBoxBottom(group, 3.6, postH, 3.6, M.stairStringer, ix, 0.05, iz);
                        });
                    });

                    // Tetszőleges szögű és méretű emelkedő lépcsőkarok + kétoldali korlátok
                    geom.flights.forEach(fl => {
                        const yStart = fl.fStart * totalRise;
                        const yEnd = fl.fEnd * totalRise;
                        const riseSpan = Math.max(8, yEnd - yStart);
                        const L = fl.length;
                        const W = fl.width;

                        const flightGroup = new THREE.Group();
                        flightGroup.position.set(fl.midX, 0, fl.midY);
                        flightGroup.rotation.y = -fl.dirAngle;

                        const stepCount = Math.max(4, Math.round(riseSpan / 10));
                        const stepRise = riseSpan / stepCount;
                        const stepRun = L / stepCount;
                        const stepTreadH = Math.min(treadThick, stepRise * 0.45);
                        const riserH = Math.max(0.5, stepRise - stepTreadH - 0.05);
                        const nosing = Math.min(1.0, stepRun * 0.18);

                        for (let si = 0; si < stepCount; si++) {
                            const botY = yStart + si * stepRise;
                            const topY = botY + stepRise;
                            const xCenter = -L / 2 + ((si + 0.5) / stepCount) * L;
                            // Alsó fok-tartó: tisztán a járólap alatt ér véget és nem lóg át a szomszéd fokba
                            this.addBoxBottom(
                                flightGroup,
                                Math.max(1, stepRun - 0.12),
                                riserH,
                                Math.max(4, W - 2.2),
                                M.stairStringer,
                                xCenter,
                                botY + 0.03,
                                0
                            );
                            // Felső járólap: csak előre (-X) lóg túl kissé orrként, hátul (+X) tisztán zár
                            this.addBoxBottom(
                                flightGroup,
                                Math.max(1, stepRun + nosing - 0.08),
                                stepTreadH,
                                W,
                                M.stairTread,
                                xCenter - nosing * 0.5,
                                topY - stepTreadH,
                                0
                            );
                        }

                        // Két oldalsó korlát a kar mentén
                        const postCount = Math.max(2, Math.round(stepCount / 3));
                        const slopeLen = Math.hypot(L, riseSpan);
                        const slopeAngle = Math.atan2(riseSpan, L);
                        const zOff = Math.max(2, W / 2 - 1.5);
                        const endInset = Math.min(1.4, L * 0.06);

                        [-zOff, zOff].forEach(rz => {
                            for (let p = 0; p <= postCount; p++) {
                                const frac = p / postCount;
                                const px = (-L / 2 + endInset) + frac * Math.max(1, L - endInset * 2);
                                const py = yStart + frac * riseSpan;
                                this.addBoxBottom(flightGroup, 2.2, railH - 0.4, 2.2, M.stairStringer, px, py + 0.2, rz);
                            }
                            const railGeo = new THREE.BoxGeometry(slopeLen, 2.6, 2.6);
                            const railMesh = new THREE.Mesh(railGeo, M.stairTread);
                            railMesh.position.set(0, (yStart + yEnd) / 2 + railH, rz);
                            railMesh.rotation.z = slopeAngle;
                            railMesh.castShadow = true;
                            railMesh.receiveShadow = true;
                            flightGroup.add(railMesh);
                        });

                        group.add(flightGroup);
                    });
                }

                approxHeight = totalRise + railH;
        return approxHeight;
    }
});
