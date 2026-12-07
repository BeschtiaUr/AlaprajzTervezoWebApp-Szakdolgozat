// Three.js 3D motor: nyílászárók, bútorok, osztott nézet és kamera módok

const Viewer3D = {
    WORLD_ORIGIN_X: 500,
    WORLD_ORIGIN_Y: 350,
    SLAB_THICKNESS: 4,

    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    buildingGroup: null,
    materials: null,
    resizeObserver: null,
    isInitialized: false,
    needsInitialFocus: true,
    animationFrameId: null,
    _rebuildPending: false,
    _rebuildRafId: null,
    _builtInWalkMode: false,
    _maxRenderedWalkFloor: -1,
    _unitBoxGeo: null,
    _unitCylGeos: {},
    _lastBounds: null,

    // 3D kamera módok ('orbit' = külső nézet, 'walk' = belső séta)
    cameraMode: 'orbit',
    _savedOrbitState: null,
    _walkControlsBound: false,
    _lastFloorRendered: 0,
    _wallMaterialCache: {},
    _wallTextureCache: {},
    _floorTextureCache: {},
    _floorMaterialCache: {},
    _furnTextureCache: {},
    _furnMaterialCache: {},
    walkState: {
        yaw: 0,
        pitch: 0,
        keys: {},
        isPointerLocked: false,
        isDraggingLook: false,
        lastDragX: 0,
        lastDragY: 0,
        downX: 0,
        downY: 0,
        didDrag: false,
        playerRadius: 10,    // 20 cm ütközési sugár (könnyedén befér az ajtókon)
        walkSpeed: 120,      // ~2.4 m/s (1 px = 2 cm)
        sprintMultiplier: 1.8,
        turnSpeed: 1.9,      // Q/E billentyűvel forgás (rad/s)
        mouseSensitivity: 0.0024,
        colliders: [],
        collidersByFloor: {},
        stairsZones: [],
        currentWalkFloor: 0,
        currentFootY: 4,
        floorStep: 139,
        maxWalkFloor: 0,
        lastFrameTime: 0
    },

    // Inicializálás és anyagkönyvtár
    initMaterials() {
        if (this.materials) return;

        const std = (color, roughness = 0.65, metalness = 0.05, extra = {}) => {
            const mat = new THREE.MeshStandardMaterial({
                color,
                roughness,
                metalness,
                ...extra
            });
            mat.userData.shared = true;
            return mat;
        };

        const line = (color, opacity = 0.45) => {
            const mat = new THREE.LineBasicMaterial({
                color,
                transparent: opacity < 1,
                opacity
            });
            mat.userData.shared = true;
            return mat;
        };

        this.materials = {
            // Falak és födémek
            wallActive: std(0xf8f9fa, 0.65, 0.04),
            wallInactive: std(0xe2e8f0, 0.72, 0.04),
            wallSelected: std(0xfef3c7, 0.55, 0.05),
            wallEdge: line(0x94a3b8, 0.45),
            wallEdgeSelected: line(0xf39c12, 0.95),
            basePlate: std(0xf4f0e4, 0.88, 0.02),
            floorSlab: std(0xcbd5e1, 0.82, 0.03),

            // Nyílászárók
            windowFrame: std(0xffffff, 0.38, 0.05),
            windowFrameSelected: std(0xfde68a, 0.4, 0.05),
            windowSill: std(0xd6d3d1, 0.55, 0.05),
            windowGlass: std(0x87ceeb, 0.08, 0.18, {
                transparent: true,
                opacity: 0.34,
                side: THREE.DoubleSide,
                depthWrite: false
            }),
            doorFrame: std(0x6f4728, 0.65, 0.04),
            doorLeaf: std(0xc48a54, 0.52, 0.04),
            doorPanel: std(0xaa703c, 0.6, 0.04),
            doorThreshold: std(0x8d6e63, 0.7, 0.05),
            doorHandle: std(0xd4af37, 0.22, 0.88),
            selectionHighlight: line(0xf39c12, 1.0),

            // Bútor anyagok (harmonizálva a 2D színpalettával)
            sofaMain: std(0xd9483b, 0.82, 0.02),
            sofaTrim: std(0xb53226, 0.85, 0.02),
            armchairMain: std(0xe67e22, 0.82, 0.02),
            armchairTrim: std(0xc4600c, 0.85, 0.02),

            woodDark: std(0x5c4033, 0.65, 0.05),
            woodMedium: std(0x8e6e53, 0.6, 0.05),
            woodOak: std(0xd2b48c, 0.55, 0.04),
            woodWalnut: std(0xa07855, 0.58, 0.05),
            woodLight: std(0xc89d7c, 0.58, 0.04),
            woodHoney: std(0xdba829, 0.52, 0.05),

            tableTopWhite: std(0xecf0f1, 0.42, 0.05),
            counterTop: std(0xbdc3c7, 0.4, 0.08),
            cabinetBody: std(0xe5e7eb, 0.5, 0.04),
            steel: std(0x95a5a6, 0.3, 0.62),
            chrome: std(0xe2e8f0, 0.16, 0.88),
            stoveBody: std(0xdfe6e9, 0.35, 0.25),
            fridgeBody: std(0xf5f6fa, 0.28, 0.22),
            darkMetal: std(0x2d3436, 0.42, 0.35),
            screenBlack: std(0x111827, 0.14, 0.22),
            chairFabric: std(0x353b48, 0.78, 0.05),

            bedDuvet: std(0xf1c40f, 0.82, 0.02),
            bedSheet: std(0xffffff, 0.85, 0.01),
            lampShade: std(0xfff8dc, 0.6, 0.02, { emissive: 0x3b2f12, emissiveIntensity: 0.45 }),

            porcelain: std(0xffffff, 0.16, 0.06),
            bathWater: std(0xdff9fb, 0.12, 0.08),

            terracotta: std(0xc06c47, 0.8, 0.02),
            soil: std(0x3e2723, 0.95, 0.01),
            foliageLight: std(0x2ecc71, 0.75, 0.02),
            foliageDark: std(0x27ae60, 0.8, 0.02),

            // Lépcső, könyvespolc és konyhai anyagok
            rugBase: std(0xdfd3c3, 0.92, 0.01),
            rugBorder: std(0xa88f74, 0.9, 0.01),
            stairTread: std(0xc99c6b, 0.62, 0.04),
            stairStringer: std(0x5c4033, 0.68, 0.05),
            cooktopGlass: std(0x141b24, 0.12, 0.25),
            cooktopRing: std(0xd9483b, 0.35, 0.2, { emissive: 0x3a0d0a, emissiveIntensity: 0.4 }),
            bookRed: std(0xc0392b, 0.75, 0.02),
            bookBlue: std(0x2980b9, 0.75, 0.02),
            bookGreen: std(0x27ae60, 0.75, 0.02),
            bookGold: std(0xd4a017, 0.72, 0.04),
            bookPurple: std(0x7d3c98, 0.75, 0.02),
            ceilingSlab: std(0xf1f5f9, 0.85, 0.02),

            // Kültéri elemek anyagai (fák, bokrok, hinta, homokozó, pad, kerítés, grill)
            treeTrunk: std(0x6b4423, 0.88, 0.02),
            leafDark: std(0x2d6a3e, 0.82, 0.02),
            leafMid: std(0x448a42, 0.78, 0.02),
            leafLight: std(0x63ab4f, 0.76, 0.02),
            pineDark: std(0x1f5138, 0.85, 0.02),
            pineMid: std(0x2d6a4f, 0.82, 0.02),
            swingWood: std(0x8c5832, 0.72, 0.03),
            swingSeat: std(0xd96b43, 0.55, 0.05),
            fenceWood: std(0x9c734e, 0.78, 0.02),
            sandboxWood: std(0xa67549, 0.74, 0.02),
            pondRim: std(0x94999e, 0.84, 0.04),
            emberGlow: std(0xff5a1f, 0.4, 0.05, { emissive: 0xd9380f, emissiveIntensity: 0.7 }),
            fireplaceStone: std(0x8d7b6d, 0.86, 0.02),
            fireplaceMantel: std(0x6b5b4e, 0.72, 0.03),
            fireOrange: std(0xff6b1a, 0.35, 0.0, { emissive: 0xff5a14, emissiveIntensity: 0.95 }),
            fireYellow: std(0xffd166, 0.25, 0.0, { emissive: 0xffb703, emissiveIntensity: 1.0 })
        };
    },

    init() {
        const container = document.getElementById('three-container');
        if (!container || typeof THREE === 'undefined') return;
        if (this.isInitialized) return;

        this.initMaterials();

        const width = container.clientWidth || 800;
        const height = container.clientHeight || 600;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xdbe4eb);
        this.scene.fog = new THREE.FogExp2(0xdbe4eb, 0.00022);

        this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 10000);
        this.camera.position.set(0, 560, 680);

        // WebGL Renderelő
        this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.shadowMap.needsUpdate = true;

        container.innerHTML = '';
        container.appendChild(this.renderer.domElement);

        // OrbitControls
        if (THREE.OrbitControls) {
            this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
            this.controls.enableDamping = true;
            this.controls.dampingFactor = 0.08;
            this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
            this.controls.minDistance = 80;
            this.controls.maxDistance = 4200;
            this.controls.target.set(0, 50, 0);
        }

        // Kiegyensúlyozott, nyugodt általános fény + árnyékvető napfény (nincs plafonon átsütő ellenfény)
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.14);
        this.scene.add(ambientLight);

        const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xb8c4d0, 0.52);
        hemiLight.position.set(0, 1200, 0);
        this.scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xfffcf2, 0.58);
        dirLight.position.set(500, 950, 600);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 50;
        dirLight.shadow.camera.far = 3600;
        dirLight.shadow.bias = -0.00025;
        dirLight.shadow.normalBias = 0.35;
        const d = 1200;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        this.scene.add(dirLight);
        this.scene.add(dirLight.target);
        this.dirLight = dirLight;

        // Talajsík és építészeti rács
        const groundGeo = new THREE.PlaneGeometry(5000, 5000);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0xe5e9ec, roughness: 0.92 });
        const groundMesh = new THREE.Mesh(groundGeo, groundMat);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.position.y = -1;
        groundMesh.receiveShadow = true;
        this.scene.add(groundMesh);

        const gridHelper = new THREE.GridHelper(2400, 120, 0x44A194, 0xb8c4cc);
        gridHelper.position.y = 0;
        this.scene.add(gridHelper);

        // Fő épületcsoport
        this.buildingGroup = new THREE.Group();
        this.scene.add(this.buildingGroup);

        // Automatikus átméretezés követése (ablakméret és osztott sáv húzása esetén is)
        window.addEventListener('resize', () => this.onResize());
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.onResize());
            this.resizeObserver.observe(container);
        }

        this.isInitialized = true;
        this.initWalkControls();
        this.updateCameraModeUI();
        this.animate();
    },

    onResize() {
        const container = document.getElementById('three-container');
        if (!container || !this.renderer || !this.camera) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w < 10 || h < 10) return;

        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    },

    focusOnBuilding(resetAngle = true) {
        if (!this.camera || !this.controls) return;

        if (this._lastBounds && this._lastBounds.hasContent) {
            const b = this._lastBounds;
            const cx = (b.minX + b.maxX) / 2 - this.WORLD_ORIGIN_X;
            const cz = (b.minY + b.maxY) / 2 - this.WORLD_ORIGIN_Y;
            const spanX = Math.max(260, b.maxX - b.minX);
            const spanZ = Math.max(260, b.maxY - b.minY);
            const span = Math.sqrt(spanX * spanX + spanZ * spanZ);
            const dist = Math.max(520, Math.min(1800, span * 1.05));
            const targetY = Math.max(45, (b.totalHeight || 135) * 0.35);

            this.controls.target.set(cx, targetY, cz);
            if (resetAngle) {
                this.camera.position.set(cx + dist * 0.25, targetY + dist * 0.72, cz + dist * 0.85);
            }
        } else {
            this.controls.target.set(0, 50, 0);
            if (resetAngle) {
                this.camera.position.set(0, 560, 680);
            }
        }
        this.controls.update();
    },

    resetCamera() {
        if (this.cameraMode === 'walk') {
            this.resetWalkPosition();
        } else {
            this.focusOnBuilding(true);
        }
    }
};

window.Viewer3D = Viewer3D;
