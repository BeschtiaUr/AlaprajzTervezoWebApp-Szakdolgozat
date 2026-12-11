// 3D bútormodellek belépési pontja (háló, fürdő, iroda és kijelölő keret)
Object.assign(Viewer3D, {
    createFurniture3D(f, floorElevation, isSelected, fp = null, floorStep = 139, zoneOrder = 0) {
        const dims = (typeof getFurnitureDimensions === 'function')
            ? getFurnitureDimensions(f)
            : { w: f.w || 50, h: f.h || 50 };

        const w = Math.max(8, dims.w);
        const d = Math.max(8, dims.h); // 2D 'h' a 3D Z-mélység (előre/hátra)
        const hw = w / 2;
        const hd = d / 2;
        const M = (typeof this.resolveFurnitureMaterials === 'function')
            ? this.resolveFurnitureMaterials(f)
            : this.materials;

        const group = new THREE.Group();
        group.position.set(
            f.x - this.WORLD_ORIGIN_X,
            floorElevation,
            f.y - this.WORLD_ORIGIN_Y
        );
        group.rotation.y = -(f.angle || 0);

        let approxHeight = 35;

        if (typeof isStairType === 'function' && isStairType(f.type) && typeof this.buildStairs3D === 'function') {
            approxHeight = this.buildStairs3D(f, group, M, floorStep);
        } else {
            const lkH = (typeof this.buildLivingOrKitchen3D === 'function')
                ? this.buildLivingOrKitchen3D(f, group, w, d, hw, hd, M, fp)
                : null;
            if (lkH !== null) {
                approxHeight = lkH;
            } else {
                switch (f.type) {
            // Hálószoba
            case 'bed': {
                approxHeight = 52;
                const legH = 5;
                const frameH = 11;
                const mattH = 11;
                const headH = 52;
                const headD = Math.min(8, d * 0.1);

                // Ágylábak (a hátsók a fejtámla elé kerülnek)
                const backLegZ = -hd + headD + 3;
                [[-hw + 4, backLegZ], [hw - 4, backLegZ], [-hw + 4, hd - 4], [hw - 4, hd - 4]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 3.5, legH, 3.5, M.woodDark, lx, 0, lz);
                });
                // Fa ágykeret a fejtámla előtt (nincs közös hátsó sík) és fejtámla (-Z oldalon)
                this.addBoxBottom(group, w, frameH, Math.max(10, d - headD), M.woodMedium, 0, legH, headD / 2);
                this.addBoxBottom(group, w + 2, headH, headD, M.woodDark, 0, 0, -hd + headD / 2);

                // Matrac és takaró (a takaró enyhén túlnyúlik elöl és oldalt)
                const mattY = legH + frameH;
                const mattD = d - headD - 3;
                this.addBoxBottom(group, w - 4, mattH, mattD, M.bedSheet, 0, mattY, headD / 2);

                const duvetOverhang = 1.0;
                const duvetD = mattD * 0.68 + duvetOverhang;
                const duvetFrontZ = (headD / 2 + mattD / 2) + duvetOverhang;
                const duvetZ = duvetFrontZ - duvetD / 2;
                this.addBoxBottom(group, w - 2.2, mattH * 0.65, duvetD, M.bedDuvet, 0, mattY + mattH * 0.46, duvetZ);

                // Két fehér párna a fejtámlánál (-Z)
                const pillowW = w * 0.38;
                const pillowD = d * 0.18;
                const pillowZ = -hd + headD + pillowD / 2 + 2;
                this.addBoxBottom(group, pillowW, 6.5, pillowD, M.bedSheet, -w * 0.22, mattY + mattH, pillowZ);
                this.addBoxBottom(group, pillowW, 6.5, pillowD, M.bedSheet, w * 0.22, mattY + mattH, pillowZ);
                break;
            }

            case 'wardrobe': {
                approxHeight = 106;
                const totalH = 104;
                const plinthH = 4;
                // Lábazat és fő szekrénytest
                this.addBoxBottom(group, w - 1, plinthH, d - 2, M.woodDark, 0, 0, -0.5);
                this.addBoxBottom(group, w, totalH - plinthH - 2, d, M.woodWalnut, 0, plinthH, 0);
                // Felső párkányléc
                this.addBoxBottom(group, w + 2, 2.5, d + 2, M.woodDark, 0, totalH - 2, 0);
                // Középső ajtórés és két fogantyú (+Z front)
                this.addBoxBottom(group, 1.2, totalH - plinthH - 4, 0.8, M.woodDark, 0, plinthH + 1, hd + 0.2, false, false);
                this.addBoxBottom(group, 1.5, 16, 2.0, M.chrome, -4, totalH * 0.46, hd + 1.0);
                this.addBoxBottom(group, 1.5, 16, 2.0, M.chrome, 4, totalH * 0.46, hd + 1.0);
                break;
            }

            case 'nightstand': {
                approxHeight = 44;
                const legH = 3;
                const cabH = 24;
                // Lábak és korpusz
                [[-hw + 2.5, -hd + 2.5], [hw - 2.5, -hd + 2.5], [-hw + 2.5, hd - 2.5], [hw - 2.5, hd - 2.5]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2, legH, 2, M.woodDark, lx, 0, lz);
                });
                this.addBoxBottom(group, w, cabH, d, M.woodLight, 0, legH, 0);
                // 2 fiók előlap és gombok (+Z előlapra forgatva)
                this.addBoxBottom(group, w - 3, 0.8, 0.8, M.woodDark, 0, legH + cabH / 2, hd + 0.2, false, false);
                const knob1 = this.addCylBottom(group, 1.2, 1.2, 1.6, 10, M.chrome, 0, legH + cabH * 0.25 - 0.8, hd + 0.7, false, false);
                const knob2 = this.addCylBottom(group, 1.2, 1.2, 1.6, 10, M.chrome, 0, legH + cabH * 0.75 - 0.8, hd + 0.7, false, false);
                if (knob1) knob1.rotation.x = Math.PI / 2;
                if (knob2) knob2.rotation.x = Math.PI / 2;
                // Kis éjjeli lámpa a tetején
                const lampBaseY = legH + cabH;
                const lampR = Math.min(w, d) * 0.22;
                this.addCylBottom(group, lampR * 0.55, lampR * 0.75, 4, 14, M.woodDark, 0, lampBaseY, 0);
                this.addCylBottom(group, 0.8, 0.8, 6, 10, M.chrome, 0, lampBaseY + 4, 0);
                this.addCylBottom(group, lampR * 0.7, lampR * 1.15, 9, 16, M.lampShade, 0, lampBaseY + 8, 0);
                break;
            }

            // Egyéb bútorok
            case 'bathtub': {
                approxHeight = 32;
                const tubH = 29;
                const rim = Math.min(4.5, w * 0.08, d * 0.14);
                const floorH = 6;
                const wallH = tubH - floorH;

                // Valóban üreges fürdőkád (alsó test + 4 peremfal + víztükör/belső fény)
                this.addBoxBottom(group, w, floorH, d, M.porcelain, 0, 0, 0);
                this.addBoxBottom(group, w, wallH, rim, M.porcelain, 0, floorH, -hd + rim / 2);
                this.addBoxBottom(group, w, wallH, rim, M.porcelain, 0, floorH, hd - rim / 2);
                this.addBoxBottom(group, rim, wallH, d - 2 * rim, M.porcelain, -hw + rim / 2, floorH, 0);
                this.addBoxBottom(group, rim, wallH, d - 2 * rim, M.porcelain, hw - rim / 2, floorH, 0);
                // Világoskék belső medencefenék
                this.addBoxBottom(group, w - 2 * rim - 0.5, 0.9, d - 2 * rim - 0.5, M.bathWater, 0, floorH + 0.15, 0, false, true);
                // Króm csaptelep a kád egyik végén
                this.addCylBottom(group, 1.3, 1.5, 7, 10, M.chrome, -hw + rim / 2, tubH, 0);
                this.addBoxBottom(group, 6.5, 1.6, 1.6, M.chrome, -hw + rim / 2 + 3, tubH + 5.5, 0);
                break;
            }

            case 'toilet': {
                approxHeight = 40;
                const tankD = d * 0.32;
                const tankH = 38;
                const bowlH = 20;
                const bowlR = Math.min(w * 0.44, (d - tankD) * 0.52);

                // Tartály (-Z oldalon, 2D-hez igazítva)
                this.addBoxBottom(group, w, tankH, tankD, M.porcelain, 0, 0, -hd + tankD / 2);
                this.addCylBottom(group, 2, 2, 1.2, 12, M.chrome, 0, tankH, -hd + tankD / 2, false, false);

                // Porcelán csésze és talp (+Z)
                const bowlZ = -hd + tankD + bowlR * 0.85;
                this.addCylBottom(group, bowlR * 0.72, bowlR * 0.58, bowlH * 0.65, 18, M.porcelain, 0, 0, bowlZ);
                this.addCylBottom(group, bowlR, bowlR * 0.78, bowlH * 0.35, 20, M.porcelain, 0, bowlH * 0.65, bowlZ);
                // WC ülőke perem
                this.addCylBottom(group, bowlR * 0.96, bowlR * 0.96, 1.8, 20, M.tableTopWhite, 0, bowlH, bowlZ);
                break;
            }

            case 'desk': {
                approxHeight = 56;
                const deskH = 37;
                const topH = 2.8;
                const drawerW = Math.min(18, w * 0.28);

                // Fiókos konténer a jobb oldalon, lábak a bal oldalon
                this.addBoxBottom(group, drawerW, deskH, d - 2, M.woodMedium, hw - drawerW / 2 - 1, 0, 0);
                this.addBoxBottom(group, 2.8, deskH, 2.8, M.darkMetal, -hw + 3, 0, -hd + 3);
                this.addBoxBottom(group, 2.8, deskH, 2.8, M.darkMetal, -hw + 3, 0, hd - 3);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.woodHoney, 0, deskH, 0);

                // Monitor + billentyűzet az asztalon
                const surfaceY = deskH + topH;
                const monW = Math.min(28, w * 0.45);
                this.addBoxBottom(group, 8, 1.2, 6, M.darkMetal, -w * 0.08, surfaceY, -hd + 6);
                this.addBoxBottom(group, 2.2, 7, 1.8, M.darkMetal, -w * 0.08, surfaceY + 1.2, -hd + 5);
                this.addBoxBottom(group, monW, 16, 1.6, M.screenBlack, -w * 0.08, surfaceY + 6.5, -hd + 5.5);
                this.addBoxBottom(group, monW * 0.65, 1.0, 5.5, M.darkMetal, -w * 0.08, surfaceY, 3, false, true);

                // Forgószék (+Z oldalon, a 2D rajzzal megegyezően: z = hd + 8)
                const chairZ = hd + 9;
                const chairR = Math.min(w, d) * 0.28;
                this.addCylBottom(group, chairR * 0.85, chairR * 0.95, 2, 12, M.darkMetal, 0, 0, chairZ);
                this.addCylBottom(group, 1.8, 1.8, 19, 10, M.chrome, 0, 2, chairZ);
                this.addBoxBottom(group, chairR * 2, 3.5, chairR * 1.9, M.chairFabric, 0, 21, chairZ);
                this.addBoxBottom(group, chairR * 1.9, 18.5, 3, M.chairFabric, 0, 24.55, chairZ + chairR * 0.85);
                break;
            }

            case 'plant': {
                approxHeight = 56;
                const r = Math.min(hw, hd);
                const potH = Math.max(12, Math.min(22, r * 1.45));
                // Terrakotta cserép és föld
                this.addCylBottom(group, r * 0.82, r * 0.56, potH, 16, M.terracotta, 0, 0, 0);
                this.addCylBottom(group, r * 0.74, r * 0.74, 1.2, 14, M.soil, 0, potH - 0.6, 0, false, true);
                // Törzs
                const stemH = potH * 0.95;
                this.addCylBottom(group, r * 0.14, r * 0.2, stemH, 10, M.woodDark, 0, potH, 0);
                // Többrétegű lombozat (gömbökből összeállított természetes bokor)
                const canopyBaseY = potH + stemH * 0.75;
                const blobs = [
                    { x: 0, y: canopyBaseY + r * 0.55, z: 0, rad: r * 0.72, mat: M.foliageLight },
                    { x: r * 0.38, y: canopyBaseY + r * 0.15, z: r * 0.25, rad: r * 0.52, mat: M.foliageDark },
                    { x: -r * 0.38, y: canopyBaseY + r * 0.2, z: -r * 0.2, rad: r * 0.54, mat: M.foliageDark },
                    { x: -r * 0.2, y: canopyBaseY + r * 0.12, z: r * 0.42, rad: r * 0.48, mat: M.foliageLight },
                    { x: r * 0.24, y: canopyBaseY + r * 0.24, z: -r * 0.36, rad: r * 0.46, mat: M.foliageLight }
                ];
                blobs.forEach(b => {
                    const sGeo = new THREE.SphereGeometry(b.rad, 12, 10);
                    const sMesh = new THREE.Mesh(sGeo, b.mat);
                    sMesh.position.set(b.x, b.y, b.z);
                    sMesh.castShadow = true;
                    sMesh.receiveShadow = true;
                    group.add(sMesh);
                });
                approxHeight = canopyBaseY + r * 1.3;
                break;
            }

            default: {
                const outdoorH = (typeof this.buildOutdoorOrZone3D === 'function')
                    ? this.buildOutdoorOrZone3D(f, group, w, d, hw, hd, M, floorStep, zoneOrder)
                    : null;
                if (outdoorH !== null) {
                    approxHeight = outdoorH;
                } else {
                    approxHeight = 32;
                }
            }
        }

            }
        }

        // Kijelölés keret a 3D nézetben (Osztott nézetben vizuális visszajelzés)
        if (isSelected) {
            let selW = w + 4;
            let selD = d + 4;
            let selCx = 0;
            let selCz = 0;
            if (typeof isStairType === 'function' && isStairType(f.type) && typeof computeParametricStairGeometry === 'function') {
                const sb = computeParametricStairGeometry(f).bounds;
                if (sb && Number.isFinite(sb.minX) && Number.isFinite(sb.maxX)) {
                    selW = (sb.maxX - sb.minX) + 4;
                    selD = (sb.maxY - sb.minY) + 4;
                    selCx = (sb.minX + sb.maxX) / 2;
                    selCz = (sb.minY + sb.maxY) / 2;
                }
            }
            const tmpBox = new THREE.BoxGeometry(selW, approxHeight + 4, selD);
            const selGeo = new THREE.EdgesGeometry(tmpBox);
            tmpBox.dispose();
            const selLines = new THREE.LineSegments(selGeo, M.selectionHighlight);
            selLines.position.set(selCx, approxHeight / 2, selCz);
            group.add(selLines);
        }

        this.buildingGroup.add(group);
    }
});
