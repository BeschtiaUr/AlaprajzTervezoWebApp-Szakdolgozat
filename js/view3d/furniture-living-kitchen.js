// 3D nappali és konyhai bútormodellek
Object.assign(Viewer3D, {
    buildLivingOrKitchen3D(f, group, w, d, hw, hd, M, fp) {
        let approxHeight = null;
        switch (f.type) {
            case 'sofa': {
                approxHeight = 44;
                const legH = 4;
                const baseH = 12;
                const seatH = 8;
                const backD = d * 0.26;
                const armW = Math.min(w * 0.16, 15);
                const innerW = Math.max(10, w - 2 * armW);

                // 4 fa láb
                [[-hw + 4, -hd + 4], [hw - 4, -hd + 4], [-hw + 4, hd - 4], [hw - 4, hd - 4]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 3, legH, 3, M.woodDark, lx, 0, lz);
                });
                // Alsó keret
                this.addBoxBottom(group, w, baseH, d, M.sofaTrim, 0, legH, 0);
                // Háttámla (-Z oldalon, a 2D rajzzal megegyezően)
                this.addBoxBottom(group, w, 28, backD, M.sofaTrim, 0, legH + baseH, -hd + backD / 2);
                // Bal és jobb karfa
                this.addBoxBottom(group, armW, 17, d - backD, M.sofaTrim, -hw + armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, armW, 17, d - backD, M.sofaTrim, hw - armW / 2, legH + baseH, backD / 2);
                // Ülőpárnák (2 vagy 3 részre osztva)
                const numCushions = w >= 85 ? 3 : 2;
                const cushW = (innerW - (numCushions + 1) * 1.2) / numCushions;
                for (let c = 0; c < numCushions; c++) {
                    const cx = -innerW / 2 + 1.2 + cushW / 2 + c * (cushW + 1.2);
                    this.addBoxBottom(group, cushW, seatH, d - backD - 2, M.sofaMain, cx, legH + baseH, backD / 2 + 0.5);
                    this.addBoxBottom(group, cushW, 15, 5, M.sofaMain, cx, legH + baseH + seatH + 0.05, -hd + backD + 2.5);
                }
                break;
            }

            case 'armchair': {
                approxHeight = 42;
                const legH = 4;
                const baseH = 11;
                const backD = d * 0.26;
                const armW = w * 0.2;
                const innerW = Math.max(6, w - 2 * armW);

                [[-hw + 3.5, -hd + 3.5], [hw - 3.5, -hd + 3.5], [-hw + 3.5, hd - 3.5], [hw - 3.5, hd - 3.5]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2.8, legH, 2.8, M.woodDark, lx, 0, lz);
                });
                this.addBoxBottom(group, w, baseH, d, M.armchairTrim, 0, legH, 0);
                this.addBoxBottom(group, w, 27, backD, M.armchairTrim, 0, legH + baseH, -hd + backD / 2);
                this.addBoxBottom(group, armW, 16, d - backD, M.armchairTrim, -hw + armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, armW, 16, d - backD, M.armchairTrim, hw - armW / 2, legH + baseH, backD / 2);
                this.addBoxBottom(group, innerW - 1.5, 8, d - backD - 2, M.armchairMain, 0, legH + baseH, backD / 2 + 0.5);
                this.addBoxBottom(group, innerW - 2, 15, 4.5, M.armchairMain, 0, legH + baseH + 8.05, -hd + backD + 2.4);
                break;
            }

            case 'tv_unit': {
                approxHeight = 62;
                const legH = 4;
                const cabH = 22;
                // Szekrény lábak
                [[-hw + 4, -hd + 3], [hw - 4, -hd + 3], [-hw + 4, hd - 3], [hw - 4, hd - 3]].forEach(([lx, lz]) => {
                    this.addBoxBottom(group, 2.5, legH, 2.5, M.darkMetal, lx, 0, lz);
                });
                // TV szekrény korpusz
                this.addBoxBottom(group, w, cabH, d, M.woodMedium, 0, legH, 0);
                // Sötét középső polcmélyedés + fiók fogantyúk (+Z front)
                this.addBoxBottom(group, w * 0.34, cabH * 0.45, 1.5, M.darkMetal, 0, legH + cabH * 0.45, hd - 0.5, false, false);
                this.addBoxBottom(group, w * 0.14, 1.2, 1.2, M.chrome, -w * 0.34, legH + cabH * 0.55, hd + 0.5, false, false);
                this.addBoxBottom(group, w * 0.14, 1.2, 1.2, M.chrome, w * 0.34, legH + cabH * 0.55, hd + 0.5, false, false);

                // TV talp és állvány
                const tvBaseY = legH + cabH;
                const tvW = w * 0.78;
                const tvH = Math.min(36, tvW * 0.54);
                this.addBoxBottom(group, tvW * 0.34, 1.8, d * 0.45, M.darkMetal, 0, tvBaseY, -d * 0.08);
                this.addBoxBottom(group, 4, 6, 2.5, M.darkMetal, 0, tvBaseY + 1.8, -d * 0.08);
                // TV kijelző
                this.addBoxBottom(group, tvW, tvH, 2.6, M.darkMetal, 0, tvBaseY + 6.5, -d * 0.08);
                this.addBoxBottom(group, tvW - 3, tvH - 3, 0.8, M.screenBlack, 0, tvBaseY + 8, -d * 0.08 + 1.2, false, false);
                approxHeight = tvBaseY + 6.5 + tvH;
                break;
            }

            case 'coffee_table': {
                approxHeight = 22;
                const topH = 3;
                const legH = 19;
                const legThick = 2.8;
                const lx = hw - legThick;
                const lz = hd - legThick;
                [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
                    this.addBoxBottom(group, legThick, legH, legThick, M.woodDark, x, 0, z);
                });
                // Alsó polc
                this.addBoxBottom(group, w - 6, 1.8, d - 6, M.woodLight, 0, 6, 0);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.woodOak, 0, legH, 0);
                break;
            }

            case 'bookshelf': {
                approxHeight = 98;
                const totalH = 96;
                const sideT = 2.4;
                const backT = 1.6;
                const shelfCount = 5;
                // Alsó és felső lap, közéjük illesztett oldallapok és hátlap (átfedés nélkül)
                const boardH = 2.5;
                const midH = Math.max(4, totalH - boardH * 2);
                this.addBoxBottom(group, w, boardH, d, M.woodWalnut, 0, 0, 0);
                this.addBoxBottom(group, w, boardH, d, M.woodWalnut, 0, totalH - boardH, 0);
                this.addBoxBottom(group, sideT, midH, d, M.woodWalnut, -hw + sideT / 2, boardH, 0);
                this.addBoxBottom(group, sideT, midH, d, M.woodWalnut, hw - sideT / 2, boardH, 0);
                this.addBoxBottom(group, Math.max(2, w - sideT * 2 - 0.1), midH, backT, M.woodDark, 0, boardH, -hd + backT / 2);

                const innerW = Math.max(6, w - sideT * 2 - 1);
                const bookMats = [M.bookRed, M.bookBlue, M.bookGreen, M.bookGold, M.bookPurple, M.woodOak];
                const shelfSpan = (totalH - 5) / shelfCount;

                for (let s = 0; s < shelfCount; s++) {
                    const shelfY = 2.5 + s * shelfSpan;
                    if (s > 0) {
                        this.addBoxBottom(group, Math.max(2, w - sideT * 2 - 0.2), 2, Math.max(2, d - backT - 0.1), M.woodWalnut, 0, shelfY, backT / 2 + 0.05);
                    }
                    // Színes 3D könyvsor minden polcra
                    const bookBaseY = shelfY + (s > 0 ? 2 : 0);
                    const numBooks = Math.max(3, Math.floor(innerW / 5.5));
                    const bw = Math.min(4.2, (innerW - 4) / numBooks);
                    for (let b = 0; b < numBooks; b++) {
                        // Egy-két kis szünet, hogy természetes legyen a polc
                        if ((s * 7 + b * 3) % 9 === 0) continue;
                        const bh = Math.min(shelfSpan - 4.5, 10 + ((s * 5 + b * 7) % 6));
                        const bd = Math.max(6, d * 0.68);
                        const bx = -innerW / 2 + 2 + (b + 0.5) * ((innerW - 4) / numBooks);
                        const mat = bookMats[(s * 3 + b) % bookMats.length];
                        this.addBoxBottom(group, bw * 0.86, bh, bd, mat, bx, bookBaseY, 1);
                    }
                }
                break;
            }

            case 'fireplace': {
                approxHeight = 112;
                const hearthH = 5.5;
                const bodyH = 48;
                const mantelH = 4.5;
                const pillarW = Math.max(7, w * 0.22);
                const innerW = Math.max(12, w - pillarW * 2);
                const backT = Math.max(5, d * 0.28);
                const fireOpenH = bodyH - 12;

                // Alsó kő talapzat (elöl kis peremmel)
                this.addBoxBottom(group, w + 4, hearthH, d + 4, M.fireplaceMantel, 0, 0, 1.5);

                // Két oldalsó oszlop, hátfal és felső áthidaló
                this.addBoxBottom(group, pillarW, bodyH, d, M.fireplaceStone, -hw + pillarW / 2, hearthH, 0);
                this.addBoxBottom(group, pillarW, bodyH, d, M.fireplaceStone, hw - pillarW / 2, hearthH, 0);
                this.addBoxBottom(group, innerW, bodyH, backT, M.fireplaceStone, 0, hearthH, -hd + backT / 2);
                this.addBoxBottom(group, innerW, bodyH - fireOpenH, d - backT, M.fireplaceStone, 0, hearthH + fireOpenH, backT / 2);

                // Sötét belső tűztér-burkolat
                this.addBoxBottom(group, innerW - 1, Math.max(4, fireOpenH - 1.6), 1.2, M.darkMetal, 0, hearthH + 1.4, -hd + backT + 0.65, false, true);
                this.addBoxBottom(group, innerW - 1, 1.2, Math.max(2, d - backT - 2.4), M.darkMetal, 0, hearthH + 0.1, backT / 2 + 0.6, false, true);

                // Kandallópárkány és felfelé futó kéménykürtő
                const mantelY = hearthH + bodyH;
                this.addBoxBottom(group, w + 6, mantelH, d + 4, M.fireplaceMantel, 0, mantelY, 1.2);
                const chimneyY = mantelY + mantelH;
                const chimneyH = 54;
                this.addBoxBottom(group, w * 0.66, chimneyH, d * 0.72, M.fireplaceStone, 0, chimneyY, -d * 0.12);

                // Tűzifa hasábok, parázs és rétegzett 3D láng
                const fireY = hearthH + 1.4;
                const fireZ = backT * 0.35;
                const logLen = Math.min(innerW * 0.72, 24);
                const log1 = this.addCylBottom(group, 1.8, 2.0, logLen, 8, M.woodDark, -1, fireY + 1.4, fireZ, false, false);
                if (log1) { log1.rotation.z = Math.PI / 2; log1.rotation.y = 0.28; }
                const log2 = this.addCylBottom(group, 1.7, 1.9, logLen * 0.9, 8, M.woodDark, 1, fireY + 2.4, fireZ + 0.5, false, false);
                if (log2) { log2.rotation.z = Math.PI / 2; log2.rotation.y = -0.35; }

                this.addBoxBottom(group, Math.max(8, innerW * 0.55), 1.6, Math.max(5, (d - backT) * 0.45), M.emberGlow, 0, fireY, fireZ, false, false);
                const flameR = Math.max(2.4, Math.min(5.2, innerW * 0.16));
                this.addCylBottom(group, 0.3, flameR, 12, 7, M.fireOrange, 0, fireY + 2, fireZ, false, false);
                this.addCylBottom(group, 0.2, flameR * 0.72, 9.5, 7, M.fireOrange, -flameR * 0.85, fireY + 1.8, fireZ + 0.6, false, false);
                this.addCylBottom(group, 0.2, flameR * 0.72, 9.0, 7, M.fireOrange, flameR * 0.85, fireY + 1.8, fireZ - 0.5, false, false);
                this.addCylBottom(group, 0.2, flameR * 0.52, 7.5, 6, M.fireYellow, 0, fireY + 2.5, fireZ + 0.5, false, false);
                break;
            }

            case 'rug': {
                approxHeight = 2.6;
                // Padló- és talajzónák fölött biztonságos távolságban, hogy ne Z-fightoljon
                this.addBoxBottom(group, w, 0.9, d, M.rugBase, 0, 1.45, 0, false, true);
                const borderT = Math.min(5, w * 0.06, d * 0.08);
                this.addBoxBottom(group, w - borderT * 2, 0.25, borderT, M.rugBorder, 0, 2.36, -hd + borderT * 1.5, false, true);
                this.addBoxBottom(group, w - borderT * 2, 0.25, borderT, M.rugBorder, 0, 2.36, hd - borderT * 1.5, false, true);
                this.addBoxBottom(group, borderT, 0.25, d - borderT * 2, M.rugBorder, -hw + borderT * 1.5, 2.36, 0, false, true);
                this.addBoxBottom(group, borderT, 0.25, d - borderT * 2, M.rugBorder, hw - borderT * 1.5, 2.36, 0, false, true);
                break;
            }

            // Konyha
            case 'table': {
                approxHeight = 38;
                const legH = 35;
                const topH = 3.2;
                const legThick = 3.4;
                const lx = hw - legThick;
                const lz = hd - legThick;
                // 4 fa láb és káva
                [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
                    this.addBoxBottom(group, legThick, legH, legThick, M.woodOak, x, 0, z);
                });
                this.addBoxBottom(group, w - 6, 4, d - 6, M.woodOak, 0, legH - 4, 0);
                // Asztallap
                this.addBoxBottom(group, w, topH, d, M.tableTopWhite, 0, legH, 0);
                break;
            }

            case 'kitchen_counter': {
                // Tiszta, különálló konyhapult (45 px = 90 cm magas), amire szabadon rátehető a csap és főzőlap
                approxHeight = 45;
                const plinthH = 5;
                const cabH = 37;
                const topH = 3;
                this.addBoxBottom(group, w - 2, plinthH, d - 3, M.darkMetal, 0, 0, -0.5);
                this.addBoxBottom(group, w, cabH, d - 1, M.cabinetBody, 0, plinthH, -0.5);
                const topY = plinthH + cabH;
                this.addBoxBottom(group, w + 1, topH, d + 1, M.counterTop, 0, topY, 0);
                const doorsCount = Math.max(2, Math.round(w / 32));
                const doorSpan = w / doorsCount;
                for (let i = 0; i < doorsCount; i++) {
                    const dxPos = -hw + doorSpan * (i + 0.5);
                    this.addBoxBottom(group, doorSpan * 0.45, 1.2, 1.2, M.steel, dxPos, plinthH + cabH - 6, hd, false, false);
                }
                break;
            }

            case 'kitchen_sink': {
                // Mosogató + króm csaptelep: konyhapulton pontosan a munkalapra (45 px) ül
                const onCounter = !!this.findSupportingCountertop(f, fp);
                const mountY = 45;
                if (!onCounter) {
                    // Ha nincs alatta külön konyhapult, saját mosogatószekrény-alapot kap
                    this.addBoxBottom(group, w, 5, d - 2, M.darkMetal, 0, 0, -0.5);
                    this.addBoxBottom(group, w + 1, 37, d, M.cabinetBody, 0, 5, 0);
                    this.addBoxBottom(group, w + 2, 3, d + 1, M.counterTop, 0, 42, 0);
                }
                // Rozsdamentes perem és csepegtető
                this.addBoxBottom(group, w, 1.2, d, M.steel, 0, mountY, 0, false, true);
                // Süllyesztett mosogatómedence
                const bowlW = w * 0.62;
                const bowlD = d * 0.72;
                const bowlX = -hw + 2 + bowlW / 2;
                this.addBoxBottom(group, bowlW, 0.9, bowlD, M.darkMetal, bowlX, mountY + 0.8, 0.5, false, false);
                // Króm csaptelep (-Z hátsó szélről ível be a medence fölé)
                const faucetZ = -hd + 3;
                this.addCylBottom(group, 1.2, 1.5, 11.5, 12, M.chrome, bowlX, mountY + 1.0, faucetZ);
                this.addBoxBottom(group, 1.6, 1.6, 7.5, M.chrome, bowlX, mountY + 11.5, faucetZ + 3.2);
                this.addCylBottom(group, 0.8, 0.8, 2.5, 8, M.chrome, bowlX, mountY + 9.5, faucetZ + 6.5);
                approxHeight = mountY + 13;
                break;
            }

            case 'cooktop': {
                // Beépíthető indukciós főzőlap: konyhapulton pontosan a munkalapra (45 px) ül
                const onCounter = !!this.findSupportingCountertop(f, fp);
                const mountY = 45;
                if (!onCounter) {
                    this.addBoxBottom(group, w, 5, d - 2, M.darkMetal, 0, 0, -0.5);
                    this.addBoxBottom(group, w + 1, 37, d, M.cabinetBody, 0, 5, 0);
                    this.addBoxBottom(group, w + 2, 3, d + 1, M.counterTop, 0, 42, 0);
                }
                // Üvegkerámia lap + acél keret
                this.addBoxBottom(group, w, 1.1, d, M.steel, 0, mountY + 0.05, 0, false, true);
                this.addBoxBottom(group, w - 1.4, 1.1, d - 1.4, M.cooktopGlass, 0, mountY + 0.45, 0, false, true);
                // 4 főzőzóna
                const r1 = Math.min(w, d) * 0.16;
                const r2 = Math.min(w, d) * 0.125;
                [
                    [-0.46, -0.42, r1],
                    [ 0.46, -0.42, r2],
                    [-0.46,  0.34, r2],
                    [ 0.46,  0.34, r1]
                ].forEach(([ox, oz, br]) => {
                    this.addCylBottom(group, br, br, 0.35, 16, M.cooktopRing, ox * hw, mountY + 1.56, oz * hd, false, false);
                });
                approxHeight = mountY + 3;
                break;
            }
            case 'stove': {
                approxHeight = 46;
                const bodyH = 44;
                this.addBoxBottom(group, w, bodyH, d, M.stoveBody, 0, 0, 0);
                // Sütő üvegajtó és fogantyú (+Z front)
                this.addBoxBottom(group, w * 0.78, bodyH * 0.52, 1.4, M.screenBlack, 0, 8, hd + 0.2, false, false);
                this.addBoxBottom(group, w * 0.66, 1.5, 2.2, M.chrome, 0, 8 + bodyH * 0.52 + 2.5, hd + 1.1, false, false);
                // Vezérlőgombok (+Z előlapra forgatva)
                for (let k = -1.5; k <= 1.5; k += 1) {
                    const knob = this.addCylBottom(group, 1.3, 1.3, 1.4, 10, M.darkMetal, k * (w * 0.18), bodyH - 5.2, hd + 0.6, false, false);
                    if (knob) knob.rotation.x = Math.PI / 2;
                }
                // 4 főzőlap a tetején (2D pozíciókhoz illesztve)
                const burnerR = Math.min(w, d) * 0.15;
                [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(([ox, oz]) => {
                    this.addCylBottom(group, burnerR, burnerR, 1.4, 16, M.darkMetal, ox * hw, bodyH, oz * hd, false, true);
                });
                break;
            }

            case 'fridge': {
                approxHeight = 96;
                const totalH = 95;
                // Fő hűtőtest
                this.addBoxBottom(group, w, totalH, d * 0.84, M.fridgeBody, 0, 0, -d * 0.08);
                // Alsó fagyasztó ajtó és felső hűtőajtó (+Z front, 2D vonalnak megfelelően)
                const doorD = d * 0.16;
                const doorZ = hd - doorD / 2;
                this.addBoxBottom(group, w - 0.8, totalH * 0.34, doorD, M.fridgeBody, 0, 1, doorZ);
                this.addBoxBottom(group, w - 0.8, totalH * 0.63, doorD, M.fridgeBody, 0, totalH * 0.36, doorZ);
                // Ajtórés vonal (szigorúan a két ajtó közötti résben)
                this.addBoxBottom(group, w - 1, 0.8, doorD * 0.8, M.steel, 0, totalH * 0.351, doorZ, false, false);
                // Függőleges acél fogantyúk
                const handleX = -hw + 4.5;
                this.addBoxBottom(group, 1.6, 16, 2.4, M.chrome, handleX, totalH * 0.44, hd + 1.1);
                this.addBoxBottom(group, 1.6, 12, 2.4, M.chrome, handleX, totalH * 0.16, hd + 1.1);
                break;
            }

            default:
                return null;
        }
        return approxHeight;
    }
});
