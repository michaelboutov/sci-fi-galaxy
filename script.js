window.addEventListener('DOMContentLoaded', async function(){
    const canvas = document.getElementById('renderCanvas');
    const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });

    // Load the shader code first
    const atmosphereFragmentShader = await fetch("lib/atmosphericScattering.glsl").then(res => res.text());
    BABYLON.Effect.ShadersStore["atmosphereFragmentShader"] = atmosphereFragmentShader;

    let planetarySystems = {};
    let currentStarSystem = {
        starMesh: null,
        planets: [],
        orbitLines: []
    };
    let atmospherePostProcess = null;

    const hideInfoPanel = () => {
        const panel = document.getElementById('infoPanel');
        panel.style.display = 'none';
    };

    const showInfoPanel = (mesh) => {
        const panel = document.getElementById('infoPanel');
        let html = '<h3>Information</h3>';

        if (mesh.id.startsWith('star_')) {
            html += `<p>Type: Star</p><p>ID: ${mesh.id}</p>`;
        } else if (mesh.name.startsWith('planet_')) {
            const planetInfo = currentStarSystem.planets.find(p => p.mesh === mesh);
            if (planetInfo) {
                html += `<p>Type: ${planetInfo.data.type.charAt(0).toUpperCase() + planetInfo.data.type.slice(1)} Planet</p>`;
                html += `<p>Orbital Radius: ${planetInfo.data.orbitalRadius.toFixed(2)}</p>`;
            }
        } else if (mesh.name === 'detailed_star') {
             html += `<p>Type: Star (Close-up)</p>`;
        }

        panel.innerHTML = html;
        panel.style.display = 'block';
    };

    const clearStarSystem = (camera) => {
        if (currentStarSystem.starMesh) {
            currentStarSystem.starMesh.material.dispose();
            currentStarSystem.starMesh.dispose();
        }
        currentStarSystem.planets.forEach(p => {
            p.mesh.material.dispose();
            p.mesh.dispose();
        });
        currentStarSystem.orbitLines.forEach(l => l.dispose());
        currentStarSystem = { starMesh: null, planets: [], orbitLines: [] };

        if (atmospherePostProcess) {
            camera.detachPostProcess(atmospherePostProcess);
            atmospherePostProcess.dispose();
            atmospherePostProcess = null;
        }
        hideInfoPanel();
    };

    const loadStarSystem = (star, scene, camera) => {
        clearStarSystem(camera);

        const loadingUI = document.getElementById('loadingUI');
        loadingUI.style.display = 'block';

        setTimeout(() => {
            const systemData = planetarySystems[star.id];
            if (!systemData) {
                loadingUI.style.display = 'none';
                return;
            }

            const detailedStar = BABYLON.MeshBuilder.CreateSphere("detailed_star", { diameter: 10 }, scene);
            detailedStar.position = star.position.clone();
            const starMaterial = new BABYLON.StandardMaterial("detailedStarMat", scene);
            starMaterial.emissiveColor = star.material.emissiveColor;
            detailedStar.material = starMaterial;
            currentStarSystem.starMesh = detailedStar;

            let earthPlanet = null;

            systemData.planets.forEach((planetData, index) => {
                const planet = BABYLON.MeshBuilder.CreateSphere("planet_" + index, { diameter: 2 }, scene);
                const planetMaterial = new BABYLON.StandardMaterial("planetMat_" + index, scene);

                if (planetData.type === 'earth') {
                    planetMaterial.diffuseColor = new BABYLON.Color3(0.3, 0.5, 1.0);
                    if (!earthPlanet) earthPlanet = planet;
                } else if (planetData.type === 'gas') {
                    planetMaterial.diffuseColor = new BABYLON.Color3(0.8, 0.7, 0.6);
                    planet.scaling.setAll(2.5);
                } else {
                    planetMaterial.diffuseColor = new BABYLON.Color3(0.9, 0.4, 0.2);
                    planet.scaling.setAll(0.6);
                }

                planet.material = planetMaterial;

                const planetInfo = {
                    mesh: planet,
                    data: planetData,
                    orbitAngle: Math.random() * Math.PI * 2
                };
                currentStarSystem.planets.push(planetInfo);

                const orbitPoints = [];
                for (let i = 0; i <= 128; i++) {
                    const angle = (i / 128) * Math.PI * 2;
                    orbitPoints.push(new BABYLON.Vector3(
                        detailedStar.position.x + planetData.orbitalRadius * Math.cos(angle),
                        detailedStar.position.y,
                        detailedStar.position.z + planetData.orbitalRadius * Math.sin(angle)
                    ));
                }
                const orbitLine = BABYLON.MeshBuilder.CreateLines("orbit_" + index, { points: orbitPoints }, scene);
                orbitLine.color = new BABYLON.Color3(0.3, 0.3, 0.3);
                currentStarSystem.orbitLines.push(orbitLine);
            });

            if (earthPlanet) {
                const depthRenderer = scene.enableDepthRenderer(camera, false, true);
                // Planet radius is 1 (diameter 2), atmosphere radius is a bit larger
                const planetRadius = 1 * 6371e3 / 10000; // Scaled Earth radius
                const atmosphereRadius = planetRadius * 1.025;

                atmospherePostProcess = new AtmosphericScatteringPostProcess(
                    "atmosphere",
                    earthPlanet,
                    planetRadius,
                    atmosphereRadius,
                    detailedStar,
                    camera,
                    depthRenderer,
                    scene
                );
            }

            loadingUI.style.display = 'none';
        }, 500);
    };

    const animateCameraToTarget = (camera, targetMesh, scene) => {
        const frameRate = 60;
        const duration = 1.5;
        const newPosition = targetMesh.position.clone().add(new BABYLON.Vector3(0, 20, -60));
        const newTarget = targetMesh.position.clone();

        camera.detachControl(canvas);

        const positionAnimation = new BABYLON.Animation("camPosAnim", "position", frameRate, BABYLON.Animation.ANIMATIONTYPE_VECTOR3, BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT);
        const targetAnimation = new BABYLON.Animation("camTargAnim", "target", frameRate, BABYLON.Animation.ANIMATIONTYPE_VECTOR3, BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT);
        const easeFunction = new BABYLON.CubicEase();
        easeFunction.setEasingMode(BABYLON.EasingFunction.EASINGMODE_EASEINOUT);
        positionAnimation.setEasingFunction(easeFunction);
        targetAnimation.setEasingFunction(easeFunction);

        positionAnimation.setKeys([{ frame: 0, value: camera.position }, { frame: frameRate * duration, value: newPosition }]);
        targetAnimation.setKeys([{ frame: 0, value: camera.getTarget() }, { frame: frameRate * duration, value: newTarget }]);

        camera.animations = [positionAnimation, targetAnimation];
        scene.beginAnimation(camera, 0, frameRate * duration, false, 1.0, () => {
            camera.setTarget(newTarget);
            camera.attachControl(canvas, true);
        });
    };

    const generatePlanetarySystems = () => {
        const starCount = 3000;
        const planetTypes = ['earth', 'gas', 'mars'];
        for (let i = 0; i < starCount; i++) {
            const starId = "star_" + i;
            const planetCount = Math.floor(Math.random() * 3) + 1;
            let planets = [];
            for (let j = 0; j < planetCount; j++) {
                planets.push({
                    type: planetTypes[Math.floor(Math.random() * planetTypes.length)],
                    orbitalRadius: (j + 1) * 15 + Math.random() * 5,
                    orbitalSpeed: (Math.random() * 0.05 + 0.01) / (j + 1)
                });
            }
            planetarySystems[starId] = { planets: planets };
        }
    };

    const generateGalaxy = (scene) => {
        const starCount = 3000;
        const coreStarCount = 500;
        const galaxyRadius = 200;
        const armCount = 4;
        const coreRadius = 30;
        const starColors = [
            new BABYLON.Color3(0.5, 0.7, 1.0), new BABYLON.Color3(1.0, 1.0, 0.8),
            new BABYLON.Color3(1.0, 0.9, 0.5), new BABYLON.Color3(1.0, 0.5, 0.5)
        ];

        const createStar = (i) => {
            const star = BABYLON.MeshBuilder.CreateSphere("star_sphere_" + i, {diameter: Math.random() * 0.5 + 0.2}, scene);
            star.id = "star_" + i;
            const material = new BABYLON.StandardMaterial("starMat" + i, scene);
            material.emissiveColor = starColors[Math.floor(Math.random() * starColors.length)];
            material.disableLighting = true;
            star.material = material;
            return star;
        };

        for (let i = 0; i < coreStarCount; i++) {
            const star = createStar(i);
            const u = Math.random(), v = Math.random();
            const theta = 2 * Math.PI * u, phi = Math.acos(2 * v - 1);
            const r = Math.cbrt(Math.random()) * coreRadius;
            star.position.x = r * Math.sin(phi) * Math.cos(theta);
            star.position.y = r * Math.sin(phi) * Math.sin(theta);
            star.position.z = r * Math.cos(phi);
        }
        for (let i = coreStarCount; i < starCount; i++) {
            const star = createStar(i);
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.sqrt(Math.random()) * (galaxyRadius - coreRadius) + coreRadius;
            const arm = Math.floor(Math.random() * armCount);
            const armOffset = arm * (2 * Math.PI / armCount);
            const rotation = radius * 0.05;
            star.position = new BABYLON.Vector3(
                Math.cos(angle + armOffset + rotation) * radius + (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                Math.sin(angle + armOffset + rotation) * radius + (Math.random() - 0.5) * 10
            );
        }
    };

    const createScene = function () {
        const scene = new BABYLON.Scene(engine);
        scene.clearColor = new BABYLON.Color4(0, 0, 0, 1);

        const camera = new BABYLON.FreeCamera("camera1", new BABYLON.Vector3(0, 100, -300), scene);
        camera.setTarget(BABYLON.Vector3.Zero());
        camera.attachControl(canvas, true);
        camera.speed = 3.0;
        camera.inertia = 0.9;
        camera.inputs.attached.mousewheel.wheelPrecision = 5;

        const light = new BABYLON.HemisphericLight("light1", new BABYLON.Vector3(0, 1, 0), scene);
        light.intensity = 1.5;

        generateGalaxy(scene);

        scene.onPointerDown = (evt, pickResult) => {
            if (pickResult.hit && pickResult.pickedMesh) {
                const clickedMesh = pickResult.pickedMesh;
                if (clickedMesh.id.startsWith("star_")) {
                    animateCameraToTarget(camera, clickedMesh, scene);
                    loadStarSystem(clickedMesh, scene, camera);
                    hideInfoPanel();
                } else if (clickedMesh.name.startsWith('planet_') || clickedMesh.name === 'detailed_star') {
                    showInfoPanel(clickedMesh);
                } else {
                    hideInfoPanel();
                }
            } else {
                hideInfoPanel();
            }
        };

        scene.onBeforeRenderObservable.add(() => {
            // Animate planets
            if (currentStarSystem.starMesh && currentStarSystem.planets.length > 0) {
                const starPosition = currentStarSystem.starMesh.position;
                currentStarSystem.planets.forEach(p => {
                    p.orbitAngle += p.data.orbitalSpeed * engine.getDeltaTime() * 0.06;
                    p.mesh.position.x = starPosition.x + p.data.orbitalRadius * Math.cos(p.orbitAngle);
                    p.mesh.position.z = starPosition.z + p.data.orbitalRadius * Math.sin(p.orbitAngle);
                    p.mesh.position.y = starPosition.y;
                });

                // Check for asset unloading
                const distance = BABYLON.Vector3.Distance(camera.position, starPosition);
                if (distance > 200) { // Unload if camera is more than 200 units away
                    clearStarSystem(camera);
                }
            }
        });

        return scene;
    };

    generatePlanetarySystems();
    const scene = createScene();

    window.addEventListener('resize', () => engine.resize());
    engine.runRenderLoop(() => scene.render());
});
