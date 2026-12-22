import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val gameVersion = "0.1.298"
val gameAssets = layout.buildDirectory.dir("generated/gameAssets")
val stageGameAssets by tasks.registering(Sync::class) {
    from(rootProject.layout.projectDirectory.dir("..")) {
        include("index.html", "config.js", "vendor/**", "assets/**")
        exclude("assets/models/*.fbx", "assets/models/*.glb", "assets/models/*.zip", "assets/models/knight.glb.js", "assets/models/*.fbm/**")
        exclude("assets/models/elf_archer_krea_rig.glb.js")
        exclude("assets/models/Gemini_Generated_Image_qcbqyyqcbqyyqcbq.jpg", "assets/provenance.yaml", "assets/**/.gitignore")
    }
    into(gameAssets)
}

android {
    namespace = "com.archersofthedawnbridge.game"
    compileSdk = 35

    signingConfigs.named("debug") {
        val previewKeystore = rootProject.file(".android-user/debug.keystore")
        if (previewKeystore.isFile) storeFile = previewKeystore
    }

    defaultConfig {
        applicationId = "com.archersofthedawnbridge.game"
        minSdk = 26
        targetSdk = 35
        versionCode = 299
        versionName = gameVersion
        manifestPlaceholders["appLabel"] = "Archers of the Dawn Bridge $gameVersion"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets.named("main") {
        assets.srcDir(gameAssets)
    }
}

tasks.named("preBuild") {
    dependsOn(stageGameAssets)
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
