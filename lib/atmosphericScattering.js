const shaderName = "atmosphere";

const AtmosphereUniformNames = {
    SUN_POSITION: "sunPosition",
    CAMERA_POSITION: "cameraPosition",

    INVERSE_PROJECTION: "inverseProjection",
    INVERSE_VIEW: "inverseView",

    CAMERA_NEAR: "cameraNear",
    CAMERA_FAR: "cameraFar",

    PLANET_POSITION: "planetPosition",
    PLANET_RADIUS: "planetRadius",
    ATMOSPHERE_RADIUS: "atmosphereRadius",

    RAYLEIGH_HEIGHT: "rayleighHeight",
    RAYLEIGH_COEFFICIENTS: "rayleighCoeffs",

    MIE_HEIGHT: "mieHeight",
    MIE_COEFFICIENTS: "mieCoeffs",
    MIE_ASYMMETRY: "mieAsymmetry",

    OZONE_HEIGHT: "ozoneHeight",
    OZONE_COEFFICIENTS: "ozoneCoeffs",
    OZONE_FALLOFF: "ozoneFalloff",

    SUN_INTENSITY: "sunIntensity"
};

const AtmosphereSamplerNames = {
    TEXTURE: "textureSampler",
    DEPTH: "depthSampler"
};

class AtmosphericScatteringPostProcess extends BABYLON.PostProcess {
    constructor(
        name,
        planet,
        planetRadius,
        atmosphereRadius,
        sun,
        camera,
        depthRenderer,
        scene
    ) {
        super(
            name,
            shaderName,
            [...Object.values(AtmosphereUniformNames)],
            [...Object.values(AtmosphereSamplerNames)],
            1,
            camera,
            BABYLON.Texture.BILINEAR_SAMPLINGMODE,
            scene.getEngine(),
            false
        );

        this.settings = {
            planetRadius: planetRadius,
            atmosphereRadius: atmosphereRadius,
            rayleighHeight: 8e3,
            rayleighScatteringCoefficients: new BABYLON.Vector3(5.8e-6, 13.5e-6, 33.1e-6),
            mieHeight: 1.2e3,
            mieScatteringCoefficients: new BABYLON.Vector3(3.9e-6, 3.9e-6, 3.9e-6),
            mieAsymmetry: 0.8,
            ozoneHeight: 25e3,
            ozoneAbsorptionCoefficients: new BABYLON.Vector3(0.6e-6, 1.8e-6, 0.085e-6),
            ozoneFalloff: 5e3,
            lightIntensity: 20
        };

        this.camera = camera;
        this.sun = sun;
        this.planet = planet;
        this.depthRenderer = depthRenderer;

        this.onApplyObservable.add((effect) => {
            effect.setTexture(AtmosphereSamplerNames.DEPTH, this.depthRenderer.getDepthMap());

            effect.setVector3(AtmosphereUniformNames.SUN_POSITION, this.sun.getAbsolutePosition());
            effect.setVector3(AtmosphereUniformNames.CAMERA_POSITION, this.camera.position);

            effect.setVector3(AtmosphereUniformNames.PLANET_POSITION, this.planet.absolutePosition);

            effect.setMatrix(AtmosphereUniformNames.INVERSE_PROJECTION, BABYLON.Matrix.Invert(this.camera.getProjectionMatrix()));
            effect.setMatrix(AtmosphereUniformNames.INVERSE_VIEW, BABYLON.Matrix.Invert(this.camera.getViewMatrix()));

            effect.setFloat(AtmosphereUniformNames.CAMERA_NEAR, camera.minZ);
            effect.setFloat(AtmosphereUniformNames.CAMERA_FAR, camera.maxZ);

            effect.setFloat(AtmosphereUniformNames.PLANET_RADIUS, this.settings.planetRadius);
            effect.setFloat(AtmosphereUniformNames.ATMOSPHERE_RADIUS, this.settings.atmosphereRadius);

            effect.setFloat(AtmosphereUniformNames.RAYLEIGH_HEIGHT, this.settings.rayleighHeight);
            effect.setVector3(AtmosphereUniformNames.RAYLEIGH_COEFFICIENTS, this.settings.rayleighScatteringCoefficients);

            effect.setFloat(AtmosphereUniformNames.MIE_HEIGHT, this.settings.mieHeight);
            effect.setVector3(AtmosphereUniformNames.MIE_COEFFICIENTS, this.settings.mieScatteringCoefficients);
            effect.setFloat(AtmosphereUniformNames.MIE_ASYMMETRY, this.settings.mieAsymmetry);

            effect.setFloat(AtmosphereUniformNames.OZONE_HEIGHT, this.settings.ozoneHeight);
            effect.setVector3(AtmosphereUniformNames.OZONE_COEFFICIENTS, this.settings.ozoneAbsorptionCoefficients);
            effect.setFloat(AtmosphereUniformNames.OZONE_FALLOFF, this.settings.ozoneFalloff);

            effect.setFloat(AtmosphereUniformNames.SUN_INTENSITY, this.settings.lightIntensity);
        });
    }
}
