plugins { id("com.android.application") }

android {
    namespace = "kr.tagomi.tarot"
    compileSdk = 35
    defaultConfig {
        applicationId = "kr.tagomi.tarot"
        minSdk = 24
        targetSdk = 35
        versionCode = 8
        versionName = "1.5.1"
    }
    signingConfigs {
        create("release") {
            // 개인 저장소용 서명 키. 같은 키로 서명해야 앱을 지우지 않고 업데이트할 수 있다.
            storeFile = file("../keystore/tagomi.jks")
            storePassword = System.getenv("TAGOMI_KS_PASS")
            keyAlias = "tagomi"
            keyPassword = System.getenv("TAGOMI_KS_PASS")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
        debug { signingConfig = signingConfigs.getByName("release") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDirs(layout.buildDirectory.dir("webassets"))
}

// web 폴더를 앱 안의 assets 로 복사한다 (빌드용 원본 CSS 는 뺀다)
val copyWeb by tasks.registering(Sync::class) {
    from("../../web") { exclude("css/src.css") }
    into(layout.buildDirectory.dir("webassets"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.activity:activity:1.9.3")
    // 서로 다른 kotlin-stdlib 버전이 겹치지 않게 맞춘다
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
}
